import * as React from 'react';

// Renders an update body, turning @[Name](id) mention markup into styled pills.
// Plain text (and newlines) render normally.
const MENTION_RE = /@\[([^\]]+)\]\((\d+)\)/g;

export function UpdateBody({ text, className }: { text?: string | null; className?: string }) {
  if (!text) return null;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <span
        key={`mention-${key++}`}
        className="inline-block rounded px-1.5 font-medium text-[#1f6e66] bg-[#e0f2f1]"
      >
        @{m[1]}
      </span>
    );
    last = MENTION_RE.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));

  return (
    <span className={className} style={{ whiteSpace: 'pre-wrap' }}>
      {parts}
    </span>
  );
}
