'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Input } from '@/components/ui/input';
import { Search, Check, ChevronDown } from 'lucide-react';

interface RelationOption {
  id: string;
  name: string;
  type?: string;
  email?: string;
}

// Cache of relation item id → contact name, populated as dropdowns load their options.
// Lets the board edit's optimistic update show the picked contact's NAME immediately
// instead of the raw Monday item id (which would otherwise flash until the next refresh).
const relationNameCache = new Map<string, string>();
export function getRelationName(id: string): string | undefined {
  return id ? relationNameCache.get(id) : undefined;
}

// Client-side cache of a field's loaded options (per board+client+column+type), so reopening
// the same field shows contacts instantly instead of flashing "Loading contacts…". The server
// also caches (Redis + in-memory); this just avoids the round-trip flash within a session.
const relationOptionsCache = new Map<string, RelationOption[]>();

/**
 * Searchable connect-boards (board_relation / mirror) editor used on the Submit Case form and
 * the board edit modal / inline cell. Self-fetches the pickable contacts for the given column
 * from the linked directory board, already filtered server-side to the logged-in company (via
 * CaseMoversPortalID) and the column's contact Type. The chosen value is the contact's Monday
 * item id.
 *
 * The dropdown menu renders in a portal with fixed positioning so it floats above dialogs and
 * isn't clipped by a modal's own scroll area.
 */
export function RelationEditSelect({
  boardId,
  clientId,
  columnId,
  label,
  value,
  onChange,
  disabled,
  autoOpen = false,
  onClose,
}: {
  boardId: string;
  clientId?: string;
  columnId: string;
  label: string;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  // Inline-cell mode: open the menu immediately and notify when it closes without a pick.
  autoOpen?: boolean;
  onClose?: () => void;
}) {
  const [options, setOptions] = useState<RelationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(autoOpen);
  const [query, setQuery] = useState('');

  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuState, setMenuState] = useState<{ target: HTMLElement; style: React.CSSProperties; listMax: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `${boardId}|${clientId || ''}|${columnId}|${label || ''}`;
    (async () => {
      // Seed instantly from the client cache; still refresh in the background.
      const seeded = relationOptionsCache.get(cacheKey);
      if (seeded) {
        setOptions(seeded);
        setLoading(false);
      } else {
        setLoading(true);
      }
      try {
        const qs = new URLSearchParams({ boardId, columnId, label: label || '' });
        if (clientId) qs.set('clientId', clientId);
        const res = await fetch(`/api/stakeholder/cases/relation-options?${qs.toString()}`, { credentials: 'include' });
        const data = res.ok ? await res.json() : { options: [] };
        const opts: RelationOption[] = Array.isArray(data.options) ? data.options : [];
        opts.forEach((o) => { if (o.id && o.name) relationNameCache.set(String(o.id), o.name); });
        relationOptionsCache.set(cacheKey, opts);
        if (!cancelled) setOptions(opts);
      } catch {
        if (!cancelled && !seeded) setOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [boardId, clientId, columnId, label]);

  // Position the menu relative to the trigger; flip up when there's more room above. When the
  // trigger sits inside a modal dialog, portal the menu INTO the dialog (positioned absolutely
  // relative to it) — otherwise the dialog's scroll-lock (react-remove-scroll) blocks
  // mouse-wheel scrolling on a menu portaled to <body>. Outside a dialog we use fixed/body.
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const update = () => {
      const btn = btnRef.current!;
      const r = btn.getBoundingClientRect();
      const dialogEl = btn.closest('[role="dialog"]') as HTMLElement | null;
      const menuH = 300;
      const spaceBelow = window.innerHeight - r.bottom;
      const spaceAbove = r.top;
      const openUp = spaceBelow < menuH && spaceAbove > spaceBelow;
      const avail = (openUp ? spaceAbove : spaceBelow) - 8;
      const listMax = Math.max(140, Math.min(280, avail - 56)); // minus the fixed search row

      let style: React.CSSProperties;
      if (dialogEl) {
        const d = dialogEl.getBoundingClientRect();
        style = {
          position: 'absolute',
          left: r.left - d.left,
          width: r.width,
          zIndex: 50,
          ...(openUp ? { bottom: d.bottom - r.top + 4 } : { top: r.bottom - d.top + 4 }),
        };
      } else {
        style = {
          position: 'fixed',
          left: r.left,
          width: r.width,
          zIndex: 9999,
          ...(openUp ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
        };
      }
      setMenuState({ target: dialogEl || document.body, style, listMax });
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [open]);

  const close = () => { setOpen(false); onClose?.(); };

  const selected = options.find((o) => o.id === value) || null;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? options.filter((o) =>
        o.name.toLowerCase().includes(q) ||
        (o.email || '').toLowerCase().includes(q) ||
        (o.type || '').toLowerCase().includes(q))
    : options;

  const menu = open && !disabled && menuState ? createPortal(
    <>
      <div className="fixed inset-0 z-[49]" onClick={close} />
      <div
        style={menuState.style}
        className="rounded-md border bg-white shadow-lg"
      >
        <div className="relative p-2 border-b">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-400" />
          <Input
            autoFocus
            placeholder="Search contacts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-8 h-9"
          />
        </div>
        <div className="overflow-y-auto py-1" style={{ maxHeight: menuState.listMax }}>
          {value && (
            <button
              type="button"
              onClick={() => { onChange(''); setOpen(false); setQuery(''); }}
              className="w-full text-left px-3 py-2 text-sm text-neutral-500 hover:bg-neutral-50"
            >
              Clear selection
            </button>
          )}
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-neutral-500">
              {loading ? 'Loading…' : 'No contacts found'}
            </div>
          ) : (
            filtered.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => { onChange(o.id); setOpen(false); setQuery(''); }}
                className={`w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-blue-50 ${o.id === value ? 'bg-blue-50' : ''}`}
              >
                <Check className={`h-4 w-4 shrink-0 ${o.id === value ? 'opacity-100 text-blue-600' : 'opacity-0'}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm truncate">{o.name}</span>
                  {(o.type || o.email) && (
                    <span className="block text-xs text-neutral-500 truncate">
                      {[o.type, o.email].filter(Boolean).join(' • ')}
                    </span>
                  )}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </>,
    menuState.target
  ) : null;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        id={columnId}
        disabled={disabled}
        onClick={() => { if (open) { close(); } else { setOpen(true); } }}
        className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className={selected ? '' : 'text-neutral-400'}>
          {loading && !selected ? 'Loading contacts…' : selected ? selected.name : 'Select…'}
        </span>
        <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
      </button>
      {menu}
    </div>
  );
}
