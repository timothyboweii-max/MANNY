// app/api/stripe/portal/route.ts
// POST /api/stripe/portal — creates a Stripe billing portal session for existing subscribers.

import { NextRequest } from 'next/server';
import { getServerSupabase } from '@/lib/supabase.server';
import { getServiceSupabase } from '@/lib/supabase';
import { stripe } from '@/lib/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_request: NextRequest) {
  // Require authentication
  const supabase = getServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const service = getServiceSupabase();

  const { data: userRow } = await service
    .from('app_users')
    .select('stripe_customer_id')
    .eq('id', user.id)
    .single();

  const customerId = userRow?.stripe_customer_id;

  if (!customerId) {
    return new Response(JSON.stringify({ error: 'No Stripe customer found for this user' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  const portalSession = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${appUrl}/account`,
  });

  return new Response(JSON.stringify({ url: portalSession.url }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
