'use client';

import { useState } from 'react';
import { getBrowserSupabase } from '@/lib/supabase';

interface AuthButtonProps {
  email: string | null;
}

export default function AuthButton({ email }: AuthButtonProps) {
  const [showModal, setShowModal] = useState(false);

  const signOut = async () => {
    const supabase = getBrowserSupabase();
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  if (email) {
    return (
      <div className="flex items-center gap-3" style={{ fontSize: '14px' }}>
        <span style={{ color: '#6e6e73' }} className="truncate max-w-[140px] md:max-w-none">{email}</span>
        <button
          onClick={signOut}
          style={{ color: '#6e6e73', fontSize: '14px', background: 'none', border: 'none', cursor: 'pointer', minHeight: 0 }}
          className="hover:text-ink active:text-ink whitespace-nowrap"
        >
          Sign out
        </button>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        style={{ color: '#6e6e73', fontSize: '14px', background: 'none', border: 'none', cursor: 'pointer', minHeight: 0, textDecoration: 'none' }}
        className="hover:text-ink active:text-ink"
      >
        Sign in
      </button>
      {showModal && <SignInModal onClose={() => setShowModal(false)} />}
    </>
  );
}

function SignInModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setSending(true);
    setError(null);

    const supabase = getBrowserSupabase();
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    });

    setSending(false);
    if (signInError) {
      setError(signInError.message);
    } else {
      setSent(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-sm md:mx-4"
        style={{
          background: '#fff',
          borderRadius: '20px 20px 0 0',
          boxShadow: '0 4px 24px rgba(0,0,0,0.12)',
          padding: '24px 24px',
          paddingBottom: 'max(2rem, calc(env(safe-area-inset-bottom, 0) + 1.5rem))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'none' }} className="md:block" />
        <div
          className="md:rounded-2xl"
          style={{ borderRadius: '0' }}
        >
          <div className="flex items-center justify-between mb-5">
            <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#1d1d1f', letterSpacing: '-0.01em' }}>Sign in</h2>
            <button
              onClick={onClose}
              style={{ color: '#6e6e73', fontSize: '22px', lineHeight: 1, width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', minHeight: 0, borderRadius: '50%' }}
              className="hover:text-ink active:text-ink hover:bg-bg2"
              aria-label="Close"
            >
              ×
            </button>
          </div>

          {sent ? (
            <div style={{ fontSize: '15px', color: '#1d1d1f', lineHeight: 1.65, paddingTop: '8px', paddingBottom: '8px' }}>
              Check your email for the sign-in link. You can close this window.
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={{
                  width: '100%',
                  border: '1px solid #d2d2d7',
                  borderRadius: '12px',
                  background: '#fff',
                  padding: '14px 16px',
                  fontSize: '16px',
                  color: '#1d1d1f',
                  outline: 'none',
                  boxSizing: 'border-box',
                  display: 'block',
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = '#0071e3';
                  e.currentTarget.style.boxShadow = '0 0 0 4px rgba(0,113,227,0.12)';
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = '#d2d2d7';
                  e.currentTarget.style.boxShadow = '';
                }}
                autoFocus
                required
              />
              {error && <div style={{ fontSize: '14px', color: '#c9252d' }}>{error}</div>}
              <button
                type="submit"
                disabled={sending}
                style={{
                  width: '100%',
                  background: '#0071e3',
                  color: '#fff',
                  borderRadius: '980px',
                  padding: '12px 20px',
                  fontSize: '16px',
                  fontWeight: 500,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'block',
                  minHeight: 0,
                }}
                onMouseEnter={(e) => { if (!sending) e.currentTarget.style.background = '#0077ed'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#0071e3'; }}
                className="disabled:opacity-50 touch-manipulation"
              >
                {sending ? 'Sending…' : 'Send magic link'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
