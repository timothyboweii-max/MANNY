// app/page.tsx
import { getServerSupabase } from '@/lib/supabase.server';
import SearchBar from './components/SearchBar';
import AuthButton from './components/AuthButton';
import MapHero from './components/MapHero';

export default async function Home() {
  const supabase = getServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div style={{ fontFamily: "Inter, -apple-system, sans-serif", minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* NAV */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 100,
        display: 'flex', alignItems: 'center', gap: '16px',
        padding: '0 44px', height: '56px',
        background: 'rgba(255,255,255,0.85)',
        borderBottom: '1px solid rgba(0,0,0,0.08)',
        backdropFilter: 'saturate(180%) blur(20px)',
        WebkitBackdropFilter: 'saturate(180%) blur(20px)',
      }}>
        {/* Logo: building SVG icon + "NYC Buildings" + ".ai" in gray */}
        <a href="/" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none' }}>
          <svg width="22" height="25" viewBox="0 0 40 45" fill="none" style={{ color: '#1e3a6e' }}>
            <rect x="0" y="22" width="12" height="20" fill="currentColor"/>
            <rect x="13" y="13" width="11" height="29" stroke="currentColor" strokeWidth="2" fill="none"/>
            <line x1="17" y1="14" x2="17" y2="42" stroke="currentColor" strokeWidth="1.2"/>
            <line x1="20.5" y1="14" x2="20.5" y2="42" stroke="currentColor" strokeWidth="1.2"/>
            <path d="M25,6 L32,3 L39,6 L39,42 L25,42 Z" stroke="currentColor" strokeWidth="2" fill="none"/>
            <line x1="29" y1="7" x2="29" y2="42" stroke="currentColor" strokeWidth="1.2"/>
            <line x1="34" y1="7" x2="34" y2="42" stroke="currentColor" strokeWidth="1.2"/>
            <rect x="0" y="42" width="39" height="3" fill="currentColor"/>
            <circle cx="4" cy="40" r="2.8" fill="#0071e3"/>
            <path d="M4,40 Q18,26 32,10" stroke="#0071e3" strokeWidth="2.4" strokeLinecap="round" fill="none"/>
            <circle cx="32" cy="10" r="2.8" fill="#0071e3"/>
          </svg>
          <span style={{ fontSize: '15px', fontWeight: 700, color: '#1d1d1f', letterSpacing: '-0.01em' }}>
            NYC Buildings<span style={{ color: '#86868b', fontWeight: 400 }}>.ai</span>
          </span>
        </a>
        <div style={{ marginLeft: 'auto' }}>
          <AuthButton email={user?.email ?? null} />
        </div>
      </nav>

      {/* HERO: split layout */}
      <div
        className="hero-split"
        style={{ flex: 1, display: 'flex', minHeight: 'calc(100vh - 56px)', position: 'relative' }}
      >
        {/* LEFT PANEL */}
        <div
          className="hero-left-panel"
          style={{
            width: '44%', minWidth: '380px', flexShrink: 0,
            padding: '64px 56px 48px',
            background: '#fff',
            display: 'flex', flexDirection: 'column',
            position: 'relative', zIndex: 2,
            boxShadow: '4px 0 32px rgba(15,31,56,0.07)',
            overflowY: 'auto',
          }}
        >
          {/* Eyebrow */}
          <div style={{
            fontSize: '11px', fontWeight: 600, letterSpacing: '0.1em',
            textTransform: 'uppercase', color: '#0071e3', marginBottom: '18px',
          }}>
            NYC Building Intelligence
          </div>

          {/* Headline */}
          <h1 style={{
            fontSize: 'clamp(32px, 3.2vw, 46px)', fontWeight: 700, lineHeight: 1.1,
            color: '#1d1d1f', margin: '0 0 32px', letterSpacing: '-0.025em',
          }}>
            Ask anything about<br />
            <span style={{ color: '#0071e3' }}>any NYC building.</span>
          </h1>

          {/* Search bar + examples */}
          <SearchBar authed={!!user} />
        </div>

        {/* RIGHT PANEL: map */}
        <div
          className="hero-right-panel"
          style={{ flex: 1, position: 'relative', overflow: 'hidden' }}
        >
          <MapHero />
          {/* left-edge fade */}
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            background: 'linear-gradient(to right, rgba(255,255,255,0.15) 0%, transparent 35%)',
            zIndex: 1,
          }} />
        </div>
      </div>
    </div>
  );
}
