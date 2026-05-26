// app/auth/callback/route.ts
// Handles the Supabase magic-link callback and ensures app_users row exists.

import { NextRequest, NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase.server';
import { getServiceSupabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (code) {
    const supabase = getServerSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      // Ensure an app_users row exists for this user
      const service = getServiceSupabase();
      await service.from('app_users').upsert(
        {
          id: data.user.id,
          email: data.user.email!,
        },
        { onConflict: 'id' },
      );
    }
  }

  return NextResponse.redirect(`${origin}/`);
}
