'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, X, Star, Bookmark, Save, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { OPERATOR_LABELS, needsValue, operatorsFor, type ColumnKind, type FilterOperator } from '@/components/data-table/advanced-filter';
import type { QRule, SavedFilter } from '../../_mock/patient';

export interface QBColumn { id: string; title: string; kind: ColumnKind; options?: string[] }
export interface QBState { join: 'and' | 'or'; rules: QRule[] }

let uid = 0;
const newRule = (col: QBColumn): QRule => ({ id: `r${Date.now()}${uid++}`, columnId: col.id, operator: operatorsFor(col.kind)[0], value: '' });

export const activeRules = (s: QBState) => s.rules.filter(r => r.columnId && (!needsValue(r.operator as FilterOperator) || r.value !== ''));

/* Advanced search: structured rules joined by AND/OR, plus saved filters with a default. */
export function QueryBuilder({
  columns,
  value,
  onApply,
  onClose,
  saved,
  onSavedChange,
  live = false,
}: {
  columns: QBColumn[];
  value: QBState;
  onApply: (s: QBState) => void;
  onClose: () => void;
  saved: SavedFilter[];
  onSavedChange: (s: SavedFilter[]) => void;
  /** Live mode: the parent saves to the database and shows the result. */
  live?: boolean;
}) {
  const [draft, setDraft] = React.useState<QBState>(() => (value.rules.length ? value : { join: value.join, rules: [newRule(columns[0])] }));
  const [saveName, setSaveName] = React.useState('');
  const colOf = (id: string) => columns.find(c => c.id === id) || columns[0];
  const setRule = (id: string, patch: Partial<QRule>) => setDraft(d => ({ ...d, rules: d.rules.map(r => (r.id === id ? { ...r, ...patch } : r)) }));

  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border bg-card p-4 shadow-surface">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Advanced search</p>
          <p className="text-xs text-muted-foreground">Match rows where</p>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Close advanced search"><X className="h-4 w-4" /></Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
        <div className="space-y-2">
          {draft.rules.map((r, i) => {
            const col = colOf(r.columnId);
            const ops = operatorsFor(col.kind);
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-2">
                <span className="w-12 text-xs font-medium text-muted-foreground">
                  {i === 0 ? 'Where' : (
                    <button
                      className="rounded bg-muted px-1.5 py-0.5 uppercase hover:bg-slate-200"
                      onClick={() => setDraft(d => ({ ...d, join: d.join === 'and' ? 'or' : 'and' }))}
                      title="Switch between all rules (and) and any rule (or)"
                    >
                      {draft.join}
                    </button>
                  )}
                </span>
                <Select value={r.columnId} onValueChange={v => { const c = colOf(v); setRule(r.id, { columnId: v, operator: operatorsFor(c.kind)[0], value: '' }); }}>
                  <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>{columns.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={r.operator} onValueChange={v => setRule(r.id, { operator: v })}>
                  <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>{ops.map(o => <SelectItem key={o} value={o}>{OPERATOR_LABELS[o]}</SelectItem>)}</SelectContent>
                </Select>
                {needsValue(r.operator as FilterOperator) && (
                  col.options ? (
                    <Select value={r.value} onValueChange={v => setRule(r.id, { value: v })}>
                      <SelectTrigger className="h-8 w-40"><SelectValue placeholder="Choose…" /></SelectTrigger>
                      <SelectContent>{col.options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : (
                    <Input
                      className="h-8 w-40"
                      type={col.kind === 'date' ? 'date' : col.kind === 'number' ? 'number' : 'text'}
                      value={r.value}
                      onChange={e => setRule(r.id, { value: e.target.value })}
                      placeholder="Value"
                    />
                  )
                )}
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setDraft(d => ({ ...d, rules: d.rules.filter(x => x.id !== r.id) }))} aria-label="Remove rule">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={() => setDraft(d => ({ ...d, rules: [...d.rules, newRule(columns[0])] }))}><Plus className="h-3.5 w-3.5" /> Add rule</Button>
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => { setDraft({ join: 'and', rules: [] }); onApply({ join: 'and', rules: [] }); }}>Clear</Button>
              <Button size="sm" onClick={() => { onApply(draft); toast.success(`${activeRules(draft).length} filter${activeRules(draft).length === 1 ? '' : 's'} applied`); }}>Apply</Button>
            </div>
          </div>
        </div>

        <div className="rounded-lg border bg-muted/40 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600"><Bookmark className="h-3.5 w-3.5" /> Saved filters</p>
          {saved.length === 0 && <p className="text-xs text-muted-foreground">None yet. Save the rules on the left to reuse them.</p>}
          <ul className="space-y-1">
            {saved.map(s => (
              <li key={s.id} className="group flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-card">
                <button className="flex-1 truncate text-left text-sm" onClick={() => { setDraft({ join: s.join, rules: s.rules }); onApply({ join: s.join, rules: s.rules }); toast(`Applied "${s.name}"`); }}>
                  {s.name}
                </button>
                {s.isDefault && <Badge variant="brand" className="h-5 px-1.5 text-[10px]">Default</Badge>}
                <button
                  className={cn('rounded p-1 hover:bg-muted', s.isDefault ? 'text-amber-600' : 'text-muted-foreground')}
                  title={s.isDefault ? 'Remove as default' : 'Apply automatically when this tab opens'}
                  onClick={() => onSavedChange(saved.map(x => ({ ...x, isDefault: x.id === s.id ? !s.isDefault : false })))}
                >
                  <Star className={cn('h-3.5 w-3.5', s.isDefault && 'fill-current')} />
                </button>
                <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-rose-600" title="Delete saved filter" onClick={() => { onSavedChange(saved.filter(x => x.id !== s.id)); if (!live) toast('Saved filter deleted'); }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-1.5">
            <Input className="h-8" value={saveName} onChange={e => setSaveName(e.target.value)} placeholder="Name this filter" aria-label="Saved filter name" />
            <Button
              size="sm"
              variant="outline"
              disabled={!saveName.trim() || activeRules(draft).length === 0}
              onClick={() => {
                onSavedChange([...saved, { id: `sf${Date.now()}`, name: saveName.trim(), join: draft.join, rules: activeRules(draft) }]);
                setSaveName('');
                if (!live) toast.success('Saved (preview)');
              }}
              aria-label="Save filter"
            >
              <Save className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/* Chips for the rules in effect, shown under the toolbar. */
export function ActiveFilters({ columns, value, onChange, onEdit }: { columns: QBColumn[]; value: QBState; onChange: (s: QBState) => void; onEdit: () => void }) {
  const rules = activeRules(value);
  if (!rules.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">Filters ({value.join === 'and' ? 'all must match' : 'any can match'}):</span>
      {rules.map(r => (
        <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-blue-50 py-0.5 pl-2.5 pr-1 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20">
          <span className="font-medium">{columns.find(c => c.id === r.columnId)?.title}</span> {OPERATOR_LABELS[r.operator as FilterOperator]} {r.value && <span className="font-medium">{r.value}</span>}
          <button onClick={() => onChange({ ...value, rules: value.rules.filter(x => x.id !== r.id) })} className="rounded-full p-0.5 hover:bg-blue-100" aria-label="Remove filter"><X className="h-3 w-3" /></button>
        </span>
      ))}
      <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onEdit}><Pencil className="h-3 w-3" /> Edit filters</Button>
      <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={() => onChange({ join: 'and', rules: [] })}>Clear all</Button>
    </div>
  );
}
