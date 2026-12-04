'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, GripVertical, Braces, Building2, Check, Database, Eye, Plus, Save, X, FileInput, Route, Info, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader, EmptyState } from '@/components/layout/page-kit';
import { BOARDS, CASE_STATUSES, PRACTICES } from '../../_mock/data';
import { COPY_FROM_FIELDS, PATIENT_TEMPLATE_FIELDS, SUBMIT_COMPANIES, submitFieldsFor, type SubmitField } from '../../_mock/setup';
import { Notice, SearchBox } from './common';
import { DropLine, dragSource, dropTarget, useDnd, type DropPos } from '@/components/builder/dnd';
import { useLiveAction } from '../live-api';
import type { LiveSubmitCase } from '@/lib/v2/repo/submit-case-setup';

type Company = { id: string; name: string; type: string; users: number; practices: string[]; status: string; pageEnabled: boolean; routing: { enabled: boolean; allowed: string[]; defaultClientId: string; userSelectable: boolean } };

const AUTOFILL = [
  { id: 'none', label: 'None (user fills in)' },
  { id: 'fixed', label: 'Fixed value' },
  { id: 'copy', label: 'Copy from patient field' },
  { id: 'status', label: 'Status default' },
  { id: 'today', label: "Today's date" },
] as const;

const move = <T,>(arr: T[], i: number, d: -1 | 1) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

export function SubmitCaseSetup({ live }: { live?: LiveSubmitCase }) {
  const run = useLiveAction();
  const PRACTICES_ = live?.practices ?? PRACTICES;
  const [companies, setCompanies] = React.useState<Company[]>(live?.companies ?? SUBMIT_COMPANIES);
  React.useEffect(() => { if (live) setCompanies(live.companies); }, [live]);
  const [cid, setCid] = React.useState((live?.companies ?? SUBMIT_COMPANIES)[0]?.id ?? '');
  const [q, setQ] = React.useState('');
  const [typeF, setTypeF] = React.useState('all');
  const [tab, setTab] = React.useState('routing');
  const company = companies.find(c => c.id === cid)!;
  const [draft, setDraft] = React.useState(company);
  React.useEffect(() => setDraft(companies.find(c => c.id === cid)!), [cid, companies]); // eslint-disable-line react-hooks/exhaustive-deps
  const routingDirty = JSON.stringify(draft) !== JSON.stringify(company);

  const list = companies.filter(c => (typeF === 'all' || c.type === typeF) && c.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const types = Array.from(new Set(companies.map(c => c.type)));

  const saveRouting = async () => {
    if (live) {
      await run(`/submit-case-setup/${encodeURIComponent(cid)}`, 'PATCH', { pageEnabled: draft.pageEnabled, routing: draft.routing }, 'Routing updated.');
      return;
    }
    setCompanies(cs => cs.map(c => (c.id === cid ? draft : c)));
    toast.success('Saved (preview)', { description: 'Routing updated.' });
  };

  if (!company) return <div><PageHeader title="Submit case setup" description="Choose which law firms can submit cases, which practices they reach, and what the submit form asks." /><EmptyState icon={Building2} title="No companies yet" description="Invite a company first, then set up its Submit case page here." /></div>;

  return (
    <div>
      <PageHeader title="Submit case setup" description="Choose which law firms can submit cases, which practices they reach, and what the submit form asks." />
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Company list */}
        <div className="rounded-xl border bg-card shadow-surface lg:self-start">
          <div className="space-y-2 border-b p-3">
            <SearchBox value={q} onChange={setQ} placeholder="Search companies…" className="sm:w-full" />
            <Select value={typeF} onValueChange={setTypeF}>
              <SelectTrigger className="h-9" aria-label="Company type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {types.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {list.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No companies found.</p> : (
            <ul className="max-h-[60vh] space-y-0.5 overflow-y-auto p-2">
              {list.map(c => (
                <li key={c.id}>
                  <button onClick={() => setCid(c.id)} className={cn('relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm', c.id === cid ? 'bg-secondary-50' : 'hover:bg-muted/50')}>
                    {c.id === cid && <motion.span layoutId="sc-active" className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full bg-secondary-500" />}
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Building2 className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{c.name}</span>
                      <span className="block text-xs text-muted-foreground">{c.type}</span>
                    </span>
                    <span className={cn('h-2 w-2 shrink-0 rounded-full', c.pageEnabled ? 'bg-emerald-500' : 'bg-slate-300')} title={c.pageEnabled ? 'Submit page on' : 'Submit page off'} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Detail */}
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">{company.name}</h3>
            <Badge variant="neutral">{company.type}</Badge>
            <Badge variant={company.status === 'Active' ? 'success' : 'warning'}>{company.status}</Badge>
            <Badge variant={company.pageEnabled ? 'info' : 'neutral'}>{company.pageEnabled ? 'Submit page on' : 'Submit page off'}</Badge>
          </div>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="routing" className="gap-1.5"><Route className="h-3.5 w-3.5" /> Company routing</TabsTrigger>
              <TabsTrigger value="form" className="gap-1.5"><FileInput className="h-3.5 w-3.5" /> Form builder</TabsTrigger>
            </TabsList>

            <TabsContent value="routing">
              <div className="space-y-4 rounded-xl border bg-card p-5 shadow-surface">
                <ToggleRow title="Show the Submit case page" text="Off hides the page for every user at this company." checked={draft.pageEnabled} onChange={v => setDraft({ ...draft, pageEnabled: v })} />
                <ToggleRow title="Use custom routing" text="Choose which practices this company can send cases to." checked={draft.routing.enabled} onChange={v => setDraft({ ...draft, routing: { ...draft.routing, enabled: v } })} />
                <div className={cn('space-y-4 pl-1', !draft.routing.enabled && 'pointer-events-none opacity-50')}>
                  <div>
                    <Label>Allowed practices</Label>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {PRACTICES_.map(p => {
                        const on = draft.routing.allowed.includes(p.id);
                        return (
                          <label key={p.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm', on && 'border-secondary-300 bg-secondary-50/60')}>
                            <Checkbox checked={on} onCheckedChange={() => {
                              const allowed = on ? draft.routing.allowed.filter(x => x !== p.id) : [...draft.routing.allowed, p.id];
                              setDraft({ ...draft, routing: { ...draft.routing, allowed, defaultClientId: allowed.includes(draft.routing.defaultClientId) ? draft.routing.defaultClientId : '' } });
                            }} />
                            <span className="flex-1">{p.name}</span>
                            {!company.practices.includes(p.id) && <Badge variant="outline" className="text-[10px] font-normal">Not linked</Badge>}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Default practice</Label>
                      <Select value={draft.routing.defaultClientId || '__none'} onValueChange={v => setDraft({ ...draft, routing: { ...draft.routing, defaultClientId: v === '__none' ? '' : v } })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none">None</SelectItem>
                          {draft.routing.allowed.map(id => <SelectItem key={id} value={id}>{PRACTICES_.find(p => p.id === id)?.name ?? id}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 pb-2 text-sm"><Switch checked={draft.routing.userSelectable} onCheckedChange={v => setDraft({ ...draft, routing: { ...draft.routing, userSelectable: v } })} /> Let users choose the practice</label>
                    </div>
                  </div>
                </div>
                <Notice tone="info">
                  {draft.routing.enabled
                    ? draft.routing.userSelectable ? `Users pick from ${draft.routing.allowed.length} practice${draft.routing.allowed.length === 1 ? '' : 's'}${draft.routing.defaultClientId ? `, starting on ${PRACTICES_.find(p => p.id === draft.routing.defaultClientId)?.name}` : ''}.` : `Every case goes to ${PRACTICES_.find(p => p.id === draft.routing.defaultClientId)?.name || 'the first allowed practice'}.`
                    : 'Without custom routing, cases go to the practices this company is linked to.'}
                </Notice>
                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button variant="ghost" disabled={!routingDirty} onClick={() => setDraft(company)}>Discard</Button>
                  <Button disabled={!routingDirty} onClick={saveRouting}><Save className="h-4 w-4" /> Save routing</Button>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="form">
              <FormBuilder key={cid} company={company} live={live} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({ title, text, checked, onChange }: { title: string; text: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border p-3">
      <span><span className="block text-sm font-medium">{title}</span><span className="text-xs text-muted-foreground">{text}</span></span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function FormBuilder({ company, live }: { company: Company; live?: LiveSubmitCase }) {
  const run = useLiveAction();
  const PRACTICES_ = live?.practices ?? PRACTICES;
  const practices = company.routing.enabled ? company.routing.allowed : company.practices;
  const [pid, setPid] = React.useState(practices[0] || '');
  const liveForm = live?.forms[company.id]?.[pid];
  const [enabled, setEnabled] = React.useState(liveForm ? liveForm.enabled : true);
  const [template, setTemplate] = React.useState(liveForm ? liveForm.template : '{patientName} - {dateOfInjury}');
  const [fields, setFields] = React.useState<SubmitField[]>(() => (live ? (liveForm?.fields ?? []) as SubmitField[] : submitFieldsFor(company.id)));
  const [savedSnap, setSavedSnap] = React.useState(() => (live
    ? JSON.stringify({ enabled: liveForm ? liveForm.enabled : true, template: liveForm ? liveForm.template : '{patientName} - {dateOfInjury}', fields: liveForm?.fields ?? [] })
    : JSON.stringify({ enabled: true, template: '{patientName} - {dateOfInjury}', fields: submitFieldsFor(company.id) })));
  // Live: each practice has its own saved form; switching practice (or a refresh) loads it.
  React.useEffect(() => {
    if (!live) return;
    const f = live.forms[company.id]?.[pid];
    const next = { enabled: f ? f.enabled : true, template: f ? f.template : '{patientName} - {dateOfInjury}', fields: (f?.fields ?? []) as SubmitField[] };
    setEnabled(next.enabled); setTemplate(next.template); setFields(next.fields); setSavedSnap(JSON.stringify(next));
  }, [live, company.id, pid]);
  const [showPreview, setShowPreview] = React.useState(true);
  const tplRef = React.useRef<HTMLInputElement>(null);
  const liveBoard = live?.boards[pid];
  const board = live ? { name: liveBoard?.boardName ?? 'No case board' } : BOARDS[0];
  const dirty = JSON.stringify({ enabled, template, fields }) !== savedSnap;
  const included = fields.filter(f => f.included);
  // Drag any field (included or not) onto an included row to place it there; it becomes included.
  const dnd = useDnd();
  const dropField = (id: string, targetId: string, pos: DropPos) => {
    if (id === targetId) return;
    setFields(fs => {
      const item = fs.find(x => x.columnId === id);
      if (!item) return fs;
      const rest = fs.filter(x => x.columnId !== id);
      const t = rest.findIndex(x => x.columnId === targetId);
      if (t < 0) return fs;
      rest.splice(pos === 'before' ? t : t + 1, 0, { ...item, included: true });
      return rest;
    });
  };
  const set = (id: string, p: Partial<SubmitField>) => setFields(fs => fs.map(f => (f.columnId === id ? { ...f, ...p } : f)));

  const insertVar = (key: string) => {
    const el = tplRef.current;
    const pos = el?.selectionStart ?? template.length;
    const next = `${template.slice(0, pos)}{${key}}${template.slice(pos)}`;
    setTemplate(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + key.length + 2, pos + key.length + 2); });
  };
  // Live: patient fields of a submitted case, and the practice's latest submitted case as the example.
  const patientFields = live ? live.patientFields : PATIENT_TEMPLATE_FIELDS;
  const copyFrom = live ? live.patientFields : COPY_FROM_FIELDS.map(k => ({ key: k, label: k }));
  const example: Record<string, string> = live ? live.examples[pid] ?? {} : { patientName: 'Elena Duarte', dateOfInjury: '11/18/2026', dateOfBirth: '04/02/1988', mrn: 'MRN-20431', referralType: 'Auto', phone: '(555) 010-2231', address: '14 Elm St', patientEmail: 'elena@example.com' };
  const statusOptions = (f: SubmitField): string[] => ((f as any).options?.length ? (f as any).options : live ? [] : CASE_STATUSES);
  const sampleName = template.replace(/\{(\w+)\}/g, (_, k) => example[k] || `[${patientFields.find(f => f.key === k)?.label || fields.find(f => f.columnId === k)?.title || k}]`);

  if (!practices.length) return <EmptyState icon={Building2} title="No practices for this company" description="Link the company to a practice or add allowed practices in Company routing first." />;

  return (
    <div className={cn('grid gap-4', showPreview && '2xl:grid-cols-[minmax(0,1fr)_360px]')}>
      <div className="min-w-0 space-y-4">
        <div className="rounded-xl border bg-card p-5 shadow-surface">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Practice</Label>
              <Select value={pid} onValueChange={setPid}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{practices.map(id => <SelectItem key={id} value={id}>{PRACTICES_.find(p => p.id === id)?.name ?? id}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2 text-sm text-muted-foreground"><Database className="mb-2.5 h-4 w-4" /><span className="pb-2">Board: <span className="font-medium text-foreground">{board.name}</span> <span className="tabular">({live ? liveBoard?.boardId ?? '—' : '5100'})</span></span></div>
          </div>
          <div className="mt-4"><ToggleRow title="Use a custom submit form" text="Off shows the standard form for this practice." checked={enabled} onChange={setEnabled} /></div>
        </div>

        <div className={cn('space-y-4', !enabled && 'pointer-events-none opacity-50')}>
          <div className="rounded-xl border bg-card p-5 shadow-surface">
            <Label htmlFor="sc-tpl">Item name template</Label>
            <p className="mb-2 text-xs text-muted-foreground">How the new item is named on the Monday.com board.</p>
            <div className="flex gap-2">
              <Input id="sc-tpl" ref={tplRef} value={template} onChange={e => setTemplate(e.target.value)} className="font-mono text-sm" />
              <Popover>
                <PopoverTrigger asChild><Button variant="outline" className="shrink-0"><Braces className="h-4 w-4" /> Insert field</Button></PopoverTrigger>
                <PopoverContent align="end" className="w-60 p-1">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">Patient fields</p>
                  {patientFields.map(f => <button key={f.key} onClick={() => insertVar(f.key)} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted">{f.label}</button>)}
                  <p className="mt-1 border-t px-2 pb-1 pt-2 text-xs font-medium text-muted-foreground">Board columns</p>
                  {included.map(f => <button key={f.columnId} onClick={() => insertVar(f.columnId)} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-muted">{f.label || f.title}</button>)}
                </PopoverContent>
              </Popover>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{live ? 'Example (latest submitted case)' : 'Example'}: <span className="font-medium text-foreground">{sampleName}</span></p>
          </div>

          <Notice tone="info">Autofilled fields are set for the user. Hide them from the form if users should not change them.</Notice>

          <div className="rounded-xl border bg-card shadow-surface">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <p className="text-[15px] font-semibold">Board columns</p>
              <span className="text-xs text-muted-foreground"><span className="tabular">{included.length}</span> fields included</span>
            </div>
            <ul className="divide-y">
              {fields.map((f, i) => (
                <motion.li layout key={f.columnId} transition={{ duration: 0.18 }}
                  {...(f.included ? dropTarget({ key: `scf:${f.columnId}`, accept: ['submit-field'], onDrop: (pl, pos) => dropField(pl.id, f.columnId, pos) }) : {})}
                  className={cn('relative px-5 py-3', !f.included && 'bg-slate-50/60', dnd.payload?.kind === 'submit-field' && dnd.payload.id === f.columnId && 'opacity-40')}>
                  <DropLine show={dnd.overKey === `scf:${f.columnId}`} pos={dnd.pos} />
                  <div className="flex items-center gap-3">
                    <span {...dragSource({ kind: 'submit-field', id: f.columnId })} className="-ml-2 cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag field" title={f.included ? 'Drag to reorder' : 'Drag onto the included fields to add it there'}><GripVertical className="h-4 w-4" /></span>
                    <Checkbox checked={f.included} onCheckedChange={v => set(f.columnId, { included: !!v })} aria-label={`Include ${f.title}`} />
                    <div className="min-w-0 flex-1">
                      <span className="text-sm font-medium">{f.title}</span> <Badge variant="outline" className="ml-1 px-1.5 py-0 text-[10px] font-normal">{f.type}</Badge>
                      {f.type === 'name' && <p className="text-xs text-muted-foreground">The item name comes from the template above; this field only labels it on the form.</p>}
                    </div>
                    {f.included ? (
                      <div className="flex items-center">
                        <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} aria-label="Move up" onClick={() => setFields(fs => move(fs, i, -1))}><ArrowUp className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === included.length - 1} aria-label="Move down" onClick={() => setFields(fs => move(fs, i, 1))}><ArrowDown className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Remove field" onClick={() => set(f.columnId, { included: false })}><X className="h-3.5 w-3.5" /></Button>
                      </div>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => {
                        setFields(fs => {
                          const rest = fs.filter(x => x.columnId !== f.columnId);
                          const n = rest.filter(x => x.included).length;
                          rest.splice(n, 0, { ...f, included: true });
                          return rest;
                        });
                      }}><Plus className="h-3.5 w-3.5" /> Include this field</Button>
                    )}
                  </div>
                  {f.included && (
                    <div className="mt-3 grid gap-3 pl-7 sm:grid-cols-2 xl:grid-cols-4">
                      <div className="space-y-1"><Label className="text-xs">Label</Label><Input className="h-8" value={f.label} placeholder={f.title} onChange={e => set(f.columnId, { label: e.target.value })} /></div>
                      <div className="space-y-1">
                        <Label className="text-xs">Autofill</Label>
                        <Select value={f.autofill} onValueChange={v => set(f.columnId, { autofill: v as any })}>
                          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>{AUTOFILL.filter(a => a.id !== 'status' || f.type === 'status').filter(a => a.id !== 'today' || f.type === 'date').map(a => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        {f.autofill === 'fixed' && <><Label className="text-xs">Fixed value</Label><Input className="h-8" value={f.fixedValue} onChange={e => set(f.columnId, { fixedValue: e.target.value })} /></>}
                        {f.autofill === 'copy' && (
                          <>
                            <Label className="text-xs">Copy from</Label>
                            <Select value={f.copyFrom || undefined} onValueChange={v => set(f.columnId, { copyFrom: v })}>
                              <SelectTrigger className="h-8"><SelectValue placeholder="Patient field" /></SelectTrigger>
                              <SelectContent><SelectGroup><SelectLabel>Patient fields</SelectLabel>{copyFrom.map(c => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}</SelectGroup></SelectContent>
                            </Select>
                          </>
                        )}
                        {f.autofill === 'status' && (
                          <>
                            <Label className="text-xs">Default status</Label>
                            <Select value={f.statusValue || undefined} onValueChange={v => set(f.columnId, { statusValue: v })}>
                              <SelectTrigger className="h-8"><SelectValue placeholder="Status" /></SelectTrigger>
                              <SelectContent>{statusOptions(f).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                            </Select>
                          </>
                        )}
                      </div>
                      <div className="flex flex-col justify-end gap-1.5 text-xs">
                        <label className="flex items-center gap-2"><Checkbox checked={f.show} onCheckedChange={v => set(f.columnId, { show: !!v })} /> Show on the submit form</label>
                        <label className="flex items-center gap-2"><Checkbox checked={f.required} disabled={!f.show} onCheckedChange={v => set(f.columnId, { required: !!v })} /> Required</label>
                      </div>
                    </div>
                  )}
                </motion.li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" onClick={() => setShowPreview(s => !s)}><Eye className="h-4 w-4" /> {showPreview ? 'Hide preview' : 'Show preview'}</Button>
          <Button disabled={!dirty} onClick={async () => {
            if (live) {
              const snap = JSON.stringify({ enabled, template, fields });
              if (await run(`/submit-case-setup/${encodeURIComponent(company.id)}/forms/${encodeURIComponent(pid)}`, 'PUT', { enabled, template, fields }, 'Form configuration saved.')) setSavedSnap(snap);
              return;
            }
            setSavedSnap(JSON.stringify({ enabled, template, fields })); toast.success('Saved (preview)', { description: 'Form configuration saved.' });
          }}><Save className="h-4 w-4" /> Save form</Button>
        </div>
      </div>

      {showPreview && (
        <div className="2xl:sticky 2xl:top-20 2xl:self-start">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Eye className="h-4 w-4 text-muted-foreground" /> What {company.name} users see</p>
          <div className="rounded-xl border bg-card p-5 shadow-surface">
            <p className="text-lg font-semibold">Submit a case</p>
            <p className="mb-4 text-xs text-muted-foreground">to {PRACTICES_.find(p => p.id === pid)?.name}</p>
            {!enabled ? (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">Standard submit form</p>
            ) : (
              <div className="space-y-3">
                {company.routing.enabled && company.routing.userSelectable && (
                  <div className="space-y-1"><Label className="text-xs">Practice</Label><div className="rounded-md border px-3 py-1.5 text-sm">{PRACTICES_.find(p => p.id === pid)?.name}</div></div>
                )}
                {included.filter(f => f.show && f.type !== 'name').map(f => (
                  <div key={f.columnId} className="space-y-1">
                    <Label className="text-xs">{f.label || f.title}{f.required && <span className="text-rose-600"> *</span>}</Label>
                    {f.autofill !== 'none' ? (
                      <div className="flex items-center gap-2 rounded-md border bg-slate-50 px-3 py-1.5 text-sm text-slate-600">
                        <Lock className="h-3 w-3" /> {f.autofill === 'fixed' ? f.fixedValue || '(empty)' : f.autofill === 'today' ? (live ? new Date() : new Date(2026, 11, 2)).toLocaleDateString('en-US') : f.autofill === 'status' ? f.statusValue : `From ${f.copyFrom || 'patient'}`}
                      </div>
                    ) : f.type === 'status' || f.type === 'dropdown' ? (
                      <Select><SelectTrigger className="h-9"><SelectValue placeholder="Choose…" /></SelectTrigger><SelectContent>{statusOptions(f).map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
                    ) : (
                      <Input className="h-9" type={f.type === 'date' ? 'date' : f.type === 'numbers' ? 'number' : 'text'} />
                    )}
                  </div>
                ))}
                {included.filter(f => !f.show).length > 0 && (
                  <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Set in the background: {included.filter(f => !f.show).map(f => f.label || f.title).join(', ')}</p>
                )}
                <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600">New item: <span className="font-medium text-foreground">{sampleName}</span></p>
                <Button className="w-full" onClick={() => toast.info('Preview only. Nothing is submitted.')}><Check className="h-4 w-4" /> Submit case</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
