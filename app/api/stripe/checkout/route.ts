// app/api/stripe/checkout/route.ts
// POST /api/stripe/checkout — creates a Stripe Checkout session for the Pro plan.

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

  // Fetch existing stripe_customer_id if present
  const { data: userRow } = await service
    .from('app_users')
    .select('stripe_customer_id')
    .eq('id', user.id)
    .single();

  let customerId: string | undefined = userRow?.stripe_customer_id ?? undefined;

  // Create Stripe customer if not already on record
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      metadata: { supabase_user_id: user.id },
    });
    customerId = customer.id;

    await service
      .from('app_users')
      .update({ stripe_customer_id: customerId })
      .eq('id', user.id);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: [
      {
        price: process.env.STRIPE_PRO_PRICE_ID!,
        quantity: 1,
      },
    ],
    success_url: `${appUrl}/account?upgraded=true`,
    cancel_url: `${appUrl}/`,
  });

  return new Response(JSON.stringify({ url: session.url }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
