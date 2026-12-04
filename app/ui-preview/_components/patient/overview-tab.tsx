'use client';

import * as React from 'react';
import { Briefcase, User, Scale, DollarSign, Stethoscope, Pencil, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusPill } from '../home-views';
import { fmtDate, fmtMoney } from '../../_mock/data';
import { OVERVIEW_SECTIONS, type FieldType, type PatientProfile } from '../../_mock/patient';

type OverviewField = { key: string; label: string; type: FieldType; editable?: boolean; options?: string[] };
type Section = { id: string; title: string; icon: keyof typeof ICONS; tone: keyof typeof TONES; fields: OverviewField[] };

const ICONS = { briefcase: Briefcase, user: User, scale: Scale, dollar: DollarSign, stethoscope: Stethoscope };
const TONES = {
  blue: 'bg-blue-50 text-blue-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
};
const BAR = { blue: 'bg-blue-500', emerald: 'bg-emerald-500', violet: 'bg-violet-500', amber: 'bg-amber-500', rose: 'bg-rose-500' };

function show(f: OverviewField, v: any) {
  if (v === undefined || v === null || v === '') return <span className="text-muted-foreground">—</span>;
  if (f.type === 'date') return <span className="tabular">{fmtDate(v)}</span>;
  if (f.type === 'money') return <span className="tabular">{fmtMoney(Number(v))}</span>;
  if (f.type === 'number') return <span className="tabular">{v}</span>;
  if (f.type === 'checkbox') return v ? 'Yes' : 'No';
  return String(v);
}

/* Admin-configured sections of fields. Fields the admin marked editable get a pencil.
   Live mode passes the sections from the practice's overviewConfig and their values; the parent saves edits. */
export function OverviewTab({ patient, readOnly, onChange, sections, values, live = false }: {
  patient: PatientProfile; readOnly: boolean; onChange: (key: string, v: any) => void; sections?: Section[]; values?: Record<string, any>; live?: boolean;
}) {
  const secs: Section[] = sections ?? OVERVIEW_SECTIONS;
  const data: Record<string, any> = values ?? patient;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-surface">
        <span className="text-sm text-muted-foreground">Current status</span>
        {patient.status ? <StatusPill value={patient.status} /> : <span className="text-sm text-muted-foreground">—</span>}
        {patient.updated && <span className="text-xs text-muted-foreground">Last updated {fmtDate(patient.updated)}</span>}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {secs.map(s => {
          const Icon = ICONS[s.icon];
          return (
            <section key={s.id} className="relative overflow-hidden rounded-xl border bg-card shadow-surface">
              <span className={cn('absolute inset-y-0 left-0 w-1', BAR[s.tone])} aria-hidden />
              <div className="flex items-center gap-2.5 border-b px-4 py-3">
                <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', TONES[s.tone])}><Icon className="h-4 w-4" /></span>
                <h3 className="text-[15px] font-semibold">{s.title}</h3>
              </div>
              <dl className="divide-y divide-border/60">
                {s.fields.map(f => (
                  <div key={f.key} className="group flex items-start justify-between gap-3 px-4 py-2.5">
                    <dt className="pt-0.5 text-xs text-muted-foreground">{f.label}</dt>
                    <dd className="min-w-0 text-right text-sm font-medium text-foreground">
                      {f.editable && !readOnly ? (
                        <FieldEditor field={f} value={data[f.key]} onSave={v => { onChange(f.key, v); if (!live) toast.success(`${f.label} updated`, { description: 'Saved (preview)' }); }} />
                      ) : (
                        <span className={cn(f.type === 'long_text' && 'block text-left font-normal text-slate-700')}>{f.type === 'status' && data[f.key] ? <StatusPill value={data[f.key]} /> : show(f, data[f.key])}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function FieldEditor({ field, value, onSave }: { field: OverviewField; value: any; onSave: (v: any) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const begin = () => { setDraft(field.type === 'date' ? String(value ?? '').slice(0, 10) : String(value ?? '')); setEditing(true); };
  const save = () => { setEditing(false); onSave(field.type === 'date' ? new Date(draft + 'T12:00:00').toISOString() : draft); };

  if (field.type === 'long_text') {
    return (
      <Popover open={editing} onOpenChange={o => (o ? begin() : setEditing(false))}>
        <PopoverTrigger asChild>
          <button className="block w-full rounded px-1 text-left text-sm font-normal text-slate-700 hover:bg-blue-50/70" title="Click to edit">
            {value} <Pencil className="ml-1 inline h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-80 space-y-2" align="end">
          <Textarea rows={5} value={draft} onChange={e => setDraft(e.target.value)} autoFocus />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
            <Button size="sm" onClick={save}>Save</Button>
          </div>
        </PopoverContent>
      </Popover>
    );
  }
  if (!editing) {
    return (
      <button onClick={begin} className="inline-flex max-w-full items-center gap-1.5 rounded px-1 hover:bg-blue-50/70" title="Click to edit">
        <span className="truncate">{show(field, value)}</span>
        <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      </button>
    );
  }
  return (
    <span className="flex items-center justify-end gap-1">
      {field.type === 'dropdown' ? (
        <Select value={draft} onValueChange={setDraft}>
          <SelectTrigger className="h-8 w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{field.options?.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
        </Select>
      ) : (
        <Input
          autoFocus
          className="h-8 w-44"
          type={field.type === 'date' ? 'date' : field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : 'text'}
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
        />
      )}
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={save} aria-label="Save"><Check className="h-4 w-4 text-emerald-600" /></Button>
      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(false)} aria-label="Cancel"><X className="h-4 w-4" /></Button>
    </span>
  );
}
