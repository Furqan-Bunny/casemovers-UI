'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { AtSign, ChevronDown, ChevronUp, MessageSquare, Plus, RefreshCw, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/layout/page-kit';
import { fmtDateTime, initials } from '../../_mock/data';
import { PRIMARY_PRACTICE, type PUpdate } from '../../_mock/patient';
import { MentionComposer, MentionText } from './mention';

import { Loader } from '@/components/ui/loader';
/* Monday.com updates on the patient item: post, reply, @mention, and a "tagged me" view. */
export function UpdatesTab({ updates: initial, me, myRole, emptyText, preWrap, showSource, composeSignal }: {
  updates: PUpdate[]; me: string; myRole: string; emptyText: string; preWrap: boolean; showSource: boolean; composeSignal: number;
}) {
  const [updates, setUpdates] = React.useState(initial);
  React.useEffect(() => setUpdates(initial), [initial]);
  const [composing, setComposing] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const [posting, setPosting] = React.useState(false);
  const [mode, setMode] = React.useState<'all' | 'tagged'>('all');
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const [replyTo, setReplyTo] = React.useState<string | null>(null);
  const [reply, setReply] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);

  React.useEffect(() => { if (composeSignal) setComposing(true); }, [composeSignal]);

  const tagged = (u: PUpdate) => u.body.includes(`@${me}`) || u.replies.some(r => r.body.includes(`@${me}`));
  const list = mode === 'tagged' ? updates.filter(tagged) : updates;

  const post = () => {
    if (!draft.trim()) { toast.error('Please enter update text'); return; }
    setPosting(true);
    setTimeout(() => {
      setUpdates(u => [{ id: `n${Date.now()}`, author: me, role: myRole, at: new Date().toISOString(), body: draft.trim(), source: PRIMARY_PRACTICE.name, replies: [] }, ...u]);
      setDraft('');
      setComposing(false);
      setPosting(false);
      toast.success('Update posted successfully', { description: 'Saved (preview)' });
    }, 350);
  };
  const sendReply = (id: string) => {
    if (!reply.trim()) { toast.error('Please enter reply text'); return; }
    setUpdates(us => us.map(u => (u.id === id ? { ...u, replies: [...u.replies, { id: `r${Date.now()}`, author: me, at: new Date().toISOString(), body: reply.trim() }] } : u)));
    setOpen(o => ({ ...o, [id]: true }));
    setReply('');
    setReplyTo(null);
    toast.success('Reply posted successfully', { description: 'Saved (preview)' });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-muted p-1 ring-1 ring-inset ring-border/60" role="tablist" aria-label="Which updates">
          <button role="tab" aria-selected={mode === 'all'} onClick={() => setMode('all')} className={cn('rounded-md px-3 py-1 text-sm font-medium', mode === 'all' ? 'bg-card shadow-surface' : 'text-muted-foreground hover:text-foreground')}>
            All <span className="tabular text-xs text-muted-foreground">{updates.length}</span>
          </button>
          <button role="tab" aria-selected={mode === 'tagged'} onClick={() => setMode('tagged')} className={cn('flex items-center gap-1 rounded-md px-3 py-1 text-sm font-medium', mode === 'tagged' ? 'bg-card shadow-surface' : 'text-muted-foreground hover:text-foreground')}>
            <AtSign className="h-3.5 w-3.5" /> Tagged me <span className="tabular text-xs text-muted-foreground">{updates.filter(tagged).length}</span>
          </button>
        </div>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setRefreshing(true); setTimeout(() => { setRefreshing(false); toast('Updates refreshed'); }, 500); }}>
            {refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh
          </Button>
          {!composing && <Button size="sm" onClick={() => setComposing(true)}><Plus className="h-3.5 w-3.5" /> New update</Button>}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {composing && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="rounded-xl border bg-card p-4 shadow-surface">
            <MentionComposer value={draft} onChange={setDraft} onSubmit={post} autoFocus rows={4} />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => { setComposing(false); setDraft(''); }}>Cancel</Button>
              <Button size="sm" onClick={post} disabled={posting}><Send className="h-3.5 w-3.5" /> {posting ? 'Posting…' : 'Post update'}</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {list.length === 0 ? (
        <EmptyState icon={MessageSquare} title={mode === 'tagged' ? 'Nobody has tagged you on this case' : emptyText} description={mode === 'tagged' ? 'Updates that @mention you show up here.' : undefined} />
      ) : (
        <ul className="space-y-3">
          {list.map(u => (
            <motion.li layout key={u.id} className="rounded-xl border bg-card p-4 shadow-surface">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">{initials(u.author)}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-sm font-semibold">{u.author}</span>
                    <span className="text-xs text-muted-foreground">{u.role}</span>
                    {showSource && u.source !== PRIMARY_PRACTICE.name && (
                      <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20">{u.source}</span>
                    )}
                    {tagged(u) && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/25">Mentions you</span>}
                    <span className="ml-auto text-xs tabular text-muted-foreground">{fmtDateTime(u.at)}</span>
                  </div>
                  <div className="mt-1.5"><MentionText text={u.body} me={me} preWrap={preWrap} /></div>
                  <div className="mt-2 flex gap-4 text-xs">
                    <button className="font-medium text-blue-700 hover:underline" onClick={() => { setReplyTo(replyTo === u.id ? null : u.id); setReply(''); }} aria-expanded={replyTo === u.id}>Reply</button>
                    {u.replies.length > 0 && (
                      <button className="flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => setOpen(o => ({ ...o, [u.id]: !o[u.id] }))} aria-expanded={!!open[u.id]}>
                        {open[u.id] ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        {open[u.id] ? 'Hide' : 'Show'} {u.replies.length} {u.replies.length === 1 ? 'reply' : 'replies'}
                      </button>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {open[u.id] && (
                      <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 space-y-3 overflow-hidden border-l-2 pl-4">
                        {u.replies.map(r => (
                          <li key={r.id}>
                            <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">{r.author}</span> · {fmtDateTime(r.at)}</p>
                            <MentionText text={r.body} me={me} preWrap={preWrap} />
                          </li>
                        ))}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                  {replyTo === u.id && (
                    <div className="mt-3 space-y-2">
                      <MentionComposer value={reply} onChange={setReply} onSubmit={() => sendReply(u.id)} autoFocus rows={2} placeholder="Write a reply. Type @ to mention someone." />
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => setReplyTo(null)}>Cancel</Button>
                        <Button size="sm" onClick={() => sendReply(u.id)}>Reply</Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </div>
  );
}
