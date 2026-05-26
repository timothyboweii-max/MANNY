// lib/stripe.ts
// Server-only Stripe client. Never import from client components.

import Stripe from 'stripe';

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-04-22.dahlia',
});

export const FREE_QUERY_LIMIT = 5;
