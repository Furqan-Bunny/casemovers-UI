'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity, ArrowDown, ArrowUp, Briefcase, Building2, ChevronDown, Clock, DollarSign, FileText, Hash, Heart, Layers, Mail, PieChart, Plus, Search,
  Shield, Trash2, User, X, LineChart, List, Gauge, AlertTriangle, BarChart3, Users, CalendarDays, GripVertical,
} from 'lucide-react';
import { DropLine, dragSource, dropTarget, placeInList, placeKey, useDnd, type DropPos } from '@/components/builder/dnd';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/layout/page-kit';
import type { SColumn } from '../../_mock/users';
import { NOT_EDITABLE, SUMMABLE, boardMeta, emptyRules, newWidget, uid, type BoardState, type OverviewSection, type SettingsState, type TimelineMap, type Widget } from './settings-model';
import { ColumnSelect, FilterRules, FormatPopover, LogicToggle, Note } from './settings-shared';

type Upd<K extends keyof SettingsState> = (v: SettingsState[K]) => void;

const COLOR_CLS: Record<string, string> = {
  blue: 'bg-blue-600', purple: 'bg-violet-600', amber: 'bg-amber-500', teal: 'bg-secondary-600', green: 'bg-emerald-600', red: 'bg-rose-600', orange: 'bg-orange-500', indigo: 'bg-indigo-600',
};
const COLOR_SOFT: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-700', purple: 'bg-violet-50 text-violet-700', amber: 'bg-amber-50 text-amber-700', teal: 'bg-secondary-50 text-secondary-700', green: 'bg-emerald-50 text-emerald-700', red: 'bg-rose-50 text-rose-700', orange: 'bg-orange-50 text-orange-700', indigo: 'bg-indigo-50 text-indigo-700',
};
export const COLORS = Object.keys(COLOR_CLS);

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  person: User, document: FileText, briefcase: Briefcase, building: Building2, dollar: DollarSign, heart: Heart, activity: Activity, shield: Shield, clock: Clock, hash: Hash, layers: Layers, mail: Mail,
  chart: PieChart, users: Users, calendar: CalendarDays, gauge: Gauge, bars: BarChart3, list: List,
};
const OVERVIEW_ICONS_ADMIN = ['person', 'document', 'briefcase', 'building', 'dollar', 'heart', 'activity', 'shield', 'clock', 'hash', 'layers', 'mail'];
const OVERVIEW_ICONS_MEDICAL = ['person', 'document', 'briefcase', 'building', 'activity', 'shield', 'clock', 'hash', 'layers'];
const WIDGET_ICONS = ['hash', 'users', 'briefcase', 'dollar', 'calendar', 'clock', 'document', 'activity', 'chart', 'bars', 'gauge', 'heart'];

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const boardsCols = (boards: BoardState[], id: string): SColumn[] => (boards.some(b => b.id === id) ? boardMeta(id).columns : []);

/* ================= Updates ================= */

export function UpdatesBody({ value, onChange }: { value: SettingsState['updates']; onChange: Upd<'updates'> }) {
  const [tag, setTag] = React.useState('');
  const add = (t: string) => {
    const v = (t.startsWith('@') ? t : '@' + t).trim().toLowerCase();
    if (v.length > 1 && !value.tags.includes(v)) onChange({ ...value, tags: [...value.tags, v] });
    setTag('');
  };
  if (!value.enabled) return <p className="text-sm text-muted-foreground">Off. The Updates tab is hidden on the patient page.</p>;
  return (
    <div className="space-y-4">
      <div className="max-w-sm space-y-1.5">
        <Label className="text-xs">Visibility mode</Label>
        <Select value={value.mode} onValueChange={v => onChange({ ...value, mode: v as 'all' | 'tagged' })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All updates: show every update</SelectItem>
            <SelectItem value="tagged">Tagged only: show updates with specific tags</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {value.mode === 'tagged' && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Only updates containing these tags are visible to this user.</p>
          <div className="flex max-w-md gap-2">
            <Input value={tag} onChange={e => setTag(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add(tag))} placeholder="Enter tag (e.g. @public)" />
            <Button type="button" variant="outline" onClick={() => add(tag)} disabled={!tag.trim()}><Plus className="h-4 w-4" /> Add tag</Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {value.tags.map(t => (
              <Badge key={t} variant="info" className="gap-1 pr-1">
                {t}
                <button type="button" aria-label={`Remove ${t}`} className="rounded p-0.5 hover:bg-blue-100" onClick={() => onChange({ ...value, tags: value.tags.filter(x => x !== t) })}><X className="h-3 w-3" /></button>
              </Badge>
            ))}
          </div>
          {!value.tags.length && <Note tone="amber" icon={AlertTriangle}>No tags added. Add at least one tag or this user sees no updates.</Note>}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Quick add:</span>
            {['@public', '@internal', '@provider', '@attorney'].filter(t => !value.tags.includes(t)).map(t => (
              <Button key={t} type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => add(t)}>{t}</Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= Timeline ================= */

export function TimelineBody({ value, onChange, boards, isAdmin }: { value: SettingsState['timeline']; onChange: Upd<'timeline'>; boards: BoardState[]; isAdmin: boolean }) {
  if (!value.enabled) return <p className="text-sm text-muted-foreground">Off. The Timeline tab is hidden on the patient page.</p>;
  const included = boards.filter(b => value.include[b.id]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={value.caseCreated} onCheckedChange={v => onChange({ ...value, caseCreated: !!v })} /> Case created <Badge variant="brand" className="px-1.5 py-0 text-[10px]">Milestone</Badge></label>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={value.notes} onCheckedChange={v => onChange({ ...value, notes: !!v })} /> Notes and updates <Badge variant="info" className="px-1.5 py-0 text-[10px]">Activity</Badge></label>
      </div>
      <div>
        <p className="mb-2 text-xs font-medium">Include board data in the timeline</p>
        {boards.length === 0 ? (
          isAdmin ? <p className="text-xs text-muted-foreground">Add boards to configure which ones appear in the timeline.</p> : null
        ) : (
          <div className="flex flex-wrap gap-3">
            {boards.map(b => (
              <label key={b.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={!!value.include[b.id]}
                  onCheckedChange={v => {
                    const mapping = { ...value.mapping };
                    if (!v) delete mapping[b.id];
                    onChange({ ...value, include: { ...value.include, [b.id]: !!v }, mapping });
                  }}
                />
                {b.label || boardMeta(b.id).name} <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">Board</Badge>
              </label>
            ))}
          </div>
        )}
        {boards.length > 0 && !included.length && <div className="mt-2"><Note tone="amber">No boards selected for the timeline. Only milestones and notes will appear.</Note></div>}
      </div>
      {included.map(b => {
        const cols = boardMeta(b.id).columns;
        const m: TimelineMap = value.mapping[b.id] || { date: '', status: '', charges: '', category: '', bills: '', records: '' };
        const setM = (p: Partial<TimelineMap>) => onChange({ ...value, mapping: { ...value.mapping, [b.id]: { ...m, ...p } } });
        const custom = value.custom[b.id] || [];
        const setCustom = (c: typeof custom) => onChange({ ...value, custom: { ...value.custom, [b.id]: c } });
        const byType = (types: string[], extra?: (c: SColumn) => boolean) => cols.filter(c => types.includes(c.type) || extra?.(c));
        return (
          <div key={b.id} className="space-y-4 rounded-lg border bg-slate-50/50 p-4">
            <p className="text-sm font-semibold">{b.label || boardMeta(b.id).name}</p>
            <div>
              <p className="mb-2 text-xs font-medium">Card field mapping</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {([
                  ['date', 'Date', byType(['date']), 'Auto-detect'],
                  ['status', 'Status', byType(['status']), 'None'],
                  ['charges', 'Charges', byType(['numbers', 'formula', 'text']), 'None'],
                  ['category', 'Category', byType(['status', 'text', 'dropdown']), 'Auto'],
                  ['bills', 'Bills file', byType(['file', 'link'], c => /bill/i.test(c.title)), 'None'],
                  ['records', 'Records file', byType(['file', 'link'], c => /record/i.test(c.title)), 'None'],
                ] as const).map(([k, label, opts, none]) => (
                  <div key={k} className="grid grid-cols-[90px_1fr] items-center gap-2">
                    <Label className="text-xs text-muted-foreground">{label}</Label>
                    <ColumnSelect columns={[...opts]} value={m[k]} onChange={v => setM({ [k]: v } as Partial<TimelineMap>)} none={none} />
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium">Custom fields ({custom.length})</p>
                <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => setCustom([...custom, { id: uid('cf'), label: '', column: '' }])}><Plus className="h-3.5 w-3.5" /> Add field</Button>
              </div>
              {!custom.length && <p className="text-xs text-muted-foreground">Add extra fields (e.g. Provider, Insurance) to show on timeline cards.</p>}
              <div className="space-y-2">
                {custom.map(f => (
                  <div key={f.id} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <Input className="h-8 text-xs" value={f.label} onChange={e => setCustom(custom.map(x => (x.id === f.id ? { ...x, label: e.target.value } : x)))} placeholder="Field label" />
                    <ColumnSelect columns={cols} value={f.column} onChange={column => setCustom(custom.map(x => (x.id === f.id ? { ...x, column } : x)))} placeholder="Select column" />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" aria-label="Remove field" onClick={() => setCustom(custom.filter(x => x.id !== f.id))}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium">Filters</p>
              <FilterRules
                value={value.filters[b.id] || emptyRules()}
                onChange={f => onChange({ ...value, filters: { ...value.filters, [b.id]: f } })}
                columns={cols}
                context="timeline"
                valuePicker={isAdmin}
                empty="No filters. Every item from this board appears in the timeline."
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ================= Overview tab ================= */

export function OverviewBody({ value, onChange, boards, isAdmin }: { value: SettingsState['overview']; onChange: Upd<'overview'>; boards: BoardState[]; isAdmin: boolean }) {
  if (!value.enabled) return <p className="text-sm text-muted-foreground">Off. The patient page opens on the first board tab instead.</p>;
  if (!boards.length) return <Note tone="amber">Add boards first to configure Overview fields.</Note>;
  const setSec = (id: string, p: Partial<OverviewSection>) => onChange({ ...value, sections: value.sections.map(s => (s.id === id ? { ...s, ...p } : s)) });
  const moveSec = (i: number, d: -1 | 1) => {
    const a = [...value.sections];
    [a[i], a[i + d]] = [a[i + d], a[i]];
    onChange({ ...value, sections: a });
  };
  const placeSec = (id: string, targetId: string, pos: DropPos) => {
    const moving = value.sections.find(x => x.id === id);
    if (moving && id !== targetId) onChange({ ...value, sections: placeInList(value.sections, moving, targetId, pos) });
  };
  const icons = isAdmin ? OVERVIEW_ICONS_ADMIN : OVERVIEW_ICONS_MEDICAL;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Only the fields you pick are shown (HIPAA: nothing else from the boards appears).</p>
      {value.sections.length === 0 && <EmptyState icon={Layers} title="No sections configured yet" description="Add sections to organize the patient overview." />}
      {value.sections.map((s, i) => (
        <OverviewSectionCard key={s.id} s={s} i={i} n={value.sections.length} boards={boards} icons={icons} isAdmin={isAdmin} set={p => setSec(s.id, p)} move={d => moveSec(i, d)} place={placeSec} remove={() => onChange({ ...value, sections: value.sections.filter(x => x.id !== s.id) })} />
      ))}
      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed"
        onClick={() => onChange({ ...value, sections: [...value.sections, { id: `section-${Date.now()}`, title: '', icon: 'document', color: COLORS[value.sections.length % COLORS.length], expanded: true, fields: [], labels: {}, filters: {} }] })}
      >
        <Plus className="h-4 w-4" /> Add section
      </Button>
    </div>
  );
}

function OverviewSectionCard({ s, i, n, boards, icons, isAdmin, set, move, place, remove }: { s: OverviewSection; i: number; n: number; boards: BoardState[]; icons: string[]; isAdmin: boolean; set: (p: Partial<OverviewSection>) => void; move: (d: -1 | 1) => void; place: (id: string, targetId: string, pos: DropPos) => void; remove: () => void }) {
  const [q, setQ] = React.useState('');
  const dnd = useDnd();
  const secKey = `ovsec:${s.id}`;
  const fieldKind = `ovfield:${s.id}`;
  const Icon = ICONS[s.icon] || FileText;
  const keyTitle = (k: string) => {
    const [bid, cid] = k.split(':');
    const c = boardMeta(bid).columns.find(x => x.id === cid);
    return { board: boardMeta(bid).name, title: c?.title || cid, type: c?.type || '', cols: boardMeta(bid).columns };
  };
  const toggle = (k: string, on: boolean) => {
    const filters = { ...s.filters };
    if (!on) delete filters[k];
    set({ fields: on ? [...s.fields, k] : s.fields.filter(x => x !== k), filters });
  };
  const moveField = (j: number, d: -1 | 1) => {
    const a = [...s.fields];
    [a[j], a[j + d]] = [a[j + d], a[j]];
    set({ fields: a });
  };
  return (
    <div {...dropTarget({ key: secKey, accept: ['ovsec'], onDrop: (pl, pos) => place(pl.id, s.id, pos) })}
      className={cn('relative rounded-lg border', dnd.payload?.kind === 'ovsec' && dnd.payload.id === s.id && 'opacity-40')}>
      <DropLine show={dnd.overKey === secKey} pos={dnd.pos} />
      <div className="flex items-center gap-2 px-3 py-2">
        <span {...dragSource({ kind: 'ovsec', id: s.id })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag section" title="Drag to reorder"><GripVertical className="h-4 w-4" /></span>
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', COLOR_SOFT[s.color])}><Icon className="h-4 w-4" /></span>
        <Input className="h-8 flex-1" value={s.title} onChange={e => set({ title: e.target.value })} placeholder="Section title (e.g. Patient information)" />
        <Badge variant="neutral" className="tabular">{s.fields.length} fields</Badge>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => move(-1)} aria-label="Move section up"><ArrowUp className="h-3.5 w-3.5" /></Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === n - 1} onClick={() => move(1)} aria-label="Move section down"><ArrowDown className="h-3.5 w-3.5" /></Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => set({ expanded: !s.expanded })} aria-label={s.expanded ? 'Collapse section' : 'Expand section'}><ChevronDown className={cn('h-4 w-4 transition-transform', s.expanded && 'rotate-180')} /></Button>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" onClick={remove} aria-label="Delete section"><Trash2 className="h-3.5 w-3.5" /></Button>
      </div>
      <AnimatePresence initial={false}>
        {s.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.16 }} className="overflow-hidden">
            <div className="space-y-4 border-t p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Icon</Label>
                  <Select value={s.icon} onValueChange={icon => set({ icon })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>{icons.map(k => { const I = ICONS[k]; return <SelectItem key={k} value={k}><span className="flex items-center gap-2"><I className="h-3.5 w-3.5" /> {cap(k)}</span></SelectItem>; })}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Colour</Label>
                  <Select value={s.color} onValueChange={color => set({ color })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>{COLORS.map(c => <SelectItem key={c} value={c}><span className="flex items-center gap-2"><span className={cn('h-3 w-3 rounded-full', COLOR_CLS[c])} /> {cap(c)}</span></SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-medium">Select fields for this section</p>
                  {isAdmin && (
                    <div className="relative mb-2">
                      <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input className="h-8 pl-8 text-xs" value={q} onChange={e => setQ(e.target.value)} placeholder="Search columns" />
                    </div>
                  )}
                  <div className="subtle-scroll h-48 overflow-y-auto rounded-md border p-2">
                    {boards.map(b => {
                      const cols = boardMeta(b.id).columns.filter(c => !q || `${c.title} ${c.type}`.toLowerCase().includes(q.toLowerCase()));
                      if (!cols.length) return null;
                      return (
                        <div key={b.id} className="mb-2">
                          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{b.label || boardMeta(b.id).name}</p>
                          {cols.map(c => {
                            const k = `${b.id}:${c.id}`;
                            return (
                              <label key={k} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-slate-50">
                                <Checkbox checked={s.fields.includes(k)} onCheckedChange={v => toggle(k, !!v)} />
                                {c.title} <span className="text-xs text-muted-foreground">({c.type})</span>
                              </label>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Selected fields ({s.fields.length}): rename and order</p>
                  {!s.fields.length && <p className="text-xs text-muted-foreground">Tick fields on the left.</p>}
                  <ol className="space-y-1.5">
                    {s.fields.map((k, j) => {
                      const t = keyTitle(k);
                      return (
                        <li key={k}
                          {...dropTarget({ key: `${fieldKind}:${k}`, accept: [fieldKind], onDrop: (pl, pos) => pl.id !== k && set({ fields: placeKey(s.fields, pl.id, k, pos) }) })}
                          className={cn('relative flex items-center gap-2 rounded-md border px-2 py-1', dnd.payload?.kind === fieldKind && dnd.payload.id === k && 'opacity-40')}>
                          <DropLine show={dnd.overKey === `${fieldKind}:${k}`} pos={dnd.pos} />
                          <span {...dragSource({ kind: fieldKind, id: k })} className="cursor-grab rounded text-slate-300 hover:text-slate-500 active:cursor-grabbing" aria-label="Drag field" title="Drag to reorder"><GripVertical className="h-3.5 w-3.5" /></span>
                          <span className="w-4 text-right text-xs tabular text-muted-foreground">{j + 1}</span>
                          <div className="min-w-0 flex-1">
                            <Input className="h-7 text-xs" value={s.labels[k] || ''} onChange={e => set({ labels: { ...s.labels, [k]: e.target.value } })} placeholder={`Rename (default: ${t.title})`} />
                            <p className="mt-0.5 text-[10px] text-muted-foreground">{t.board} · {t.type}</p>
                          </div>
                          <Button type="button" variant="ghost" size="icon" className="h-6 w-6" disabled={j === 0} onClick={() => moveField(j, -1)} aria-label="Up"><ArrowUp className="h-3 w-3" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-6 w-6" disabled={j === s.fields.length - 1} onClick={() => moveField(j, 1)} aria-label="Down"><ArrowDown className="h-3 w-3" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-rose-700" onClick={() => toggle(k, false)} aria-label="Remove"><X className="h-3 w-3" /></Button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
              {s.fields.length > 0 && (
                <div>
                  <p className="text-xs font-medium">Field filters (optional)</p>
                  <p className="mb-2 text-xs text-muted-foreground">Restrict which rows count toward a field's value. E.g. sum Total charges only for appointments where "Patient seen" is checked.</p>
                  <div className="space-y-3">
                    {s.fields.map(k => {
                      const t = keyTitle(k);
                      return (
                        <div key={k} className="rounded-md bg-slate-50/70 p-2.5">
                          <p className="mb-1.5 text-xs font-medium">{t.board}: {s.labels[k] || t.title}</p>
                          <FilterRules value={s.filters[k] || emptyRules()} onChange={f => set({ filters: { ...s.filters, [k]: f } })} columns={t.cols} context="overview" valuePicker={isAdmin} empty="No filter. All rows count toward this field." />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ================= Widgets ================= */

export function WidgetsBody({ value, onChange, boards, isAdmin }: { value: SettingsState['widgets']; onChange: Upd<'widgets'>; boards: BoardState[]; isAdmin: boolean }) {
  if (!value.enabled) return <p className="text-sm text-muted-foreground">Off. Users see the standard home cards for their role.</p>;
  const setW = (id: string, p: Partial<Widget>) => onChange({ ...value, items: value.items.map(w => (w.id === id ? { ...w, ...p } : w)) });
  const move = (i: number, d: -1 | 1) => {
    const a = [...value.items];
    [a[i], a[i + d]] = [a[i + d], a[i]];
    onChange({ ...value, items: a });
  };
  const place = (id: string, targetId: string, pos: DropPos) => {
    const moving = value.items.find(x => x.id === id);
    if (moving && id !== targetId) onChange({ ...value, items: placeInList(value.items, moving, targetId, pos) });
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Metric cards and charts on the dashboard home page.</p>
      {value.items.length === 0 && <EmptyState icon={Gauge} title="No widgets configured yet" description="Add your first widget below." />}
      {value.items.map((w, i) => (
        <WidgetCard key={w.id} w={w} i={i} n={value.items.length} boards={boards} isAdmin={isAdmin} set={p => setW(w.id, p)} move={d => move(i, d)} place={place} remove={() => onChange({ ...value, items: value.items.filter(x => x.id !== w.id) })} />
      ))}
      <Button type="button" variant="outline" className="w-full border-dashed" disabled={!boards.length} onClick={() => onChange({ ...value, items: [...value.items, { ...newWidget(value.items.length), expanded: true }] })}>
        <Plus className="h-4 w-4" /> Add widget
      </Button>
      {!boards.length && <Note tone="amber">Add boards first to configure widgets.</Note>}
    </div>
  );
}

const TYPE_LABEL: Record<Widget['type'], string> = { count: 'Metric card', list: 'Items list', pie_chart: 'Pie chart', line_chart: 'Line chart' };
const TYPE_ICON: Record<Widget['type'], React.ComponentType<{ className?: string }>> = { count: Hash, list: List, pie_chart: PieChart, line_chart: LineChart };

function WidgetCard({ w, i, n, boards, isAdmin, set, move, place, remove }: { w: Widget; i: number; n: number; boards: BoardState[]; isAdmin: boolean; set: (p: Partial<Widget>) => void; move: (d: -1 | 1) => void; place: (id: string, targetId: string, pos: DropPos) => void; remove: () => void }) {
  const dnd = useDnd();
  const wKey = `fwidget:${w.id}`;
  const cols = boardsCols(boards, w.board);
  const numeric = cols.filter(c => SUMMABLE.includes(c.type));
  const shown = w.display.length ? cols.filter(c => w.display.includes(c.id)) : [];
  const TIcon = TYPE_ICON[w.type];
  const WIcon = ICONS[w.icon] || Hash;
  const missingBoard = !!w.board && !boards.some(b => b.id === w.board);
  const toggleIn = (key: 'display' | 'editable' | 'fileCols', id: string, on: boolean) => {
    const next: Partial<Widget> = { [key]: on ? [...w[key], id] : w[key].filter(x => x !== id) };
    if (key === 'display' && !on) Object.assign(next, { editable: w.editable.filter(x => x !== id), fileCols: w.fileCols.filter(x => x !== id) });
    set(next);
  };
  const checklist = (key: 'display' | 'editable' | 'fileCols', list: SColumn[], badge: string) => (
    <div>
      <div className="mb-1 flex items-center gap-2"><Badge variant="neutral" className="tabular">{w[key].length} {badge}</Badge></div>
      <div className="subtle-scroll max-h-[140px] overflow-y-auto rounded-md border p-2">
        {list.length === 0 ? <p className="text-xs text-muted-foreground">No columns available</p> : list.map(c => (
          <label key={c.id} className="flex items-center gap-2 py-0.5 text-sm">
            <Checkbox checked={w[key].includes(c.id)} onCheckedChange={v => toggleIn(key, c.id, !!v)} /> {c.title} <span className="text-xs text-muted-foreground">({c.type})</span>
          </label>
        ))}
      </div>
    </div>
  );
  return (
    <div {...dropTarget({ key: wKey, accept: ['fwidget'], onDrop: (pl, pos) => place(pl.id, w.id, pos) })}
      className={cn('relative rounded-lg border', dnd.payload?.kind === 'fwidget' && dnd.payload.id === w.id && 'opacity-40')}>
      <DropLine show={dnd.overKey === wKey} pos={dnd.pos} />
      <div role="button" tabIndex={0} onClick={() => set({ expanded: !w.expanded })} onKeyDown={e => e.key === 'Enter' && set({ expanded: !w.expanded })} className="flex cursor-pointer items-center gap-2 px-3 py-2">
        <span {...dragSource({ kind: 'fwidget', id: w.id })} onClick={e => e.stopPropagation()} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag widget" title="Drag to reorder"><GripVertical className="h-4 w-4" /></span>
        <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', COLOR_SOFT[w.color])}><WIcon className="h-4 w-4" /></span>
        <span className="flex-1 truncate text-sm font-medium">{w.title || `Widget ${i + 1}`}</span>
        <Badge variant="neutral"><TIcon className="h-3 w-3" /> {TYPE_LABEL[w.type]}</Badge>
        {missingBoard && <Badge variant="warning">Board removed</Badge>}
        <div className="flex" onClick={e => e.stopPropagation()}>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === 0} onClick={() => move(-1)} aria-label="Move widget up"><ArrowUp className="h-3.5 w-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={i === n - 1} onClick={() => move(1)} aria-label="Move widget down"><ArrowDown className="h-3.5 w-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" onClick={remove} aria-label="Delete widget"><Trash2 className="h-3.5 w-3.5" /></Button>
        </div>
        <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', w.expanded && 'rotate-180')} />
      </div>
      <AnimatePresence initial={false}>
        {w.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.16 }} className="overflow-hidden">
            <div className="space-y-4 border-t p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label className="text-xs">Title</Label><Input className="h-8" value={w.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Cases needing updates" /></div>
                <div className="space-y-1">
                  <Label className="text-xs">Widget type</Label>
                  <Select
                    value={w.type}
                    onValueChange={v => {
                      const t = v as Widget['type'];
                      set({ type: t, ...(t !== 'count' ? { drill: false } : {}), ...(t !== 'count' && t !== 'pie_chart' ? { aggregation: 'count', aggColumn: '', format: undefined } : {}), ...(t !== 'pie_chart' ? { valueMode: 'count' } : {}) });
                    }}
                  >
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="count">Metric card: count, sum, average, min or max</SelectItem>
                      <SelectItem value="list">Items list: list of recent items</SelectItem>
                      <SelectItem value="pie_chart">Pie chart: value distribution</SelectItem>
                      <SelectItem value="line_chart">Line chart: trend over time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Source board</Label>
                  <Select value={w.board} onValueChange={board => set({ board, column: '', display: [], editable: [], fileCols: [], patientLink: '', aggColumn: '', filters: { ...w.filters, rules: w.filters.rules.map(r => ({ ...r, column: '' })) } })}>
                    <SelectTrigger className="h-8"><SelectValue placeholder="Choose board" /></SelectTrigger>
                    <SelectContent>{boards.map(b => <SelectItem key={b.id} value={b.id}>{b.label || boardMeta(b.id).name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Source column</Label>
                  <ColumnSelect columns={cols} value={w.column} onChange={column => set({ column })} placeholder="Choose column" disabled={!w.board} />
                </div>
              </div>

              {(w.type === 'count' || w.type === 'pie_chart') && w.board && (
                <div className="grid gap-3 rounded-md bg-slate-50/70 p-3 sm:grid-cols-3">
                  {w.type === 'count' ? (
                    <div className="space-y-1">
                      <Label className="text-xs">Aggregation</Label>
                      <Select value={w.aggregation} onValueChange={v => set({ aggregation: v as Widget['aggregation'] })}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="count">Count: number of rows</SelectItem>
                          <SelectItem value="sum">Sum: add up a column</SelectItem>
                          <SelectItem value="avg">Average</SelectItem>
                          <SelectItem value="min">Minimum</SelectItem>
                          <SelectItem value="max">Maximum</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Label className="text-xs">Slice value</Label>
                      <Select value={w.valueMode} onValueChange={v => set({ valueMode: v as 'count' | 'sum' })}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="count">Item count</SelectItem><SelectItem value="sum">Sum of a numeric column</SelectItem></SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label className="text-xs">{w.type === 'pie_chart' ? 'Summed column' : 'Column'}</Label>
                    <ColumnSelect columns={numeric} value={w.aggColumn} onChange={aggColumn => set({ aggColumn })} placeholder="Numeric column" disabled={w.type === 'count' ? w.aggregation === 'count' : w.valueMode === 'count'} />
                  </div>
                  <div className="flex items-end"><FormatPopover value={w.format} onChange={format => set({ format })} /></div>
                  {!numeric.length && <p className="text-xs text-amber-800 sm:col-span-3">This board has no numeric columns (numbers, rating or mirror) to aggregate.</p>}
                </div>
              )}

              {w.type === 'count' && (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox checked={w.drill} onCheckedChange={v => set({ drill: !!v })} className="mt-0.5" />
                  <span>Allow drill-through<span className="block text-xs text-muted-foreground">Users can click the card to see the rows behind the number. Pick the columns under Display columns (the aggregated column when none are picked).</span></span>
                </label>
              )}

              {(w.type === 'list' || (w.type === 'count' && w.drill)) && w.board && (
                <div><p className="mb-1 text-xs font-medium">Display columns</p>{checklist('display', cols, 'selected')}</div>
              )}

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label className="text-xs">Size</Label>
                  <Select value={w.size} onValueChange={v => set({ size: v as Widget['size'] })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="small">Small (1 column)</SelectItem><SelectItem value="medium">Medium (2 columns)</SelectItem><SelectItem value="large">Large (full width)</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Position</Label>
                  <Select value={String(w.slot)} onValueChange={v => set({ slot: Number(v) })}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {['After welcome header', 'After info section', 'After stats and metrics', 'After main content', 'Bottom of page'].map((l, k) => <SelectItem key={l} value={String(k + 1)}>Slot {k + 1}: {l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {w.type === 'list' && (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs">Max items</Label>
                      <Select value={w.maxItems} onValueChange={maxItems => set({ maxItems })}>
                        <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>{['all', '5', '10', '20', '50'].map(m => <SelectItem key={m} value={m}>{m === 'all' ? 'All items' : m}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <label className="flex items-end gap-2 pb-1.5 text-sm"><Checkbox checked={w.inlineEdit} onCheckedChange={v => set({ inlineEdit: !!v, ...(!v ? { editable: [] } : {}) })} /> Allow inline editing</label>
                  </>
                )}
              </div>

              {w.type === 'list' && w.inlineEdit && (
                <div>
                  <p className="mb-1 text-xs font-medium">Editable columns</p>
                  {checklist('editable', shown.filter(c => !NOT_EDITABLE.includes(c.type) && c.type !== 'board_relation'), 'editable')}
                  <p className="mt-1 text-xs text-muted-foreground">If none are selected, only the source column is editable.</p>
                </div>
              )}
              {w.type === 'list' && shown.some(c => c.type === 'file') && (
                <div>
                  <p className="mb-1 text-xs font-medium">File upload columns</p>
                  {checklist('fileCols', shown.filter(c => c.type === 'file'), 'allowed')}
                  <p className="mt-1 text-xs text-muted-foreground">Files upload directly to Monday.com (not stored in our database).</p>
                </div>
              )}
              {w.type === 'list' && cols.some(c => c.type === 'board_relation') && (
                <div className="max-w-xs space-y-1">
                  <Label className="text-xs">Patient link column</Label>
                  <ColumnSelect columns={cols.filter(c => c.type === 'board_relation')} value={w.patientLink} onChange={patientLink => set({ patientLink })} none="None" />
                </div>
              )}

              {w.board && (
                <div>
                  <p className="mb-2 text-xs font-medium">Filter rules</p>
                  <FilterRules value={w.filters} onChange={filters => set({ filters })} columns={cols} context="widget" valuePicker={isAdmin} empty="No filters. Every row on the board counts." />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <p className="mb-1.5 text-xs font-medium">Icon</p>
                  <div className="flex flex-wrap gap-1">
                    {WIDGET_ICONS.map(k => {
                      const I = ICONS[k];
                      return (
                        <button key={k} type="button" title={cap(k)} aria-label={cap(k)} onClick={() => set({ icon: k })} className={cn('flex h-8 w-8 items-center justify-center rounded-md border', w.icon === k ? 'border-primary bg-blue-50 text-blue-700' : 'hover:bg-slate-50')}>
                          <I className="h-4 w-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium">Colour</p>
                  <div className="flex gap-1.5">
                    {COLORS.map(c => (
                      <button key={c} type="button" title={cap(c)} aria-label={cap(c)} onClick={() => set({ color: c })} className={cn('h-6 w-6 rounded-full ring-offset-2', COLOR_CLS[c], w.color === c && 'ring-2 ring-slate-900')} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { LogicToggle };
