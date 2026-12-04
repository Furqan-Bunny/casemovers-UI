'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { AtSign, ChevronDown, ChevronUp, CornerDownRight, MessageSquare, RefreshCw, Search, Send, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/layout/page-kit';
import { Loader } from '@/components/ui/loader';
import { RichText, RichTextEditor, finalizeRichText, isRichTextEmpty, plainToRichText, richTextToPlain, sanitizeRichText } from '@/components/ui/rich-text';
import { fmtDateTime, initials } from '../../_mock/data';
import { MENTION_USERS, PRIMARY_PRACTICE, type PUpdate } from '../../_mock/patient';
import { liveFetch } from '../live-api';

type Person = { id: string; name: string; role: string };
/** Live mode adds ownership (delete own) to the sample PUpdate shape. */
type UpdateItem = Omit<PUpdate, 'replies'> & { mine?: boolean; replies: (PUpdate['replies'][number] & { mine?: boolean })[] };
/** Live mode: real people to @mention, the item new updates are posted to (null = updates are off), and the primary practice. */
export interface LiveUpdatesProps { people: Person[]; itemId: string | null; primary: string }

/* Monday.com updates on the patient item: post (rich text), reply, @mention, filter by person, "tagged me". */

const AVATAR_TONES = ['bg-blue-50 text-blue-700', 'bg-emerald-50 text-emerald-700', 'bg-violet-50 text-violet-700', 'bg-amber-50 text-amber-800', 'bg-rose-50 text-rose-700', 'bg-cyan-50 text-cyan-800'];
const tone = (name: string) => AVATAR_TONES[name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  return (
    <span className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold', tone(name), size === 'md' ? 'h-9 w-9 text-xs' : 'h-7 w-7 text-[10px]')} aria-hidden>
      {initials(name)}
    </span>
  );
}

const DAY = 86_400_000;
function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const that = new Date(d);
  that.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - that.getTime()) / DAY);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}
function ago(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

type Reply = PUpdate['replies'][number];

export function UpdatesTab({ updates: initial, me, myRole, emptyText, preWrap: _preWrap, showSource, composeSignal, live }: {
  updates: PUpdate[]; me: string; myRole: string; emptyText: string; preWrap: boolean; showSource: boolean; composeSignal: number; live?: LiveUpdatesProps;
}) {
  const router = useRouter();
  const known = live ? live.people : MENTION_USERS;
  const primary = live ? live.primary : PRIMARY_PRACTICE.name;
  const peopleNames = React.useMemo(() => [...known.map(m => m.name), me], [known, me]);
  const people = React.useMemo(() => [...known, ...(known.some(m => m.name === me) ? [] : [{ id: 'me', name: me, role: myRole }])], [known, me, myRole]);
  // Older bodies are plain text; everything is kept as sanitized rich text from here on.
  const toRich = React.useCallback((body: string) => (/<\/?[a-z][^>]*>/i.test(body) ? sanitizeRichText(body) : plainToRichText(body, peopleNames)), [peopleNames]);
  const normalize = React.useCallback((list: UpdateItem[]): UpdateItem[] => list.map(u => ({ ...u, body: toRich(u.body), replies: u.replies.map(r => ({ ...r, body: toRich(r.body) })) })), [toRich]);

  const [updates, setUpdates] = React.useState<UpdateItem[]>(() => normalize(initial));
  React.useEffect(() => setUpdates(normalize(initial)), [initial, normalize]);

  const [draft, setDraft] = React.useState('');
  const [composerOpen, setComposerOpen] = React.useState(false);
  const [composerKey, setComposerKey] = React.useState(0);
  const [posting, setPosting] = React.useState(false);
  const [mode, setMode] = React.useState<'all' | 'tagged'>('all');
  const [author, setAuthor] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const [replyTo, setReplyTo] = React.useState<string | null>(null);
  const [reply, setReply] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const [flash, setFlash] = React.useState<string | null>(null);
  const composerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!composeSignal) return;
    setComposerOpen(true);
    setComposerKey(k => k + 1);
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [composeSignal]);

  const mentionsMe = (html: string) => html.includes(`data-mention="${me}"`);
  const tagged = (u: PUpdate) => mentionsMe(u.body) || u.replies.some(r => mentionsMe(r.body));
  const query = q.trim().toLowerCase();
  const matchesQuery = (u: PUpdate) => !query || [u.author, richTextToPlain(u.body), ...u.replies.flatMap(r => [r.author, richTextToPlain(r.body)])].some(t => t.toLowerCase().includes(query));
  const list = updates.filter(u => (mode === 'all' || tagged(u)) && (!author || u.author === author || u.replies.some(r => r.author === author)) && matchesQuery(u));

  const groups = React.useMemo(() => {
    const out: { label: string; items: UpdateItem[] }[] = [];
    for (const u of list) {
      const label = dayLabel(u.at);
      const g = out[out.length - 1];
      if (g && g.label === label) g.items.push(u); else out.push({ label, items: [u] });
    }
    return out;
  }, [list]);

  // Right rail numbers.
  const replyCount = updates.reduce((n, u) => n + u.replies.length, 0);
  const taggedList = updates.filter(tagged);
  const contributors = React.useMemo(() => {
    const m = new Map<string, { name: string; role: string; posts: number; last: string }>();
    const add = (name: string, role: string, at: string) => {
      const c = m.get(name) ?? { name, role, posts: 0, last: at };
      c.posts += 1;
      if (at > c.last) c.last = at;
      if (role && !c.role) c.role = role;
      m.set(name, c);
    };
    for (const u of updates) {
      add(u.author, u.role, u.at);
      for (const r of u.replies) add(r.author, people.find(p => p.name === r.author)?.role ?? '', r.at);
    }
    return Array.from(m.values()).sort((a, b) => b.posts - a.posts || b.last.localeCompare(a.last));
  }, [updates, people]);

  const post = async () => {
    if (isRichTextEmpty(draft)) { toast.error('Please enter update text'); return; }
    if (live) {
      if (!live.itemId) return;
      setPosting(true);
      try {
        const r = await liveFetch<{ update: UpdateItem }>('/updates', 'POST', { itemId: live.itemId, body: finalizeRichText(draft) });
        setUpdates(u => [r.update, ...u]);
        setDraft(''); setComposerOpen(false); setMode('all'); setAuthor(null); setQ(''); setFlash(r.update.id);
        toast.success('Update posted successfully');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not post the update.');
      } finally {
        setPosting(false);
      }
      return;
    }
    setPosting(true);
    setTimeout(() => {
      const id = `n${Date.now()}`;
      setUpdates(u => [{ id, author: me, role: myRole, at: new Date().toISOString(), body: finalizeRichText(draft), source: PRIMARY_PRACTICE.name, replies: [] }, ...u]);
      setDraft('');
      setComposerOpen(false);
      setPosting(false);
      setMode('all');
      setAuthor(null);
      setQ('');
      setFlash(id);
      toast.success('Update posted successfully', { description: 'Saved (preview)' });
    }, 350);
  };
  const sendReply = async (id: string) => {
    if (isRichTextEmpty(reply)) { toast.error('Please enter reply text'); return; }
    if (live) {
      try {
        const r = await liveFetch<{ reply: UpdateItem['replies'][number] }>('/updates', 'POST', { parentId: id, body: finalizeRichText(reply) });
        setUpdates(us => us.map(u => (u.id === id ? { ...u, replies: [...u.replies, r.reply] } : u)));
        setCollapsed(c => ({ ...c, [id]: false }));
        setReply(''); setReplyTo(null);
        toast.success('Reply posted successfully');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not post the reply.');
      }
      return;
    }
    const r: Reply = { id: `r${Date.now()}`, author: me, at: new Date().toISOString(), body: finalizeRichText(reply) };
    setUpdates(us => us.map(u => (u.id === id ? { ...u, replies: [...u.replies, r] } : u)));
    setCollapsed(c => ({ ...c, [id]: false }));
    setReply('');
    setReplyTo(null);
    toast.success('Reply posted successfully', { description: 'Saved (preview)' });
  };
  const remove = async (id: string, parent?: string) => {
    try {
      await liveFetch(`/updates/${encodeURIComponent(id)}`, 'DELETE');
      setUpdates(us => (parent ? us.map(u => (u.id === parent ? { ...u, replies: u.replies.filter(r => r.id !== id) } : u)) : us.filter(u => u.id !== id)));
      toast.success(parent ? 'Reply deleted' : 'Update deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete it.');
    }
  };
  const jumpTo = (id: string) => {
    setMode('all'); setAuthor(null); setQ('');
    requestAnimationFrame(() => {
      document.getElementById(`update-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setFlash(id);
    });
  };
  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash]);

  const filtered = mode === 'tagged' || !!author || !!query;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      {/* ---------------- Feed ---------------- */}
      <div className="min-w-0 space-y-5">
        {/* Composer */}
        <div ref={composerRef} className="rounded-xl border bg-card p-4 shadow-surface">
          {live && !live.itemId ? (
            <p className="text-sm text-muted-foreground">Updates are turned off for this practice.</p>
          ) : composerOpen ? (
            <div className="flex gap-3">
              <Avatar name={me} />
              <div className="min-w-0 flex-1">
                <RichTextEditor
                  key={composerKey}
                  value={draft}
                  onChange={setDraft}
                  onSubmit={post}
                  people={people}
                  autoFocus
                  minHeight={140}
                  placeholder="Write an update. Type @ to mention someone."
                  footer={(
                    <>
                      <span className="text-[11px] text-muted-foreground">{live ? 'Posts to this case' : 'Posts to the case on Monday.com'} · Ctrl+Enter to post</span>
                      <div className="ml-auto flex gap-2">
                        <Button variant="ghost" size="sm" onClick={() => { setComposerOpen(false); setDraft(''); }}>Cancel</Button>
                        <Button size="sm" onClick={post} disabled={posting || isRichTextEmpty(draft)}>
                          {posting ? <Loader className="h-3.5 w-3.5" /> : <Send className="h-3.5 w-3.5" />} {posting ? 'Posting…' : 'Post update'}
                        </Button>
                      </div>
                    </>
                  )}
                />
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => { setComposerOpen(true); setComposerKey(k => k + 1); }} className="flex w-full items-center gap-3 text-left">
              <Avatar name={me} />
              <span className="flex h-10 flex-1 items-center rounded-lg border border-dashed bg-slate-50/70 px-3 text-sm text-muted-foreground transition-colors hover:border-secondary-400 hover:bg-card">
                Write an update for this case…
              </span>
              <span className="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white sm:flex"><Send className="h-3.5 w-3.5" /> New update</span>
            </button>
          )}
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted p-1 ring-1 ring-inset ring-border/60" role="tablist" aria-label="Which updates">
            <button role="tab" aria-selected={mode === 'all'} onClick={() => setMode('all')} className={cn('rounded-md px-3 py-1 text-sm font-medium', mode === 'all' ? 'bg-card shadow-surface' : 'text-muted-foreground hover:text-foreground')}>
              All <span className="tabular text-xs text-muted-foreground">{updates.length}</span>
            </button>
            <button role="tab" aria-selected={mode === 'tagged'} onClick={() => setMode('tagged')} className={cn('flex items-center gap-1 rounded-md px-3 py-1 text-sm font-medium', mode === 'tagged' ? 'bg-card shadow-surface' : 'text-muted-foreground hover:text-foreground')}>
              <AtSign className="h-3.5 w-3.5" /> Tagged me <span className="tabular text-xs text-muted-foreground">{taggedList.length}</span>
            </button>
          </div>
          {author && (
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-card py-0.5 pl-1 pr-1.5 text-xs font-medium">
              <Avatar name={author} size="sm" /> {author}
              <button className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setAuthor(null)} aria-label={`Stop filtering by ${author}`}><X className="h-3 w-3" /></button>
            </span>
          )}
          <div className="relative ml-auto w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search updates" aria-label="Search updates" className="h-9 pl-8" />
          </div>
          <Button variant="outline" size="sm" className="h-9" onClick={() => { if (live) { router.refresh(); toast('Updates refreshed'); return; } setRefreshing(true); setTimeout(() => { setRefreshing(false); toast('Updates refreshed'); }, 500); }}>
            {refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
          </Button>
        </div>

        {/* List */}
        {list.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title={filtered ? (mode === 'tagged' && !author && !query ? 'Nobody has tagged you on this case' : 'No updates match these filters') : emptyText}
            description={filtered ? (mode === 'tagged' && !author && !query ? 'Updates that @mention you show up here.' : 'Clear the search or the person filter to see every update.') : 'Post the first update to start the case conversation.'}
          />
        ) : (
          <div className="space-y-6">
            {groups.map(g => (
              <section key={g.label} aria-label={g.label}>
                <div className="mb-3 flex items-center gap-3">
                  <h3 className="text-xs font-semibold text-slate-500" suppressHydrationWarning>{g.label}</h3>
                  <span className="h-px flex-1 bg-border" />
                </div>
                <ul className="space-y-3">
                  {g.items.map(u => {
                    const isOpen = !collapsed[u.id];
                    return (
                      <motion.li layout key={u.id} id={`update-${u.id}`}
                        className={cn('scroll-mt-28 rounded-xl border bg-card shadow-surface transition-[box-shadow,border-color] duration-500', flash === u.id && 'border-secondary-400 ring-4 ring-secondary-500/15')}>
                        <div className="flex items-start gap-3 p-4 pb-3">
                          <Avatar name={u.author} />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <button className="text-sm font-semibold hover:underline" onClick={() => setAuthor(u.author)} title={`Show updates from ${u.author}`}>{u.author}</button>
                              <span className="text-xs text-muted-foreground">{u.role}</span>
                              {showSource && u.source !== primary && (
                                <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20">{u.source}</span>
                              )}
                              {tagged(u) && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/25">Mentions you</span>}
                              <time className="ml-auto text-xs tabular text-muted-foreground" dateTime={u.at} title={fmtDateTime(u.at)} suppressHydrationWarning>{time(u.at)}</time>
                              {live && u.mine && (
                                <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-rose-600" title="Delete update" aria-label="Delete update" onClick={() => { if (window.confirm('Delete this update and its replies?')) remove(u.id); }}><Trash2 className="h-3.5 w-3.5" /></button>
                              )}
                            </div>
                            <RichText html={u.body} me={me} className="mt-1.5" />
                          </div>
                        </div>

                        {/* Thread */}
                        {u.replies.length > 0 && (
                          <div className="border-t bg-slate-50/50 px-4 py-2.5">
                            <button className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground" onClick={() => setCollapsed(c => ({ ...c, [u.id]: isOpen }))} aria-expanded={isOpen}>
                              {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              {u.replies.length} {u.replies.length === 1 ? 'reply' : 'replies'}
                              {!isOpen && <span className="font-normal"> · last {ago(u.replies[u.replies.length - 1].at)}</span>}
                            </button>
                            <AnimatePresence initial={false}>
                              {isOpen && (
                                <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                                  {u.replies.map(r => (
                                    <li key={r.id} className="flex gap-2.5 pt-3">
                                      <Avatar name={r.author} size="sm" />
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs text-muted-foreground">
                                          <span className="font-semibold text-foreground">{r.author}</span>
                                          <time className="ml-2 tabular" dateTime={r.at} title={fmtDateTime(r.at)} suppressHydrationWarning>{ago(r.at)}</time>
                                          {live && r.mine && (
                                            <button className="ml-2 align-middle text-muted-foreground hover:text-rose-600" title="Delete reply" aria-label="Delete reply" onClick={() => { if (window.confirm('Delete this reply?')) remove(r.id, u.id); }}><Trash2 className="inline h-3 w-3" /></button>
                                          )}
                                        </p>
                                        <RichText html={r.body} me={me} className="mt-0.5" />
                                      </div>
                                    </li>
                                  ))}
                                </motion.ul>
                              )}
                            </AnimatePresence>
                          </div>
                        )}

                        <div className={cn('border-t px-4 py-2.5', replyTo === u.id && 'bg-slate-50/50')}>
                          {live && !live.itemId ? null : replyTo === u.id ? (
                            <div className="flex gap-2.5">
                              <Avatar name={me} size="sm" />
                              <div className="min-w-0 flex-1">
                                <RichTextEditor
                                  value={reply}
                                  onChange={setReply}
                                  onSubmit={() => sendReply(u.id)}
                                  people={people}
                                  autoFocus
                                  compact
                                  minHeight={64}
                                  ariaLabel="Reply text"
                                  placeholder={`Reply to ${u.author}…`}
                                  footer={(
                                    <div className="ml-auto flex gap-2">
                                      <Button variant="ghost" size="sm" onClick={() => setReplyTo(null)}>Cancel</Button>
                                      <Button size="sm" onClick={() => sendReply(u.id)} disabled={isRichTextEmpty(reply)}>Reply</Button>
                                    </div>
                                  )}
                                />
                              </div>
                            </div>
                          ) : (
                            <button className="flex w-full items-center gap-2 rounded-md text-left text-xs text-muted-foreground hover:text-foreground" onClick={() => { setReplyTo(u.id); setReply(''); }}>
                              <CornerDownRight className="h-3.5 w-3.5" /> Write a reply…
                            </button>
                          )}
                        </div>
                      </motion.li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* ---------------- Side rail ---------------- */}
      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <div className="rounded-xl border bg-card p-4 shadow-surface">
          <h3 className="text-sm font-semibold">Conversation</h3>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              { k: 'Updates', v: updates.length },
              { k: 'Replies', v: replyCount },
              { k: 'Mention you', v: taggedList.length },
            ].map(s => (
              <div key={s.k} className="rounded-lg bg-slate-50 px-2 py-2.5">
                <dd className="text-lg font-semibold tabular">{s.v}</dd>
                <dt className="text-[11px] text-muted-foreground">{s.k}</dt>
              </div>
            ))}
          </dl>
          {updates[0] && (
            <p className="mt-3 text-xs text-muted-foreground" suppressHydrationWarning>
              Last activity {ago([updates[0].at, ...updates.flatMap(u => u.replies.map(r => r.at))].sort().reverse()[0])}
            </p>
          )}
        </div>

        {taggedList.length > 0 && (
          <div className="rounded-xl border bg-card p-4 shadow-surface">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold"><AtSign className="h-3.5 w-3.5 text-amber-700" /> Mentions you</h3>
            <ul className="mt-2 space-y-1">
              {taggedList.slice(0, 4).map(u => (
                <li key={u.id}>
                  <button onClick={() => jumpTo(u.id)} className="w-full rounded-lg px-2 py-2 text-left hover:bg-slate-50">
                    <p className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium">{u.author}</span>
                      <span className="text-muted-foreground" suppressHydrationWarning>{ago(u.at)}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{richTextToPlain(u.body)}</p>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-xl border bg-card p-4 shadow-surface">
          <h3 className="text-sm font-semibold">People on this case</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Click someone to see only their updates.</p>
          <ul className="mt-2 space-y-0.5">
            {contributors.map(c => (
              <li key={c.name}>
                <button onClick={() => setAuthor(author === c.name ? null : c.name)} aria-pressed={author === c.name}
                  className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50', author === c.name && 'bg-secondary-50 ring-1 ring-inset ring-secondary-500/25')}>
                  <Avatar name={c.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.name}{c.name === me && <span className="font-normal text-muted-foreground"> (you)</span>}</span>
                    {c.role && <span className="block truncate text-[11px] text-muted-foreground">{c.role}</span>}
                  </span>
                  <span className="rounded-full bg-slate-100 px-1.5 text-[11px] tabular text-slate-600">{c.posts}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
