'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowLeft, ArrowDown, ArrowUp, Copy, Eye, GripVertical, Type, AlignLeft, CalendarDays, Hash, CircleDot, SquareCheck, Gauge, PersonStanding, Languages, MessageSquareText, Plus, Save, Trash2, Undo2, X, FileText, ChevronLeft, ChevronRight, Smartphone, Check, ClipboardList,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/layout/page-kit';
import { COMMON_LANGUAGES } from '@/types/intake';
import { PRACTICES } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { BODY_PARTS, Q_TYPES, defaultIntakePages, type IntakePage, type IntakeQuestion, type QType } from '../../_mock/setup';
import { ConfirmDelete } from './common';
import { useLiveAction } from '../live-api';
import type { LiveIntakeForm } from '@/lib/v2/repo/intake';
import { DropLine, DropZone, dragSource, dropTarget, placeInList, useDnd, type DragPayload, type DropPos } from '@/components/builder/dnd';

const Q_ICON: Record<QType, React.ComponentType<{ className?: string }>> = {
  text: Type, textarea: AlignLeft, date: CalendarDays, number: Hash, radio: CircleDot, checkbox: SquareCheck, scale: Gauge, body_selector: PersonStanding,
};

export interface FormState {
  formName: string;
  active: boolean;
  defaultLanguage: string;
  languages: string[];
  pages: IntakePage[];
}

const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const move = <T,>(arr: T[], i: number, d: -1 | 1) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
};

export function initialState(clientId: string): FormState {
  const idx = PRACTICES.findIndex(p => p.id === clientId);
  return {
    formName: 'New patient intake',
    active: true,
    defaultLanguage: 'en',
    languages: COMMON_LANGUAGES.map(l => l.code),
    pages: clientId === 'c4' ? [] : defaultIntakePages(Math.max(0, idx)),
  };
}

/* Preview only: the builder keeps its saved form and its unsaved draft for this browser tab,
   so opening the full preview page and coming back keeps your edits. */
const draftKey = (clientId: string) => `cm.preview.intake.${clientId}`;
export type IntakeDraft = { saved: FormState; form: FormState; sms?: boolean };
export function readIntakeDraft(clientId: string): IntakeDraft | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey(clientId));
    return raw ? (JSON.parse(raw) as IntakeDraft) : null;
  } catch {
    return null;
  }
}
function writeIntakeDraft(clientId: string, d: IntakeDraft) {
  try {
    window.sessionStorage.setItem(draftKey(clientId), JSON.stringify(d));
  } catch {
    /* edits just won't survive navigation */
  }
}

/* Live mode: the database holds the saved form. Unsaved edits are cached for this tab (so the full
   preview page can show them) and are dropped as soon as the saved form in the database differs. */
const liveDraftKey = (clientId: string) => `cm.preview.intake.live.${clientId}`;
/** The saved form for live mode: the stored one, or an empty form when the practice uses the default. */
export function liveSavedForm(live: LiveIntakeForm): FormState {
  return (live.saved as FormState | null) ?? { formName: 'New patient intake', active: true, defaultLanguage: 'en', languages: ['en', 'es'], pages: [] };
}
export function readLiveIntakeDraft(live: LiveIntakeForm): IntakeDraft | null {
  try {
    const raw = window.sessionStorage.getItem(liveDraftKey(live.clientId));
    const d = raw ? (JSON.parse(raw) as IntakeDraft) : null;
    return d && JSON.stringify(d.saved) === JSON.stringify(liveSavedForm(live)) ? d : null;
  } catch {
    return null;
  }
}
function writeLiveIntakeDraft(clientId: string, d: IntakeDraft) {
  try {
    window.sessionStorage.setItem(liveDraftKey(clientId), JSON.stringify({ saved: d.saved, form: d.form }));
  } catch {
    /* edits just won't survive navigation */
  }
}

const newQuestion = (type: QType = 'text'): IntakeQuestion => ({
  id: uid('q'), type, required: false, label: '', helpText: '', placeholder: '', options: type === 'radio' || type === 'checkbox' ? ['Option 1', 'Option 2'] : [], minValue: 1, maxValue: 10, minLabel: 'No pain', maxLabel: 'Worst pain', bodyParts: BODY_PARTS,
});

export function IntakeBuilder({ role, clientId, live }: { role: 'admin' | 'medical'; clientId: string; live?: LiveIntakeForm }) {
  const practice = live ? { name: live.practice } : PRACTICES.find(p => p.id === clientId)!;
  const run = useLiveAction();
  const [saved, setSaved] = React.useState<FormState>(() => (live ? liveSavedForm(live) : initialState(clientId)));
  const [form, setForm] = React.useState<FormState>(saved);
  const [past, setPast] = React.useState<FormState[]>([]);
  const [pageId, setPageId] = React.useState<string | null>(form.pages[0]?.id ?? null);
  const [qId, setQId] = React.useState<string | null>(null);
  const [addPage, setAddPage] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [confirm, setConfirm] = React.useState<null | { kind: 'page' | 'question'; id: string; label: string }>(null);
  const [sms, setSms] = React.useState(live ? live.sms : clientId !== 'c3');
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const previewHref = role === 'admin' ? P('admin', `/intake-forms/${clientId}/preview`) : P('medical', '/intake-forms/preview');

  // Restore this tab's draft once, then keep it up to date.
  const [restored, setRestored] = React.useState(false);
  React.useEffect(() => {
    if (live) {
      const base = liveSavedForm(live);
      const d = readLiveIntakeDraft(live);
      setSaved(base);
      setForm(d?.form ?? base);
      setPageId((d?.form ?? base).pages[0]?.id ?? null);
      setSms(live.sms);
      setRestored(true);
      return;
    }
    const d = readIntakeDraft(clientId);
    if (d) {
      setSaved(d.saved);
      setForm(d.form);
      setPageId(d.form.pages[0]?.id ?? null);
      if (typeof d.sms === 'boolean') setSms(d.sms);
    }
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, live]);
  React.useEffect(() => {
    if (!restored) return;
    if (live) writeLiveIntakeDraft(clientId, { saved, form });
    else writeIntakeDraft(clientId, { saved, form, sms });
  }, [restored, clientId, saved, form, sms, live]);

  const update = (fn: (f: FormState) => FormState) => {
    setPast(p => [...p.slice(-30), form]);
    setForm(fn);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(p => p.slice(0, -1));
    setForm(prev);
  };
  const page = form.pages.find(p => p.id === pageId) || null;
  const setPage = (id: string, fn: (p: IntakePage) => IntakePage) => update(f => ({ ...f, pages: f.pages.map(p => (p.id === id ? fn(p) : p)) }));
  const setQ = (qid: string, patch: Partial<IntakeQuestion>) => page && setPage(page.id, p => ({ ...p, questions: p.questions.map(q => (q.id === qid ? { ...q, ...patch } : q)) }));

  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const save = async () => {
    if (live) {
      const snapshot = form;
      const ok = await run(`/intake/${encodeURIComponent(clientId)}`, 'PUT', { form: snapshot }, 'Saved. Patients get the new form on their next link.');
      if (ok) { setSaved(snapshot); setPast([]); }
      return;
    }
    setSaved(form);
    setPast([]);
    toast.success('Saved (preview)', { description: 'Patients get the new form on their next link.' });
  };
  const copyDefault = () => {
    const pages = defaultIntakePages(0);
    update(f => ({ ...f, pages }));
    setPageId(pages[0].id);
    toast.success('Default form copied. Review it, then save.');
  };
  const addNewPage = () => {
    const p: IntakePage = { id: uid('pg'), title: newTitle.trim(), description: '', questions: [] };
    update(f => ({ ...f, pages: [...f.pages, p] }));
    setPageId(p.id);
    setNewTitle('');
    setAddPage(false);
  };
  const addQuestion = () => {
    if (!page) return;
    const q = newQuestion();
    setPage(page.id, p => ({ ...p, questions: [...p.questions, q] }));
    setQId(q.id);
  };
  const duplicateQ = (q: IntakeQuestion) => {
    if (!page) return;
    const c = { ...q, id: uid('q'), label: `${q.label} (copy)` };
    setPage(page.id, p => {
      const i = p.questions.findIndex(x => x.id === q.id);
      const qs = [...p.questions];
      qs.splice(i + 1, 0, c);
      return { ...p, questions: qs };
    });
    setQId(c.id);
  };
  // Drag and drop: palette tiles create questions, grips move questions and pages.
  const dnd = useDnd();
  const dropOnQuestions = (pageTo: string, targetId: string | null, payload: DragPayload, pos: DropPos) => {
    if (payload.kind === 'qtype') {
      const q = newQuestion(payload.id as QType);
      update(f => ({ ...f, pages: f.pages.map(p => (p.id === pageTo ? { ...p, questions: placeInList(p.questions, q, targetId, pos) } : p)) }));
      setPageId(pageTo);
      setQId(q.id);
      return;
    }
    if (payload.kind === 'question') {
      if (payload.id === targetId) return;
      const from = form.pages.find(p => p.questions.some(q => q.id === payload.id));
      const moving = from?.questions.find(q => q.id === payload.id);
      if (!from || !moving) return;
      update(f => ({
        ...f,
        pages: f.pages.map(p => {
          let qs = p.id === from.id ? p.questions.filter(q => q.id !== moving.id) : p.questions;
          if (p.id === pageTo) qs = placeInList(qs, moving, targetId, pos);
          return qs === p.questions ? p : { ...p, questions: qs };
        }),
      }));
      if (from.id !== pageTo) toast.success(`Moved to "${form.pages.find(p => p.id === pageTo)?.title || 'Untitled page'}"`);
    }
  };
  const dropOnPage = (targetPage: string, payload: DragPayload, pos: DropPos) => {
    if (payload.kind === 'page') {
      if (payload.id === targetPage) return;
      update(f => {
        const moving = f.pages.find(p => p.id === payload.id);
        return moving ? { ...f, pages: placeInList(f.pages, moving, targetPage, pos) } : f;
      });
    } else {
      dropOnQuestions(targetPage, null, payload, 'inside');
    }
  };
  const addOfType = (type: QType) => {
    if (!page) return;
    const q = newQuestion(type);
    setPage(page.id, p => ({ ...p, questions: [...p.questions, q] }));
    setQId(q.id);
  };
  const draggingQ = dnd.payload?.kind === 'qtype' || dnd.payload?.kind === 'question';

  const doDelete = () => {
    if (!confirm) return;
    if (confirm.kind === 'page') {
      const rest = form.pages.filter(p => p.id !== confirm.id);
      update(f => ({ ...f, pages: rest }));
      if (pageId === confirm.id) setPageId(rest[0]?.id ?? null);
    } else if (page) {
      setPage(page.id, p => ({ ...p, questions: p.questions.filter(q => q.id !== confirm.id) }));
      if (qId === confirm.id) setQId(null);
    }
    setConfirm(null);
  };

  const totalQ = form.pages.reduce((a, p) => a + p.questions.length, 0);
  const q = page?.questions.find(x => x.id === qId) || null;

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-6 -mt-6 mb-6 border-b bg-background/90 px-6 py-3 backdrop-blur lg:-mx-8 lg:-mt-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {role === 'admin' && (
              <>
                <Button variant="ghost" size="sm" className="-ml-2 shrink-0" asChild><Link href={P('admin', '/intake-forms')}><ArrowLeft className="h-4 w-4" /> Intake forms</Link></Button>
                <div className="h-6 w-px bg-border" />
              </>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold leading-tight">{form.formName.trim() || 'Intake form builder'}</h1>
              <p className="truncate text-xs text-muted-foreground">
                {practice.name} · <span className="tabular">{form.pages.length}</span> pages · <span className="tabular">{totalQ}</span> questions · patients fill it in on their phone
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AnimatePresence>
              {dirty && (
                <motion.span initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="hidden items-center gap-1.5 text-xs text-amber-800 md:flex">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> Unsaved changes
                  <button className="ml-1 text-muted-foreground underline-offset-2 hover:underline" onClick={() => { setForm(saved); setPast([]); }}>Discard</button>
                </motion.span>
              )}
            </AnimatePresence>
            <Button variant="outline" size="sm" onClick={undo} disabled={!past.length}><Undo2 className="h-4 w-4" /> Undo</Button>
            <Button variant="outline" size="sm" disabled={!form.pages.length} asChild={form.pages.length > 0}>
              {form.pages.length > 0 ? <Link href={previewHref}><Eye className="h-4 w-4" /> Full preview</Link> : <span><Eye className="h-4 w-4" /> Full preview</span>}
            </Button>
            <Button size="sm" onClick={save} disabled={!dirty}><Save className="h-4 w-4" /> Save changes</Button>
          </div>
        </div>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border bg-card p-4 shadow-surface lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="ib-name">Form name</Label>
              <Input id="ib-name" value={form.formName} onChange={e => update(f => ({ ...f, formName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label>Default language</Label>
              <Select value={form.defaultLanguage} onValueChange={v => update(f => ({ ...f, defaultLanguage: v, languages: f.languages.includes(v) ? f.languages : [...f.languages, v] }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{COMMON_LANGUAGES.map(l => <SelectItem key={l.code} value={l.code}>{l.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-end justify-between gap-2">
              <label className="flex items-center gap-2 text-sm"><Switch checked={form.active} onCheckedChange={v => update(f => ({ ...f, active: v }))} /> Form is live</label>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Languages className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm">Languages</span>
            <Badge variant="brand" className="tabular">{form.languages.length} of {COMMON_LANGUAGES.length}</Badge>
            <span className="text-xs text-muted-foreground">You write in English; patients see an automatic translation.</span>
            <Popover>
              <PopoverTrigger asChild><Button variant="outline" size="sm" className="ml-auto">Choose languages</Button></PopoverTrigger>
              <PopoverContent className="w-72 p-2" align="end">
                <div className="mb-1 flex items-center justify-between px-2 py-1">
                  <span className="text-xs font-medium text-muted-foreground">Offered to patients</span>
                  <button className="text-xs text-secondary-700 hover:underline" onClick={() => update(f => ({ ...f, languages: COMMON_LANGUAGES.map(l => l.code) }))}>Select all</button>
                </div>
                <div className="max-h-72 overflow-y-auto">
                  {COMMON_LANGUAGES.map(l => (
                    <label key={l.code} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/50">
                      <Checkbox checked={form.languages.includes(l.code)} disabled={l.code === form.defaultLanguage}
                        onCheckedChange={() => update(f => ({ ...f, languages: f.languages.includes(l.code) ? f.languages.filter(x => x !== l.code) : [...f.languages, l.code] }))} />
                      <span className="flex-1">{l.name}</span>
                      <span className="text-xs text-muted-foreground">{l.nativeName}</span>
                    </label>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {form.languages.map(c => <Badge key={c} variant="neutral" className="font-normal">{COMMON_LANGUAGES.find(l => l.code === c)?.name}</Badge>)}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-surface">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-sm font-medium"><MessageSquareText className="h-4 w-4 text-muted-foreground" /> Intake text message</p>
              <p className="mt-1 text-xs text-muted-foreground">Send patients a text message with a link to complete their intake form.</p>
            </div>
            <Switch checked={sms} aria-label="Intake text message" onCheckedChange={async v => {
              if (live) { if (await run(`/intake/${encodeURIComponent(clientId)}`, 'PATCH', { sms: v }, v ? 'Intake SMS enabled' : 'Intake SMS disabled')) setSms(v); return; }
              setSms(v); toast.success(v ? 'Intake SMS enabled' : 'Intake SMS disabled');
            }} />
          </div>
          <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            {sms ? <>&ldquo;{practice.name}: please fill in your intake form before your visit: https://cm.example/i/7Hq2&rdquo;</> : 'No text is sent. Staff share the link by hand.'}
          </div>
        </div>
      </div>

      {form.pages.length === 0 ? (
        <EmptyState icon={ClipboardList} title="This practice uses the default form" description="Start from the default form and change what you need, or build one from scratch."
          action={<div className="flex gap-2"><Button variant="outline" onClick={copyDefault}><Copy className="h-4 w-4" /> Copy default form</Button><Button onClick={() => setAddPage(true)}><Plus className="h-4 w-4" /> Add first page</Button></div>} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[272px_minmax(0,1fr)_340px]">
          {/* Pages */}
          <div className="space-y-4 xl:sticky xl:top-[8.5rem] xl:self-start">
          <div className="rounded-xl border bg-card shadow-surface">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <p className="text-sm font-semibold">Pages</p>
              <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Add page" onClick={() => setAddPage(true)}><Plus className="h-4 w-4" /></Button>
            </div>
            <ul className="space-y-1 p-2">
              {form.pages.map((p, i) => (
                <motion.li layout key={p.id} transition={{ duration: 0.18 }}
                  {...dropTarget({ key: `page:${p.id}`, accept: ['page', 'question', 'qtype'], onDrop: (pl, pos) => dropOnPage(p.id, pl, pos) })}
                  className={cn('group relative flex items-center gap-1 rounded-lg border px-2 py-2 text-sm transition-colors',
                    p.id === pageId ? 'border-secondary-300 bg-secondary-50' : 'border-transparent hover:bg-muted/50',
                    dnd.overKey === `page:${p.id}` && dnd.payload?.kind !== 'page' && 'border-secondary-500 bg-secondary-100 ring-2 ring-secondary-200',
                    dnd.payload?.kind === 'page' && dnd.payload.id === p.id && 'opacity-40')}>
                  <DropLine show={dnd.overKey === `page:${p.id}` && dnd.payload?.kind === 'page'} pos={dnd.pos} />
                  <span {...dragSource({ kind: 'page', id: p.id })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" title="Drag to reorder pages" aria-label="Drag page"><GripVertical className="h-4 w-4" /></span>
                  <button className="min-w-0 flex-1 text-left" onClick={() => { setPageId(p.id); setQId(null); }}>
                    <p className="truncate font-medium">{i + 1}. {p.title || 'Untitled page'}</p>
                    <p className="text-xs tabular text-muted-foreground">{p.questions.length} questions</p>
                  </button>
                  <div className="flex flex-col">
                    <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === 0} aria-label="Move page up" onClick={() => update(f => ({ ...f, pages: move(f.pages, i, -1) }))}><ArrowUp className="h-3 w-3" /></button>
                    <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === form.pages.length - 1} aria-label="Move page down" onClick={() => update(f => ({ ...f, pages: move(f.pages, i, 1) }))}><ArrowDown className="h-3 w-3" /></button>
                  </div>
                  <button className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-700" aria-label="Delete page" onClick={() => setConfirm({ kind: 'page', id: p.id, label: p.title })}><Trash2 className="h-3.5 w-3.5" /></button>
                </motion.li>
              ))}
            </ul>
            <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">Drag a page to reorder. Drop a question on a page to move it there.</p>
          </div>

          {/* Elements palette */}
          <div className="rounded-xl border bg-card shadow-surface">
            <div className="border-b px-4 py-3">
              <p className="text-sm font-semibold">Question types</p>
              <p className="text-[11px] text-muted-foreground">Drag into the questions list, or click to add at the end.</p>
            </div>
            <div className="grid grid-cols-2 gap-1.5 p-2">
              {Q_TYPES.map(t => {
                const Icon = Q_ICON[t.id];
                return (
                  <button key={t.id} type="button" {...dragSource({ kind: 'qtype', id: t.id }, { effect: 'copy' })} onClick={() => addOfType(t.id)} disabled={!page}
                    className="flex cursor-grab items-center gap-2 rounded-lg border bg-background px-2 py-2 text-left text-xs font-medium shadow-xs transition-colors hover:border-secondary-300 hover:bg-secondary-50 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-secondary-600" /> <span className="leading-tight">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          </div>

          {/* Page editor */}
          <div className="min-w-0 space-y-4">
            {page && (
              <div className="rounded-xl border bg-card p-4 shadow-surface">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label htmlFor="ib-pt">Page title</Label><Input id="ib-pt" value={page.title} onChange={e => setPage(page.id, p => ({ ...p, title: e.target.value }))} /></div>
                  <div className="space-y-1.5"><Label htmlFor="ib-pd">Short description</Label><Input id="ib-pd" value={page.description} placeholder="Shown under the title" onChange={e => setPage(page.id, p => ({ ...p, description: e.target.value }))} /></div>
                </div>
              </div>
            )}
            {page && (
              <div className="rounded-xl border bg-card shadow-surface">
                <div className="flex items-center justify-between border-b px-4 py-3">
                  <p className="text-sm font-semibold">Questions <span className="tabular font-normal text-muted-foreground">({page.questions.length})</span></p>
                  <Button size="sm" onClick={addQuestion}><Plus className="h-3.5 w-3.5" /> Add question</Button>
                </div>
                {page.questions.length === 0 ? (
                  <div className="p-4">
                    <DropZone active={draggingQ} over={dnd.overKey === `qend:${page.id}`} className="px-4 py-10"
                      {...dropTarget({ key: `qend:${page.id}`, accept: ['qtype', 'question'], mode: 'inside', onDrop: (pl, pos) => dropOnQuestions(page.id, null, pl, pos) })}>
                      {draggingQ ? 'Drop here to add it to this page' : <>No questions on this page. Drag a question type here, or <button className="text-secondary-700 underline" onClick={addQuestion}>add your first question</button>.</>}
                    </DropZone>
                  </div>
                ) : (
                  <ul className="divide-y">
                    {page.questions.map((x, i) => (
                      <motion.li layout key={x.id} transition={{ duration: 0.18 }}
                        {...dropTarget({ key: `q:${x.id}`, accept: ['qtype', 'question'], onDrop: (pl, pos) => dropOnQuestions(page.id, x.id, pl, pos) })}
                        className={cn('relative', x.id === qId && 'bg-blue-50/40', dnd.payload?.kind === 'question' && dnd.payload.id === x.id && 'opacity-40')}>
                        <DropLine show={dnd.overKey === `q:${x.id}`} pos={dnd.pos} />
                        <div className="flex items-center gap-2 px-3 py-2.5">
                          <span {...dragSource({ kind: 'question', id: x.id })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" title="Drag to move" aria-label="Drag question"><GripVertical className="h-4 w-4" /></span>
                          <div className="flex flex-col">
                            <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === 0} aria-label="Move question up" onClick={() => setPage(page.id, p => ({ ...p, questions: move(p.questions, i, -1) }))}><ArrowUp className="h-3 w-3" /></button>
                            <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === page.questions.length - 1} aria-label="Move question down" onClick={() => setPage(page.id, p => ({ ...p, questions: move(p.questions, i, 1) }))}><ArrowDown className="h-3 w-3" /></button>
                          </div>
                          <button className="min-w-0 flex-1 text-left" onClick={() => setQId(qId === x.id ? null : x.id)}>
                            <p className="truncate text-sm font-medium">{x.label || <span className="text-muted-foreground">Untitled question</span>} {x.required && <span className="text-rose-600">*</span>}</p>
                            <p className="text-xs text-muted-foreground">{Q_TYPES.find(t => t.id === x.type)?.label}{x.options.length > 0 && (x.type === 'radio' || x.type === 'checkbox') ? ` · ${x.options.length} options` : ''}{x.type === 'scale' ? ` · ${x.minValue}–${x.maxValue}` : ''}</p>
                          </button>
                          {x.required && <Badge variant="neutral">Required</Badge>}
                          <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Duplicate question" onClick={() => duplicateQ(x)}><Copy className="h-3.5 w-3.5" /></Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7 hover:text-rose-700" aria-label="Delete question" onClick={() => setConfirm({ kind: 'question', id: x.id, label: x.label })}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                        <AnimatePresence initial={false}>
                          {x.id === qId && q && (
                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
                              <QuestionEditor q={q} onChange={p => setQ(q.id, p)} onClose={() => setQId(null)} />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.li>
                    ))}
                    {draggingQ && (
                      <li className="p-2">
                        <DropZone active over={dnd.overKey === `qend:${page.id}`} className="py-3 text-xs"
                          {...dropTarget({ key: `qend:${page.id}`, accept: ['qtype', 'question'], mode: 'inside', onDrop: (pl, pos) => dropOnQuestions(page.id, null, pl, pos) })}>
                          Drop here to add at the end
                        </DropZone>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Live phone preview */}
          <div className="xl:sticky xl:top-[8.5rem] xl:self-start">
            <PhonePreview form={form} focusPageId={pageId} focusQuestionId={qId} practice={practice.name} />
          </div>
        </div>
      )}

      <Dialog open={addPage} onOpenChange={setAddPage}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add page</DialogTitle><DialogDescription>Each page is one step for the patient.</DialogDescription></DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="ib-np">Page title</Label><Input id="ib-np" autoFocus value={newTitle} placeholder="e.g. Personal information" onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === 'Enter' && newTitle.trim() && addNewPage()} /></div>
          <DialogFooter><Button variant="outline" onClick={() => setAddPage(false)}>Cancel</Button><Button disabled={!newTitle.trim()} onClick={addNewPage}>Add page</Button></DialogFooter>
        </DialogContent>
      </Dialog>


      <ConfirmDelete open={!!confirm} onOpenChange={o => !o && setConfirm(null)}
        title={confirm?.kind === 'page' ? `Delete page "${confirm?.label || 'Untitled'}"?` : 'Delete this question?'}
        description={confirm?.kind === 'page' ? 'The page and all its questions are removed. You can undo until you save.' : `"${confirm?.label || 'Untitled question'}" is removed. You can undo until you save.`}
        onConfirm={doDelete} />
    </div>
  );
}

function QuestionEditor({ q, onChange, onClose }: { q: IntakeQuestion; onChange: (p: Partial<IntakeQuestion>) => void; onClose: () => void }) {
  // Options are plain strings (text may repeat), so drag uses their index.
  const dnd = useDnd();
  const optKind = `opt:${q.id}`;
  const dropOption = (from: number, to: number, pos: DropPos) => {
    if (from === to) return;
    const list = [...q.options];
    const [item] = list.splice(from, 1);
    let at = to > from ? to - 1 : to;
    if (pos === 'after') at += 1;
    list.splice(at, 0, item);
    onChange({ options: list });
  };
  return (
    <div className="mx-3 mb-3 space-y-4 rounded-lg border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <Label>Question type</Label>
          <Select value={q.type} onValueChange={v => onChange({ type: v as QType, options: (v === 'radio' || v === 'checkbox') && !q.options.length ? ['Option 1', 'Option 2'] : q.options })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{Q_TYPES.map(t => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm"><Switch checked={q.required} onCheckedChange={v => onChange({ required: v })} /> Required</label>
      </div>
      <div className="space-y-1.5">
        <Label>Question</Label>
        <Input value={q.label} autoFocus placeholder="What should the patient answer?" onChange={e => onChange({ label: e.target.value })} />
        <p className="text-xs text-muted-foreground">Write it in English. It is auto-translated for patients.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label>Help text</Label><Input value={q.helpText} placeholder="Optional hint under the question" onChange={e => onChange({ helpText: e.target.value })} /></div>
        {['text', 'textarea', 'number'].includes(q.type) && <div className="space-y-1.5"><Label>Placeholder</Label><Input value={q.placeholder} placeholder="Example answer" onChange={e => onChange({ placeholder: e.target.value })} /></div>}
      </div>
      {(q.type === 'radio' || q.type === 'checkbox') && (
        <div className="space-y-2">
          <Label>Options</Label>
          {q.options.map((o, i) => (
            <div key={i}
              {...dropTarget({ key: `${optKind}:${i}`, accept: [optKind], onDrop: (pl, pos) => dropOption(Number(pl.id), i, pos) })}
              className={cn('relative flex items-center gap-2', dnd.payload?.kind === optKind && dnd.payload.id === String(i) && 'opacity-40')}>
              <DropLine show={dnd.overKey === `${optKind}:${i}`} pos={dnd.pos} />
              <span {...dragSource({ kind: optKind, id: String(i) })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag option" title="Drag to reorder"><GripVertical className="h-4 w-4" /></span>
              <span className={cn('h-3.5 w-3.5 shrink-0 border border-slate-400', q.type === 'radio' ? 'rounded-full' : 'rounded-sm')} />
              <Input className="h-8" value={o} onChange={e => onChange({ options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
              <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Move option up" disabled={i === 0} onClick={() => onChange({ options: move(q.options, i, -1) })}><ArrowUp className="h-3.5 w-3.5" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Remove option" disabled={q.options.length <= 1} onClick={() => onChange({ options: q.options.filter((_, j) => j !== i) })}><X className="h-3.5 w-3.5" /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => onChange({ options: [...q.options, `Option ${q.options.length + 1}`] })}><Plus className="h-3.5 w-3.5" /> Add option</Button>
        </div>
      )}
      {q.type === 'scale' && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1.5"><Label>Lowest</Label><Input type="number" value={q.minValue} onChange={e => onChange({ minValue: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Highest</Label><Input type="number" value={q.maxValue} onChange={e => onChange({ maxValue: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label>Low label</Label><Input value={q.minLabel} onChange={e => onChange({ minLabel: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>High label</Label><Input value={q.maxLabel} onChange={e => onChange({ maxLabel: e.target.value })} /></div>
          {q.minValue >= q.maxValue && <p className="text-xs text-rose-700 sm:col-span-4">The highest value must be above the lowest.</p>}
        </div>
      )}
      {q.type === 'body_selector' && (
        <div className="space-y-2">
          <Label>Body areas patients can pick</Label>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {BODY_PARTS.map(b => (
              <label key={b} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-muted/50">
                <Checkbox checked={q.bodyParts.includes(b)} onCheckedChange={() => onChange({ bodyParts: q.bodyParts.includes(b) ? q.bodyParts.filter(x => x !== b) : [...q.bodyParts, b] })} /> {b}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-end"><Button size="sm" variant="ghost" onClick={onClose}><Check className="h-3.5 w-3.5" /> Done</Button></div>
    </div>
  );
}

/* ---------------- Patient-facing preview ---------------- */

export function PhonePreview({ form, focusPageId, focusQuestionId, practice, bare, device = 'phone', language, onStepChange, focusNonce }: {
  form: FormState; focusPageId: string | null; focusQuestionId: string | null; practice: string; bare?: boolean;
  device?: 'phone' | 'tablet'; language?: string; onStepChange?: (pageId: string | null) => void; focusNonce?: number;
}) {
  const [step, setStep] = React.useState(0);
  const [langState, setLang] = React.useState(form.defaultLanguage);
  const lang = language ?? langState;
  React.useEffect(() => { onStepChange?.(form.pages[step]?.id ?? null); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [step]);
  const [answers, setAnswers] = React.useState<Record<string, any>>({});
  const [done, setDone] = React.useState(false);
  React.useEffect(() => {
    const i = form.pages.findIndex(p => p.id === focusPageId);
    if (i >= 0) { setStep(i); setDone(false); }
  }, [focusPageId, form.pages, focusNonce]);
  React.useEffect(() => {
    if (focusQuestionId) document.getElementById(`pv-${focusQuestionId}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [focusQuestionId]);
  const page = form.pages[Math.min(step, form.pages.length - 1)];
  const L = COMMON_LANGUAGES.find(l => l.code === lang);
  const set = (id: string, v: any) => setAnswers(a => ({ ...a, [id]: v }));
  const missing = page?.questions.filter(q => q.required && (answers[q.id] === undefined || answers[q.id] === '' || (Array.isArray(answers[q.id]) && !answers[q.id].length))) || [];

  return (
    <div>
      {!bare && (
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><Smartphone className="h-4 w-4 text-muted-foreground" /> Live preview</p>
          <Select value={lang} onValueChange={setLang}>
            <SelectTrigger className="h-8 w-[130px] text-xs" aria-label="Preview language"><SelectValue /></SelectTrigger>
            <SelectContent>{form.languages.map(c => <SelectItem key={c} value={c}>{COMMON_LANGUAGES.find(l => l.code === c)?.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      <div className={cn('mx-auto border-slate-800 bg-slate-800 shadow-raised transition-[width] duration-300', device === 'tablet' ? 'w-[600px] max-w-full rounded-[1.8rem] border-[14px]' : 'w-[320px] rounded-[2.2rem] border-[10px]')}>
        <div className={cn('relative flex flex-col overflow-hidden bg-white transition-[height] duration-300', device === 'tablet' ? 'h-[760px] rounded-[1rem]' : 'h-[600px] rounded-[1.6rem]')}>
          <div className="mx-auto mt-1.5 h-4 w-24 rounded-full bg-slate-800" />
          <div className="border-b px-4 pb-3 pt-2">
            <p className="text-[11px] font-medium text-secondary-700">{practice}</p>
            <p className="text-sm font-semibold">{form.formName}</p>
            {lang !== 'en' && <p className="mt-1 rounded bg-blue-50 px-2 py-1 text-[10px] text-blue-800">Shown in {L?.nativeName}. Translated automatically.</p>}
            <div className="mt-2 flex gap-1">
              {form.pages.map((p, i) => <span key={p.id} className={cn('h-1 flex-1 rounded-full transition-colors', i <= step && !done ? 'bg-secondary-500' : done ? 'bg-secondary-500' : 'bg-slate-200')} />)}
            </div>
          </div>
          {done ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-6 w-6" /></span>
              <p className="font-semibold">Thank you</p>
              <p className="mt-1 text-xs text-muted-foreground">Your answers were sent to {practice}.</p>
              <Button size="sm" variant="outline" className="mt-4" onClick={() => { setDone(false); setStep(0); setAnswers({}); }}>Start again</Button>
            </div>
          ) : page ? (
            <>
              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3">
                <div>
                  <p className="text-[11px] text-muted-foreground">Step {step + 1} of {form.pages.length}</p>
                  <p className="text-base font-semibold">{page.title || 'Untitled page'}{lang !== 'en' && <span className="ml-1 text-[10px] font-normal text-muted-foreground">({lang.toUpperCase()})</span>}</p>
                  {page.description && <p className="text-xs text-muted-foreground">{page.description}</p>}
                </div>
                {page.questions.length === 0 && <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">No questions on this page yet.</p>}
                {page.questions.map(q => (
                  <div key={q.id} id={`pv-${q.id}`} className={cn('rounded-lg p-1.5 transition-colors', q.id === focusQuestionId && 'bg-blue-50 ring-1 ring-blue-200')}>
                    <p className="mb-1 text-[13px] font-medium">{q.label || 'Untitled question'}{q.required && <span className="text-rose-600"> *</span>}</p>
                    {q.helpText && <p className="mb-1.5 text-[11px] text-muted-foreground">{q.helpText}</p>}
                    <PreviewInput q={q} value={answers[q.id]} onChange={v => set(q.id, v)} />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 border-t px-4 py-3">
                <Button size="sm" variant="outline" disabled={step === 0} onClick={() => setStep(s => s - 1)}><ChevronLeft className="h-3.5 w-3.5" /> Back</Button>
                <Button size="sm" className="ml-auto" onClick={() => {
                  if (missing.length) { toast.error(`Answer ${missing.length} required question${missing.length === 1 ? '' : 's'} first`); return; }
                  if (step < form.pages.length - 1) setStep(s => s + 1); else setDone(true);
                }}>{step < form.pages.length - 1 ? <>Next <ChevronRight className="h-3.5 w-3.5" /></> : 'Submit'}</Button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground"><FileText className="mr-1 h-4 w-4" /> No pages yet</div>
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewInput({ q, value, onChange }: { q: IntakeQuestion; value: any; onChange: (v: any) => void }) {
  const base = 'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[13px] outline-none focus:border-secondary-500 focus:ring-1 focus:ring-secondary-500';
  switch (q.type) {
    case 'textarea':
      return <textarea className={cn(base, 'min-h-[64px]')} placeholder={q.placeholder} value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'date':
      return <input type="date" className={base} value={value || ''} onChange={e => onChange(e.target.value)} />;
    case 'number':
      return <input type="number" className={base} placeholder={q.placeholder} value={value ?? ''} onChange={e => onChange(e.target.value)} />;
    case 'radio':
      return (
        <div className="space-y-1">
          {q.options.map(o => (
            <button key={o} type="button" onClick={() => onChange(o)} className={cn('flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[13px]', value === o ? 'border-secondary-500 bg-secondary-50' : 'border-slate-200')}>
              <span className={cn('flex h-3.5 w-3.5 items-center justify-center rounded-full border', value === o ? 'border-secondary-600' : 'border-slate-400')}>{value === o && <span className="h-1.5 w-1.5 rounded-full bg-secondary-600" />}</span>{o}
            </button>
          ))}
        </div>
      );
    case 'checkbox': {
      const arr: string[] = value || [];
      return (
        <div className="space-y-1">
          {q.options.map(o => {
            const on = arr.includes(o);
            return (
              <button key={o} type="button" onClick={() => onChange(on ? arr.filter(x => x !== o) : [...arr, o])} className={cn('flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[13px]', on ? 'border-secondary-500 bg-secondary-50' : 'border-slate-200')}>
                <span className={cn('flex h-3.5 w-3.5 items-center justify-center rounded-sm border', on ? 'border-secondary-600 bg-secondary-600 text-white' : 'border-slate-400')}>{on && <Check className="h-2.5 w-2.5" />}</span>{o}
              </button>
            );
          })}
        </div>
      );
    }
    case 'scale': {
      const n = Math.max(1, q.maxValue - q.minValue + 1);
      return (
        <div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(n, 11)}, minmax(0, 1fr))` }}>
            {Array.from({ length: Math.min(n, 11) }, (_, i) => q.minValue + i).map(v => (
              <button key={v} type="button" onClick={() => onChange(v)} className={cn('rounded border py-1 text-[11px] tabular', value === v ? 'border-secondary-600 bg-secondary-600 text-white' : 'border-slate-200')}>{v}</button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>{q.minLabel}</span><span>{q.maxLabel}</span></div>
        </div>
      );
    }
    case 'body_selector': {
      const arr: string[] = value || [];
      const tog = (b: string) => onChange(arr.includes(b) ? arr.filter(x => x !== b) : [...arr, b]);
      const has = (b: string) => arr.includes(b);
      const zone = (b: string, props: React.SVGProps<any>, El: 'rect' | 'circle' | 'ellipse' = 'rect') => {
        if (!q.bodyParts.includes(b)) return null;
        const p = { ...props, onClick: () => tog(b), className: cn('cursor-pointer stroke-slate-400 transition-colors', has(b) ? 'fill-rose-400' : 'fill-slate-100 hover:fill-rose-100') } as any;
        return El === 'circle' ? <circle key={b} {...p}><title>{b}</title></circle> : El === 'ellipse' ? <ellipse key={b} {...p}><title>{b}</title></ellipse> : <rect key={b} {...p}><title>{b}</title></rect>;
      };
      return (
        <div className="flex gap-3">
          <svg viewBox="0 0 100 200" className="h-44 w-24 shrink-0" aria-label="Body map">
            {zone('Head', { cx: 50, cy: 16, r: 12 }, 'circle')}
            {zone('Neck', { x: 44, y: 28, width: 12, height: 8, rx: 2 })}
            {zone('Left shoulder', { x: 24, y: 36, width: 16, height: 10, rx: 4 })}
            {zone('Right shoulder', { x: 60, y: 36, width: 16, height: 10, rx: 4 })}
            {zone('Upper back', { x: 38, y: 38, width: 24, height: 24, rx: 3 })}
            {zone('Lower back', { x: 38, y: 63, width: 24, height: 20, rx: 3 })}
            {zone('Left arm', { x: 18, y: 48, width: 10, height: 40, rx: 4 })}
            {zone('Right arm', { x: 72, y: 48, width: 10, height: 40, rx: 4 })}
            {zone('Left hand', { cx: 23, cy: 95, rx: 6, ry: 7 }, 'ellipse')}
            {zone('Right hand', { cx: 77, cy: 95, rx: 6, ry: 7 }, 'ellipse')}
            {zone('Hips', { x: 36, y: 84, width: 28, height: 14, rx: 4 })}
            {zone('Left knee', { x: 36, y: 128, width: 12, height: 14, rx: 4 })}
            {zone('Right knee', { x: 52, y: 128, width: 12, height: 14, rx: 4 })}
            <rect x="37" y="99" width="10" height="28" rx="3" className="fill-slate-50 stroke-slate-300" />
            <rect x="53" y="99" width="10" height="28" rx="3" className="fill-slate-50 stroke-slate-300" />
            <rect x="37" y="143" width="10" height="34" rx="3" className="fill-slate-50 stroke-slate-300" />
            <rect x="53" y="143" width="10" height="34" rx="3" className="fill-slate-50 stroke-slate-300" />
            {zone('Left foot', { cx: 41, cy: 185, rx: 7, ry: 5 }, 'ellipse')}
            {zone('Right foot', { cx: 59, cy: 185, rx: 7, ry: 5 }, 'ellipse')}
          </svg>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">Tap the body or pick below.</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {q.bodyParts.map(b => (
                <button key={b} type="button" onClick={() => tog(b)} className={cn('rounded-full border px-2 py-0.5 text-[10px]', has(b) ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-slate-200 text-slate-600')}>{b}</button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    default:
      return <input className={base} placeholder={q.placeholder} value={value || ''} onChange={e => onChange(e.target.value)} />;
  }
}
