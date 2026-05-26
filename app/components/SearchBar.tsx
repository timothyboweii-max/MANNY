'use client';

import { useState, useRef } from 'react';
import AnswerStream from './AnswerStream';
import UpgradeGate from './UpgradeGate';
import type { SSEEvent, SourceCitation } from '@/lib/types';

const EXAMPLES = [
  "What's happening at 660 Fifth Avenue?",
  "Find me a landscape architect on the Upper East Side.",
  "Show me the open violations at 109 West 24th Street.",
  "What's being built at 25 Water Street?",
];

interface SearchBarProps {
  authed: boolean;
}

export default function SearchBar({ authed }: SearchBarProps) {
  const [question, setQuestion] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState<SourceCitation[]>([]);
  const [followups, setFollowups] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = async (q: string) => {
    if (!authed) {
      setError('Please sign in to ask questions.');
      return;
    }
    const text = q.trim();
    if (!text) return;

    // Blur input on mobile to dismiss keyboard
    inputRef.current?.blur();

    setStreaming(true);
    setStage('parsing');
    setAnswer('');
    setSources([]);
    setFollowups([]);
    setError(null);
    setQuestion(text);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        if (res.status === 402) {
          setShowUpgrade(true);
          setStreaming(false);
          setStage(null);
          return;
        }
        throw new Error(body.error || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const raw of events) {
          if (!raw.trim()) continue;
          const lines = raw.split('\n');
          let eventType = '';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr = line.slice(5).trim();
          }
          if (!eventType || !dataStr) continue;
          try {
            const data = JSON.parse(dataStr);
            handleEvent({ type: eventType, ...data } as SSEEvent);
          } catch (e) {
            console.error('Failed to parse SSE data', e);
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setStreaming(false);
      setStage(null);
    }
  };

  const handleEvent = (event: SSEEvent) => {
    switch (event.type) {
      case 'status':
        setStage(event.stage);
        break;
      case 'token':
        setAnswer((prev) => prev + event.text);
        break;
      case 'source':
        setSources((prev) => [...prev, event.source]);
        break;
      case 'followup':
        setFollowups(event.suggestions);
        break;
      case 'error':
        setError(event.message);
        break;
      case 'done':
        break;
    }
  };

  const reset = () => {
    setQuestion('');
    setAnswer('');
    setSources([]);
    setFollowups([]);
    setError(null);
    setStreaming(false);
    // Refocus input on reset (desktop only — mobile keyboard would pop up unwanted)
    if (window.matchMedia('(min-width: 768px)').matches) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const hasAnswer = answer.length > 0 || streaming;

  return (
    <div className="space-y-6 md:space-y-8">
      {showUpgrade && <UpgradeGate onClose={() => setShowUpgrade(false)} />}
      {!hasAnswer && (
        <div>
          <SearchInput
            ref={inputRef}
            value={question}
            onChange={setQuestion}
            onSubmit={() => submit(question)}
            disabled={streaming}
          />
          <div className="mt-6 space-y-1">
            <div
              style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#6e6e73', marginBottom: '8px', paddingLeft: '4px' }}
            >
              Try an example
            </div>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                style={{ fontSize: '14px', color: '#6e6e73' }}
                className="block w-full text-left hover:text-ink px-3 py-2.5 rounded-lg hover:bg-bg2 active:bg-bg3 transition-colors touch-manipulation"
                onClick={() => submit(ex)}
                disabled={streaming}
              >
                {ex}
              </button>
            ))}
          </div>
          {!authed && (
            <div style={{ marginTop: '24px', fontSize: '14px', color: '#6e6e73', paddingLeft: '4px' }}>
              Sign in to ask questions about NYC buildings.
            </div>
          )}
        </div>
      )}

      {hasAnswer && (
        <>
          <div style={{ fontSize: '14px', color: '#6e6e73', fontStyle: 'italic', paddingLeft: '4px' }}>{question}</div>
          <AnswerStream
            stage={stage}
            answer={answer}
            sources={sources}
            followups={followups}
            error={error}
            onFollowup={submit}
          />
          <button
            onClick={reset}
            style={{ fontSize: '14px', color: '#6e6e73' }}
            className="hover:text-ink active:text-ink underline underline-offset-4 px-1 py-2"
          >
            ← New question
          </button>
        </>
      )}
    </div>
  );
}

// Forward-ref so parent can blur/focus the input
import { forwardRef } from 'react';

const SearchInput = forwardRef<
  HTMLInputElement,
  {
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
    disabled: boolean;
  }
>(({ value, onChange, onSubmit, disabled }, ref) => {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="relative"
    >
      <input
        ref={ref}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Ask about any NYC building…"
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="search"
        style={{
          fontSize: '17px',
          paddingTop: '16px',
          paddingBottom: '16px',
          paddingLeft: '20px',
          paddingRight: '80px',
        }}
        className="w-full bg-white border border-rule rounded-xl focus:outline-none focus:border-accent placeholder:text-faint disabled:opacity-50 transition-shadow"
        onFocus={(e) => {
          e.currentTarget.style.boxShadow = '0 0 0 4px rgba(0,113,227,0.12)';
          e.currentTarget.style.borderColor = '#0071e3';
        }}
        onBlur={(e) => {
          e.currentTarget.style.boxShadow = '';
          e.currentTarget.style.borderColor = '';
        }}
      />
      <button
        type="submit"
        disabled={disabled}
        style={{
          position: 'absolute',
          right: '10px',
          top: '50%',
          transform: 'translateY(-50%)',
          background: '#0071e3',
          color: '#fff',
          borderRadius: '980px',
          padding: '6px 16px',
          fontSize: '14px',
          fontWeight: 500,
          border: 'none',
          cursor: 'pointer',
          minHeight: '0',
          lineHeight: '1.4',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#0077ed'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#0071e3'; }}
      >
        Ask
      </button>
    </form>
  );
});

SearchInput.displayName = 'SearchInput';
