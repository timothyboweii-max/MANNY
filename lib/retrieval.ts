// lib/retrieval.ts
// Executes the right Postgres template function based on the intent plan.

import { getServiceSupabase } from './supabase';
import type { IntentPlan, RetrievalResult, RetrievedDocument } from './types';

/**
 * Look up a BIN from an address string, or pass through if already a BIN.
 * BINs are 7-digit numbers; anything else is treated as an address.
 */
async function resolveBin(input: string): Promise<string | null> {
  if (/^\d{7}$/.test(input.trim())) return input.trim();

  const supabase = getServiceSupabase();
  const { data, error } = await supabase.rpc('nycb_resolve_address', { p_address: input });
  if (error) {
    console.error('Address resolution failed:', error);
    return null;
  }
  return (data as string) || null;
}

/**
 * Execute the appropriate retrieval template based on the intent plan.
 * Returns documents formatted for the synthesizer.
 */
export async function retrieve(plan: IntentPlan): Promise<RetrievalResult> {
  const startTime = Date.now();
  const supabase = getServiceSupabase();
  const params = plan.parameters as Record<string, unknown>;

  let documents: RetrievedDocument[] = [];

  switch (plan.template) {
    case 'building_lookup': {
      const binInput = String(params.bin ?? '');
      const bin = await resolveBin(binInput);
      if (!bin) break;

      const { data, error } = await supabase.rpc('nycb_building_lookup', { p_bin: bin });
      if (error) {
        console.error('building_lookup failed:', error);
        break;
      }
      if (data) {
        documents = [{ bin, ...(data as object) } as RetrievedDocument];
      }
      break;
    }

    case 'party_search': {
      const { data, error } = await supabase.rpc('nycb_party_search', {
        p_search_phrase: String(params.search_phrase ?? ''),
        p_field_label: String(params.field_label ?? ''),
        p_ntas: (params.ntas as string[]) ?? [],
        p_max_results: plan.max_results ?? 8,
      });
      if (error) {
        console.error('party_search failed:', error);
        break;
      }
      documents = (data as RetrievedDocument[]) ?? [];
      break;
    }

    case 'pattern_detection': {
      const { data, error } = await supabase.rpc('nycb_pattern_detection', {
        p_search_phrase: String(params.search_phrase ?? ''),
        p_max_results: plan.max_results ?? 10,
      });
      if (error) {
        console.error('pattern_detection failed:', error);
        break;
      }
      documents = (data as RetrievedDocument[]) ?? [];
      break;
    }

    case 'comparison': {
      const rawBins = (params.bins as string[]) ?? [];
      const resolvedBins: string[] = [];
      for (const b of rawBins) {
        const resolved = await resolveBin(b);
        if (resolved) resolvedBins.push(resolved);
      }
      if (resolvedBins.length === 0) break;

      const { data, error } = await supabase.rpc('nycb_comparison', { p_bins: resolvedBins });
      if (error) {
        console.error('comparison failed:', error);
        break;
      }
      documents = (data as RetrievedDocument[]) ?? [];
      break;
    }

    case 'specific_question': {
      const binInput = String(params.bin ?? '');
      const bin = await resolveBin(binInput);
      const jobNo = String(params.job_no ?? '');
      if (!bin || !jobNo) break;

      const { data, error } = await supabase.rpc('nycb_specific_question', {
        p_bin: bin,
        p_job_no: jobNo,
      });
      if (error) {
        console.error('specific_question failed:', error);
        break;
      }
      if (data) {
        documents = [{ bin, job_no: jobNo, ...(data as object) } as RetrievedDocument];
      }
      break;
    }

    case 'directory_search': {
      const { data, error } = await supabase.rpc('nycb_directory_search', {
        p_search_phrase: String(params.search_phrase ?? ''),
        p_field_label: String(params.field_label ?? ''),
        p_ntas: (params.ntas as string[]) ?? [],
        p_max_results: plan.max_results ?? 15,
      });
      if (error) {
        console.error('directory_search failed:', error);
        break;
      }
      documents = (data as RetrievedDocument[]) ?? [];
      break;
    }
  }

  return {
    documents,
    retrieval_ms: Date.now() - startTime,
  };
}
