// lib/types.ts — Shared types across the application

export type TemplateName =
  | 'building_lookup'
  | 'party_search'
  | 'pattern_detection'
  | 'comparison'
  | 'specific_question'
  | 'directory_search';

export type ViolationScope = 'unified' | 'ecb_only' | 'hpd_only' | null;

export interface IntentPlan {
  template: TemplateName;
  parameters: Record<string, unknown>;
  user_intent?: string;
  violation_scope?: ViolationScope;
  max_results?: number;
}

export interface RetrievedDocument {
  bin: string;
  job_no?: string;
  filing_number?: string;
  address?: string;
  rank?: number;
  context?: string;
  // For building_lookup, the full structured result with AMALGAMATED projects
  building_info?: Record<string, unknown>;
  recent_projects?: Array<{
    job_no: string;
    initiated: string;
    latest_activity: string;
    project_cost: number;
    filing_count: number;
    filing_suffixes: string[];
    statuses: string[];
    applicant_on_i1: string | null;
    applicant_title: string | null;
    work_scope: string | null;
  }>;
  open_violations?: Array<Record<string, unknown>>;
  document_inventory?: Record<string, unknown>;
  // For specific_question, the amalgamated job series + parallel jobs
  document?: Record<string, unknown>;
  job_series?: Array<Record<string, unknown>>;
  parallel_jobs?: Array<{
    parallel_job_no: string;
    initiated: string;
    cost: number;
    title: string | null;
    applicant: string | null;
  }>;
}

export interface RetrievalResult {
  documents: RetrievedDocument[];
  retrieval_ms: number;
}

export interface SourceCitation {
  bin: string;
  job_no?: string;
  filing_number?: string;
  snippet?: string;
}

// Server-Sent Event payloads
export type SSEEvent =
  | { type: 'status'; stage: 'parsing' | 'retrieving' | 'synthesizing'; documents_found?: number }
  | { type: 'token'; text: string }
  | { type: 'source'; source: SourceCitation }
  | { type: 'followup'; suggestions: string[] }
  | { type: 'done'; query_id: string; input_tokens: number; output_tokens: number; cost_usd: number }
  | { type: 'error'; message: string };

export interface AppUser {
  id: string;
  email: string;
  created_at: string;
  organization: string | null;
  plan: 'free' | 'pro' | 'enterprise';
}

export interface AppQuery {
  id: string;
  user_id: string | null;
  session_id: string | null;
  question: string;
  intent_plan: IntentPlan | null;
  documents_retrieved: number | null;
  retrieval_ms: number | null;
  synthesis_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  answer: string | null;
  sources: SourceCitation[] | null;
  feedback: 'helpful' | 'not_helpful' | null;
  error: string | null;
  created_at: string;
}
