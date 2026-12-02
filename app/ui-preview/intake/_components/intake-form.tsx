'use client';

/* eslint-disable @next/next/no-img-element */
import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Activity, ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardCheck, Globe, HeartPulse, Info, Languages, Pencil, Shield, Stethoscope, User, Bone, Eraser, Type,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ES, INTAKE_PAGES, LANGUAGES, BODY_PARTS, type IntakeQuestion } from '../../_mock/patient';
import { BodySelector } from './body-selector';

import { Loader } from '@/components/ui/loader';
const ICONS = { user: User, activity: Activity, bone: Bone, heart: HeartPulse, stethoscope: Stethoscope, shield: Shield };
type Answers = Record<string, any>;

export function IntakeForm() {
  const [lang, setLang] = React.useState('en');
  const [translating, setTranslating] = React.useState(false);
  const [page, setPage] = React.useState(0); // INTAKE_PAGES.length = review
  const [answers, setAnswers] = React.useState<Answers>({ firstName: 'Elena', lastName: 'Duarte' });
  const [missing, setMissing] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const t = React.useCallback((s: string) => (lang === 'es' ? ES[s] ?? s : s), [lang]);
  const total = INTAKE_PAGES.length + 1;
  const isReview = page === INTAKE_PAGES.length;
  const current = INTAKE_PAGES[page];
  const langMeta = LANGUAGES.find(l => l.code === lang)!;

  const setA = (id: string, v: any) => { setAnswers(a => ({ ...a, [id]: v })); setMissing(m => m.filter(x => x !== id)); };
  const empty = (q: IntakeQuestion) => {
    const v = answers[q.id];
    return v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
  };
  const go = (n: number) => { setPage(n); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const next = () => {
    const miss = current.questions.filter(q => q.required && empty(q)).map(q => q.id);
    setMissing(miss);
    if (miss.length) return;
    go(page + 1);
  };
  const changeLang = (code: string) => {
    setLang(code);
    if (code === 'en') return;
    setTranslating(true);
    setTimeout(() => setTranslating(false), 600);
  };
  const submit = () => {
    setSubmitting(true);
    setTimeout(() => { setSubmitting(false); setDone(true); toast.success('Saved (preview)'); window.scrollTo({ top: 0 }); }, 900);
  };

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
          <img src="/logo.png" alt="CaseMovers" width={132} height={44} className="h-8 w-auto" />
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5" aria-label="Language">
                {translating ? <Loader className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                {langMeta.native}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="max-h-[400px] w-60 overflow-y-auto p-1">
              {LANGUAGES.map(l => (
                <button key={l.code} onClick={() => changeLang(l.code)} className={cn('flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent', l.code === lang && 'bg-accent')}>
                  <span className="w-7 rounded bg-slate-100 py-0.5 text-center text-[10px] font-semibold uppercase text-slate-600">{l.code}</span>
                  <span className="flex-1">{l.native}</span>
                  <span className="text-xs text-muted-foreground">{l.name}</span>
                  {l.code === lang && <Check className="h-4 w-4 text-secondary-600" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        </div>
        {!done && (
          <div className="mx-auto max-w-xl px-4 pb-3">
            <div className="mb-1.5 flex items-baseline justify-between text-xs">
              <span className="font-semibold text-foreground">{t('New patient intake')} · Northside Spine &amp; Pain</span>
              <span className="tabular text-muted-foreground">{t('Step')} {page + 1} {t('of')} {total}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-secondary-500 transition-[width] duration-300" style={{ width: `${((page + 1) / total) * 100}%` }} />
            </div>
            <div className="mt-2 flex justify-center gap-1.5" aria-hidden>
              {Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1.5 rounded-full transition-all', i === page ? 'w-5 bg-ink' : i < page ? 'w-1.5 bg-secondary-500' : 'w-1.5 bg-slate-300')} />)}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-xl px-4 py-6">
        {lang !== 'en' && lang !== 'es' && !done && (
          <p className="mb-4 flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800"><Languages className="mt-0.5 h-3.5 w-3.5 shrink-0" /> In the live form this page is translated automatically into {langMeta.name}. The preview has full text for Spanish only.</p>
        )}

        {done ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border bg-card p-8 text-center shadow-surface">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></span>
            <h1 className="mt-4 text-2xl font-semibold">{t('Thank you!')}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{t('Your intake form has been submitted. Your medical provider will review your information shortly.')}</p>
            <p className="mt-6 text-xs text-muted-foreground">You can close this page.</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setDone(false); setPage(0); }}>Start again (preview)</Button>
          </motion.div>
        ) : (
          <div className="relative overflow-hidden rounded-2xl border bg-card shadow-surface">
            {translating && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 text-sm text-muted-foreground"><Loader className="mr-2 h-4 w-4" /> Translating…</div>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={page} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="p-5 sm:p-6">
                {isReview ? (
                  <Review answers={answers} t={t} onEdit={go} />
                ) : (
                  <>
                    <div className="mb-5 flex items-start gap-3">
                      {(() => { const I = ICONS[current.icon]; return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700"><I className="h-5 w-5" /></span>; })()}
                      <div>
                        <h1 className="text-xl font-semibold">{t(current.title)}</h1>
                        <p className="text-sm text-muted-foreground">{t(current.description)}</p>
                      </div>
                    </div>
                    {missing.length > 0 && (
                      <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{t('Please fill in all required fields before proceeding.')}</p>
                    )}
                    {current.info && <p className="mb-5 flex gap-2 rounded-lg bg-secondary-50 px-4 py-3 text-sm leading-relaxed text-secondary-900"><Info className="mt-0.5 h-4 w-4 shrink-0" /> {current.info}</p>}
                    <div className="space-y-6">
                      {current.questions.map(q => (
                        <Question key={q.id} q={q} value={answers[q.id]} onChange={v => setA(q.id, v)} invalid={missing.includes(q.id)} t={t} />
                      ))}
                    </div>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="flex items-center gap-2 border-t bg-slate-50/60 px-5 py-3 sm:px-6">
              <Button variant="outline" onClick={() => go(page - 1)} disabled={page === 0} className="h-11"><ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t('Back')}</Button>
              <div className="flex-1" />
              {isReview ? (
                <Button className="h-11 px-6" onClick={submit} disabled={submitting}>{submitting ? <><Loader className="h-4 w-4" /> Submitting…</> : <><ClipboardCheck className="h-4 w-4" /> {t('Submit form')}</>}</Button>
              ) : (
                <Button className="h-11 px-6" onClick={next}>{page === INTAKE_PAGES.length - 1 ? t('Review') : t('Next')} <ArrowRight className="h-4 w-4 rtl:rotate-180" /></Button>
              )}
            </div>
          </div>
        )}
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Shield className="h-3.5 w-3.5" /> {t('Your information is secure and protected')}</p>
      </main>
    </div>
  );
}

function Question({ q, value, onChange, invalid, t }: { q: IntakeQuestion; value: any; onChange: (v: any) => void; invalid: boolean; t: (s: string) => string }) {
  const id = `q-${q.id}`;
  return (
    <fieldset className={cn('rounded-xl', invalid && '-m-2 p-2 ring-2 ring-rose-300')}>
      <legend className="mb-1.5 text-sm font-medium">
        <label htmlFor={id}>{t(q.label)}</label>{q.required && <span className="ml-0.5 text-rose-600">*</span>}
      </legend>
      {q.description && <p className="-mt-1 mb-2 text-xs text-muted-foreground">{t(q.description)}</p>}
      {(q.type === 'text' || q.type === 'email' || q.type === 'phone' || q.type === 'date' || q.type === 'number') && (
        <Input
          id={id}
          className="h-11 text-base sm:text-sm"
          type={q.type === 'phone' ? 'tel' : q.type}
          inputMode={q.type === 'phone' ? 'tel' : q.type === 'number' ? 'numeric' : undefined}
          value={value ?? ''}
          onChange={e => onChange(e.target.value)}
          placeholder={q.placeholder}
        />
      )}
      {q.type === 'textarea' && <Textarea id={id} rows={4} className="text-base sm:text-sm" value={value ?? ''} onChange={e => onChange(e.target.value)} placeholder={q.placeholder} />}
      {q.type === 'radio' && (
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
          {q.options!.map(o => (
            <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)} className={cn('flex min-h-[44px] items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors', value === o ? 'border-secondary-500 bg-secondary-50 font-medium' : 'hover:bg-muted')}>
              <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', value === o ? 'border-secondary-600' : 'border-slate-300')}>{value === o && <span className="h-2 w-2 rounded-full bg-secondary-600" />}</span>
              {t(o)}
            </button>
          ))}
        </div>
      )}
      {q.type === 'checkbox' && (
        <div className={cn('grid gap-2', q.options!.length > 1 && 'sm:grid-cols-2')}>
          {q.options!.map(o => {
            const on = (value || []).includes(o);
            return (
              <button key={o} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(on ? value.filter((x: string) => x !== o) : [...(value || []), o])} className={cn('flex min-h-[44px] items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors', on ? 'border-secondary-500 bg-secondary-50 font-medium' : 'hover:bg-muted')}>
                <span className={cn('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-secondary-600 bg-secondary-600 text-white' : 'border-slate-300')}>{on && <Check className="h-3 w-3" />}</span>
                {t(o)}
              </button>
            );
          })}
        </div>
      )}
      {q.type === 'scale' && (
        <div>
          <div className="mb-2 text-center"><span className="tabular text-4xl font-semibold text-secondary-700">{value ?? '–'}</span><span className="text-sm text-muted-foreground"> / {q.max}</span></div>
          <div className="grid grid-cols-11 gap-1">
            {Array.from({ length: (q.max ?? 10) - (q.min ?? 0) + 1 }, (_, i) => (q.min ?? 0) + i).map(n => (
              <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={value === n} className={cn('h-10 rounded-md border text-sm tabular', value === n ? 'border-secondary-600 bg-secondary-600 font-semibold text-white' : value !== undefined && n < value ? 'border-secondary-200 bg-secondary-50' : 'hover:bg-muted')}>{n}</button>
            ))}
          </div>
          <input type="range" min={q.min} max={q.max} value={value ?? q.min} onChange={e => onChange(Number(e.target.value))} className="mt-3 w-full accent-secondary-500" aria-label={t(q.label)} />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground"><span>{t(q.minLabel || '')}</span><span>{t(q.maxLabel || '')}</span></div>
        </div>
      )}
      {q.type === 'body_selector' && <BodySelector value={value || []} onChange={onChange} t={t} />}
      {q.type === 'signature' && <Signature value={value} onChange={onChange} t={t} />}
      {invalid && <p className="mt-1.5 text-xs text-rose-600">{t('This field is required')}</p>}
    </fieldset>
  );
}

function Signature({ value, onChange, t }: { value: any; onChange: (v: any) => void; t: (s: string) => string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const drawing = React.useRef(false);
  const [mode, setMode] = React.useState<'draw' | 'type'>('draw');
  const [typed, setTyped] = React.useState('');

  const pos = (e: React.PointerEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  const clear = () => {
    const c = ref.current;
    c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    setTyped('');
    onChange(undefined);
  };

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <div className="inline-flex rounded-lg bg-muted p-1 ring-1 ring-inset ring-border/60">
          <button type="button" onClick={() => { setMode('draw'); clear(); }} className={cn('flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium', mode === 'draw' ? 'bg-card shadow-surface' : 'text-muted-foreground')}><Pencil className="h-3 w-3" /> Draw</button>
          <button type="button" onClick={() => { setMode('type'); clear(); }} className={cn('flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium', mode === 'type' ? 'bg-card shadow-surface' : 'text-muted-foreground')}><Type className="h-3 w-3" /> Type</button>
        </div>
        <Button type="button" variant="ghost" size="sm" className="ml-auto h-8" onClick={clear}><Eraser className="h-3.5 w-3.5" /> {t('Clear')}</Button>
      </div>
      {mode === 'draw' ? (
        <div className="relative rounded-lg border-2 border-dashed bg-white">
          <canvas
            ref={ref}
            width={600}
            height={180}
            className="h-36 w-full touch-none"
            aria-label="Signature pad: draw your signature"
            onPointerDown={e => {
              drawing.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              const ctx = ref.current!.getContext('2d')!;
              const p = pos(e);
              ctx.lineWidth = 2.5;
              ctx.lineCap = 'round';
              ctx.strokeStyle = '#0F2240';
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
            }}
            onPointerMove={e => {
              if (!drawing.current) return;
              const ctx = ref.current!.getContext('2d')!;
              const p = pos(e);
              ctx.lineTo(p.x, p.y);
              ctx.stroke();
            }}
            onPointerUp={() => { if (drawing.current) { drawing.current = false; onChange('drawn'); } }}
          />
          {!value && <span className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-muted-foreground">Sign here with your finger or mouse</span>}
          <span className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-slate-200" />
        </div>
      ) : (
        <Input value={typed} onChange={e => { setTyped(e.target.value); onChange(e.target.value ? `typed:${e.target.value}` : undefined); }} placeholder="Type your full name" className="h-14 font-serif text-2xl italic" />
      )}
      <p className="mt-1.5 text-xs text-muted-foreground">Signed {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>
    </div>
  );
}

function Review({ answers, t, onEdit }: { answers: Answers; t: (s: string) => string; onEdit: (page: number) => void }) {
  const show = (q: IntakeQuestion) => {
    const v = answers[q.id];
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) return <span className="text-muted-foreground">—</span>;
    if (q.type === 'body_selector') return (v as string[]).map(id => BODY_PARTS.find(b => b.id === id)?.label).join(', ');
    if (q.type === 'signature') return v === 'drawn' ? 'Signed (drawn)' : `Signed as ${String(v).replace('typed:', '')}`;
    if (Array.isArray(v)) return v.map(t).join(', ');
    if (q.type === 'radio') return t(v);
    return String(v);
  };
  return (
    <div>
      <div className="mb-5 flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700"><ClipboardCheck className="h-5 w-5" /></span>
        <div>
          <h1 className="text-xl font-semibold">{t('Review your answers')}</h1>
          <p className="text-sm text-muted-foreground">{t("You're almost done. Check your answers, then submit.")}</p>
        </div>
      </div>
      <div className="space-y-3">
        {INTAKE_PAGES.map((p, i) => (
          <section key={p.id} className="rounded-lg border">
            <div className="flex items-center justify-between border-b bg-slate-50/70 px-3 py-2">
              <h2 className="text-sm font-semibold">{t(p.title)}</h2>
              <Button variant="ghost" size="sm" className="h-7" onClick={() => onEdit(i)}><Pencil className="h-3 w-3" /> {t('Edit')}</Button>
            </div>
            <dl className="divide-y text-sm">
              {p.questions.map(q => (
                <div key={q.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2">
                  <dt className="text-muted-foreground">{t(q.label)}</dt>
                  <dd className="break-words font-medium">{show(q)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
