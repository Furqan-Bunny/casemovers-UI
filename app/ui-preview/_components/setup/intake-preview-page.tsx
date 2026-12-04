'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Pencil, Smartphone, Tablet, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { COMMON_LANGUAGES } from '@/types/intake';
import { PRACTICES } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Q_TYPES } from '../../_mock/setup';
import { PhonePreview, initialState, liveSavedForm, readIntakeDraft, readLiveIntakeDraft, type FormState } from './intake-builder';
import type { LiveIntakeForm } from '@/lib/v2/repo/intake';

/** Full-page patient view of an intake form, including unsaved builder changes. */
export function IntakePreviewPage({ role, clientId, live }: { role: 'admin' | 'medical'; clientId: string; live?: LiveIntakeForm }) {
  const practice = live ? { name: live.practice } : PRACTICES.find(p => p.id === clientId)!;
  const builderHref = role === 'admin' ? P('admin', `/intake-forms/${clientId}`) : P('medical', '/intake-forms');
  const [form, setForm] = React.useState<FormState | null>(null);
  const [unsaved, setUnsaved] = React.useState(false);
  const [device, setDevice] = React.useState<'phone' | 'tablet'>('phone');
  const [lang, setLang] = React.useState('en');
  const [focus, setFocus] = React.useState<{ id: string; n: number } | null>(null);
  const [current, setCurrent] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (live) {
      const d = readLiveIntakeDraft(live);
      const f = d?.form ?? liveSavedForm(live);
      setForm(f);
      setLang(f.defaultLanguage);
      setUnsaved(!!d && JSON.stringify(d.form) !== JSON.stringify(d.saved));
      return;
    }
    const d = readIntakeDraft(clientId);
    const f = d?.form ?? initialState(clientId);
    setForm(f);
    setLang(f.defaultLanguage);
    setUnsaved(!!d && JSON.stringify(d.form) !== JSON.stringify(d.saved));
  }, [clientId, live]);

  if (!form) return null;
  const totalQ = form.pages.reduce((a, p) => a + p.questions.length, 0);
  const required = form.pages.reduce((a, p) => a + p.questions.filter(q => q.required).length, 0);

  return (
    <div>
      <div className="sticky top-16 z-20 -mx-6 -mt-6 mb-6 border-b bg-background/90 px-6 py-3 backdrop-blur lg:-mx-8 lg:-mt-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="ghost" size="sm" className="-ml-2 shrink-0" asChild><Link href={builderHref}><ArrowLeft className="h-4 w-4" /> Back to builder</Link></Button>
            <div className="h-6 w-px bg-border" />
            <div className="min-w-0">
              <h1 className="truncate text-lg font-semibold leading-tight">Patient view · {form.formName || 'Intake form'}</h1>
              <p className="truncate text-xs text-muted-foreground">Every page, as patients see it. Nothing you enter here is saved.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Select value={lang} onValueChange={setLang}>
              <SelectTrigger className="h-9 w-[150px]" aria-label="Preview language"><SelectValue /></SelectTrigger>
              <SelectContent>{form.languages.map(c => <SelectItem key={c} value={c}>{COMMON_LANGUAGES.find(l => l.code === c)?.name}</SelectItem>)}</SelectContent>
            </Select>
            <div className="flex rounded-lg border bg-card p-0.5">
              {([['phone', 'Phone', Smartphone], ['tablet', 'Tablet', Tablet]] as const).map(([id, label, Icon]) => (
                <Button key={id} size="sm" variant={device === id ? 'secondary' : 'ghost'} className="h-8" onClick={() => setDevice(id)} aria-pressed={device === id}>
                  <Icon className="h-4 w-4" /> {label}
                </Button>
              ))}
            </div>
            <Button size="sm" asChild><Link href={builderHref}><Pencil className="h-4 w-4" /> Edit form</Link></Button>
          </div>
        </div>
      </div>

      {unsaved && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" /> You are seeing unsaved changes. Patients still get the last saved form until you save in the builder.
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-[8.5rem] lg:self-start">
          <div className="rounded-xl border bg-card p-4 shadow-surface">
            <p className="text-xs text-muted-foreground">{practice.name}</p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[['Pages', form.pages.length], ['Questions', totalQ], ['Required', required]].map(([l, v]) => (
                <div key={l as string} className="rounded-lg bg-slate-50 py-2">
                  <p className="tabular text-lg font-semibold">{v}</p>
                  <p className="text-[11px] text-muted-foreground">{l}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Offered in <span className="tabular font-medium text-foreground">{form.languages.length}</span> languages{form.active ? '' : ' · '}
              {!form.active && <Badge variant="warning" className="ml-1">Not live</Badge>}
            </p>
          </div>
          <nav className="rounded-xl border bg-card shadow-surface" aria-label="Form pages">
            <p className="border-b px-4 py-3 text-sm font-semibold">Pages</p>
            <ol className="space-y-0.5 p-2">
              {form.pages.map((p, i) => (
                <li key={p.id}>
                  <button
                    onClick={() => setFocus({ id: p.id, n: Date.now() })}
                    className={cn('w-full rounded-lg px-3 py-2 text-left text-sm transition-colors', current === p.id ? 'bg-secondary-50 text-secondary-800' : 'hover:bg-muted/60')}
                  >
                    <p className="font-medium">{i + 1}. {p.title || 'Untitled page'}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {p.questions.length ? p.questions.map(q => q.label || Q_TYPES.find(t => t.id === q.type)?.label).join(' · ') : 'No questions'}
                    </p>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <div className="flex justify-center rounded-2xl border bg-slate-100/80 px-4 py-10">
          <PhonePreview
            key={device}
            form={form}
            focusPageId={focus?.id ?? null}
            focusNonce={focus?.n}
            focusQuestionId={null}
            practice={practice.name}
            bare
            device={device}
            language={lang}
            onStepChange={setCurrent}
          />
        </div>
      </div>
    </div>
  );
}
