'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Activity, Building2, Calendar as CalendarIcon, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardList, DollarSign,
  ExternalLink, FileText, Filter, HeartPulse, LayoutList, Mail, MapPin, MessageSquare, Phone, Scan, Send, X,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { EmptyState } from '@/components/layout/page-kit';
import { SERIES } from '../charts';
import { fmtDate, fmtDateTime, fmtMoney, initials } from '../../_mock/data';
import { CATEGORY_META, PRIMARY_PRACTICE, type EventCategory, type TimelineEvent } from '../../_mock/patient';
import { MentionComposer, MentionText } from './mention';
import { RichText, plainToRichText } from '@/components/ui/rich-text';
import { liveFetch } from '../live-api';
import { openLiveFile } from './file-cell';

/** Live mode: events carry their item id, the file ids behind file names, and whether updates can be posted. */
type LiveEvent = TimelineEvent & { itemId?: string; fileIds?: Record<string, string>; canPost?: boolean };
type Person = { id: string; name: string; role: string };
const PrimaryCtx = React.createContext<string>(PRIMARY_PRACTICE.name);
const isHtml = (s: string) => /<\/?[a-z][^>]*>/i.test(s);

const ICON: Record<EventCategory, React.ComponentType<{ className?: string }>> = {
  milestone: ClipboardList, appointment: CalendarIcon, imaging: Scan, physical_therapy: HeartPulse, billing: DollarSign, document: FileText, note: MessageSquare,
};
const STATUSES = ['Completed', 'Scheduled', 'Pending', 'Received', 'Cancelled'] as const;
const DAY = 86400000;

function useIsDesktop() {
  const [d, setD] = React.useState(true);
  React.useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const on = () => setD(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return d;
}

export function TimelineTab({ events: initial, doi, me, multiSource, live }: {
  events: TimelineEvent[]; doi: string; me: string; multiSource: boolean;
  /** Live mode: real people to @mention and the practice shown as the primary source. Posts go to item_updates. */
  live?: { people: Person[]; primary: string };
}) {
  const [events, setEvents] = React.useState<LiveEvent[]>(initial);
  React.useEffect(() => setEvents(initial), [initial]);
  const [applySaved, setApplySaved] = React.useState(true);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [cats, setCats] = React.useState<Set<EventCategory>>(new Set());
  const [stats, setStats] = React.useState<Set<string>>(new Set());
  const [view, setView] = React.useState<'timeline' | 'calendar'>('timeline');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const isDesktop = useIsDesktop();

  const hiddenBySaved = events.filter(e => !e.passesFilter).length;
  const base = events.filter(e => !applySaved || e.passesFilter);
  const visible = base.filter(e =>
    (!from || e.date.slice(0, 10) >= from) &&
    (!to || e.date.slice(0, 10) <= to) &&
    (cats.size === 0 || cats.has(e.category)) &&
    (stats.size === 0 || stats.has(e.status))
  );
  const activeCount = (from ? 1 : 0) + (to ? 1 : 0) + cats.size + stats.size;
  const availableCats = Array.from(new Set(base.map(e => e.category)));
  const availableStatuses = STATUSES.filter(s => base.some(e => e.status === s));
  const selected = events.find(e => e.id === selectedId) || null;
  const clearAll = () => { setFrom(''); setTo(''); setCats(new Set()); setStats(new Set()); };
  const toggle = <T,>(set: Set<T>, v: T, fn: (s: Set<T>) => void) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); fn(n); };

  const visits = events.filter(e => e.category === 'appointment' || e.category === 'physical_therapy');
  const firstVisit = visits.filter(e => e.status === 'Completed')[0];
  const doiT = new Date(doi).getTime();

  const addUpdate = async (eventId: string, body: string, parent?: string) => {
    if (live) {
      const ev = events.find(e => e.id === eventId);
      if (!ev?.itemId) return;
      const html = plainToRichText(body, live.people.map(p => p.name));
      try {
        const r = await liveFetch<{ update?: { id: string; author: string; at: string; body: string }; reply?: { id: string; author: string; at: string; body: string } }>(
          '/updates', 'POST', parent ? { parentId: parent, body: html } : { itemId: ev.itemId, body: html });
        setEvents(es => es.map(e => {
          if (e.id !== eventId) return e;
          if (parent && r.reply) return { ...e, updates: e.updates.map(u => (u.id === parent ? { ...u, replies: [...u.replies, r.reply!] } : u)) };
          if (r.update) return { ...e, updates: [{ ...r.update, replies: [] }, ...e.updates] };
          return e;
        }));
        toast.success(parent ? 'Reply posted' : 'Update posted');
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not post the update.');
      }
      return;
    }
    setEvents(es => es.map(e => {
      if (e.id !== eventId) return e;
      if (parent) return { ...e, updates: e.updates.map(u => (u.id === parent ? { ...u, replies: [...u.replies, { id: `r${Date.now()}`, author: me, at: new Date().toISOString(), body }] } : u)) };
      return { ...e, updates: [{ id: `u${Date.now()}`, author: me, at: new Date().toISOString(), body, replies: [] }, ...e.updates] };
    }));
    toast.success(parent ? 'Reply posted (preview)' : 'Update posted (preview)');
  };

  const detail = selected && <EventDetail event={selected} me={me} multiSource={multiSource} people={live?.people} live={!!live} onClose={() => setSelectedId(null)} onPost={addUpdate} />;

  return (
    <PrimaryCtx.Provider value={live?.primary ?? PRIMARY_PRACTICE.name}>
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Days since injury" value={Math.round((Date.now() - doiT) / DAY).toLocaleString()} />
        <Stat label="Days to first visit" value={firstVisit ? Math.round((new Date(firstVisit.date).getTime() - doiT) / DAY) : '—'} />
        <Stat label="Visits" value={visits.length} />
        <Stat label="Charges on timeline" value={fmtMoney(events.reduce((s, e) => s + (e.cost || 0), 0))} />
      </div>

      {hiddenBySaved > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-secondary-200 bg-secondary-50 px-4 py-2 text-sm text-secondary-800">
          <span>{applySaved ? `Your admin's timeline filter is on. ${hiddenBySaved} event${hiddenBySaved > 1 ? 's are' : ' is'} hidden.` : 'Showing every event. The admin filter is off for you.'}</span>
          <Button size="sm" variant="ghost" onClick={() => setApplySaved(a => !a)}>{applySaved ? 'Show all' : 'Apply filter'}</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant={activeCount ? 'secondary' : 'outline'} size="sm" onClick={() => setFiltersOpen(o => !o)} aria-expanded={filtersOpen}>
          <Filter className="h-3.5 w-3.5" /> Filters
          {activeCount > 0 && <span className="ml-1 rounded-full bg-card px-1.5 text-[11px] tabular text-foreground">{activeCount}</span>}
        </Button>
        {activeCount > 0 && <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={clearAll}>Clear all <X className="h-3.5 w-3.5" /></Button>}
        <p className="text-sm text-muted-foreground">Showing <span className="tabular font-medium text-foreground">{visible.length}</span> of <span className="tabular">{base.length}</span> events</p>
        <div className="ml-auto inline-flex rounded-lg bg-muted p-1 ring-1 ring-inset ring-border/60" role="tablist" aria-label="View">
          {([['timeline', LayoutList, 'Timeline'], ['calendar', CalendarDays, 'Calendar']] as const).map(([v, I, l]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium', view === v ? 'bg-card text-foreground shadow-surface' : 'text-muted-foreground hover:text-foreground')}>
              <I className="h-3.5 w-3.5" /> {l}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-[auto_1fr_1fr]">
              <div className="flex gap-3">
                <div className="space-y-1"><Label htmlFor="tl-from" className="text-xs">From date</Label><Input id="tl-from" type="date" className="h-8 w-36" value={from} onChange={e => setFrom(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="tl-to" className="text-xs">To date</Label><Input id="tl-to" type="date" className="h-8 w-36" value={to} onChange={e => setTo(e.target.value)} /></div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium">Category</p>
                <div className="flex flex-wrap gap-1.5">
                  {availableCats.map(c => (
                    <button key={c} onClick={() => toggle(cats, c, setCats)} aria-pressed={cats.has(c)} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ring-1 ring-inset', cats.has(c) ? CATEGORY_META[c].tone + ' font-medium' : 'bg-card text-slate-600 ring-border hover:bg-muted')}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', CATEGORY_META[c].dot)} /> {CATEGORY_META[c].label}
                      <span className="tabular text-[10px] opacity-70">{base.filter(e => e.category === c).length}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-xs font-medium">Status</p>
                <div className="flex flex-wrap gap-1.5">
                  {availableStatuses.map(s => (
                    <button key={s} onClick={() => toggle(stats, s as string, setStats)} aria-pressed={stats.has(s)} className={cn('rounded-full px-2.5 py-1 text-xs ring-1 ring-inset', stats.has(s) ? 'bg-blue-50 font-medium text-blue-700 ring-blue-600/20' : 'bg-card text-slate-600 ring-border hover:bg-muted')}>
                      {s} <span className="tabular text-[10px] opacity-70">{base.filter(e => e.status === s).length}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={cn('grid gap-4', selected && isDesktop && 'lg:grid-cols-[1fr_320px]')}>
        <div className="min-w-0 space-y-4">
          {visible.length === 0 ? (
            <EmptyState icon={Activity} title={events.length ? 'No events match the selected filters' : 'No timeline events found for this case'} action={activeCount ? <Button size="sm" variant="outline" onClick={clearAll}>Clear filters</Button> : undefined} />
          ) : view === 'timeline' ? (
            <Strip events={visible} selectedId={selectedId} onSelect={setSelectedId} multiSource={multiSource} />
          ) : (
            <CalendarView events={visible} selectedId={selectedId} onSelect={setSelectedId} />
          )}
          {visible.length > 0 && <Charges events={visible} selectedId={selectedId} onSelect={setSelectedId} />}
        </div>
        {selected && isDesktop && <aside className="lg:sticky lg:top-20 lg:self-start">{detail}</aside>}
      </div>
      {!isDesktop && (
        <Sheet open={!!selected} onOpenChange={o => !o && setSelectedId(null)}>
          <SheetContent className="w-full overflow-y-auto p-0 sm:max-w-md">
            <SheetHeader className="sr-only"><SheetTitle>Event details</SheetTitle></SheetHeader>
            {detail}
          </SheetContent>
        </Sheet>
      )}
    </div>
    </PrimaryCtx.Provider>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card px-4 py-2.5 shadow-xs">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular text-lg font-semibold">{value}</p>
    </div>
  );
}

function sourceTone(source: string, primary: string = PRIMARY_PRACTICE.name) {
  return source === primary ? 'bg-blue-50 text-blue-700 ring-blue-600/20' : 'bg-violet-50 text-violet-700 ring-violet-600/20';
}

function Strip({ events, selectedId, onSelect, multiSource }: { events: TimelineEvent[]; selectedId: string | null; onSelect: (id: string) => void; multiSource: boolean }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState(0);
  const [max, setMax] = React.useState(0);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => { setPos(el.scrollLeft); setMax(Math.max(0, el.scrollWidth - el.clientWidth)); };
    upd();
    el.addEventListener('scroll', upd);
    window.addEventListener('resize', upd);
    return () => { el.removeEventListener('scroll', upd); window.removeEventListener('resize', upd); };
  }, [events.length]);
  const by = (d: number) => ref.current?.scrollBy({ left: d, behavior: 'smooth' });
  const primary = React.useContext(PrimaryCtx);

  return (
    <div className="rounded-xl border bg-card p-4 shadow-surface">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[15px] font-semibold">Case timeline</p>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => by(-300)} disabled={pos <= 0} aria-label="Scroll left"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => by(300)} disabled={pos >= max - 1} aria-label="Scroll right"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div
        ref={ref}
        className="flex items-stretch overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onKeyDown={e => {
          const i = events.findIndex(x => x.id === selectedId);
          if (e.key === 'ArrowRight') onSelect(events[Math.min(events.length - 1, i + 1)].id);
          if (e.key === 'ArrowLeft') onSelect(events[Math.max(0, i - 1)].id);
        }}
      >
        {events.map((e, i) => {
          const Icon = ICON[e.category];
          const gap = i > 0 ? Math.round((new Date(e.date).getTime() - new Date(events[i - 1].date).getTime()) / DAY) : null;
          const sel = e.id === selectedId;
          return (
            <React.Fragment key={e.id}>
              {gap !== null && (
                <div className="flex w-14 shrink-0 flex-col items-center justify-center" aria-hidden>
                  <span className="text-[10px] tabular text-muted-foreground">{gap}d</span>
                  <span className="mt-1 w-full border-t-2 border-dashed border-slate-200" />
                </div>
              )}
              <button
                onClick={() => onSelect(e.id)}
                aria-pressed={sel}
                className={cn(
                  'w-56 shrink-0 rounded-xl border bg-card p-3 text-left transition-[border-color,box-shadow,transform] hover:border-blue-200 hover:shadow-raised',
                  sel && 'border-blue-400 shadow-raised ring-2 ring-blue-200 motion-safe:scale-[1.02]'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset', CATEGORY_META[e.category].tone)}>
                    <Icon className="h-3 w-3" /> {e.category === 'milestone' ? e.title : CATEGORY_META[e.category].label}
                  </span>
                  {e.updates.length > 0 && <span className="flex items-center gap-0.5 text-[11px] text-muted-foreground"><MessageSquare className="h-3 w-3" />{e.updates.length}</span>}
                </div>
                <p className="mt-2 text-xs tabular text-muted-foreground">{fmtDate(e.date)}</p>
                <p className="truncate text-sm font-semibold">{e.title}</p>
                {e.facility && <p className="truncate text-xs text-slate-600">{e.facility.name}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {multiSource && <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset', sourceTone(e.source, primary))}>{e.source}</span>}
                  <span className="text-[11px] text-slate-600">{e.status}</span>
                  {!!e.cost && <span className="ml-auto text-xs font-semibold tabular text-emerald-700">{fmtMoney(e.cost)}</span>}
                </div>
                {e.custom?.some(c => c.file) && <p className="mt-1 text-[11px] text-muted-foreground">{e.custom.filter(c => c.file).length} file</p>}
              </button>
            </React.Fragment>
          );
        })}
      </div>
      {max > 0 && (
        <input
          type="range"
          min={0}
          max={max}
          value={pos}
          onChange={e => { if (ref.current) ref.current.scrollLeft = Number(e.target.value); }}
          className="mt-2 h-1.5 w-full cursor-pointer accent-secondary-500"
          aria-label="Scroll the timeline"
        />
      )}
    </div>
  );
}

function CalendarView({ events, selectedId, onSelect }: { events: TimelineEvent[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const first = events[0] ? new Date(events[0].date) : new Date();
  const [month, setMonth] = React.useState(new Date(first.getFullYear(), first.getMonth(), 1));
  const [selDay, setSelDay] = React.useState<string | null>(null);
  const start = new Date(month);
  start.setDate(1 - month.getDay());
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const byDay = (d: Date) => events.filter(e => key(new Date(e.date)) === key(d));
  const today = key(new Date());
  const cats = Array.from(new Set(events.map(e => e.category)));

  return (
    <div className="rounded-xl border bg-card p-4 shadow-surface">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-[15px] font-semibold">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</p>
        <div className="flex gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="bg-slate-50 px-2 py-1.5 font-medium text-slate-600">{d}</div>)}
        {days.map(d => {
          const evs = byDay(d);
          const k = key(d);
          return (
            <div
              key={k}
              onClick={() => setSelDay(k)}
              className={cn('min-h-[84px] cursor-default bg-card p-1.5', d.getMonth() !== month.getMonth() && 'bg-slate-50/60 text-muted-foreground', selDay === k && 'ring-2 ring-inset ring-blue-300')}
            >
              <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full tabular', k === today && 'ring-1 ring-secondary-500')}>{d.getDate()}</span>
              <div className="mt-1 space-y-0.5">
                {evs.slice(0, 3).map(e => (
                  <button key={e.id} onClick={ev => { ev.stopPropagation(); onSelect(e.id); }} className={cn('block w-full truncate rounded px-1 py-0.5 text-left text-[11px] ring-1 ring-inset', CATEGORY_META[e.category].tone, selectedId === e.id && 'font-semibold')}>
                    {e.title}
                  </button>
                ))}
                {evs.length > 3 && (
                  <Popover>
                    <PopoverTrigger asChild><button className="text-[11px] text-blue-700 hover:underline">+{evs.length - 3} more</button></PopoverTrigger>
                    <PopoverContent className="w-56 p-1">
                      {evs.map(e => <button key={e.id} onClick={() => onSelect(e.id)} className="block w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-accent">{e.title}</button>)}
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {cats.map(c => <span key={c} className="flex items-center gap-1.5 text-xs text-slate-600"><span className={cn('h-2 w-2 rounded-full', CATEGORY_META[c].dot)} /> {CATEGORY_META[c].label}</span>)}
      </div>
    </div>
  );
}

function Charges({ events, selectedId, onSelect }: { events: TimelineEvent[]; selectedId: string | null; onSelect: (id: string) => void }) {
  let run = 0;
  const data = events.filter(e => e.cost).map(e => ({ id: e.id, label: fmtDate(e.date).replace(/, \d{4}$/, ''), title: e.title, charge: e.cost!, total: (run += e.cost!) }));
  const total = run;
  const sel = data.find(d => d.id === selectedId);
  const bySource = Array.from(new Set(events.map(e => e.source))).map(s => ({ s, v: events.filter(e => e.source === s).reduce((a, e) => a + (e.cost || 0), 0) }));
  const byCat = Array.from(new Set(events.filter(e => e.cost).map(e => e.category)));
  if (!data.length) return null;
  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4 shadow-surface md:grid-cols-[1fr_220px]">
      <div>
        <div className="mb-2 flex items-end justify-between">
          <div>
            <p className="text-[15px] font-semibold">Accumulated charges</p>
            <p className="text-xs text-muted-foreground">{sel ? `Running total at ${sel.title}` : 'Click a point to open that event'}</p>
          </div>
          <p className="tabular text-2xl font-semibold">{fmtMoney(sel ? sel.total : total)}</p>
        </div>
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={data} onClick={(s: any) => { const id = s?.activePayload?.[0]?.payload?.id; if (id) onSelect(id); }} margin={{ left: 0, right: 8, top: 8 }}>
            <defs>
              <linearGradient id="tlCharges" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={SERIES[1]} stopOpacity={0.25} />
                <stop offset="100%" stopColor={SERIES[1]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#64748B" />
            <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="#64748B" width={56} tickFormatter={v => `$${Math.round(v / 1000)}k`} />
            <RTooltip formatter={(v: number, n: string) => [fmtMoney(v), n === 'total' ? 'Running total' : 'Charge']} labelFormatter={(l, p: any) => p?.[0]?.payload?.title || l} />
            <Area type="monotone" dataKey="total" stroke={SERIES[1]} strokeWidth={2} fill="url(#tlCharges)" activeDot={{ r: 5, cursor: 'pointer' }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-slate-600">Charges by source</p>
        <ul className="space-y-2">
          {bySource.map((b, i) => (
            <li key={b.s}>
              <div className="flex justify-between text-xs"><span className="truncate">{b.s}</span><span className="tabular">{total ? Math.round((b.v / total) * 100) : 0}%</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${total ? (b.v / total) * 100 : 0}%`, background: SERIES[i % SERIES.length] }} /></div>
              <p className="mt-0.5 text-xs tabular text-muted-foreground">{fmtMoney(b.v)}</p>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-1">
          {byCat.map(c => <span key={c} className={cn('rounded px-1.5 py-0.5 text-[10px] ring-1 ring-inset', CATEGORY_META[c].tone)}>{CATEGORY_META[c].label}</span>)}
        </div>
      </div>
    </div>
  );
}

function EventDetail({ event: e, me, multiSource, people, live, onClose, onPost }: {
  event: LiveEvent; me: string; multiSource: boolean; people?: Person[]; live: boolean; onClose: () => void; onPost: (id: string, body: string, parent?: string) => void;
}) {
  const Icon = ICON[e.category];
  const primary = React.useContext(PrimaryCtx);
  const canPost = !live || e.canPost !== false;
  const body = (text: string) => (isHtml(text) ? <RichText html={text} me={me} /> : <MentionText text={text} me={me} />);
  const [draft, setDraft] = React.useState('');
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const [replyTo, setReplyTo] = React.useState<string | null>(null);
  const [reply, setReply] = React.useState('');
  const post = () => { if (!draft.trim()) { toast.error('Please enter update text'); return; } onPost(e.id, draft.trim()); setDraft(''); };
  const fileLink = (f: string) => (
    <button key={f} onClick={() => (live && e.fileIds?.[f] ? openLiveFile(e.fileIds[f]) : toast(`Opening ${f} in a new tab (preview)`))} className="flex items-center gap-1.5 text-xs text-blue-700 hover:underline"><FileText className="h-3 w-3" /> {f} <ExternalLink className="h-3 w-3" /></button>
  );
  return (
    <motion.div key={e.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="rounded-xl border bg-card shadow-surface">
      <div className="flex items-start gap-3 border-b p-4">
        <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', CATEGORY_META[e.category].tone)}><Icon className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-tight">{e.title}</p>
          <p className="text-xs tabular text-muted-foreground">{fmtDate(e.date)} · {e.status}</p>
          {multiSource && <span className={cn('mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset', sourceTone(e.source, primary))}>{e.source}</span>}
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Close details"><X className="h-4 w-4" /></Button>
      </div>
      <div className="space-y-4 p-4 text-sm">
        {e.facility && (
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Facility</p>
            <p className="flex items-center gap-1.5 font-medium"><Building2 className="h-3.5 w-3.5 text-slate-500" /> {e.facility.name}</p>
            {e.facility.provider && <p className="text-xs text-slate-600">{e.facility.provider}</p>}
            {e.facility.address && <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3 w-3" /> {e.facility.address}</p>}
            {e.facility.phone && <p className="flex items-center gap-1.5 text-xs text-slate-600"><Phone className="h-3 w-3" /> {e.facility.phone}</p>}
            {e.facility.email && <p className="flex items-center gap-1.5 text-xs text-slate-600"><Mail className="h-3 w-3" /> {e.facility.email}</p>}
          </div>
        )}
        {(e.bills || e.records || e.custom) && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Documentation</p>
            {e.bills && (
              <div>
                <p className="flex items-center gap-2 text-xs">Bills <Badge variant={e.bills.received ? 'success' : 'warning'}>{e.bills.received ? 'Received' : 'Pending'}</Badge></p>
                <div className="mt-1 space-y-0.5">{e.bills.files.map(fileLink)}</div>
              </div>
            )}
            {e.records && (
              <div>
                <p className="flex items-center gap-2 text-xs">Records <Badge variant={e.records.received ? 'success' : 'warning'}>{e.records.received ? 'Received' : 'Pending'}</Badge></p>
                <div className="mt-1 space-y-0.5">{e.records.files.map(fileLink)}</div>
              </div>
            )}
            {e.custom?.map(c => (
              <div key={c.label} className="flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{c.label}</span>{c.file ? fileLink(c.value) : <span className="text-right">{c.value}</span>}</div>
            ))}
          </div>
        )}
        {!!e.cost && (
          <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800"><span className="text-xs">Cost</span><span className="tabular font-semibold">{fmtMoney(e.cost)}</span></div>
        )}

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Updates</p>
          {e.updates.length === 0 && <p className="text-xs text-muted-foreground">No updates yet</p>}
          <ul className="space-y-3">
            {e.updates.map(u => (
              <li key={u.id} className="rounded-lg border p-2.5">
                <div className="mb-1 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700">{initials(u.author)}</span>
                  <span className="text-xs font-medium">{u.author}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">{fmtDateTime(u.at)}</span>
                </div>
                {body(u.body)}
                <div className="mt-1.5 flex gap-3 text-xs">
                  {canPost && <button className="text-blue-700 hover:underline" onClick={() => { setReplyTo(replyTo === u.id ? null : u.id); setReply(''); }}>Reply</button>}
                  {u.replies.length > 0 && (
                    <button className="flex items-center gap-0.5 text-muted-foreground hover:text-foreground" onClick={() => setOpen(o => ({ ...o, [u.id]: !o[u.id] }))} aria-expanded={!!open[u.id]}>
                      {open[u.id] ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />} {u.replies.length} {u.replies.length === 1 ? 'reply' : 'replies'}
                    </button>
                  )}
                </div>
                {open[u.id] && (
                  <ul className="mt-2 space-y-2 border-l-2 pl-3">
                    {u.replies.map(rp => <li key={rp.id}><p className="text-[11px] text-muted-foreground"><span className="font-medium text-foreground">{rp.author}</span> · {fmtDateTime(rp.at)}</p>{body(rp.body)}</li>)}
                  </ul>
                )}
                {replyTo === u.id && (
                  <div className="mt-2 space-y-1.5">
                    <MentionComposer value={reply} onChange={setReply} rows={2} autoFocus people={people} placeholder="Write a reply" onSubmit={() => { if (reply.trim()) { onPost(e.id, reply.trim(), u.id); setReplyTo(null); setOpen(o => ({ ...o, [u.id]: true })); } }} />
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setReplyTo(null)}>Cancel</Button>
                      <Button size="sm" disabled={!reply.trim()} onClick={() => { onPost(e.id, reply.trim(), u.id); setReplyTo(null); setOpen(o => ({ ...o, [u.id]: true })); }}>Reply</Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {canPost && (
            <div className="mt-3 space-y-1.5">
              <MentionComposer value={draft} onChange={setDraft} rows={2} onSubmit={post} people={people} placeholder="Add an update to this event" />
              <div className="flex justify-end"><Button size="sm" onClick={post}><Send className="h-3.5 w-3.5" /> Post update</Button></div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
