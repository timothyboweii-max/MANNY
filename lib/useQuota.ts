'use client';
// lib/useQuota.ts
// Client hook that returns the current user's plan and monthly query count.

import { useState, useEffect } from 'react';
import { getBrowserSupabase } from './supabase';
import { FREE_QUERY_LIMIT } from './stripe';

interface QuotaState {
  queriesUsed: number | null;
  plan: 'free' | 'pro' | null;
  loading: boolean;
  isAtLimit: boolean;
}

export function useQuota(): QuotaState {
  const [queriesUsed, setQueriesUsed] = useState<number | null>(null);
  const [plan, setPlan] = useState<'free' | 'pro' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getBrowserSupabase();

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        setLoading(false);
        return;
      }

      // Fetch plan from app_users
      supabase
        .from('app_users')
        .select('plan')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          setPlan((data?.plan as 'free' | 'pro') ?? 'free');
        });

      // Fetch monthly query count via the SQL function
      supabase
        .rpc('app_query_count_this_month', { p_user_id: user.id })
        .then(({ data }) => {
          setQueriesUsed((data as number) ?? 0);
          setLoading(false);
        });
    });
  }, []);

  return {
    queriesUsed,
    plan,
    loading,
    isAtLimit: plan === 'free' && (queriesUsed ?? 0) >= FREE_QUERY_LIMIT,
  };
}
