'use client';

/* eslint-disable @next/next/no-img-element */
import * as React from 'react';
import Link from 'next/link';
import { Check, X, Lock, ShieldCheck, FileClock, KeyRound } from 'lucide-react';
import { cn } from '@/lib/utils';

/* Two-panel auth layout: calm navy brand panel on the left, the form on the right.
   On phones the brand panel collapses to a slim header. */
export function AuthShell({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="relative hidden overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Contours />
        <div className="relative">
          <img src="/brand/wordmark-on-dark.png" alt="CaseMovers" width={176} height={67} className="h-auto w-44" />
        </div>
        <div className="relative max-w-sm">
          <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">Every injury case, from first visit to settlement.</p>
          <p className="mt-3 text-sm leading-relaxed text-ink-100">One place for practices, attorneys and funders to see where a case stands, with the records and bills behind it.</p>
          <ul className="mt-8 space-y-3 text-sm text-ink-50">
            <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Lock className="h-4 w-4" /></span> 256-bit encrypted connection</li>
            <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><KeyRound className="h-4 w-4" /></span> Two-step sign-in on every account</li>
            <li className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><FileClock className="h-4 w-4" /></span> Every view and export is logged</li>
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-ink-200"><ShieldCheck className="h-3.5 w-3.5" /> HIPAA-compliant case management portal</p>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between bg-ink px-5 py-4 lg:hidden">
          <img src="/brand/wordmark-on-dark.png" alt="CaseMovers" width={120} height={46} className="h-auto w-28" />
          <span className="flex items-center gap-1.5 text-[11px] text-ink-100"><Lock className="h-3 w-3" /> Encrypted</span>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
          <div className="w-full max-w-[400px]">{children}</div>
        </div>
        <footer className="px-6 pb-6 text-center text-xs text-muted-foreground">
          {footer}
          <p>This system is HIPAA compliant and keeps audit logs of all user activity and data access.</p>
          <p className="mt-1 space-x-3">
            <a href="/privacy-policy" target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline">Privacy policy</a>
            <a href="/terms-of-service" target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline">Terms of service</a>
            <Link href="/ui-preview" className="hover:text-foreground hover:underline">Preview index</Link>
          </p>
        </footer>
      </main>
    </div>
  );
}

/* Quiet topographic lines; static (no motion). */
function Contours() {
  return (
    <svg className="pointer-events-none absolute -right-40 top-1/2 h-[900px] w-[900px] -translate-y-1/2 text-white/[0.06]" viewBox="0 0 400 400" aria-hidden>
      {Array.from({ length: 14 }, (_, i) => (
        <ellipse key={i} cx="200" cy="200" rx={30 + i * 13} ry={22 + i * 11} transform={`rotate(${-18 + i * 2} 200 200)`} fill="none" stroke="currentColor" strokeWidth="1" />
      ))}
    </svg>
  );
}

export function AuthHeading({ icon: Icon, title, description }: { icon?: React.ComponentType<{ className?: string }>; title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-7">
      {Icon && <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon className="h-5 w-5" /></span>}
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
      {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

export const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { id: 'up', label: 'An uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'low', label: 'A lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { id: 'num', label: 'A number', test: (p: string) => /\d/.test(p) },
  { id: 'sym', label: 'A special character (!@#$%^&*)', test: (p: string) => /[!@#$%^&*]/.test(p) },
];
export const passwordOk = (p: string) => PASSWORD_RULES.every(r => r.test(p));

/* Live checklist plus a strength bar. */
export function PasswordChecklist({ password, confirm }: { password: string; confirm?: string }) {
  const met = PASSWORD_RULES.filter(r => r.test(password)).length;
  const tone = met <= 2 ? 'bg-rose-500' : met <= 4 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="rounded-lg border bg-slate-50/70 p-3">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">Password must contain</span>
        <span className="text-muted-foreground">{met === 5 ? 'Strong' : met >= 3 ? 'Getting there' : password ? 'Weak' : ''}</span>
      </div>
      <div className="mb-3 grid grid-cols-5 gap-1" aria-hidden>
        {PASSWORD_RULES.map((_, i) => <span key={i} className={cn('h-1 rounded-full transition-colors', i < met ? tone : 'bg-slate-200')} />)}
      </div>
      <ul className="space-y-1.5" aria-live="polite">
        {PASSWORD_RULES.map(r => {
          const ok = r.test(password);
          return (
            <li key={r.id} className={cn('flex items-center gap-2 text-xs', ok ? 'text-emerald-700' : 'text-slate-600')}>
              <span className={cn('flex h-4 w-4 items-center justify-center rounded-full', ok ? 'bg-emerald-100' : 'bg-slate-200')}>{ok ? <Check className="h-3 w-3" /> : null}</span>
              {r.label}
            </li>
          );
        })}
        {confirm !== undefined && (
          <li className={cn('flex items-center gap-2 text-xs', confirm && confirm === password ? 'text-emerald-700' : 'text-slate-600')}>
            <span className={cn('flex h-4 w-4 items-center justify-center rounded-full', confirm && confirm === password ? 'bg-emerald-100' : confirm ? 'bg-rose-100 text-rose-600' : 'bg-slate-200')}>
              {confirm && confirm === password ? <Check className="h-3 w-3" /> : confirm ? <X className="h-3 w-3" /> : null}
            </span>
            Both passwords match
          </li>
        )}
      </ul>
    </div>
  );
}
