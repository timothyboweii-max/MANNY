// lib/supabase.ts
// Client-safe Supabase helpers. Safe to import from client components.
// For server-only clients (cookies-based), use lib/supabase.server.ts.

import { createBrowserClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * Browser-side client (used in client components).
 * Respects Row-Level Security.
 */
export function getBrowserSupabase() {
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

/**
 * Service-role client. Bypasses RLS.
 * Use ONLY for trusted server operations like writing app_queries logs.
 * Never expose to the client.
 */
export function getServiceSupabase() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
