'use client';

import * as React from 'react';
import { AtSign } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { initials } from '../../_mock/data';
import { MENTION_USERS } from '../../_mock/patient';

/* Textarea with @mention suggestions (people on this practice's Monday account). */
export function MentionComposer({
  value,
  onChange,
  onSubmit,
  placeholder = 'Write an update. Type @ to mention someone.',
  autoFocus,
  rows = 3,
  extraPeople = [],
  people: peopleOverride,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  rows?: number;
  extraPeople?: { id: string; name: string; role: string }[];
  /** Live mode: the real people who can be mentioned (replaces the sample list). */
  people?: { id: string; name: string; role: string }[];
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(0);
  const people = React.useMemo(() => {
    const known = peopleOverride ?? MENTION_USERS;
    const all = [...known, ...extraPeople.filter(e => !known.some(m => m.name === e.name))];
    return query === null ? [] : all.filter(p => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6);
  }, [query, extraPeople, peopleOverride]);

  const detect = (text: string, caret: number) => {
    const m = /(^|\s)@([\w.]*)$/.exec(text.slice(0, caret));
    setQuery(m ? m[2] : null);
    setActive(0);
  };

  const insert = (name: string) => {
    const el = ref.current;
    const caret = el?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@([\w.]*)$/, `@${name} `);
    const next = before + value.slice(caret);
    onChange(next);
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  };

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        value={value}
        rows={rows}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={e => {
          onChange(e.target.value);
          detect(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={e => {
          if (people.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % people.length); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a - 1 + people.length) % people.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(people[active].name); return; }
            if (e.key === 'Escape') { setQuery(null); return; }
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onSubmit) { e.preventDefault(); onSubmit(); }
        }}
        aria-label="Update text"
      />
      {people.length > 0 && (
        <ul role="listbox" className="absolute left-2 top-full z-30 mt-1 w-64 overflow-hidden rounded-lg border bg-popover p-1 shadow-raised">
          {people.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={e => { e.preventDefault(); insert(p.name); }}
                className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm', i === active ? 'bg-accent' : 'hover:bg-accent')}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700">{initials(p.name)}</span>
                <span className="flex-1 truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground">{p.role}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><AtSign className="h-3 w-3" /> to mention · Ctrl+Enter to post</p>
    </div>
  );
}

/* Renders an update body with @mentions highlighted. */
export function MentionText({ text, me, preWrap = true }: { text: string; me?: string; preWrap?: boolean }) {
  const names = [...MENTION_USERS.map(m => m.name), ...(me ? [me] : [])].sort((a, b) => b.length - a.length);
  const re = new RegExp(`@(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <span key={m.index} className={cn('rounded px-1 font-medium', m[1] === me ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-700')}>@{m[1]}</span>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <p className={cn('text-sm leading-relaxed text-slate-700', preWrap && 'whitespace-pre-wrap')}>{parts}</p>;
}
