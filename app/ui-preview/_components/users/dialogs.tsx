'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Check, Copy, Info, KeyRound, Link2, Search, ShieldCheck, Unlink, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DIR_COMPANIES, DIR_USERS } from '../../_mock/users';
import { initials } from '../../_mock/data';

import { Loader } from '@/components/ui/loader';
/* ---------------- Confirm ---------------- */

export interface ConfirmState {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({ state, onClose }: { state: ConfirmState | null; onClose: () => void }) {
  return (
    <Dialog open={!!state} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {state?.destructive && <AlertTriangle className="h-5 w-5 text-rose-600" />}
            {state?.title}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="text-sm text-muted-foreground">{state?.description}</div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant={state?.destructive ? 'destructive' : 'default'}
            onClick={() => {
              state?.onConfirm();
              onClose();
            }}
          >
            {state?.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- One-time credentials ---------------- */

export interface Credentials {
  name: string;
  email: string;
  password: string;
  emailFailed?: boolean;
}

export function CredentialsDialog({ creds, onClose, title = 'User created' }: { creds: Credentials | null; onClose: () => void; title?: string }) {
  const [copied, setCopied] = React.useState<string | null>(null);
  const copy = (key: string, text: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      /* preview */
    }
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };
  const Row = ({ k, label, value, mono }: { k: string; label: string; value: string; mono?: boolean }) => (
    <div>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="mt-1 flex items-center gap-2">
        <code className={cn('flex-1 truncate rounded-md border bg-slate-50 px-3 py-2 text-sm', mono && 'font-mono')}>{value}</code>
        <Button variant="outline" size="icon" onClick={() => copy(k, value)} aria-label={`Copy ${label.toLowerCase()}`}>
          {copied === k ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
  return (
    <Dialog open={!!creds} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-emerald-600" /> {title}</DialogTitle>
          <DialogDescription>Share these with {creds?.name}. They must set a new password at first sign-in.</DialogDescription>
        </DialogHeader>
        {creds?.emailFailed && (
          <p className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-inset ring-rose-600/20">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> The invitation email could not be sent. Pass these on yourself.
          </p>
        )}
        <div className="space-y-3">
          <Row k="email" label="Email" value={creds?.email || ''} />
          <Row k="pw" label="Temporary password" value={creds?.password || ''} mono />
        </div>
        <p className="text-xs text-amber-800">This is the only time the password is shown.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => copy('both', `Email: ${creds?.email}\nTemporary password: ${creds?.password}`)}>
            {copied === 'both' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy both
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export const makePassword = (seed: string) => `Cm-${seed.slice(0, 3).replace(/[^a-z]/gi, 'x')}${(seed.length * 7919) % 10000}!q`;

/* ---------------- 2FA ---------------- */

export interface TwoFactorTarget {
  id: string;
  name: string;
  email: string;
  typeLabel: string;
  mfa: boolean;
  phone?: string;
}

export function TwoFactorDialog({
  target,
  onClose,
  onSave,
}: {
  target: TwoFactorTarget | null;
  onClose: () => void;
  onSave: (id: string, enabled: boolean, phone: string) => void;
}) {
  const [phone, setPhone] = React.useState('');
  React.useEffect(() => setPhone(target?.phone || ''), [target]);
  const valid = phone.replace(/\D/g, '').length >= 10;
  return (
    <Dialog open={!!target} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{target?.mfa ? 'Manage two-step sign-in' : 'Turn on two-step sign-in'}</DialogTitle>
          <DialogDescription>A code is texted to this phone each time they sign in.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-lg border p-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-xs font-semibold text-blue-700">{initials(target?.name || '')}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{target?.name}</p>
            <p className="truncate text-xs text-muted-foreground">{target?.email}</p>
          </div>
          <Badge variant="neutral">{target?.typeLabel}</Badge>
          {target?.mfa && <Badge variant="success">On</Badge>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mfa-phone">Mobile number</Label>
          <Input id="mfa-phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 404 555 0100" className="tabular" />
          <p className="text-xs text-muted-foreground">Include the country code. At least 10 digits.</p>
        </div>
        <p className="flex gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" />
          {target?.mfa ? 'Changing the number takes effect at their next sign-in.' : 'They will be asked for a texted code at their next sign-in.'}
        </p>
        <DialogFooter className="gap-2 sm:justify-between">
          {target?.mfa ? (
            <Button variant="ghost" className="text-rose-700 hover:bg-rose-50 hover:text-rose-800" onClick={() => { onSave(target.id, false, phone); onClose(); }}>
              Turn off
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button disabled={!valid} onClick={() => { onSave(target!.id, true, phone); onClose(); }}>
              <ShieldCheck className="h-4 w-4" /> {target?.mfa ? 'Update' : 'Turn on'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Copy-dashboard picker ---------------- */

export interface DashboardSource {
  id: string;
  /** Live mode: which table the source lives in (internal | external | attorney | company). */
  type?: string;
  name: string;
  email: string;
  role: string;
  practice: string;
  practiceIds: string[];
  custom: boolean;
  dashboard: string;
}

/** Live mode: the sources (users and companies the viewer may copy from) come from the server instead of the sample data. */
export const DashboardSourcesContext = React.createContext<DashboardSource[] | null>(null);

export function dashboardSources(scope: 'admin' | 'medical'): DashboardSource[] {
  const users = DIR_USERS.filter(u => (scope === 'medical' ? u.kind !== 'attorney' && u.practiceIds.includes('c1') : true)).map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.kind === 'attorney' ? 'Attorney' : u.kind === 'internal' ? 'Internal' : 'External',
    practice: u.practices.join(', '),
    practiceIds: u.practiceIds,
    custom: u.hasCustom,
    dashboard: u.dashboards[0]?.name || 'Not assigned',
  }));
  const companies =
    scope === 'admin'
      ? DIR_COMPANIES.map(c => ({
          id: c.id,
          name: c.name,
          email: c.adminEmail || `No admin yet · ${c.domain}`,
          role: 'Company',
          practice: c.practices.join(', '),
          practiceIds: c.practiceIds,
          custom: c.dashboard.source === 'Custom',
          dashboard: c.dashboard.name,
        }))
      : [];
  return [...users, ...companies].sort((a, b) => a.name.localeCompare(b.name));
}

export function CopyDashboardPicker({
  scope,
  excludeId,
  targetPracticeIds,
  onCopy,
  confirmLabel = 'Copy dashboard',
}: {
  scope: 'admin' | 'medical';
  excludeId?: string;
  targetPracticeIds?: string[];
  onCopy: (src: DashboardSource) => void;
  confirmLabel?: string;
}) {
  const [q, setQ] = React.useState('');
  const [sel, setSel] = React.useState<DashboardSource | null>(null);
  const liveSources = React.useContext(DashboardSourcesContext);
  const all = React.useMemo(() => (liveSources ?? dashboardSources(scope)).filter(s => s.id !== excludeId), [liveSources, scope, excludeId]);
  const list = all.filter(s => [s.name, s.email, s.practice, s.role].join(' ').toLowerCase().includes(q.toLowerCase()));
  const cross = !!sel && !!targetPracticeIds?.length && !sel.practiceIds.some(p => targetPracticeIds.includes(p));
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Pick a user or company whose dashboard to start from. You can review and change it before saving.</p>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name, email, company or role" className="pl-9" />
      </div>
      <div className="subtle-scroll max-h-64 overflow-y-auto rounded-lg border">
        {list.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">No users found</p>
        ) : (
          list.map(s => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSel(s)}
              className={cn('flex w-full items-center gap-3 border-b px-3 py-2 text-left last:border-0 hover:bg-slate-50', sel?.id === s.id && 'bg-blue-50 hover:bg-blue-50')}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">{initials(s.name)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                  {s.name}
                  <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">{s.role}</Badge>
                  <Badge variant={s.custom ? 'brand' : 'outline'} className="px-1.5 py-0 text-[10px]">{s.custom ? 'Custom' : 'Default'}</Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground">{s.email} · {s.practice}</p>
              </div>
              {sel?.id === s.id && <Check className="h-4 w-4 text-blue-700" />}
            </button>
          ))
        )}
      </div>
      {cross && (
        <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-inset ring-amber-600/25">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" /> {sel!.name} uses boards from a different practice. The copied boards will likely show no data.
        </p>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{sel ? <>Selected: <span className="font-medium text-foreground">{sel.name}</span></> : 'No user selected'}</p>
        <Button size="sm" variant={cross ? 'outline' : 'default'} className={cn(cross && 'border-amber-400 text-amber-800')} disabled={!sel} onClick={() => sel && onCopy(sel)}>
          <Copy className="h-3.5 w-3.5" /> {cross ? 'Copy anyway' : confirmLabel}
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Assign dashboard (bulk) ---------------- */

export function AssignDashboardDialog({
  targets,
  onClose,
  onAssigned,
  live,
  scope = 'admin',
}: {
  targets: { id: string; name: string; practiceIds: string[] }[] | null;
  onClose: () => void;
  onAssigned: (ids: string[], name: string, mode: 'linked' | 'independent', source: string) => void;
  /** Live mode: does the copy on the server and returns how many were assigned and who was skipped. */
  live?: (src: DashboardSource, mode: 'linked' | 'independent', name: string) => Promise<{ ok: number; skipped: string[] } | null>;
  scope?: 'admin' | 'medical';
}) {
  const [mode, setMode] = React.useState<'linked' | 'independent'>('linked');
  const [customName, setCustomName] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<null | { ok: number; skipped: string[] }>(null);
  React.useEffect(() => {
    if (targets) {
      setMode('linked');
      setCustomName('');
      setResult(null);
    }
  }, [targets]);
  const n = targets?.length || 0;
  const run = (src: DashboardSource) => {
    setBusy(true);
    if (live) {
      live(src, mode, customName).then(r => {
        setBusy(false);
        if (!r) return;
        toast.success(`Assigned ${src.name}'s dashboard to ${r.ok} user${r.ok === 1 ? '' : 's'}`);
        if (r.skipped.length) setResult(r);
        else onClose();
      });
      return;
    }
    setTimeout(() => {
      const ok = targets!.filter(t => t.practiceIds.some(p => src.practiceIds.includes(p)));
      const skipped = targets!.filter(t => !ok.includes(t)).map(t => t.name);
      onAssigned(ok.map(t => t.id), mode === 'independent' && customName ? customName : src.dashboard, mode, src.name);
      setBusy(false);
      toast.success(`Assigned ${src.name}'s dashboard to ${ok.length} user${ok.length === 1 ? '' : 's'}`);
      if (skipped.length) setResult({ ok: ok.length, skipped });
      else onClose();
    }, 700);
  };
  return (
    <Dialog open={!!targets} onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Assign a dashboard to {n} user{n === 1 ? '' : 's'}</DialogTitle>
          <DialogDescription>Each user gets a copy of the dashboard you pick. Users on a different practice than the source are skipped.</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 text-emerald-600" /> Assigned to {result.ok} user{result.ok === 1 ? '' : 's'}.</p>
            <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/25">
              <p className="font-medium">Skipped {result.skipped.length}{live ? '' : ': different practice than the source'}</p>
              <ul className="mt-1 list-disc pl-5 text-xs">{result.skipped.slice(0, 5).map(s => <li key={s}>{s}</li>)}</ul>
              {result.skipped.length > 5 && <p className="mt-1 text-xs">…and {result.skipped.length - 5} more</p>}
            </div>
            <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
          </div>
        ) : busy ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader className="h-4 w-4" /> Assigning dashboard…</div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-medium">Copy type</p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'linked', icon: Link2, title: 'Linked copy', text: 'Stays in sync with the source. Edits can be pushed to everyone who shares it.' },
                  { id: 'independent', icon: Unlink, title: 'Independent copy', text: 'A standalone copy you can rename. Never changes with the source.' },
                ] as const).map(o => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setMode(o.id)}
                    className={cn('rounded-lg border p-3 text-left transition-colors', mode === o.id ? 'border-primary bg-blue-50/60 ring-1 ring-primary' : 'hover:bg-slate-50')}
                  >
                    <p className="flex items-center gap-1.5 text-sm font-medium"><o.icon className="h-4 w-4" /> {o.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{o.text}</p>
                  </button>
                ))}
              </div>
              {mode === 'independent' && (
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor="assign-name">Dashboard name (optional)</Label>
                  <Input id="assign-name" value={customName} onChange={e => setCustomName(e.target.value)} placeholder="e.g. Intake team dashboard" />
                </div>
              )}
            </div>
            <CopyDashboardPicker scope={scope} targetPracticeIds={targets?.flatMap(t => t.practiceIds)} onCopy={run} confirmLabel="Assign dashboard" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Bulk results ---------------- */

export function BulkResultDialog({
  result,
  onClose,
}: {
  result: null | { title: string; ok: string[]; skipped: { name: string; reason: string }[]; failed: { name: string; reason: string }[]; credentials?: { name: string; email: string; tempPassword: string }[] };
  onClose: () => void;
}) {
  return (
    <Dialog open={!!result} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{result?.title}</DialogTitle>
          <DialogDescription>What happened to each selected user.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          {!!result?.ok.length && (
            <div className="rounded-lg bg-emerald-50 p-3 text-emerald-900 ring-1 ring-inset ring-emerald-600/20">
              <p className="font-medium">Done for {result.ok.length}</p>
              <p className="mt-0.5 text-xs">{result.ok.slice(0, 5).join(', ')}{result.ok.length > 5 ? ` …and ${result.ok.length - 5} more` : ''}</p>
            </div>
          )}
          {!!result?.skipped.length && (
            <div className="rounded-lg bg-amber-50 p-3 text-amber-900 ring-1 ring-inset ring-amber-600/25">
              <p className="font-medium">Skipped {result.skipped.length}</p>
              <ul className="mt-1 space-y-0.5 text-xs">{result.skipped.map(s => <li key={s.name}>{s.name}: {s.reason}</li>)}</ul>
            </div>
          )}
          {!!result?.credentials?.length && (
            <div className="rounded-lg border p-3">
              <p className="font-medium">New temporary passwords</p>
              <p className="mb-2 text-xs text-amber-800">Shown only now. Pass each one on; they must set a new password at first sign-in.</p>
              <ul className="subtle-scroll max-h-48 space-y-1 overflow-y-auto text-xs">
                {result.credentials.map(c => (
                  <li key={c.email} className="flex items-center justify-between gap-2">
                    <span className="truncate">{c.name} · {c.email}</span>
                    <code className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono">{c.tempPassword}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!!result?.failed.length && (
            <div className="rounded-lg bg-rose-50 p-3 text-rose-900 ring-1 ring-inset ring-rose-600/20">
              <p className="font-medium">Failed {result.failed.length}</p>
              <ul className="mt-1 space-y-0.5 text-xs">{result.failed.map(s => <li key={s.name}>{s.name}: {s.reason}</li>)}</ul>
            </div>
          )}
        </div>
        <DialogFooter><Button onClick={onClose}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function UserAvatar({ name, tone = 'blue', size = 'md', icon: Icon }: { name: string; tone?: 'blue' | 'emerald' | 'amber' | 'slate' | 'teal'; size?: 'md' | 'lg'; icon?: React.ComponentType<{ className?: string }> }) {
  const t = { blue: 'bg-blue-50 text-blue-700', emerald: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-800', slate: 'bg-slate-100 text-slate-700', teal: 'bg-secondary-50 text-secondary-700' }[tone];
  return (
    <span className={cn('flex shrink-0 items-center justify-center rounded-full font-semibold', t, size === 'lg' ? 'h-14 w-14 text-base' : 'h-8 w-8 text-[11px]')}>
      {Icon ? <Icon className={size === 'lg' ? 'h-6 w-6' : 'h-4 w-4'} /> : initials(name)}
    </span>
  );
}

export const EmptyUsersIcon = Users;
