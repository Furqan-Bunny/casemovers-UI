'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Braces, X } from 'lucide-react';

export interface TemplateVariable {
  token: string;
  label: string;
  group?: string;
}

type Seg = { type: 'text'; value: string } | { type: 'var'; value: string };

// Parse a "{token} - {token}" template into a normalized text/var/text/... segment list,
// so it renders as chips (vars) with editable literal text in between — like the Chrome extension.
function parseTemplate(template: string): Seg[] {
  const segs: Seg[] = [];
  const re = /\{(\w+)\}/g;
  let cursor = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) {
    segs.push({ type: 'text', value: template.slice(cursor, m.index) });
    segs.push({ type: 'var', value: m[1] });
    cursor = m.index + m[0].length;
  }
  segs.push({ type: 'text', value: template.slice(cursor) });
  return segs;
}

function serialize(segs: Seg[]): string {
  return segs.map((s) => (s.type === 'var' ? `{${s.value}}` : s.value)).join('');
}

/**
 * Chip/variable builder for the Submit Case "Item name template" — mirrors the Chrome
 * extension. Variables become removable chips; literal text between them stays editable.
 * Serializes to the exact same `{token}` string the submit backend already resolves, so no
 * backend change is needed for value substitution.
 */
export function ItemNameTemplateBuilder({
  value,
  onChange,
  variables,
}: {
  value: string;
  onChange: (v: string) => void;
  variables: TemplateVariable[];
}) {
  const [open, setOpen] = useState(false);
  const segs = useMemo(() => parseTemplate(value || ''), [value]);
  const labelFor = (token: string) => variables.find((v) => v.token === token)?.label || token;
  const update = (next: Seg[]) => onChange(serialize(next));

  const removeVarAt = (idx: number) => {
    // Drop the chip and merge its surrounding text so the text/var/text alternation holds.
    const next = segs.slice();
    const before = next[idx - 1];
    const after = next[idx + 1];
    const merged: Seg = {
      type: 'text',
      value: (before?.type === 'text' ? before.value : '') + (after?.type === 'text' ? after.value : ''),
    };
    next.splice(idx - 1, 3, merged);
    update(next);
  };

  const setTextAt = (idx: number, v: string) => {
    const next = segs.slice();
    next[idx] = { type: 'text', value: v };
    update(next);
  };

  const insertVar = (token: string) => {
    // Append the chip at the end, then a fresh empty text slot to keep typing separators.
    update([...segs, { type: 'var', value: token }, { type: 'text', value: '' }]);
    setOpen(false);
  };

  const groups = useMemo(() => {
    const map = new Map<string, TemplateVariable[]>();
    for (const v of variables) {
      const g = v.group || 'Variables';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(v);
    }
    return Array.from(map.entries());
  }, [variables]);

  const isEmpty = !value || value.trim() === '';

  return (
    <div className="relative">
      <div className="flex items-center flex-wrap gap-1 rounded-md border border-input bg-white px-2 py-1.5 min-h-[42px]">
        {segs.map((seg, idx) =>
          seg.type === 'var' ? (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded-md bg-blue-100 text-blue-800 text-xs font-medium px-2 py-1"
            >
              {labelFor(seg.value)}
              <button type="button" onClick={() => removeVarAt(idx)} className="hover:text-blue-950" aria-label="Remove">
                <X className="h-3 w-3" />
              </button>
            </span>
          ) : (
            <input
              key={idx}
              value={seg.value}
              onChange={(e) => setTextAt(idx, e.target.value)}
              className={`text-sm bg-transparent outline-none px-0.5 ${idx === segs.length - 1 ? 'flex-1 min-w-[60px]' : ''}`}
              style={idx === segs.length - 1 ? undefined : { width: `${Math.max(seg.value.length, 1)}ch` }}
              placeholder={isEmpty && idx === segs.length - 1 ? 'Click { } to insert variables…' : ''}
            />
          )
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto shrink-0 px-2"
          onClick={() => setOpen((o) => !o)}
          aria-label="Insert variable"
          title="Insert variable"
        >
          <Braces className="h-4 w-4" />
        </Button>
      </div>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 right-0 mt-1 w-64 max-h-72 overflow-y-auto rounded-md border bg-white shadow-lg p-1">
            {groups.map(([group, vars]) => (
              <div key={group}>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{group}</div>
                {vars.map((v) => (
                  <button
                    key={v.token}
                    type="button"
                    onClick={() => insertVar(v.token)}
                    className="w-full text-left px-2 py-1.5 text-sm rounded hover:bg-blue-50"
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            ))}
            {variables.length === 0 && (
              <div className="px-2 py-3 text-sm text-gray-400 text-center">No variables available</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
