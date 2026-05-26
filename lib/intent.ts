// lib/intent.ts
// Parses a natural-language question into a structured retrieval plan.

import fs from 'fs/promises';
import path from 'path';
import { anthropic, INTENT_MODEL, computeCost } from './anthropic';
import type { IntentPlan, TemplateName } from './types';

let cachedPrompt: string | null = null;

async function loadIntentPrompt(): Promise<string> {
  if (cachedPrompt) return cachedPrompt;
  const promptPath = path.join(process.cwd(), 'prompts', 'intent_parser.md');
  cachedPrompt = await fs.readFile(promptPath, 'utf-8');
  return cachedPrompt;
}

export interface ParseIntentResult {
  plan: IntentPlan;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  raw_response: string;
}

const VALID_TEMPLATES: TemplateName[] = [
  'building_lookup',
  'party_search',
  'pattern_detection',
  'comparison',
  'specific_question',
  'directory_search',
];

function isValidIntentPlan(value: unknown): value is IntentPlan {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.template === 'string' &&
    VALID_TEMPLATES.includes(v.template as TemplateName) &&
    typeof v.parameters === 'object' &&
    v.parameters !== null
  );
}

/**
 * Parse a user question into a structured retrieval plan.
 * Falls back to building_lookup with the raw question as bin if parsing fails.
 */
export async function parseIntent(question: string): Promise<ParseIntentResult> {
  const systemPrompt = await loadIntentPrompt();

  const response = await anthropic.messages.create({
    model: INTENT_MODEL,
    max_tokens: 500,
    system: systemPrompt,
    messages: [{ role: 'user', content: question }],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  const rawText = textBlock && 'text' in textBlock ? textBlock.text.trim() : '';

  // Strip possible markdown fences
  const cleaned = rawText.replace(/^```json\s*|\s*```$/g, '').trim();

  let plan: IntentPlan;
  try {
    const parsed = JSON.parse(cleaned);
    if (!isValidIntentPlan(parsed)) {
      throw new Error('Parsed JSON does not match IntentPlan schema');
    }
    plan = parsed;
    // Apply default for violation_scope if missing
    if (!('violation_scope' in plan)) plan.violation_scope = null;
    if (!('max_results' in plan) || typeof plan.max_results !== 'number') {
      plan.max_results = 8;
    }
  } catch (err) {
    console.error('Intent parsing failed, falling back:', err, 'raw:', rawText);
    plan = {
      template: 'building_lookup',
      parameters: { bin: question },
      user_intent: question,
      violation_scope: null,
      max_results: 5,
    };
  }

  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;

  return {
    plan,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: computeCost(INTENT_MODEL, inputTokens, outputTokens),
    raw_response: rawText,
  };
}
