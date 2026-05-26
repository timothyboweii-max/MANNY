// app/api/query/route.ts
// POST /api/query — authenticated endpoint that streams the answer via Server-Sent Events.

import { NextRequest } from 'next/server';
import { getServerSupabase } from '@/lib/supabase.server';
import { getServiceSupabase } from '@/lib/supabase';
import { orchestrate } from '@/lib/orchestrator';
import { FREE_QUERY_LIMIT } from '@/lib/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  // Require authentication
  const supabase = getServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Parse body
  let body: { question?: string; session_id?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const question = body.question?.trim();
  if (!question) {
    return new Response(JSON.stringify({ error: 'question is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (question.length > 1000) {
    return new Response(JSON.stringify({ error: 'question is too long (max 1000 chars)' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Check quota — free-tier users are limited to FREE_QUERY_LIMIT queries per calendar month
  const service = getServiceSupabase();
  const { data: userRow } = await service
    .from('app_users')
    .select('plan, stripe_customer_id')
    .eq('id', user.id)
    .single();

  if (!userRow || userRow.plan === 'free') {
    const { data: countData } = await service.rpc('app_query_count_this_month', { p_user_id: user.id });
    const queryCount = (countData as number) ?? 0;
    if (queryCount >= FREE_QUERY_LIMIT) {
      return new Response(JSON.stringify({ error: 'quota_exceeded', queries_used: queryCount }), {
        status: 402,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // Set up the SSE stream
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  // Kick off the orchestrator without awaiting — it writes to the stream
  orchestrate({
    question,
    userId: user.id,
    sessionId: body.session_id,
    writer,
  }).catch((err) => {
    console.error('Orchestrator threw:', err);
  });

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

export async function GET() {
  return new Response('Method not allowed', { status: 405 });
}
