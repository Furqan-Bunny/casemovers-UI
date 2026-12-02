'use client';

import * as React from 'react';
import { AtSign, Bold, Italic, Link2, List, ListOrdered, Quote, Strikethrough, Underline, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------------------------------------
 * Rich text for updates and replies.
 *
 * The editor writes a small HTML subset (the same tags Monday.com accepts in update bodies).
 * Everything that is rendered or pasted goes through sanitizeRichText, which rebuilds every tag
 * from an allowlist, so stored HTML can never carry scripts, styles or event handlers.
 * ---------------------------------------------------------------------------------------------- */

const ALLOWED = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'ul', 'ol', 'li', 'a', 'blockquote', 'span', 'code']);
const RENAME: Record<string, string> = { div: 'p', strong: 'b', em: 'i', strike: 's' };

const escapeAttr = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeText = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (raw: string, name: string) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(raw);
  if (!m) return null;
  return (m[2] ?? m[3] ?? m[4] ?? '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
};
const safeHref = (href: string) => {
  const h = href.trim();
  return /^(https?:|mailto:)/i.test(h) ? h : null;
};

export function sanitizeRichText(html: string): string {
  if (!html) return '';
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|object|embed|template|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '');
  let out = '';
  // Each open element: the tag it was written as, and the tag we emitted for it.
  const open: { tag: string; out: string }[] = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|<[^>]*>?/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    // Text between tags holds no '<' (every '<' is matched as a tag token and dropped unless allowed).
    out += src.slice(last, m.index).replace(/>/g, '&gt;');
    last = m.index + m[0].length;
    const tagName = m[1]?.toLowerCase();
    if (!tagName || !ALLOWED.has(tagName)) continue;
    const tag = RENAME[tagName] ?? tagName;
    const closing = m[0].startsWith('</');
    if (tag === 'br') { if (!closing) out += '<br>'; continue; }
    if (closing) {
      let at = open.length - 1;
      while (at >= 0 && open[at].tag !== tag) at--;
      if (at === -1) continue;
      while (open.length > at) out += `</${open.pop()!.out}>`;
      continue;
    }
    if (tag === 'a') {
      const href = safeHref(attr(m[2], 'href') ?? '');
      if (!href) { open.push({ tag: 'a', out: 'span' }); out += '<span>'; continue; }
      open.push({ tag: 'a', out: 'a' });
      out += `<a href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer nofollow">`;
      continue;
    }
    if (tag === 'span') {
      const mention = attr(m[2], 'data-mention');
      open.push({ tag: 'span', out: 'span' });
      out += mention ? `<span class="mention" data-mention="${escapeAttr(mention)}" contenteditable="false">` : '<span>';
      continue;
    }
    open.push({ tag, out: tag });
    out += `<${tag}>`;
  }
  out += src.slice(last).replace(/>/g, '&gt;');
  while (open.length) out += `</${open.pop()!.out}>`;
  return out;
}

/** Sanitize and tidy what the editor produced before saving: drop empty lines at the edges and around lists/quotes. */
export function finalizeRichText(html: string): string {
  const EMPTY = '<p>(?:\\s|&nbsp;|<br>)*</p>';
  const edges = new RegExp(`^(?:${EMPTY})+|(?:${EMPTY})+$`, 'g');
  const beforeBlock = new RegExp(`(?:${EMPTY})+(?=<(?:ul|ol|blockquote)>)`, 'g');
  const afterBlock = new RegExp(`(</(?:ul|ol|blockquote)>)(?:${EMPTY})+`, 'g');
  let s = sanitizeRichText(html);
  let prev = '';
  while (prev !== s) {
    prev = s;
    s = s.replace(edges, '').replace(beforeBlock, '').replace(afterBlock, '$1').replace(/([^>])<br><\/p>/g, '$1</p>');
  }
  return s;
}

/** Plain text (with \n and @Name mentions) → editor HTML. Used for bodies that were written as text. */
export function plainToRichText(text: string, people: string[] = []): string {
  const names = [...people].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  let html = escapeText(text);
  if (names.length) {
    html = html.replace(new RegExp(`@(${names.join('|')})`, 'g'), (_m, n) => `<span class="mention" data-mention="${escapeAttr(n)}" contenteditable="false">@${n}</span>`);
  }
  return html.split(/\n/).map(line => `<p>${line || '<br>'}</p>`).join('');
}

export const richTextToPlain = (html: string) =>
  html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|blockquote)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n').trim();

export const isRichTextEmpty = (html: string) => !richTextToPlain(html).replace(/ /g, ' ').trim();

/** Renders stored rich text. `me` highlights mentions of the viewer. */
export function RichText({ html, me, className }: { html: string; me?: string; className?: string }) {
  const clean = React.useMemo(() => {
    let s = sanitizeRichText(html);
    if (me) s = s.replace(new RegExp(`data-mention="${escapeAttr(me).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`, 'g'), '$& data-me="true"');
    return s;
  }, [html, me]);
  return <div className={cn('cm-rich text-sm leading-relaxed text-slate-700', className)} dangerouslySetInnerHTML={{ __html: clean }} />;
}

/* ------------------------------------------------------------------------------------------------ */

type Person = { id: string; name: string; role: string };
type Cmd = 'bold' | 'italic' | 'underline' | 'strikeThrough' | 'insertUnorderedList' | 'insertOrderedList';

const TOOLS: { cmd: Cmd; icon: React.ElementType; label: string; keys?: string }[] = [
  { cmd: 'bold', icon: Bold, label: 'Bold', keys: 'Ctrl+B' },
  { cmd: 'italic', icon: Italic, label: 'Italic', keys: 'Ctrl+I' },
  { cmd: 'underline', icon: Underline, label: 'Underline', keys: 'Ctrl+U' },
  { cmd: 'strikeThrough', icon: Strikethrough, label: 'Strikethrough' },
  { cmd: 'insertUnorderedList', icon: List, label: 'Bulleted list' },
  { cmd: 'insertOrderedList', icon: ListOrdered, label: 'Numbered list' },
];

export function RichTextEditor({
  value,
  onChange,
  onSubmit,
  people = [],
  placeholder = 'Write an update…',
  autoFocus,
  minHeight = 120,
  compact,
  footer,
  ariaLabel = 'Update text',
}: {
  value: string;
  onChange: (html: string) => void;
  onSubmit?: () => void;
  people?: Person[];
  placeholder?: string;
  autoFocus?: boolean;
  minHeight?: number;
  compact?: boolean;
  footer?: React.ReactNode;
  ariaLabel?: string;
}) {
  const wrap = React.useRef<HTMLDivElement>(null);
  const ed = React.useRef<HTMLDivElement>(null);
  const savedRange = React.useRef<Range | null>(null);
  const [active, setActive] = React.useState<Record<string, boolean>>({});
  const [empty, setEmpty] = React.useState(isRichTextEmpty(value));
  const [focused, setFocused] = React.useState(false);
  const [mention, setMention] = React.useState<{ query: string; x: number; y: number } | null>(null);
  const [pick, setPick] = React.useState(0);
  const [link, setLink] = React.useState<string | null>(null);

  // Keep the DOM in sync when the value is changed from outside (reset after posting, drafts).
  React.useEffect(() => {
    const el = ed.current;
    if (el && el.innerHTML !== value) el.innerHTML = sanitizeRichText(value);
    setEmpty(isRichTextEmpty(value));
  }, [value]);

  // Enter makes <p> blocks (not <div>), matching what is stored and rendered.
  React.useEffect(() => {
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older browsers */ }
  }, []);

  React.useEffect(() => {
    if (!autoFocus || !ed.current) return;
    const el = ed.current;
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    r.collapse(false);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }, [autoFocus]);

  const emit = () => {
    const html = ed.current?.innerHTML ?? '';
    setEmpty(isRichTextEmpty(html));
    onChange(html);
  };

  const refreshState = React.useCallback(() => {
    if (!ed.current || !ed.current.contains(document.getSelection()?.anchorNode ?? null)) return;
    const next: Record<string, boolean> = {};
    for (const t of TOOLS) { try { next[t.cmd] = document.queryCommandState(t.cmd); } catch { /* unsupported */ } }
    const node = document.getSelection()?.anchorNode;
    const el = node instanceof Element ? node : node?.parentElement;
    next.blockquote = !!el?.closest('blockquote');
    next.link = !!el?.closest('a');
    setActive(next);
  }, []);

  React.useEffect(() => {
    document.addEventListener('selectionchange', refreshState);
    return () => document.removeEventListener('selectionchange', refreshState);
  }, [refreshState]);

  const run = (cmd: string, arg?: string) => {
    ed.current?.focus();
    document.execCommand(cmd, false, arg);
    emit();
    refreshState();
  };

  // @mentions: look at the text right before the caret.
  const detectMention = () => {
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    if (!sel || !node || node.nodeType !== Node.TEXT_NODE || !ed.current?.contains(node)) { setMention(null); return; }
    const before = (node.textContent ?? '').slice(0, sel.anchorOffset);
    const m = /(^|[\s ])@([\w.]*)$/.exec(before);
    if (!m) { setMention(null); return; }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const box = wrap.current!.getBoundingClientRect();
    setMention({ query: m[2], x: Math.max(0, rect.left - box.left - 8), y: rect.bottom - box.top + 6 });
    setPick(0);
  };
  const matches = React.useMemo(
    () => (mention ? people.filter(p => p.name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 6) : []),
    [mention, people],
  );
  const insertMention = (p: Person) => {
    const sel = window.getSelection();
    const node = sel?.anchorNode;
    if (!sel || !node || node.nodeType !== Node.TEXT_NODE) return;
    const offset = sel.anchorOffset;
    const start = (node.textContent ?? '').slice(0, offset).lastIndexOf('@');
    const r = document.createRange();
    r.setStart(node, start);
    r.setEnd(node, offset);
    r.deleteContents();
    const pill = document.createElement('span');
    pill.className = 'mention';
    pill.dataset.mention = p.name;
    pill.contentEditable = 'false';
    pill.textContent = `@${p.name}`;
    const space = document.createTextNode(' ');
    r.insertNode(space);
    r.insertNode(pill);
    const after = document.createRange();
    after.setStartAfter(space);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    setMention(null);
    emit();
  };
  const startMention = () => {
    ed.current?.focus();
    document.execCommand('insertText', false, ' @');
    detectMention();
  };

  const toggleQuote = () => run('formatBlock', active.blockquote ? 'p' : 'blockquote');

  const openLink = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && ed.current?.contains(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange();
    if (active.link) { run('unlink'); return; }
    setLink('https://');
  };
  const applyLink = () => {
    const href = safeHref(link ?? '');
    setLink(null);
    if (!href) return;
    ed.current?.focus();
    const sel = window.getSelection();
    if (savedRange.current && sel) { sel.removeAllRanges(); sel.addRange(savedRange.current); }
    if (sel && sel.isCollapsed) document.execCommand('insertHTML', false, `<a href="${escapeAttr(href)}">${escapeText(href)}</a>&nbsp;`);
    else document.execCommand('createLink', false, href);
    emit();
  };

  const tool = (on: boolean) =>
    cn('flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      on && 'bg-slate-900/[.07] text-slate-900');

  return (
    <div ref={wrap} className={cn('relative rounded-lg border bg-card transition-shadow', focused && 'border-secondary-400 ring-2 ring-secondary-500/15')}>
      <div role="toolbar" aria-label="Formatting" className={cn('flex flex-wrap items-center gap-0.5 border-b px-1.5 py-1', compact && 'py-0.5')}>
        {TOOLS.map((t, i) => (
          <React.Fragment key={t.cmd}>
            {i === 4 && <span className="mx-1 h-4 w-px bg-border" aria-hidden />}
            <button type="button" className={tool(!!active[t.cmd])} aria-pressed={!!active[t.cmd]} title={t.keys ? `${t.label} (${t.keys})` : t.label} aria-label={t.label}
              onMouseDown={e => e.preventDefault()} onClick={() => run(t.cmd)}>
              <t.icon className="h-3.5 w-3.5" />
            </button>
          </React.Fragment>
        ))}
        <button type="button" className={tool(!!active.blockquote)} aria-pressed={!!active.blockquote} title="Quote" aria-label="Quote" onMouseDown={e => e.preventDefault()} onClick={toggleQuote}>
          <Quote className="h-3.5 w-3.5" />
        </button>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <button type="button" className={tool(!!active.link)} aria-pressed={!!active.link} title={active.link ? 'Remove link' : 'Add link'} aria-label={active.link ? 'Remove link' : 'Add link'} onMouseDown={e => e.preventDefault()} onClick={openLink}>
          <Link2 className="h-3.5 w-3.5" />
        </button>
        {people.length > 0 && (
          <button type="button" className={tool(false)} title="Mention someone" aria-label="Mention someone" onMouseDown={e => e.preventDefault()} onClick={startMention}>
            <AtSign className="h-3.5 w-3.5" />
          </button>
        )}
        {link !== null && (
          <form className="ml-1 flex min-w-[220px] flex-1 items-center gap-1" onSubmit={e => { e.preventDefault(); applyLink(); }}>
            <input autoFocus value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setLink(null); }}
              aria-label="Link address" className="h-7 flex-1 rounded-md border bg-background px-2 text-xs outline-none focus:ring-2 focus:ring-ring" />
            <button type="submit" className="h-7 rounded-md bg-slate-900 px-2 text-xs font-medium text-white">Add</button>
            <button type="button" className={tool(false)} aria-label="Cancel link" onClick={() => setLink(null)}><X className="h-3.5 w-3.5" /></button>
          </form>
        )}
      </div>

      <div className="relative">
        {empty && <p className="pointer-events-none absolute left-3 top-2.5 text-sm text-muted-foreground" aria-hidden>{placeholder}</p>}
        <div
          ref={ed}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          className="cm-rich max-h-[360px] overflow-y-auto px-3 py-2.5 text-sm leading-relaxed text-slate-800 outline-none"
          style={{ minHeight }}
          onFocus={() => setFocused(true)}
          onBlur={() => { setFocused(false); setTimeout(() => setMention(null), 120); }}
          onInput={() => { emit(); detectMention(); }}
          onKeyUp={e => { if (!['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(e.key)) detectMention(); }}
          onPaste={e => {
            e.preventDefault();
            const html = e.clipboardData.getData('text/html');
            const text = e.clipboardData.getData('text/plain');
            if (html) document.execCommand('insertHTML', false, sanitizeRichText(html));
            else document.execCommand('insertText', false, text);
            emit();
          }}
          onKeyDown={e => {
            if (matches.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setPick(i => (i + 1) % matches.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setPick(i => (i - 1 + matches.length) % matches.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertMention(matches[pick]); return; }
              if (e.key === 'Escape') { e.preventDefault(); setMention(null); return; }
            }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmit) { e.preventDefault(); onSubmit(); return; }
            // Inside the editor Ctrl+K adds a link (stop it reaching the page-wide search shortcut).
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); openLink(); }
          }}
        />
      </div>

      {matches.length > 0 && mention && (
        <ul role="listbox" aria-label="People" className="absolute z-30 w-64 overflow-hidden rounded-lg border bg-popover p-1 shadow-raised" style={{ left: mention.x, top: mention.y }}>
          {matches.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === pick}>
              <button type="button" onMouseDown={e => { e.preventDefault(); insertMention(p); }}
                className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm', i === pick ? 'bg-accent' : 'hover:bg-accent')}>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700">
                  {p.name.replace(/^Dr\.\s*/, '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                </span>
                <span className="flex-1 truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground">{p.role}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {footer && <div className="flex flex-wrap items-center gap-2 border-t bg-slate-50/60 px-2.5 py-2">{footer}</div>}
    </div>
  );
}
