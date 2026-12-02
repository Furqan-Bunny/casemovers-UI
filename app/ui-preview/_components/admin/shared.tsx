'use client';

import * as React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeft, Check, Copy, Eye, EyeOff, Circle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PASSWORD_RULES } from '../../_mock/admin';

export const SAVED = () => toast.success('Saved (preview)');

/* ---------- Status badge: one palette for every status word ---------- */

const ROSE = 'border-transparent bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20';
export function StatusBadge({ value, className }: { value: string; className?: string }) {
  const v = value.toLowerCase();
  if (['active', 'connected', 'enabled', 'ok', 'sent', 'on'].includes(v)) return <Badge variant="success" className={className}>{value}</Badge>;
  if (['pending', 'pending setup', 'invited', 'onboarding', 'draft'].includes(v)) return <Badge variant="warning" className={className}>{value}</Badge>;
  if (['revoked', 'suspended', 'locked', 'denied', 'failed', 'disabled'].includes(v)) return <Badge className={cn(ROSE, className)}>{value}</Badge>;
  if (['inactive', 'expired', 'not configured', 'off', 'password expired'].includes(v)) return <Badge variant="neutral" className={className}>{value}</Badge>;
  return <Badge variant="info" className={className}>{value}</Badge>;
}

/* ---------- Confirm dialog (replaces window.confirm) ---------- */

export interface ConfirmSpec {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  confirmDisabled?: boolean;
}

export function ConfirmDialog({ spec, onClose }: { spec: ConfirmSpec | null; onClose: () => void }) {
  return (
    <AlertDialog open={!!spec} onOpenChange={o => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{spec?.title}</AlertDialogTitle>
          {spec?.description && <AlertDialogDescription asChild><div className="space-y-2 text-sm text-muted-foreground">{spec.description}</div></AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={spec?.confirmDisabled}
            className={cn(spec?.destructive && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            onClick={() => {
              spec?.onConfirm();
              onClose();
            }}
          >
            {spec?.confirmLabel || 'Confirm'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function useConfirm() {
  const [spec, setSpec] = React.useState<ConfirmSpec | null>(null);
  const node = <ConfirmDialog spec={spec} onClose={() => setSpec(null)} />;
  return [setSpec, node] as const;
}

/* ---------- Form bits ---------- */

export function Field({ label, required, hint, error, children, className, htmlFor }: { label: React.ReactNode; required?: boolean; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required && <span className="ml-0.5 text-rose-600">*</span>}
      </Label>
      {children}
      {error ? <p className="text-xs text-rose-600">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function PasswordInput({ value, onChange, placeholder, id, autoComplete }: { value: string; onChange: (v: string) => void; placeholder?: string; id?: string; autoComplete?: string }) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="pr-10" autoComplete={autoComplete} />
      <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function passwordOk(pw: string) {
  return PASSWORD_RULES.every(r => r.test(pw));
}

export function PasswordChecklist({ value, confirm }: { value: string; confirm?: string }) {
  const passed = PASSWORD_RULES.filter(r => r.test(value)).length;
  const strength = passed <= 2 ? 'Weak' : passed <= 4 ? 'Fair' : 'Strong';
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex h-1.5 flex-1 gap-1">
          {PASSWORD_RULES.map((_, i) => (
            <span key={i} className={cn('h-full flex-1 rounded-full transition-colors', i < passed ? (passed <= 2 ? 'bg-rose-500' : passed <= 4 ? 'bg-amber-500' : 'bg-emerald-500') : 'bg-slate-200')} />
          ))}
        </div>
        <span className="w-14 text-right text-xs font-medium text-muted-foreground">{value ? strength : ''}</span>
      </div>
      <ul className="grid gap-1 text-xs sm:grid-cols-2">
        {PASSWORD_RULES.map(r => {
          const ok = r.test(value);
          return (
            <li key={r.id} className={cn('flex items-center gap-1.5', ok ? 'text-emerald-700' : 'text-muted-foreground')}>
              {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />} {r.label}
            </li>
          );
        })}
        {confirm !== undefined && (
          <li className={cn('flex items-center gap-1.5', confirm && confirm === value ? 'text-emerald-700' : 'text-muted-foreground')}>
            {confirm && confirm === value ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />} Both passwords match
          </li>
        )}
      </ul>
    </div>
  );
}

/* ---------- Copy + credentials reveal ---------- */

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = React.useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        try {
          navigator.clipboard?.writeText(value);
        } catch {
          /* preview */
        }
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {done ? 'Copied' : label}
    </Button>
  );
}

export function tempPassword(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) {
    h = (h * 1103515245 + 12345) | 0;
    out += a[Math.abs(h) % a.length];
  }
  return out.slice(0, 4) + '-' + out.slice(4, 8) + '#' + out.slice(8);
}

export function CredentialsDialog({ creds, onClose, title = 'Account created', emailFailed }: { creds: { email: string; password: string } | null; onClose: () => void; title?: string; emailFailed?: boolean }) {
  return (
    <Dialog open={!!creds} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>The temporary password is shown only once. They must change it the first time they sign in.</DialogDescription>
        </DialogHeader>
        {emailFailed && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">The invitation email did not send. Share these details securely.</p>}
        <div className="space-y-3">
          {[
            ['Email', creds?.email || ''],
            ['Temporary password', creds?.password || ''],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 rounded-lg border bg-slate-50 px-3 py-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="truncate font-mono text-sm">{v}</p>
              </div>
              <CopyButton value={v} />
            </div>
          ))}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <CopyButton value={`Email: ${creds?.email}\nTemporary password: ${creds?.password}`} label="Copy both" />
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Layout bits ---------- */

export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b py-2.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{children}</span>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" /> {children}
    </Link>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const ini = name.replace(/^Dr\.\s*/, '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  return <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary-50 text-xs font-semibold text-secondary-700', className)}>{ini}</span>;
}

export function maskPhone(p: string) {
  const d = p.replace(/\D/g, '');
  return d.length < 6 ? p : `+${d.slice(0, 2)}***${d.slice(-3)}`;
}

/** Download a CSV built from rows (works in the preview; no server). */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map(r => r.map(esc).join(',')).join('\n');
  try {
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch {
    /* ignore */
  }
}
