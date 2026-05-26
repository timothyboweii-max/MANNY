// lib/synthesis.ts
// Calls Claude Sonnet 4.6 with the retrieved documents and streams the response.

import fs from 'fs/promises';
import path from 'path';
import { anthropic, SYNTHESIS_MODEL, computeCost } from './anthropic';
import type { IntentPlan, RetrievedDocument } from './types';

let cachedPrompt: string | null = null;

async function loadSynthesizerPrompt(): Promise<string> {
  if (cachedPrompt) return cachedPrompt;
  const promptPath = path.join(process.cwd(), 'prompts', 'synthesizer.md');
  cachedPrompt = await fs.readFile(promptPath, 'utf-8');
  return cachedPrompt;
}

/**
 * Format retrieved documents as the synthesizer expects.
 * Each document gets a header with BIN/job/filing and an excerpt.
 */
function formatDocumentsForSynthesizer(documents: RetrievedDocument[]): string {
  if (documents.length === 0) {
    return '<retrieved_documents>\n(no documents retrieved)\n</retrieved_documents>';
  }

  const parts = documents.map((doc, idx) => {
    const header = `Document ${idx + 1}: BIN ${doc.bin}${doc.job_no ? `, job_no ${doc.job_no}` : ''}${doc.filing_number ? `, filing_number ${doc.filing_number}` : ''}`;

    // For building_lookup, the structured payload includes amalgamated projects.
    // The synthesizer needs to see them as projects, not individual filings.
    if (doc.building_info || doc.recent_projects || doc.open_violations) {
      const structured = JSON.stringify({
        building_info: doc.building_info,
        recent_projects: doc.recent_projects, // AMALGAMATED at job level
        open_violations: doc.open_violations,
        document_inventory: doc.document_inventory,
      }, null, 2);
      return `${header}\n${structured}`;
    }

    // For specific_question, include job series + parallel jobs for Pattern B detection
    if (doc.document || doc.job_series || doc.parallel_jobs) {
      const structured = JSON.stringify({
        document: doc.document,
        job_series: doc.job_series,
        parallel_jobs: doc.parallel_jobs, // Pattern B: parallel trade filings
      }, null, 2);
      return `${header}\n${structured}`;
    }

    // For text-based retrievals, include the context window
    const context = doc.context ?? '';
    const address = doc.address ? `Address: ${doc.address}\n` : '';
    return `${header}\n${address}Content excerpt:\n${context}`;
  });

  return `<retrieved_documents>\n${parts.join('\n\n---\n\n')}\n</retrieved_documents>`;
}

export interface SynthesizeOptions {
  question: string;
  plan: IntentPlan;
  documents: RetrievedDocument[];
  onToken: (text: string) => void;
}

export interface SynthesizeResult {
  answer: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  synthesis_ms: number;
}

/**
 * Synthesize an answer from the retrieved documents.
 * Streams tokens via the onToken callback.
 */
export async function synthesize(opts: SynthesizeOptions): Promise<SynthesizeResult> {
  const startTime = Date.now();
  const systemPrompt = await loadSynthesizerPrompt();

  const userMessage = [
    `Original question: ${opts.question}`,
    '',
    `Intent plan: ${JSON.stringify(opts.plan, null, 2)}`,
    '',
    formatDocumentsForSynthesizer(opts.documents),
  ].join('\n');

  const stream = await anthropic.messages.stream({
    model: SYNTHESIS_MODEL,
    max_tokens: 2000,
    system: systemPrompt,
    messages: [{ role: 'user', content: userMessage }],
  });

  let fullAnswer = '';

  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      const text = event.delta.text;
      fullAnswer += text;
      opts.onToken(text);
    }
  }

  const finalMessage = await stream.finalMessage();
  const inputTokens = finalMessage.usage.input_tokens;
  const outputTokens = finalMessage.usage.output_tokens;

  return {
    answer: fullAnswer,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: computeCost(SYNTHESIS_MODEL, inputTokens, outputTokens),
    synthesis_ms: Date.now() - startTime,
  };
}

/**
 * Extract follow-up suggestions from a synthesized answer.
 * Looks for a "You could also ask:" section and parses bullet points.
 */
export function extractFollowups(answer: string): string[] {
  const match = answer.match(/You could also ask:?\s*\n([\s\S]*?)$/i);
  if (!match) return [];
  const section = match[1];
  const lines = section.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter((line) => line.length > 0 && line.endsWith('?'))
    .slice(0, 3);
}

/**
 * Extract source citations from a synthesized answer.
 * Matches patterns like (BIN 1014982, M01140485-I1).
 */
export function extractCitations(answer: string): Array<{ bin: string; job_filing?: string }> {
  const regex = /\(BIN\s+(\d{7})(?:,\s*([A-Z]\d{8}(?:-[A-Z]\d+)?))?\)/g;
  const citations: Array<{ bin: string; job_filing?: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(answer)) !== null) {
    citations.push({ bin: match[1], job_filing: match[2] });
  }
  return citations;
}
