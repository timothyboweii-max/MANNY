'use client';

import type { SourceCitation } from '@/lib/types';

interface AnswerStreamProps {
  stage: string | null;
  answer: string;
  sources: SourceCitation[];
  followups: string[];
  error: string | null;
  onFollowup: (q: string) => void;
}

const STAGE_LABELS: Record<string, string> = {
  parsing: 'Understanding your question…',
  retrieving: 'Searching the corpus…',
  synthesizing: 'Composing the answer…',
};

export default function AnswerStream({
  stage,
  answer,
  sources,
  followups,
  error,
  onFollowup,
}: AnswerStreamProps) {
  return (
    <div className="space-y-5 md:space-y-6">
      {stage && answer.length === 0 && !error && (
        <div className="flex items-center gap-2.5 px-1" style={{ fontSize: '14px', color: '#6e6e73' }}>
          <div
            className="flex-shrink-0 rounded-full animate-pulse"
            style={{ width: '8px', height: '8px', background: '#0071e3', minHeight: 0 }}
          />
          <span>{STAGE_LABELS[stage] ?? stage}</span>
        </div>
      )}

      {error && (
        <div
          style={{
            border: '1px solid rgba(201,37,45,0.25)',
            background: 'rgba(201,37,45,0.05)',
            borderRadius: '12px',
            padding: '14px 16px',
            fontSize: '14px',
            color: '#c9252d',
          }}
        >
          {error}
        </div>
      )}

      {answer && (
        <div className="answer-prose whitespace-pre-wrap px-1">
          {renderAnswerWithCitations(answer)}
        </div>
      )}

      {sources.length > 0 && (
        <div className="px-1" style={{ fontSize: '13px', color: '#6e6e73' }}>
          <span
            style={{
              display: 'inline-block',
              background: 'rgba(0,113,227,0.08)',
              border: '1px solid rgba(0,113,227,0.2)',
              borderRadius: '9999px',
              padding: '2px 10px',
              color: '#0071e3',
              fontSize: '12px',
            }}
          >
            {sources.length} source{sources.length === 1 ? '' : 's'} cited
          </span>
        </div>
      )}

      {followups.length > 0 && (
        <div
          className="space-y-1 pt-4"
          style={{ borderTop: '1px solid #e8e8ed' }}
        >
          <div
            style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#6e6e73', marginBottom: '8px', paddingLeft: '4px' }}
          >
            Follow up
          </div>
          {followups.map((q) => (
            <button
              key={q}
              onClick={() => onFollowup(q)}
              style={{ fontSize: '14px', color: '#1d1d1f' }}
              className="block w-full text-left px-3 py-2.5 rounded-lg bg-bg2 hover:bg-bg3 active:bg-bg3 transition-colors touch-manipulation"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function renderAnswerWithCitations(answer: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /\((BIN\s+\d{7}(?:[^)]*)?)\)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(answer)) !== null) {
    if (match.index > lastIndex) {
      parts.push(answer.slice(lastIndex, match.index));
    }
    parts.push(
      <span key={key++} className="citation-pill" title={match[1]}>
        {match[1]}
      </span>,
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < answer.length) {
    parts.push(answer.slice(lastIndex));
  }
  return parts;
}
