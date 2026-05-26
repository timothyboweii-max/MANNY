// lib/orchestrator.ts
// Coordinates the full pipeline: intent → retrieval → synthesis → logging.
// Writes Server-Sent Events to the provided controller.

import { parseIntent } from './intent';
import { retrieve } from './retrieval';
import { synthesize, extractFollowups, extractCitations } from './synthesis';
import { getServiceSupabase } from './supabase';
import type { SSEEvent } from './types';

export interface OrchestrateOptions {
  question: string;
  userId: string;
  sessionId?: string;
  writer: WritableStreamDefaultWriter<Uint8Array>;
}

function encodeSSE(event: SSEEvent): Uint8Array {
  const { type, ...rest } = event;
  const data = JSON.stringify(rest);
  return new TextEncoder().encode(`event: ${type}\ndata: ${data}\n\n`);
}

/**
 * Run the complete query pipeline and stream events to the writer.
 * Returns when the response is fully streamed and logged.
 */
export async function orchestrate(opts: OrchestrateOptions): Promise<void> {
  const { question, userId, sessionId, writer } = opts;

  const write = async (event: SSEEvent) => {
    await writer.write(encodeSSE(event));
  };

  try {
    // Step 1: Intent parsing
    await write({ type: 'status', stage: 'parsing' });
    const intentResult = await parseIntent(question);

    // Step 2: Retrieval
    await write({ type: 'status', stage: 'retrieving' });
    const retrievalResult = await retrieve(intentResult.plan);
    await write({
      type: 'status',
      stage: 'retrieving',
      documents_found: retrievalResult.documents.length,
    });

    // Step 3: Synthesis (streaming)
    await write({ type: 'status', stage: 'synthesizing' });
    
    let synthesizedSoFar = '';
    const synthResult = await synthesize({
      question,
      plan: intentResult.plan,
      documents: retrievalResult.documents,
      onToken: (text) => {
        synthesizedSoFar += text;
        // Fire and forget — we're already inside an async pipeline
        write({ type: 'token', text }).catch((e) =>
          console.error('Token write failed:', e),
        );
      },
    });

    // Step 4: Emit follow-up suggestions and citations
    const followups = extractFollowups(synthResult.answer);
    if (followups.length > 0) {
      await write({ type: 'followup', suggestions: followups });
    }

    const citations = extractCitations(synthResult.answer);
    for (const c of citations) {
      await write({
        type: 'source',
        source: { bin: c.bin, job_no: c.job_filing },
      });
    }

    // Step 5: Log the query
    const supabase = getServiceSupabase();
    const totalInputTokens = intentResult.input_tokens + synthResult.input_tokens;
    const totalOutputTokens = intentResult.output_tokens + synthResult.output_tokens;
    const totalCost = intentResult.cost_usd + synthResult.cost_usd;

    const { data: queryRow, error: insertError } = await supabase
      .from('app_queries')
      .insert({
        user_id: userId,
        session_id: sessionId,
        question,
        intent_plan: intentResult.plan,
        documents_retrieved: retrievalResult.documents.length,
        retrieval_ms: retrievalResult.retrieval_ms,
        synthesis_ms: synthResult.synthesis_ms,
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
        cost_usd: totalCost,
        answer: synthResult.answer,
        sources: citations,
      })
      .select('id')
      .single();

    if (insertError) {
      console.error('Failed to log query:', insertError);
    }

    // Step 6: Done event
    await write({
      type: 'done',
      query_id: queryRow?.id ?? 'unknown',
      input_tokens: totalInputTokens,
      output_tokens: totalOutputTokens,
      cost_usd: totalCost,
    });
  } catch (err) {
    console.error('Orchestrator error:', err);
    const message = err instanceof Error ? err.message : 'Unknown error';
    await write({ type: 'error', message });
  } finally {
    await writer.close();
  }
}
