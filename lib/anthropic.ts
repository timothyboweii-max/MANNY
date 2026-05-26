// lib/anthropic.ts
// Anthropic SDK client and pricing constants.

import Anthropic from '@anthropic-ai/sdk';

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export const INTENT_MODEL = process.env.ANTHROPIC_INTENT_MODEL || 'claude-haiku-4-5-20251001';
export const SYNTHESIS_MODEL = process.env.ANTHROPIC_SYNTHESIS_MODEL || 'claude-sonnet-4-6';

/**
 * Per-million-token pricing in USD.
 * Update these as Anthropic publishes new pricing.
 * As of 2026-05, indicative numbers; engineer should verify against current docs.
 */
export const PRICING_USD_PER_MTOK = {
  [INTENT_MODEL]: { input: 1.0, output: 5.0 },
  [SYNTHESIS_MODEL]: { input: 3.0, output: 15.0 },
} as const;

export function computeCost(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICING_USD_PER_MTOK[model as keyof typeof PRICING_USD_PER_MTOK];
  if (!price) return 0;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
