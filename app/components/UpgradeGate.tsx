'use client';
// app/components/UpgradeGate.tsx
// Full-screen paywall shown when a free-tier user exhausts their 5 monthly queries.

import { useState } from 'react';

interface UpgradeGateProps {
  onClose: () => void;
}

export default function UpgradeGate({ onClose }: UpgradeGateProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startCheckout = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/stripe/checkout', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Unable to start checkout');
      window.location.href = json.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-md md:mx-4 overflow-hidden"
        style={{
          background: '#fff',
          borderRadius: '20px 20px 0 0',
          boxShadow: '0 4px 24px rgba(0,0,0,0.12)',
          paddingBottom: 'max(0px, env(safe-area-inset-bottom, 0))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div
          className="px-6 pt-6 pb-5"
          style={{ borderBottom: '1px solid #e8e8ed' }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 style={{ fontSize: '24px', fontWeight: 700, color: '#1d1d1f', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                Upgrade to Pro
              </h2>
              <p style={{ fontSize: '14px', color: '#6e6e73', marginTop: '4px' }}>
                You&apos;ve used all 5 free questions this month.
              </p>
            </div>
            <button
              onClick={onClose}
              style={{ color: '#6e6e73', fontSize: '22px', lineHeight: 1, width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', minHeight: 0, flexShrink: 0, marginTop: '-4px', borderRadius: '50%' }}
              className="hover:text-ink hover:bg-bg2"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>

        {/* Plan comparison */}
        <div className="px-6 py-5 space-y-3">
          <PlanRow
            label="Free"
            price="$0"
            features={['5 questions / month', 'All NYC buildings covered', 'Source citations']}
            current
          />
          <PlanRow
            label="Pro"
            price="$79"
            period="/month"
            features={[
              'Unlimited questions',
              'All NYC buildings covered',
              'Source citations',
              'Query history',
              'Priority support',
            ]}
            highlight
          />
        </div>

        {/* CTA */}
        <div className="px-6 pb-6 space-y-3">
          {error && (
            <div
              style={{
                fontSize: '14px',
                color: '#c9252d',
                border: '1px solid rgba(201,37,45,0.2)',
                background: 'rgba(201,37,45,0.05)',
                borderRadius: '12px',
                padding: '10px 14px',
              }}
            >
              {error}
            </div>
          )}
          <button
            onClick={startCheckout}
            disabled={loading}
            style={{
              width: '100%',
              background: '#0071e3',
              color: '#fff',
              borderRadius: '980px',
              padding: '14px 20px',
              fontSize: '16px',
              fontWeight: 500,
              border: 'none',
              cursor: 'pointer',
              display: 'block',
              minHeight: 0,
            }}
            onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = '#0077ed'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#0071e3'; }}
            className="disabled:opacity-50 transition-colors touch-manipulation"
          >
            {loading ? 'Redirecting to checkout…' : 'Upgrade for $79 / month'}
          </button>
          <button
            onClick={onClose}
            style={{ width: '100%', fontSize: '14px', color: '#6e6e73', background: 'none', border: 'none', cursor: 'pointer', padding: '8px 0', minHeight: 0, display: 'block' }}
            className="hover:text-ink active:text-ink touch-manipulation"
          >
            Continue with free plan
          </button>
        </div>
      </div>
    </div>
  );
}

function PlanRow({
  label,
  price,
  period,
  features,
  current,
  highlight,
}: {
  label: string;
  price: string;
  period?: string;
  features: string[];
  current?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      style={{
        borderRadius: '12px',
        border: highlight ? '1px solid #0071e3' : '1px solid #d2d2d7',
        background: highlight ? 'rgba(0,113,227,0.04)' : '#fff',
        padding: '16px',
      }}
    >
      <div className="flex items-baseline justify-between mb-3">
        <div className="flex items-center gap-2">
          <span style={{ fontWeight: 500, color: '#1d1d1f', fontSize: '15px' }}>{label}</span>
          {current && (
            <span
              style={{
                fontSize: '10px',
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#6e6e73',
                border: '1px solid #d2d2d7',
                borderRadius: '4px',
                padding: '2px 6px',
              }}
            >
              Current
            </span>
          )}
        </div>
        <div className="text-right">
          <span style={{ fontSize: '20px', fontWeight: 600, color: '#1d1d1f' }}>{price}</span>
          {period && <span style={{ fontSize: '12px', color: '#6e6e73' }}>{period}</span>}
        </div>
      </div>
      <ul className="space-y-1.5">
        {features.map((f) => (
          <li key={f} className="flex items-center gap-2" style={{ fontSize: '14px', color: '#1d1d1f' }}>
            <span style={{ color: '#0071e3', flexShrink: 0, fontWeight: 600 }}>✓</span>
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
