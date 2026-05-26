-- Migration 001: Application tables
-- Apply via Supabase SQL editor or `supabase db push`
--
-- Creates the tables NYCBuildings.ai's application layer owns.
-- These are SEPARATE from the corpus tables (buildings, unified_plans, violations, etc).
-- Naming convention: app_* prefix marks these as application-owned, not corpus data.

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  organization text,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise'))
);

CREATE INDEX IF NOT EXISTS idx_app_users_email ON app_users(email);

CREATE TABLE IF NOT EXISTS app_queries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  session_id uuid,
  question text NOT NULL,
  intent_plan jsonb,
  documents_retrieved int,
  retrieval_ms int,
  synthesis_ms int,
  input_tokens int,
  output_tokens int,
  cost_usd numeric(10, 6),
  answer text,
  sources jsonb,
  feedback text CHECK (feedback IN ('helpful', 'not_helpful') OR feedback IS NULL),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_queries_user_created ON app_queries(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_queries_created ON app_queries(created_at DESC);

-- Row-Level Security: users can only see their own queries
ALTER TABLE app_queries ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_queries_select_own ON app_queries
  FOR SELECT USING (auth.uid()::text = user_id::text);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_users_select_own ON app_users
  FOR SELECT USING (auth.uid()::text = id::text);

CREATE POLICY app_users_update_own ON app_users
  FOR UPDATE USING (auth.uid()::text = id::text);
