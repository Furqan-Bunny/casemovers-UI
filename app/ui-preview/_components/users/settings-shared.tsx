'use client';

import * as React from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { SColumn } from '../../_mock/users';
import { NO_VALUE, OP_GROUPS, OP_LABEL, uid, type ColFormat, type Op, type RuleSet } from './settings-model';

/* ---------------- AND / OR ---------------- */

export function LogicToggle({ value, onChange }: { value: 'and' | 'or'; onChange: (v: 'and' | 'or') => void }) {
  return (
    <div className="inline-flex rounded-md bg-muted p-0.5 text-xs font-medium" role="radiogroup" aria-label="Match">
      {(['and', 'or'] as const).map(v => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={cn('rounded px-2 py-0.5 transition-colors', value === v ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground')}
        >
          {v === 'and' ? 'All (AND)' : 'Any (OR)'}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Column select ---------------- */

export function ColumnSelect({
  columns,
  value,
  onChange,
  placeholder = 'Column',
  none,
  className,
  disabled,
}: {
  columns: SColumn[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  none?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value || (none ? '__none' : '')} onValueChange={v => onChange(v === '__none' ? '' : v)} disabled={disabled}>
      <SelectTrigger className={cn('h-8 text-xs', className)}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {none && <SelectItem value="__none">{none}</SelectItem>}
        {columns.map(c => (
          <SelectItem key={c.id} value={c.id}>
            {c.subitem ? 'Subitem · ' : ''}{c.title} <span className="text-muted-foreground">({c.type})</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/* ---------------- Filter rules (one editor for timeline, display, overview, widget) ---------------- */

const CONTEXT_OPS: Record<'timeline' | 'display' | 'overview' | 'widget', Op[]> = {
  timeline: OP_GROUPS.flatMap(g => g.ops),
  display: OP_GROUPS.flatMap(g => g.ops),
  overview: OP_GROUPS.flatMap(g => g.ops),
  widget: OP_GROUPS.flatMap(g => g.ops).filter(o => o !== 'is_checked' && o !== 'is_unchecked'),
};

export function FilterRules({
  value,
  onChange,
  columns,
  context,
  valuePicker = true,
  empty = 'No filters. Every row is included.',
}: {
  value: RuleSet;
  onChange: (v: RuleSet) => void;
  columns: SColumn[];
  context: keyof typeof CONTEXT_OPS;
  /** Show a dropdown of labels for status/dropdown columns (admin). */
  valuePicker?: boolean;
  empty?: string;
}) {
  const allowed = CONTEXT_OPS[context];
  const set = (i: number, p: Partial<RuleSet['rules'][number]>) => onChange({ ...value, rules: value.rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{value.rules.length ? `${value.rules.length} active` : empty}</span>
        <div className="flex items-center gap-2">
          {value.rules.length > 1 && <LogicToggle value={value.logic} onChange={logic => onChange({ ...value, logic })} />}
          <Button type="button" size="sm" variant="outline" className="h-7" onClick={() => onChange({ ...value, rules: [...value.rules, { id: uid('r'), column: '', op: 'equals', value: '' }] })}>
            <Plus className="h-3.5 w-3.5" /> Add filter
          </Button>
        </div>
      </div>
      {value.rules.map((r, i) => {
        const col = columns.find(c => c.id === r.column);
        const needs = !NO_VALUE.includes(r.op);
        const kind = r.op === 'before' || r.op === 'after' ? 'date' : r.op === 'greater_than' || r.op === 'less_than' ? 'number' : 'text';
        return (
          <React.Fragment key={r.id}>
            {i > 0 && <p className="pl-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{value.logic === 'and' ? 'and' : 'or'}</p>}
            <div className="grid grid-cols-[1fr_140px_1fr_auto] items-center gap-2">
              <ColumnSelect columns={columns} value={r.column} onChange={v => set(i, { column: v })} placeholder="Column…" />
              <Select value={r.op} onValueChange={v => set(i, { op: v as Op })}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {OP_GROUPS.map(g => {
                    const ops = g.ops.filter(o => allowed.includes(o));
                    if (!ops.length) return null;
                    return (
                      <SelectGroup key={g.label}>
                        <SelectLabel className="text-[10px] uppercase tracking-wide text-muted-foreground">{g.label}</SelectLabel>
                        {ops.map(o => <SelectItem key={o} value={o}>{OP_LABEL[o]}</SelectItem>)}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
              {!needs ? (
                <span className="text-xs text-muted-foreground">No value needed</span>
              ) : kind === 'text' && valuePicker && col?.labels?.length ? (
                <Select value={r.value} onValueChange={v => set(i, { value: v })}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Value" /></SelectTrigger>
                  <SelectContent>{col.labels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              ) : (
                <Input className="h-8 text-xs" type={kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'text'} value={r.value} onChange={e => set(i, { value: e.target.value })} placeholder="Value" />
              )}
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" aria-label="Remove filter" onClick={() => onChange({ ...value, rules: value.rules.filter((_, j) => j !== i) })}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function rulesSummary(rs: RuleSet, columns: SColumn[]) {
  const parts = rs.rules
    .filter(r => r.column)
    .map(r => `${columns.find(c => c.id === r.column)?.title || r.column} ${OP_LABEL[r.op].toLowerCase()}${NO_VALUE.includes(r.op) ? '' : ` "${r.value || '…'}"`}`);
  return parts.join(rs.logic === 'and' ? ' and ' : ' or ');
}

/* ---------------- Display format popover ---------------- */

const PRESETS: { label: string; f: ColFormat }[] = [
  { label: 'Currency', f: { type: 'currency', symbol: '$', decimals: 2, thousands: true } },
  { label: 'Whole number', f: { type: 'number', decimals: 0, thousands: true } },
  { label: '2 decimals', f: { type: 'number', decimals: 2, thousands: true } },
  { label: 'Percent', f: { type: 'number', decimals: 0, suffix: '%' } },
];
const DATE_STYLES = ['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD', 'MMM D, YYYY', 'Month D, YYYY'];

export function formatSample(f?: ColFormat) {
  if (!f || f.type === 'auto') return '1234.5';
  const pre = f.prefix || '';
  const suf = f.suffix || '';
  if (f.type === 'currency' || f.type === 'number') {
    const n = (1234.5).toLocaleString('en-US', { minimumFractionDigits: f.decimals ?? 0, maximumFractionDigits: f.decimals ?? 0, useGrouping: f.thousands !== false });
    return `${pre}${f.type === 'currency' ? f.symbol || '$' : ''}${n}${suf}`;
  }
  if (f.type === 'date') {
    const s = { 'MM/DD/YYYY': '03/14/2026', 'DD/MM/YYYY': '14/03/2026', 'YYYY-MM-DD': '2026-03-14', 'MMM D, YYYY': 'Mar 14, 2026', 'Month D, YYYY': 'March 14, 2026' }[f.dateStyle || 'MM/DD/YYYY'];
    return `${pre}${s}${f.time ? (f.hour12 === false ? ' 14:30' : ' 2:30 PM') : ''}${suf}`;
  }
  if (f.type === 'phone') return `${pre}(404) 555-0100${suf}`;
  return `${pre}Sample text${suf}`;
}

export function FormatPopover({ value, onChange, disabled, compact }: { value?: ColFormat; onChange: (f?: ColFormat) => void; disabled?: boolean; compact?: boolean }) {
  const f: ColFormat = value || { type: 'auto' };
  const set = (p: Partial<ColFormat>) => onChange({ ...f, ...p });
  const active = !!value && (value.type !== 'auto' || !!value.prefix || !!value.suffix || !!value.empty);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant={compact ? 'ghost' : 'outline'}
          size={compact ? 'icon' : 'sm'}
          disabled={disabled}
          className={cn(compact && 'h-7 w-7', active && 'text-blue-700')}
          title="Format"
          aria-label="Display format"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {!compact && (active ? formatSample(value) : 'Value format')}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3" align="end">
        <div className="flex flex-wrap gap-1">
          {PRESETS.map(p => (
            <Button key={p.label} type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => onChange(p.f)}>{p.label}</Button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Format type</Label>
          <Select value={f.type} onValueChange={v => set({ type: v as ColFormat['type'] })}>
            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['auto', 'text', 'number', 'currency', 'date', 'phone'].map(t => <SelectItem key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {f.type === 'date' && (
          <div className="space-y-2">
            <Select value={f.dateStyle || 'MM/DD/YYYY'} onValueChange={v => set({ dateStyle: v })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>{DATE_STYLES.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
            </Select>
            <div className="flex items-center justify-between text-sm">
              <Label className="text-xs">Include time</Label>
              <Switch checked={!!f.time} onCheckedChange={v => set({ time: v })} />
            </div>
            {f.time && (
              <Select value={f.hour12 === false ? '24' : '12'} onValueChange={v => set({ hour12: v === '12' })}>
                <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="12">12-hour</SelectItem><SelectItem value="24">24-hour</SelectItem></SelectContent>
              </Select>
            )}
          </div>
        )}
        {(f.type === 'currency' || f.type === 'number') && (
          <div className="grid grid-cols-2 gap-2">
            {f.type === 'currency' && (
              <div className="space-y-1"><Label className="text-xs">Symbol</Label><Input className="h-8" value={f.symbol ?? '$'} onChange={e => set({ symbol: e.target.value })} /></div>
            )}
            <div className="space-y-1"><Label className="text-xs">Decimals</Label><Input className="h-8" type="number" min={0} max={6} value={f.decimals ?? 0} onChange={e => set({ decimals: Math.max(0, Math.min(6, Number(e.target.value))) })} /></div>
            <div className="col-span-2 flex items-center justify-between"><Label className="text-xs">Thousands separator</Label><Switch checked={f.thousands !== false} onCheckedChange={v => set({ thousands: v })} /></div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1"><Label className="text-xs">Prefix</Label><Input className="h-8" value={f.prefix || ''} onChange={e => set({ prefix: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Suffix</Label><Input className="h-8" value={f.suffix || ''} onChange={e => set({ suffix: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Empty shows</Label><Input className="h-8" value={f.empty || ''} onChange={e => set({ empty: e.target.value })} placeholder="—" /></div>
        </div>
        <div className="flex items-center justify-between rounded-md bg-slate-50 px-2 py-1.5 text-xs">
          <span className="text-muted-foreground">Preview:</span>
          <span className="font-medium tabular">{formatSample(f)}</span>
        </div>
        <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => onChange(undefined)}>Clear format</Button>
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Small layout helpers ---------------- */

export function SubCard({ title, description, children, actions, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border bg-card', className)}>
      <div className="flex items-start justify-between gap-3 border-b px-4 py-2.5">
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

export function Note({ tone = 'slate', children, icon: Icon }: { tone?: 'slate' | 'amber' | 'blue' | 'emerald' | 'rose'; children: React.ReactNode; icon?: React.ComponentType<{ className?: string }> }) {
  const t = {
    slate: 'bg-slate-50 text-slate-700 ring-slate-500/15',
    amber: 'bg-amber-50 text-amber-900 ring-amber-600/25',
    blue: 'bg-blue-50 text-blue-800 ring-blue-600/20',
    emerald: 'bg-emerald-50 text-emerald-900 ring-emerald-600/20',
    rose: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  }[tone];
  return (
    <div className={cn('flex gap-2 rounded-lg px-3 py-2 text-xs ring-1 ring-inset', t)}>
      {Icon && <Icon className="mt-px h-3.5 w-3.5 shrink-0" />}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SwitchRow({ label, description, checked, onChange, id }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
