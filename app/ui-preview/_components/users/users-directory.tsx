'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  Users, UserCheck, Building2, MailPlus, Hospital, RefreshCw, Plus, ChevronDown, MoreHorizontal, Settings2, Eye, ShieldCheck, ShieldOff,
  Mail, Ban, Trash2, RotateCcw, LayoutDashboard, SlidersHorizontal, Copy, Replace, XCircle, Scale, Briefcase, ExternalLink, Lock, LockOpen,
  Building, Activity, Send, UserMinus, UserPlus, KeyRound, Crown, FileInput,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { ChartCard, Bars, StackedMeter } from '../charts';
import { LOGS, PRACTICES, fmtDate, fmtDateTime, initials } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { DIR_COMPANIES, DIR_USERS, INVITES, previewRoleFor, type DirCompany, type DirStatus, type DirUser, type Invite } from '../../_mock/users';
import {
  AssignDashboardDialog, BulkResultDialog, ConfirmDialog, CredentialsDialog, DashboardSourcesContext, TwoFactorDialog, UserAvatar, makePassword,
  type ConfirmState, type Credentials, type DashboardSource, type TwoFactorTarget,
} from './dialogs';
import { InviteDialog, ManageClientsDialog, type InviteKind, type InviteResult } from './invite-dialogs';
import { liveFetch, useLiveAction } from '../live-api';
import { openLivePreview } from './live-preview';
import { SetAdminDialog } from '../admin/external-companies';

import { Loader } from '@/components/ui/loader';
type Scope = 'admin' | 'medical';
type TabId = 'overview' | 'external' | 'internal' | 'companies' | 'invitations';

/** Live mode (AWS database): everything the page shows, already scoped to the viewer by the server. */
export interface DirectoryLive {
  users: (DirUser & LockFields)[];
  companies: LiveCo[];
  invites: Invite[];
  practices: { id: string; name: string }[];
  lawFirms: { id: string; name: string; practiceIds: string[] }[];
  practiceName: string | null;
  sources: DashboardSource[];
}
type LiveCo = DirCompany & { submitCase?: boolean; shared?: boolean };
/** Live mode: account lock (locked_at on the user's row). */
type LockFields = { locked?: boolean; lockReason?: string | null; lockedBy?: string | null };
const lockOf = (u: DirUser) => u as DirUser & LockFields;
type BulkOut = { ok: string[]; skipped: { name: string; reason: string }[]; failed: { name: string; reason: string }[]; credentials?: { name: string; email: string; tempPassword: string }[] };
const userPath = (u: { id: string }) => `/users/${encodeURIComponent(u.id)}`;
const coPath = (c: { id: string }) => `/companies/${encodeURIComponent(c.id)}`;

export function StatusBadge({ status }: { status: DirStatus | string }) {
  const cls: Record<string, string> = {
    Active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    Pending: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    Expired: 'bg-amber-50 text-amber-800 ring-amber-600/25',
    Revoked: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    Locked: 'bg-slate-800 text-white ring-slate-900/20',
  };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', cls[status] || 'bg-slate-100 text-slate-700 ring-slate-500/15')}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {status}
    </span>
  );
}

function MfaBadge({ on }: { on: boolean }) {
  return on ? <Badge variant="success"><ShieldCheck className="h-3 w-3" /> On</Badge> : <Badge variant="neutral">Off</Badge>;
}

const kindLabel = (u: DirUser) => (u.kind === 'attorney' ? 'Attorney' : u.kind === 'internal' ? 'Internal user' : 'External user');
const settingsHref = (scope: Scope, id: string, type: string) => P(scope, `/users/${id}/settings?type=${type}`);
const typeParam = (u: DirUser) => (u.kind === 'attorney' ? 'attorney' : u.kind);

export function UsersDirectory({ scope, live: liveData }: { scope: Scope; live?: DirectoryLive }) {
  const router = useRouter();
  const isAdmin = scope === 'admin';
  const isLive = !!liveData;
  const run = useLiveAction();
  const practiceList = liveData?.practices ?? PRACTICES;
  const practiceName = liveData ? liveData.practiceName ?? '' : PRACTICES[0].name;
  const [users, setUsers] = React.useState<DirUser[]>(() => liveData?.users ?? (isAdmin ? DIR_USERS : DIR_USERS.filter(u => u.practiceIds.includes('c1') && u.kind !== 'attorney').concat(DIR_USERS.filter(u => u.kind === 'attorney' && u.practiceIds.includes('c1')))));
  const [companies, setCompanies] = React.useState<LiveCo[]>(() => liveData?.companies ?? (isAdmin ? DIR_COMPANIES : DIR_COMPANIES.filter(c => c.practiceIds.includes('c1'))));
  const [invites, setInvites] = React.useState<Invite[]>(() => liveData?.invites ?? (isAdmin ? INVITES : INVITES.filter(i => i.practiceId === 'c1')));
  React.useEffect(() => {
    if (!liveData) return;
    setUsers(liveData.users);
    setCompanies(liveData.companies);
    setInvites(liveData.invites);
  }, [liveData]);
  const [busy, setBusy] = React.useState(false);
  const [credsTitle, setCredsTitle] = React.useState<string | undefined>(undefined);
  const [setAdminFor, setSetAdminFor] = React.useState<{ id: string; name: string; domain: string } | null>(null);
  const [tab, setTab] = React.useState<TabId>('external');
  const [refreshing, setRefreshing] = React.useState(false);

  const [invite, setInvite] = React.useState<InviteKind | null>(null);
  const [creds, setCreds] = React.useState<Credentials | null>(null);
  const [mfa, setMfa] = React.useState<TwoFactorTarget | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [assign, setAssign] = React.useState<{ id: string; name: string; practiceIds: string[] }[] | null>(null);
  const [clients, setClients] = React.useState<{ id: string; name: string; kindLabel: 'company' | 'attorney'; practiceIds: string[] } | null>(null);
  const [bulkPractice, setBulkPractice] = React.useState<null | { mode: 'add' | 'remove'; ids: string[] }>(null);
  const [result, setResult] = React.useState<React.ComponentProps<typeof BulkResultDialog>['result']>(null);
  const [live, setLive] = React.useState<DirUser | null>(null);
  const [drawer, setDrawer] = React.useState<DirUser | null>(null);

  const external = users.filter(u => u.kind !== 'internal');
  const internal = users.filter(u => u.kind === 'internal');
  const pendingInvites = invites.length;

  /* ---------- mutations ---------- */
  const patchUser = (id: string, p: Partial<DirUser>) => setUsers(us => us.map(u => (u.id === id ? { ...u, ...p } : u)));
  const patchCompany = (id: string, p: Partial<DirCompany>) => setCompanies(cs => cs.map(c => (c.id === id ? { ...c, ...p } : c)));

  const askRevoke = (name: string, run: () => void) =>
    setConfirm({ title: `Revoke access for ${name}?`, description: 'They are signed out right away and cannot sign in until you restore access. Their data and activity history are kept.', confirmLabel: 'Revoke access', destructive: true, onConfirm: run });
  const askDelete = (name: string, run: () => void) =>
    setConfirm({ title: `Delete ${name} permanently?`, description: 'This removes the account and its dashboard settings. Activity logs are kept for HIPAA. This cannot be undone.', confirmLabel: 'Delete permanently', destructive: true, onConfirm: run });

  const showCreds = (title: string, r: { name?: string | null; email?: string | null; tempPassword?: string | null } | null, fallbackName: string) => {
    if (!r?.tempPassword || !r.email) return;
    setCredsTitle(title);
    setCreds({ name: r.name || fallbackName, email: r.email, password: r.tempPassword });
  };
  const shared = (u: DirUser) => !isAdmin && u.practiceIds.length > 1;
  const revokeUser = (u: DirUser) =>
    isLive
      ? shared(u)
        ? setConfirm({ title: `Remove ${u.name} from ${practiceName}?`, description: 'This person also works with other practices, so only their access to your practice is removed. Their account stays.', confirmLabel: 'Remove from practice', destructive: true, onConfirm: () => { run(userPath(u), 'PATCH', { type: u.kind, action: 'revoke' }, `${u.name} removed from your practice`); } })
        : askRevoke(u.name, () => { run(userPath(u), 'PATCH', { type: u.kind, action: 'revoke' }, `Access revoked for ${u.name}`); })
      : askRevoke(u.name, () => { patchUser(u.id, { status: 'Revoked' }); toast.success(`Access revoked for ${u.name}`); });
  const restoreUser = (u: DirUser) => {
    if (isLive) { run(userPath(u), 'PATCH', { type: u.kind, action: 'restore' }, `Access restored for ${u.name}`); return; }
    patchUser(u.id, { status: 'Active' }); toast.success(`Access restored for ${u.name}`);
  };
  // Lock: a temporary block that keeps the account. Admins lock anyone; a practice locks its own internal staff.
  const canLock = (u: DirUser) => isAdmin || (u.kind === 'internal' && !shared(u));
  const lockPath = (u: DirUser) => `${userPath(u)}/lock`;
  const lockUser = (u: DirUser) =>
    setConfirm({
      title: `Lock ${u.name}?`,
      description: 'They are signed out of the portal and the extension right away and cannot sign in until the account is unlocked. Their settings and history are kept.',
      confirmLabel: 'Lock account',
      destructive: true,
      onConfirm: () => { run<{ sessionsEnded: number }>(lockPath(u), 'POST', { type: u.kind, lock: true }, r => `${u.name} locked${r.sessionsEnded ? ` and signed out of ${r.sessionsEnded} session${r.sessionsEnded === 1 ? '' : 's'}` : ''}`); },
    });
  const unlockUser = (u: DirUser) => { run(lockPath(u), 'POST', { type: u.kind, lock: false }, `${u.name} unlocked. They can sign in with their existing password.`); };
  const deleteUser = (u: DirUser) =>
    isLive
      ? shared(u)
        ? setConfirm({ title: `Remove ${u.name} from ${practiceName}?`, description: 'This person also works with other practices, so only their link to your practice is removed. Their account stays.', confirmLabel: 'Remove from practice', destructive: true, onConfirm: () => { run(`${userPath(u)}?type=${u.kind}`, 'DELETE', undefined, `${u.name} removed from your practice`); } })
        : askDelete(u.name, () => { run(`${userPath(u)}?type=${u.kind}`, 'DELETE', undefined, `${u.name} deleted`); })
      : askDelete(u.name, () => { setUsers(us => us.filter(x => x.id !== u.id)); toast.success(`${u.name} deleted`); });
  const resendUser = async (u: { id: string; name: string; email: string; kind: string }) => {
    if (!isLive) return resend(u.name, u.email);
    const r = await run<{ name: string; email: string; tempPassword: string }>(userPath(u), 'PATCH', { type: u.kind, action: 'resend' }, `Invitation renewed for ${u.email}`);
    showCreds('Invitation renewed', r, u.name);
  };
  const resetPassword = (u: DirUser) =>
    setConfirm({
      title: `Reset the password for ${u.name}?`,
      description: 'Their current password stops working and they are signed out everywhere. You get a temporary password to pass on; they must change it at sign-in.',
      confirmLabel: 'Reset password',
      destructive: true,
      onConfirm: async () => {
        const r = await run<{ name: string; email: string; tempPassword: string }>(userPath(u), 'PATCH', { type: u.kind, action: 'reset_password' }, `Password reset for ${u.name}`);
        showCreds('Password reset', r, u.name);
      },
    });
  const resend = (name: string, email: string) => toast.success(`Invitation re-sent to ${email}`, { description: `${name} gets a new temporary password.` });
  const resendCompany = async (c: DirCompany) => {
    if (!isLive) return resend(c.name, c.adminEmail || c.domain);
    const r = await run<{ name: string; email: string; tempPassword: string }>(coPath(c), 'PATCH', { action: 'resend' }, `Invitation renewed for ${c.adminEmail}`);
    showCreds('Invitation renewed', r, c.adminName || c.name);
  };
  const coAction = (c: DirCompany, action: string, ok: string) => run(coPath(c), 'PATCH', { action }, ok);

  const onCreated = async (r: InviteResult) => {
    if (isLive) {
      setBusy(true);
      const out = r.kind === 'company'
        ? await run<{ name: string; email: string | null; adminName: string | null; tempPassword: string | null }>('/companies', 'POST', {
            name: r.name, domain: r.domain, type: r.companyType, adminName: r.adminName ?? '', adminEmail: r.email, adminPhone: r.phone, practiceIds: r.practiceIds, dashboard: r.dashboardSource,
          }, `${r.name} created`)
        : await run<{ name: string; email: string; tempPassword: string }>('/users', 'POST', {
            kind: r.kind, name: r.name, email: r.email, phone: r.phone, role: r.role, practiceId: r.practiceIds[0], practiceIds: r.practiceIds, companyId: r.companyId, lawFirmId: r.lawFirmId,
          }, `Invitation created for ${r.email}`);
      setBusy(false);
      if (!out) return;
      setInvite(null);
      setTab(r.kind === 'company' ? 'companies' : r.kind === 'internal' ? 'internal' : 'external');
      const o = out as { name?: string | null; adminName?: string | null; email?: string | null; tempPassword?: string | null };
      showCreds(r.kind === 'company' ? 'Company created' : 'User created', { name: r.kind === 'company' ? o.adminName : o.name, email: o.email, tempPassword: o.tempPassword }, r.name);
      return;
    }
    const id = `new-${Date.now()}`;
    const now = new Date().toISOString();
    if (r.kind === 'company') {
      setCompanies(cs => [
        { id, name: r.name, type: r.companyType || 'Law firm', domain: r.domain || '', adminName: r.adminName, adminEmail: r.email || undefined, practiceIds: r.practiceIds, practices: r.practiceIds.map(p => PRACTICES.find(x => x.id === p)!.name), status: 'Pending', mfa: false, dashboard: { name: r.dashboard || 'Company overview', source: r.dashboard === 'Law Firm Template' ? 'Template' : r.dashboard ? 'Custom' : 'Role-based' }, totalUsers: r.adminName ? 1 : 0, activeUsers: 0, joined: now },
        ...cs,
      ]);
      setTab('companies');
    } else {
      setUsers(us => [
        { id, name: r.name, email: r.email, phone: r.phone, kind: r.kind === 'attorney' ? 'attorney' : r.kind === 'internal' ? 'internal' : 'external', role: r.role, practiceIds: r.practiceIds, practices: r.practiceIds.map(p => PRACTICES.find(x => x.id === p)!.name), company: r.company, lawFirm: r.lawFirm, status: 'Pending', mfa: false, dashboards: [], hasCustom: false, created: now, logins30d: 0 },
        ...us,
      ]);
      setTab(r.kind === 'internal' ? 'internal' : 'external');
    }
    setInvites(iv => [{ id: `inv-${id}`, name: r.name, email: r.email || '(admin added later)', practice: PRACTICES.find(p => p.id === r.practiceIds[0])?.name || '—', practiceId: r.practiceIds[0] || '', type: r.kind === 'company' ? 'Company' : r.kind === 'attorney' ? 'Attorney' : r.kind === 'internal' ? 'Internal user' : 'External user', invited: now, status: 'Pending' }, ...iv]);
    setInvite(null);
    if (isAdmin && r.email) setCreds({ name: r.adminName || r.name, email: r.email, password: makePassword(r.email) });
    else toast.success(`Invitation sent${r.email ? ` to ${r.email}` : ''}`);
  };

  /* ---------- bulk ---------- */
  const bulkLive = async (title: string, body: Record<string, unknown>, clear: () => void) => {
    const r = await run<BulkOut>('/users/bulk', 'POST', body);
    if (r) setResult({ title, ...r });
    clear();
  };
  const targetsOf = (rows: DirUser[]) => rows.map(r => ({ id: r.id, type: r.kind, name: r.name }));
  const bulkCompanies = async (title: string, rows: DirCompany[], body: (c: DirCompany) => Record<string, unknown> | string, clear: () => void) => {
    const out: BulkOut = { ok: [], skipped: [], failed: [] };
    for (const c of rows) {
      const b = body(c);
      if (typeof b === 'string') { out.skipped.push({ name: c.name, reason: b }); continue; }
      try { await liveFetch(coPath(c), 'PATCH', b); out.ok.push(c.name); } catch (e) { out.failed.push({ name: c.name, reason: e instanceof Error ? e.message : 'failed' }); }
    }
    router.refresh();
    setResult({ title, ...out });
    clear();
  };
  const bulk2fa = (rows: { id: string; name: string; status: DirStatus; phone?: string; mfa: boolean }[], on: boolean, isCompany: boolean, clear: () => void) => {
    if (isLive) {
      const title = on ? 'Turn on two-step sign-in' : 'Turn off two-step sign-in';
      if (isCompany) {
        bulkCompanies(title, companies.filter(c => rows.some(r => r.id === c.id)), c => (c.status !== 'Active' ? 'not active' : { action: 'mfa', enabled: on }), clear);
        return;
      }
      bulkLive(title, { action: on ? 'mfa_on' : 'mfa_off', targets: targetsOf(users.filter(u => rows.some(r => r.id === u.id))) }, clear);
      return;
    }
    const ok: string[] = [];
    const skipped: { name: string; reason: string }[] = [];
    rows.forEach(r => {
      if (r.status !== 'Active') skipped.push({ name: r.name, reason: 'not active' });
      else if (on && !r.phone) skipped.push({ name: r.name, reason: 'no phone number' });
      else ok.push(r.name);
    });
    const okIds = rows.filter(r => ok.includes(r.name)).map(r => r.id);
    if (isCompany) setCompanies(cs => cs.map(c => (okIds.includes(c.id) ? { ...c, mfa: on } : c)));
    else setUsers(us => us.map(u => (okIds.includes(u.id) ? { ...u, mfa: on } : u)));
    setResult({ title: on ? 'Turn on two-step sign-in' : 'Turn off two-step sign-in', ok, skipped, failed: [] });
    clear();
  };

  const bulkUsers = (rows: DirUser[], clear: () => void) => {
    const pending = rows.filter(r => r.status === 'Pending' || r.status === 'Expired');
    const active = rows.filter(r => r.status === 'Active');
    const attorneys = rows.filter(r => r.kind === 'attorney');
    return (
      <>
        {!isAdmin && rows.some(r => r.status !== 'Active') && <span className="text-xs text-secondary-800">Only active users are changed</span>}
        {isAdmin && (
          <Button size="sm" variant="outline" onClick={() => setAssign(rows.map(r => ({ id: r.id, name: r.name, practiceIds: r.practiceIds })))}>
            <LayoutDashboard className="h-3.5 w-3.5" /> Assign dashboard
          </Button>
        )}
        {isAdmin && attorneys.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Building className="h-3.5 w-3.5" /> Practices <ChevronDown className="h-3 w-3" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setBulkPractice({ mode: 'add', ids: rows.map(r => r.id) })}><UserPlus className="h-4 w-4" /> Add a practice</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setBulkPractice({ mode: 'remove', ids: rows.map(r => r.id) })}><UserMinus className="h-4 w-4" /> Remove a practice</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><ShieldCheck className="h-3.5 w-3.5" /> Two-step sign-in <ChevronDown className="h-3 w-3" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => bulk2fa(rows, true, false, clear)}><ShieldCheck className="h-4 w-4" /> Turn on</DropdownMenuItem>
            <DropdownMenuItem onClick={() => bulk2fa(rows, false, false, clear)}><ShieldOff className="h-4 w-4" /> Turn off</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="sm" variant="outline" disabled={!pending.length} onClick={() => { if (isLive) { bulkLive('Resend invitations', { action: 'resend', targets: targetsOf(pending) }, clear); return; } toast.success(`Re-sent ${pending.length} invitation${pending.length === 1 ? '' : 's'}`); clear(); }}>
          <Mail className="h-3.5 w-3.5" /> Resend invite{pending.length ? ` (${pending.length})` : ''}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="text-rose-700 hover:bg-rose-50"
          disabled={!active.length}
          onClick={() => askRevoke(`${active.length} user${active.length === 1 ? '' : 's'}`, () => { if (isLive) { bulkLive('Disable access', { action: 'revoke', targets: targetsOf(active) }, clear); return; } setUsers(us => us.map(u => (active.some(a => a.id === u.id) ? { ...u, status: 'Revoked' } : u))); toast.success(`Access revoked for ${active.length}`); clear(); })}
        >
          <Ban className="h-3.5 w-3.5" /> Disable
        </Button>
      </>
    );
  };

  /* ---------- columns ---------- */
  const userCol: ColumnDef<DirUser, any> = {
    id: 'user',
    accessorFn: u => `${u.name} ${u.email}`,
    header: 'User',
    meta: { title: 'User' },
    enableHiding: false,
    cell: ({ row }) => {
      const u = row.original;
      return (
        <div className="flex items-center gap-3">
          <UserAvatar name={u.name} tone={u.kind === 'attorney' ? 'amber' : u.kind === 'internal' ? 'emerald' : 'blue'} icon={u.kind === 'attorney' ? Scale : undefined} />
          <div className="min-w-0">
            <button className="flex items-center gap-1.5 truncate font-medium text-foreground hover:underline" onClick={e => { e.stopPropagation(); setDrawer(u); }}>
              {u.name}
              {u.isPracticeAdmin && <Badge variant="brand" className="px-1.5 py-0 text-[10px]">Practice admin</Badge>}
            </button>
            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
      );
    },
  };
  const practiceCol: ColumnDef<DirUser, any> = {
    id: 'practice',
    accessorFn: u => u.practices,
    header: 'Practice',
    meta: { title: 'Practice', filterable: false },
    sortingFn: (a, b) => a.original.practices[0].localeCompare(b.original.practices[0]),
    cell: ({ row }) => (
      <div className="space-y-0.5 text-sm">
        {row.original.practices.map(p => <p key={p} className="truncate">{p}</p>)}
      </div>
    ),
  };
  const roleCol: ColumnDef<DirUser, any> = { accessorKey: 'role', header: 'Role', meta: { title: 'Role' }, cell: ({ getValue }) => <Badge variant="neutral">{getValue()}</Badge> };
  const statusCol: ColumnDef<DirUser, any> = {
    accessorKey: 'status', header: 'Status', meta: { title: 'Status' },
    cell: ({ row }) => (
      <span className="flex flex-wrap items-center gap-1">
        <StatusBadge status={row.original.status} />
        {lockOf(row.original).locked && <span title={lockOf(row.original).lockReason || `Locked by ${lockOf(row.original).lockedBy || 'an administrator'}`}><StatusBadge status="Locked" /></span>}
      </span>
    ),
  };
  const mfaCol: ColumnDef<DirUser, any> = { id: 'mfa', accessorFn: u => (u.mfa ? 'On' : 'Off'), header: '2FA', meta: { title: 'Two-step sign-in' }, cell: ({ row }) => <MfaBadge on={row.original.mfa} /> };
  const dashCol: ColumnDef<DirUser, any> = {
    id: 'dashboard',
    accessorFn: u => u.dashboards[0]?.name ?? 'Not assigned',
    header: 'Dashboard',
    meta: { title: 'Dashboard' },
    cell: ({ row }) => (
      <DashboardCell
        u={row.original}
        scope={scope}
        onAssign={() => setAssign([{ id: row.original.id, name: row.original.name, practiceIds: row.original.practiceIds }])}
        onRemove={() =>
          setConfirm({
            title: 'Remove custom dashboard?',
            description: `${row.original.name} goes back to the dashboard for their role. The custom boards and widgets are deleted.`,
            confirmLabel: 'Remove dashboard',
            destructive: true,
            onConfirm: () => {
              if (isLive) { run(userPath(row.original), 'PATCH', { type: row.original.kind, action: 'remove_custom' }, 'Custom dashboard removed'); return; }
              patchUser(row.original.id, { hasCustom: false, customName: undefined, copiedFrom: undefined, dashboards: [{ name: row.original.kind === 'internal' ? 'Front desk' : 'External – provider', source: 'Role-based', boards: 2, practice: row.original.practices[0] }] });
              toast.success('Custom dashboard removed');
            },
          })
        }
      />
    ),
  };
  const dateCol = (id: 'lastPortal' | 'lastExtension', title: string): ColumnDef<DirUser, any> => ({
    id,
    accessorFn: u => u[id] || '',
    header: title,
    meta: { title },
    cell: ({ getValue }) => <span className="whitespace-nowrap text-sm tabular text-slate-700">{getValue() ? fmtDateTime(getValue()) : <span className="text-muted-foreground">Never</span>}</span>,
  });
  const actionsCol: ColumnDef<DirUser, any> = {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    enableHiding: false,
    cell: ({ row }) => renderUserMenu(row.original),
  };

  function renderUserMenu(u: DirUser) {
    const att = u.kind === 'attorney';
    return (
      <div className="text-right" onClick={e => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${u.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="truncate text-xs text-muted-foreground">{u.name}</DropdownMenuLabel>
            <DropdownMenuItem onClick={() => router.push(settingsHref(scope, u.id, typeParam(u)))}><Settings2 className="h-4 w-4" /> User settings</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setDrawer(u)}><Activity className="h-4 w-4" /> View details</DropdownMenuItem>
            {isAdmin && (isLive ? u.status === 'Active' && !lockOf(u).locked : u.status !== 'Revoked') && <DropdownMenuItem onClick={() => (isLive ? void openLivePreview(u.kind, u.id, u.name) : setLive(u))}><Eye className="h-4 w-4" /> Live preview</DropdownMenuItem>}
            {u.status === 'Active' && !(isLive && shared(u)) && (
              <DropdownMenuItem onClick={() => setMfa({ id: u.id, name: u.name, email: u.email, typeLabel: kindLabel(u), mfa: u.mfa, phone: u.phone })}>
                <ShieldCheck className="h-4 w-4" /> {u.mfa ? 'Manage 2FA' : 'Turn on 2FA'}
              </DropdownMenuItem>
            )}
            {isAdmin && att && u.status !== 'Revoked' && (
              <DropdownMenuItem onClick={() => setClients({ id: u.id, name: u.name, kindLabel: 'attorney', practiceIds: u.practiceIds })}><Building className="h-4 w-4" /> Add practice</DropdownMenuItem>
            )}
            {(u.status === 'Pending' || u.status === 'Expired') && <DropdownMenuItem onClick={() => resendUser(u)}><Mail className="h-4 w-4" /> Resend invite</DropdownMenuItem>}
            {isLive && u.status === 'Active' && !shared(u) && <DropdownMenuItem onClick={() => resetPassword(u)}><KeyRound className="h-4 w-4" /> Reset password</DropdownMenuItem>}
            <DropdownMenuSeparator />
            {isLive && canLock(u) && (lockOf(u).locked
              ? <DropdownMenuItem onClick={() => unlockUser(u)}><LockOpen className="h-4 w-4" /> Unlock account</DropdownMenuItem>
              : <DropdownMenuItem onClick={() => lockUser(u)}><Lock className="h-4 w-4" /> Lock account</DropdownMenuItem>)}
            {u.status === 'Active' && <DropdownMenuItem className="text-rose-700 focus:text-rose-800" onClick={() => revokeUser(u)}><Ban className="h-4 w-4" /> Revoke access</DropdownMenuItem>}
            {u.status === 'Revoked' && <DropdownMenuItem onClick={() => restoreUser(u)}><RotateCcw className="h-4 w-4" /> Restore access</DropdownMenuItem>}
            <DropdownMenuItem className="text-rose-700 focus:text-rose-800" onClick={() => deleteUser(u)}><Trash2 className="h-4 w-4" /> {isLive && shared(u) ? 'Remove from practice' : 'Delete permanently'}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  const externalCols: ColumnDef<DirUser, any>[] = [
    userCol,
    { id: 'type', accessorFn: kindLabel, header: 'Type', meta: { title: 'Type' }, cell: ({ getValue }) => <span className="text-sm text-slate-700">{getValue()}</span> },
    ...(isAdmin ? [practiceCol] : []),
    {
      id: 'company',
      accessorFn: u => (u.kind === 'attorney' ? u.lawFirm || 'Solo attorney' : u.company || 'Direct user'),
      header: 'Company / law firm',
      meta: { title: 'Company / law firm' },
      cell: ({ getValue }) => <span className={cn('text-sm', /Solo|Direct/.test(getValue()) ? 'text-muted-foreground' : 'text-slate-700')}>{getValue()}</span>,
    },
    roleCol,
    statusCol,
    mfaCol,
    dashCol,
    dateCol('lastPortal', isAdmin ? 'Last portal access' : 'Last access'),
    actionsCol,
  ];
  const internalCols: ColumnDef<DirUser, any>[] = [
    userCol,
    ...(isAdmin ? [practiceCol] : []),
    roleCol,
    statusCol,
    mfaCol,
    dashCol,
    dateCol('lastPortal', isAdmin ? 'Last portal access' : 'Last access'),
    ...(isAdmin ? [dateCol('lastExtension', 'Last extension access')] : []),
    actionsCol,
  ];

  const companyCols: ColumnDef<LiveCo, any>[] = [
    {
      id: 'company',
      accessorFn: c => `${c.name} ${c.adminEmail || ''}`,
      header: 'Company',
      meta: { title: 'Company' },
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-50 text-[11px] font-semibold text-secondary-700">{initials(row.original.name)}</span>
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.name}</p>
            <p className="truncate text-xs text-muted-foreground">{row.original.adminEmail || 'No admin yet'}</p>
          </div>
        </div>
      ),
    },
    ...(isAdmin
      ? [{ id: 'practice', accessorFn: (c: DirCompany) => c.practices, header: 'Practices', meta: { title: 'Practices', filterable: false }, cell: ({ row }: any) => <div className="text-sm">{row.original.practices.map((p: string) => <p key={p}>{p}</p>)}</div> } as ColumnDef<LiveCo, any>]
      : []),
    { accessorKey: 'type', header: 'Type', meta: { title: 'Type' } },
    { accessorKey: 'status', header: 'Status', meta: { title: 'Status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    { id: 'mfa', accessorFn: c => (c.mfa ? 'On' : 'Off'), header: '2FA', meta: { title: 'Two-step sign-in' }, cell: ({ row }) => <MfaBadge on={row.original.mfa} /> },
    {
      id: 'dashboard',
      accessorFn: c => c.dashboard.name,
      header: 'Dashboard',
      meta: { title: 'Dashboard' },
      cell: ({ row }) => {
        const c = row.original;
        const v = c.dashboard.source === 'Template' ? 'info' : c.dashboard.source === 'Custom' ? 'brand' : 'neutral';
        return isAdmin ? (
          <Link href={settingsHref(scope, c.id, 'company')} onClick={e => e.stopPropagation()}><Badge variant={v} className="hover:underline">{c.dashboard.name}</Badge></Link>
        ) : (
          <Badge variant={v}>{c.dashboard.name}</Badge>
        );
      },
    },
    { accessorKey: 'totalUsers', header: () => <span className="block text-right">Total users</span>, meta: { title: 'Total users' }, cell: ({ getValue }) => <span className="block text-right tabular">{getValue()}</span> },
    { accessorKey: 'activeUsers', header: () => <span className="block text-right">Active users</span>, meta: { title: 'Active users' }, cell: ({ getValue }) => <span className="block text-right tabular">{getValue()}</span> },
    ...(!isAdmin ? [{ accessorKey: 'joined', header: 'Joined', meta: { title: 'Joined' }, cell: ({ getValue }: any) => <span className="tabular text-sm">{fmtDate(getValue())}</span> } as ColumnDef<LiveCo, any>] : []),
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="text-right" onClick={e => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${c.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => router.push(settingsHref(scope, c.id, 'company'))}><Settings2 className="h-4 w-4" /> Company settings</DropdownMenuItem>
                {c.status === 'Active' && c.adminEmail && (!isLive || isAdmin || !c.shared) && (
                  <DropdownMenuItem onClick={() => setMfa({ id: c.id, name: c.adminName || c.name, email: c.adminEmail!, typeLabel: 'Company admin', mfa: c.mfa, phone: isLive ? '' : c.mfa ? '+1 404 555 0190' : '' })}>
                    <ShieldCheck className="h-4 w-4" /> {c.mfa ? 'Manage 2FA' : 'Turn on 2FA'}
                  </DropdownMenuItem>
                )}
                {isAdmin && c.status !== 'Revoked' && <DropdownMenuItem onClick={() => setClients({ id: c.id, name: c.name, kindLabel: 'company', practiceIds: c.practiceIds })}><Building className="h-4 w-4" /> Add practice</DropdownMenuItem>}
                {c.status === 'Pending' && c.adminEmail && <DropdownMenuItem onClick={() => resendCompany(c)}><Mail className="h-4 w-4" /> Resend invite</DropdownMenuItem>}
                {isLive && c.status !== 'Revoked' && (isAdmin || !c.shared) && <DropdownMenuItem onClick={() => setSetAdminFor({ id: c.id, name: c.name, domain: c.domain })}><Crown className="h-4 w-4" /> {c.adminEmail ? 'Change company admin' : 'Add company admin'}</DropdownMenuItem>}
                {isLive && (isAdmin || !c.shared) && <DropdownMenuItem onClick={() => run(coPath(c), 'PATCH', { action: 'submit_case', enabled: !c.submitCase }, c.submitCase ? `Case submission turned off for ${c.name}` : `Case submission turned on for ${c.name}`)}><FileInput className="h-4 w-4" /> {c.submitCase ? 'Turn off case submission' : 'Turn on case submission'}</DropdownMenuItem>}
                <DropdownMenuSeparator />
                {c.status === 'Active' && <DropdownMenuItem className="text-rose-700" onClick={() => askRevoke(c.name, () => { if (isLive) { coAction(c, 'revoke', !isAdmin && c.shared ? `${c.name} removed from your practice` : `Access revoked for ${c.name}`); return; } patchCompany(c.id, { status: 'Revoked' }); toast.success(`Access revoked for ${c.name}`); })}><Ban className="h-4 w-4" /> {isLive && !isAdmin && c.shared ? 'Remove from practice' : 'Revoke access'}</DropdownMenuItem>}
                {c.status === 'Revoked' && (!isLive || isAdmin || !c.shared) && <DropdownMenuItem onClick={() => { if (isLive) { coAction(c, 'activate', `Access restored for ${c.name}`); return; } patchCompany(c.id, { status: 'Active' }); toast.success(`Access restored for ${c.name}`); }}><RotateCcw className="h-4 w-4" /> Restore access</DropdownMenuItem>}
                {(!isLive || isAdmin || !c.shared) && <DropdownMenuItem className="text-rose-700" onClick={() => askDelete(c.name, () => { if (isLive) { run(coPath(c), 'DELETE', undefined, `${c.name} deleted`); return; } setCompanies(cs => cs.filter(x => x.id !== c.id)); toast.success(`${c.name} deleted`); })}><Trash2 className="h-4 w-4" /> Delete permanently</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  const inviteCols: ColumnDef<Invite, any>[] = [
    { accessorKey: 'name', header: 'Name', meta: { title: 'Name' }, cell: ({ getValue }) => <span className="font-medium">{getValue()}</span> },
    { accessorKey: 'email', header: 'Email', meta: { title: 'Email' } },
    ...(isAdmin ? [{ accessorKey: 'practice', header: 'Practice', meta: { title: 'Practice' } } as ColumnDef<Invite, any>] : []),
    { accessorKey: 'type', header: 'Type', meta: { title: 'Type' }, cell: ({ getValue }) => <Badge variant="neutral">{getValue()}</Badge> },
    { accessorKey: 'invited', header: 'Invited', meta: { title: 'Invited' }, cell: ({ getValue }) => <span className="tabular text-sm">{fmtDate(getValue())}</span> },
    { accessorKey: 'status', header: 'Status', meta: { title: 'Status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const i = row.original;
        const canResend = isLive ? i.email !== '(admin added later)' : isAdmin || i.type === 'External user';
        const [, ikind, iid] = i.id.split(':');
        const doResend = () => {
          if (!isLive) return resend(i.name, i.email);
          if (ikind === 'company') { const c = companies.find(x => x.id === iid); if (c) resendCompany(c); return; }
          resendUser({ id: iid, name: i.name, email: i.email, kind: ikind });
        };
        const doCancel = () => {
          if (!isLive) { setInvites(iv => iv.filter(x => x.id !== i.id)); toast.success('Invitation cancelled'); return; }
          run(ikind === 'company' ? `/companies/${encodeURIComponent(iid)}` : `/users/${encodeURIComponent(iid)}?type=${ikind}`, 'DELETE', undefined, 'Invitation cancelled');
        };
        return (
          <div className="flex justify-end gap-1">
            {canResend && <Button size="sm" variant="ghost" onClick={doResend}><Send className="h-3.5 w-3.5" /> Resend</Button>}
            <Button
              size="sm"
              variant="ghost"
              className="text-rose-700 hover:bg-rose-50"
              onClick={() => setConfirm({ title: `Cancel the invitation for ${i.name}?`, description: isLive ? 'The pending account is removed and the link in their email stops working. You can invite them again later.' : 'The link in their email stops working. You can invite them again later.', confirmLabel: 'Cancel invitation', destructive: true, onConfirm: doCancel })}
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </Button>
          </div>
        );
      },
    },
  ];

  const statusOptions = ['Active', 'Pending', 'Expired', 'Revoked'].map(s => ({ label: s, value: s }));
  const practiceOptions = practiceList.map(p => ({ label: p.name, value: p.name }));
  const userFacets = (withType: boolean) => [
    ...(withType ? [{ columnId: 'type', title: 'Type' }] : []),
    ...(isAdmin ? [{ columnId: 'practice', title: 'Practice', options: practiceOptions }] : []),
    { columnId: 'status', title: 'Status', options: statusOptions },
    ...(withType ? [{ columnId: 'company', title: 'Company' }] : []),
    { columnId: 'mfa', title: '2FA' },
  ];

  const addExternal = isAdmin ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="sm"><Plus className="h-4 w-4" /> Add user <ChevronDown className="h-3.5 w-3.5" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setInvite('external')}><UserPlus className="h-4 w-4" /> Add external user</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setInvite('attorney')}><Scale className="h-4 w-4" /> Add attorney</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <>
      <Button size="sm" variant="outline" onClick={() => setInvite('attorney')}><Scale className="h-4 w-4" /> Invite attorney</Button>
      <Button size="sm" onClick={() => setInvite('external')}><Plus className="h-4 w-4" /> Invite external user</Button>
    </>
  );

  /* ---------- overview data ---------- */
  const allPeople = [...users];
  const byStatus = (['Active', 'Pending', 'Expired', 'Revoked'] as DirStatus[]).map(s => ({ name: s, value: allPeople.filter(u => u.status === s).length + companies.filter(c => c.status === s).length }));
  const recent = [...users].filter(u => u.lastPortal).sort((a, b) => (b.lastPortal || '').localeCompare(a.lastPortal || '')).slice(0, 6);
  const mostActive = [...users].sort((a, b) => b.logins30d - a.logins30d).slice(0, 5);
  const byType = [
    { label: 'External', people: users.filter(u => u.kind === 'external').length },
    { label: 'Attorneys', people: users.filter(u => u.kind === 'attorney').length },
    { label: 'Internal', people: internal.length },
    { label: 'Company admins', people: companies.filter(c => c.adminEmail).length },
  ];

  const inviteLive = React.useMemo(
    () => (liveData ? { practices: liveData.practices, companies: companies.map(c => ({ id: c.id, name: c.name, practiceIds: c.practiceIds, status: c.status })), lawFirms: liveData.lawFirms, users: users.map(u => ({ email: u.email, name: u.name, status: u.status })) } : undefined),
    [liveData, companies, users]
  );

  return (
    <DashboardSourcesContext.Provider value={liveData?.sources ?? null}>
    <div>
      <PageHeader
        title={isAdmin ? 'Users' : 'User management'}
        description={isAdmin ? 'Everyone with access across all practices and partners: invites, two-step sign-in, dashboards and access.' : `People and partner companies with access to ${practiceName}.`}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => { if (isLive) { router.refresh(); toast('Users refreshed'); return; } setRefreshing(true); setTimeout(() => { setRefreshing(false); toast('Users refreshed'); }, 700); }}
              aria-label="Refresh users"
            >
              {refreshing ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Refresh
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button><Plus className="h-4 w-4" /> Add <ChevronDown className="h-3.5 w-3.5" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => setInvite('external')}><UserPlus className="h-4 w-4" /> External user</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setInvite('attorney')}><Scale className="h-4 w-4" /> Attorney</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setInvite('internal')}><Briefcase className="h-4 w-4" /> Internal user</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setInvite('company')}><Building2 className="h-4 w-4" /> Company</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className={cn('mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2', isAdmin ? 'xl:grid-cols-5' : 'xl:grid-cols-4')}>
        <StatCard label="Total users" value={users.length} icon={Users} hint={`${external.length} external · ${internal.length} internal`} onClick={() => setTab('external')} />
        <StatCard label="Active users" value={users.filter(u => u.status === 'Active').length} icon={UserCheck} tone="teal" hint={`${Math.round((users.filter(u => u.status === 'Active').length / Math.max(1, users.length)) * 100)}% of all`} onClick={() => setTab('overview')} />
        {isAdmin && <StatCard label="Medical practices" value={practiceList.length} icon={Hospital} tone="slate" href={P('admin', '/clients')} hint="Open clients" />}
        <StatCard label="Companies" value={companies.length} icon={Building2} tone="slate" hint={`${companies.filter(c => c.status === 'Active').length} active`} onClick={() => setTab('companies')} />
        <StatCard label="Pending invites" value={pendingInvites} icon={MailPlus} tone="amber" hint="Not accepted yet" onClick={() => setTab('invitations')} />
      </div>

      <Tabs value={tab} onValueChange={v => setTab(v as TabId)}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="external">External <Count n={external.length} /></TabsTrigger>
            <TabsTrigger value="internal">Internal <Count n={internal.length} /></TabsTrigger>
            <TabsTrigger value="companies">Companies <Count n={companies.length} /></TabsTrigger>
            <TabsTrigger value="invitations">Invitations <Count n={invites.length} tone="amber" /></TabsTrigger>
          </TabsList>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" /> All user activity is logged for HIPAA.</p>
        </div>

        <TabsContent value="overview" className="mt-0">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-xl border bg-card shadow-surface lg:col-span-2">
              <div className="flex items-center justify-between border-b px-5 py-3.5">
                <p className="text-[15px] font-semibold">Recent activity</p>
                <Button variant="ghost" size="sm" asChild><Link href={P(scope, '/logs')}>Activity logs <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
              </div>
              <ul className="divide-y">
                {recent.map(u => (
                  <li key={u.id} className="flex items-center gap-3 px-5 py-2.5">
                    <UserAvatar name={u.name} tone={u.kind === 'internal' ? 'emerald' : u.kind === 'attorney' ? 'amber' : 'blue'} />
                    <div className="min-w-0 flex-1">
                      <button className="truncate text-sm font-medium hover:underline" onClick={() => setDrawer(u)}>{u.name}</button>
                      <p className="truncate text-xs text-muted-foreground">{u.practices.join(', ')}{u.company ? ` · ${u.company}` : ''}</p>
                    </div>
                    <span className="hidden text-xs tabular text-muted-foreground sm:block">{fmtDateTime(u.lastPortal!)}</span>
                    <StatusBadge status={u.status} />
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-4">
              <ChartCard title="Status of every account" description="Users and companies">
                <div className="px-2 pb-2 pt-1"><StackedMeter data={byStatus} /></div>
              </ChartCard>
              <ChartCard title="Most active (30 days)" description="By number of sign-ins">
                <ol className="space-y-2 px-2 pb-2">
                  {mostActive.map((u, i) => (
                    <li key={u.id} className="flex items-center gap-2 text-sm">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-slate-100 text-[10px] font-semibold tabular text-slate-600">{i + 1}</span>
                      <span className="flex-1 truncate">{u.name}</span>
                      <span className="tabular text-xs text-muted-foreground">{u.logins30d} sign-ins</span>
                    </li>
                  ))}
                </ol>
              </ChartCard>
            </div>
            <ChartCard title="People by type" description={isAdmin ? 'All practices' : practiceName} className="lg:col-span-3">
              <Bars data={byType} keys={[{ key: 'people', name: 'People' }]} height={180} />
            </ChartCard>
          </div>
        </TabsContent>

        <TabsContent value="external" className="mt-0">
          <DataTable
            data={external}
            columns={externalCols}
            getRowId={u => u.id}
            searchPlaceholder={isAdmin ? 'Search name, email, practice, company or law firm' : 'Search users and companies'}
            facets={userFacets(true)}
            columnKinds={{ lastPortal: 'date' }}
            enableRowSelection
            bulkActions={bulkUsers}
            onRowClick={u => router.push(settingsHref(scope, u.id, typeParam(u)))}
            toolbarRight={addExternal}
            initialPageSize={10}
            storageKey={`preview-users-${scope}-external`}
            emptyTitle="No users found"
            emptyDescription="Try adjusting your filters."
            rowClassName={u => (u.status === 'Revoked' ? 'opacity-60' : undefined)}
          />
        </TabsContent>

        <TabsContent value="internal" className="mt-0">
          <DataTable
            data={internal}
            columns={internalCols}
            getRowId={u => u.id}
            searchPlaceholder="Search internal users"
            facets={userFacets(false)}
            columnKinds={{ lastPortal: 'date', lastExtension: 'date' }}
            enableRowSelection
            bulkActions={bulkUsers}
            onRowClick={u => router.push(settingsHref(scope, u.id, 'internal'))}
            toolbarRight={<Button size="sm" onClick={() => setInvite('internal')}><Plus className="h-4 w-4" /> Add internal user</Button>}
            initialPageSize={10}
            storageKey={`preview-users-${scope}-internal`}
            emptyTitle="No internal users found"
            rowClassName={u => (u.status === 'Revoked' ? 'opacity-60' : undefined)}
          />
        </TabsContent>

        <TabsContent value="companies" className="mt-0">
          <DataTable
            data={companies}
            columns={companyCols}
            getRowId={c => c.id}
            searchPlaceholder="Search companies or admin email"
            facets={[{ columnId: 'type', title: 'Type' }, ...(isAdmin ? [{ columnId: 'practice', title: 'Practice', options: practiceOptions }] : []), { columnId: 'status', title: 'Status', options: statusOptions }]}
            enableRowSelection
            bulkActions={(rows, clear) => (
              <>
                {isAdmin && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button size="sm" variant="outline"><Building className="h-3.5 w-3.5" /> Practices <ChevronDown className="h-3 w-3" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => setBulkPractice({ mode: 'add', ids: rows.map(r => r.id) })}><UserPlus className="h-4 w-4" /> Add a practice</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setBulkPractice({ mode: 'remove', ids: rows.map(r => r.id) })}><UserMinus className="h-4 w-4" /> Remove a practice</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
                <Button size="sm" variant="outline" onClick={() => bulk2fa(rows.map(r => ({ id: r.id, name: r.name, status: r.status, phone: r.adminEmail ? '+1' : '', mfa: r.mfa })), true, true, clear)}><ShieldCheck className="h-3.5 w-3.5" /> Turn on 2FA</Button>
                <Button size="sm" variant="outline" onClick={() => {
                  if (isLive) {
                    (async () => {
                      const out: BulkOut = { ok: [], skipped: [], failed: [], credentials: [] };
                      for (const c of rows) {
                        if (c.status !== 'Pending' || !c.adminEmail) { out.skipped.push({ name: c.name, reason: c.adminEmail ? 'not pending' : 'no admin yet' }); continue; }
                        try { const r = await liveFetch<{ name: string; email: string; tempPassword: string }>(coPath(c), 'PATCH', { action: 'resend' }); out.ok.push(c.name); out.credentials!.push({ name: r.name || c.name, email: r.email, tempPassword: r.tempPassword }); } catch (e) { out.failed.push({ name: c.name, reason: e instanceof Error ? e.message : 'failed' }); }
                      }
                      router.refresh(); setResult({ title: 'Resend invitations', ...out }); clear();
                    })();
                    return;
                  }
                  toast.success(`Re-sent ${rows.filter(r => r.status === 'Pending').length} invitation(s)`); clear();
                }}><Mail className="h-3.5 w-3.5" /> Resend invite</Button>
                <Button size="sm" variant="outline" className="text-rose-700 hover:bg-rose-50" onClick={() => askRevoke(`${rows.length} compan${rows.length === 1 ? 'y' : 'ies'}`, () => { if (isLive) { bulkCompanies('Disable access', rows, c => (c.status === 'Revoked' ? 'already revoked' : { action: 'revoke' }), clear); return; } setCompanies(cs => cs.map(c => (rows.some(r => r.id === c.id) ? { ...c, status: 'Revoked' } : c))); clear(); })}><Ban className="h-3.5 w-3.5" /> Disable</Button>
              </>
            )}
            onRowClick={c => router.push(settingsHref(scope, c.id, 'company'))}
            toolbarRight={<Button size="sm" onClick={() => setInvite('company')}><Plus className="h-4 w-4" /> Add company</Button>}
            initialPageSize={10}
            emptyTitle="No companies found"
          />
        </TabsContent>

        <TabsContent value="invitations" className="mt-0">
          <DataTable
            data={invites}
            columns={inviteCols}
            getRowId={i => i.id}
            searchPlaceholder="Search invitations"
            facets={[{ columnId: 'type', title: 'Type' }, { columnId: 'status', title: 'Status' }]}
            columnKinds={{ invited: 'date' }}
            initialPageSize={10}
            emptyTitle="No pending invitations"
            emptyDescription="All invitations have been accepted or expired."
          />
        </TabsContent>
      </Tabs>

      {/* ---------- dialogs ---------- */}
      <InviteDialog kind={invite} scope={scope} onClose={() => setInvite(null)} onCreated={onCreated} live={inviteLive} busy={busy} />
      <CredentialsDialog creds={creds} onClose={() => { setCreds(null); setCredsTitle(undefined); }} title={credsTitle} />
      <TwoFactorDialog
        target={mfa}
        onClose={() => setMfa(null)}
        onSave={(id, on, phone) => {
          if (isLive) {
            const msg = on ? 'Two-step sign-in is on. They get a code at their next sign-in.' : 'Two-step sign-in turned off';
            const co = companies.find(c => c.id === id);
            if (co) run(coPath(co), 'PATCH', { action: 'mfa', enabled: on, phone }, msg);
            else { const u = users.find(x => x.id === id); if (u) run(userPath(u), 'PATCH', { type: u.kind, action: 'mfa', enabled: on, phone }, msg); }
            return;
          }
          if (id.startsWith('co')) patchCompany(id, { mfa: on });
          else patchUser(id, { mfa: on, phone });
          toast.success(on ? 'Two-step sign-in is on. They get a code at their next sign-in.' : 'Two-step sign-in turned off');
        }}
      />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      <AssignDashboardDialog
        targets={assign}
        scope={scope}
        onClose={() => setAssign(null)}
        live={isLive ? async (src, mode, name) => {
          const targets = users.filter(u => assign?.some(a => a.id === u.id)).map(u => ({ id: u.id, type: u.kind, name: u.name }));
          const r = await run<BulkOut>('/users/bulk', 'POST', { action: 'assign_dashboard', targets, sourceId: src.id, sourceType: src.type, mode, name });
          if (!r) return null;
          if (r.failed.length) toast.error(`${r.failed.length} could not be changed`, { description: r.failed.map(f => `${f.name}: ${f.reason}`).join('; ') });
          return { ok: r.ok.length, skipped: r.skipped.map(x => `${x.name} (${x.reason})`) };
        } : undefined}
        onAssigned={(ids, name, mode, source) =>
          setUsers(us => us.map(u => (ids.includes(u.id) ? { ...u, hasCustom: true, customName: mode === 'independent' ? name : undefined, copiedFrom: mode === 'linked' ? source : undefined, independent: mode === 'independent', dashboards: [{ name: mode === 'linked' ? `Copied from ${source}` : name, source: 'Custom', boards: 3, practice: u.practices[0] }] } : u)))
        }
      />
      <ManageClientsDialog
        target={clients}
        practices={practiceList}
        onClose={() => setClients(null)}
        confirmRemove={(pname, run) =>
          setConfirm({ title: `Remove ${pname}?`, description: `${clients?.name} will lose access to this medical practice.`, confirmLabel: 'Remove', destructive: true, onConfirm: () => { run(); toast.success(`Removed ${pname}`); } })
        }
        onChange={(id, practiceIds) => {
          if (isLive) {
            const path = clients?.kindLabel === 'company' ? `/companies/${encodeURIComponent(id)}` : `/users/${encodeURIComponent(id)}`;
            run(path, 'PATCH', { type: 'attorney', action: 'practices', practiceIds }).then(r => { if (r) setClients(c => (c ? { ...c, practiceIds } : c)); });
            return;
          }
          const practices = practiceIds.map(p => PRACTICES.find(x => x.id === p)!.name);
          if (clients?.kindLabel === 'company') patchCompany(id, { practiceIds, practices });
          else patchUser(id, { practiceIds, practices });
          setClients(c => (c ? { ...c, practiceIds } : c));
        }}
      />
      <BulkPracticeDialog
        state={bulkPractice}
        practices={practiceList}
        onClose={() => setBulkPractice(null)}
        onRun={(mode, pid) => {
          const ids = bulkPractice!.ids;
          if (isLive) {
            const pname = practiceList.find(p => p.id === pid)?.name ?? '';
            setBulkPractice(null);
            (async () => {
              const out: BulkOut = { ok: [], skipped: [], failed: [] };
              const us = users.filter(u => ids.includes(u.id));
              if (us.length) {
                const r = await liveFetch<BulkOut>('/users/bulk', 'POST', { action: mode === 'add' ? 'practice_add' : 'practice_remove', practiceId: pid, targets: us.map(u => ({ id: u.id, type: u.kind, name: u.name })) }).catch(e => ({ ok: [], skipped: [], failed: [{ name: `${us.length} users`, reason: e instanceof Error ? e.message : 'failed' }] }));
                out.ok.push(...r.ok); out.skipped.push(...r.skipped); out.failed.push(...r.failed);
              }
              for (const c of companies.filter(x => ids.includes(x.id))) {
                const has = c.practiceIds.includes(pid);
                if (mode === 'add' ? has : !has) { out.skipped.push({ name: c.name, reason: mode === 'add' ? 'already linked' : 'not linked' }); continue; }
                if (mode === 'remove' && c.practiceIds.length === 1) { out.skipped.push({ name: c.name, reason: 'needs at least one practice' }); continue; }
                const next = mode === 'add' ? [...c.practiceIds, pid] : c.practiceIds.filter(p => p !== pid);
                try { await liveFetch(coPath(c), 'PATCH', { action: 'practices', practiceIds: next }); out.ok.push(c.name); } catch (e) { out.failed.push({ name: c.name, reason: e instanceof Error ? e.message : 'failed' }); }
              }
              router.refresh();
              setResult({ title: `${mode === 'add' ? 'Add' : 'Remove'} ${pname}`, ...out });
            })();
            return;
          }
          const pname = PRACTICES.find(p => p.id === pid)!.name;
          const ok: string[] = [];
          const skipped: { name: string; reason: string }[] = [];
          const apply = <T extends { id: string; name: string; practiceIds: string[]; practices: string[] }>(x: T, eligible: boolean): T => {
            if (!ids.includes(x.id)) return x;
            if (!eligible) { skipped.push({ name: x.name, reason: 'only attorneys and companies are linked to practices this way' }); return x; }
            const has = x.practiceIds.includes(pid);
            if (mode === 'add' ? has : !has) { skipped.push({ name: x.name, reason: mode === 'add' ? 'already linked' : 'not linked' }); return x; }
            if (mode === 'remove' && x.practiceIds.length === 1) { skipped.push({ name: x.name, reason: 'needs at least one practice' }); return x; }
            ok.push(x.name);
            const practiceIds = mode === 'add' ? [...x.practiceIds, pid] : x.practiceIds.filter(p => p !== pid);
            return { ...x, practiceIds, practices: practiceIds.map(p => PRACTICES.find(y => y.id === p)!.name) };
          };
          setUsers(us => us.map(u => apply(u, u.kind === 'attorney')));
          setCompanies(cs => cs.map(c => apply(c, true)));
          setBulkPractice(null);
          setTimeout(() => setResult({ title: `${mode === 'add' ? 'Add' : 'Remove'} ${pname}`, ok, skipped, failed: [] }), 0);
        }}
      />
      <BulkResultDialog result={result} onClose={() => setResult(null)} />
      <LivePreviewDialog user={live} onClose={() => setLive(null)} />
      <UserDrawer
        user={drawer}
        scope={scope}
        isLive={isLive}
        onClose={() => setDrawer(null)}
        onLive={u => { setDrawer(null); if (isLive) void openLivePreview(u.kind, u.id, u.name); else setLive(u); }}
        onSettings={u => router.push(settingsHref(scope, u.id, typeParam(u)))}
      />
      {isLive && <SetAdminDialog company={setAdminFor} onClose={() => setSetAdminFor(null)} onDone={r => showCreds('Company admin invited', r, r.name || '')} />}
    </div>
    </DashboardSourcesContext.Provider>
  );
}

function Count({ n, tone }: { n: number; tone?: 'amber' }) {
  return <span className={cn('ml-1.5 rounded px-1.5 text-[11px] tabular', tone === 'amber' && n > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-200/70 text-slate-600')}>{n}</span>;
}

/* ---------------- Dashboard cell ---------------- */

function DashboardCell({ u, scope, onAssign, onRemove }: { u: DirUser; scope: Scope; onAssign: () => void; onRemove: () => void }) {
  const first = u.dashboards[0];
  const label = !first ? 'Not assigned' : u.copiedFrom && !u.independent ? `Copied from ${u.copiedFrom}` : u.independent ? u.customName || 'Independent' : first.name;
  const variant = !first ? 'neutral' : first.source === 'Custom' ? 'brand' : 'info';
  const badge = <Badge variant={variant} className={cn('max-w-[170px] truncate', !first && 'text-muted-foreground')}>{label}</Badge>;
  if (scope === 'medical') return <span onClick={e => e.stopPropagation()}>{badge}</span>;
  const href = settingsHref(scope, u.id, typeParam(u));
  return (
    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
      <Link href={href} title="Edit this dashboard" className="hover:opacity-80">{badge}</Link>
      {u.dashboards.length > 1 && (
        <Popover>
          <PopoverTrigger asChild><button className="rounded px-1 text-xs font-medium text-blue-700 hover:bg-blue-50">+{u.dashboards.length - 1}</button></PopoverTrigger>
          <PopoverContent className="w-72 p-0">
            <p className="border-b px-3 py-2 text-xs font-semibold text-muted-foreground">{u.dashboards.length} dashboards</p>
            <ul className="divide-y">
              {u.dashboards.map(d => (
                <li key={d.name + d.practice} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{d.name}</p>
                    <p className="text-xs text-muted-foreground">{d.source === 'Custom' ? 'Custom' : d.source === 'Company' ? 'From the company' : 'Role-based'} · {d.practice} · {d.boards} boards</p>
                  </div>
                  <Link href={d.source === 'Role-based' ? P('admin', '/custom-dashboards') : href} className="text-xs text-blue-700 hover:underline">Edit</Link>
                </li>
              ))}
            </ul>
            <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">Role-based dashboards are shared by everyone with the same role; edit them under Custom dashboards.</p>
          </PopoverContent>
        </Popover>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Add or remove dashboards"><SlidersHorizontal className="h-3 w-3" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuItem onClick={onAssign}>{u.hasCustom ? <Replace className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {u.hasCustom ? "Replace with a copy of another user's" : "Assign a copy of another user's"}</DropdownMenuItem>
          <DropdownMenuItem asChild><Link href={href}><Settings2 className="h-4 w-4" /> Add or remove boards in settings</Link></DropdownMenuItem>
          {u.hasCustom && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-rose-700" onClick={onRemove}><Trash2 className="h-4 w-4" /> Remove custom dashboard</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* ---------------- Bulk add/remove practice ---------------- */

function BulkPracticeDialog({ state, onClose, onRun, practices = PRACTICES }: { state: null | { mode: 'add' | 'remove'; ids: string[] }; onClose: () => void; onRun: (mode: 'add' | 'remove', practiceId: string) => void; practices?: { id: string; name: string }[] }) {
  const [pid, setPid] = React.useState('');
  React.useEffect(() => setPid(''), [state]);
  return (
    <Dialog open={!!state} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{state?.mode === 'add' ? 'Add a practice' : 'Remove a practice'} for {state?.ids.length} selected</DialogTitle>
          <DialogDescription>Applies to attorneys and companies. Other users are skipped and listed afterwards.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label>Medical practice</Label>
          <Select value={pid} onValueChange={setPid}>
            <SelectTrigger><SelectValue placeholder="Choose a practice" /></SelectTrigger>
            <SelectContent>{practices.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant={state?.mode === 'remove' ? 'destructive' : 'default'} disabled={!pid} onClick={() => onRun(state!.mode, pid)}>{state?.mode === 'add' ? 'Add practice' : 'Remove practice'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Live preview (impersonate, read-only) ---------------- */

function LivePreviewDialog({ user, onClose }: { user: DirUser | null; onClose: () => void }) {
  const [opening, setOpening] = React.useState(false);
  React.useEffect(() => setOpening(false), [user]);
  return (
    <Dialog open={!!user} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Eye className="h-5 w-5 text-secondary-600" /> Live preview as {user?.name}</DialogTitle>
          <DialogDescription>Opens their portal in a new tab, read-only, exactly as they see it. You cannot change data there, and every page you open is logged.</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border bg-slate-50 p-3 text-sm">
          <p><span className="text-muted-foreground">Signed in as</span> <span className="font-medium">{user?.email}</span></p>
          <p className="mt-0.5"><span className="text-muted-foreground">Dashboard</span> <span className="font-medium">{user?.dashboards[0]?.name || 'Not assigned'}</span></p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            disabled={opening}
            onClick={() => {
              setOpening(true);
              setTimeout(() => {
                if (user) window.open(P(previewRoleFor(user)), '_blank', 'noopener');
                toast.success('Live preview opened in a new tab');
                onClose();
              }, 500);
            }}
          >
            {opening ? <><Loader className="h-4 w-4" /> Opening…</> : <><ExternalLink className="h-4 w-4" /> Open live preview</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- User detail drawer ---------------- */

function UserDrawer({ user, scope, isLive, onClose, onLive, onSettings }: { user: DirUser | null; scope: Scope; isLive?: boolean; onClose: () => void; onLive: (u: DirUser) => void; onSettings: (u: DirUser) => void }) {
  const u = user;
  const mockActivity = React.useMemo(() => (u && !isLive ? LOGS.filter((_, i) => (i + u.name.length) % 23 === 0).slice(0, 6) : []), [u, isLive]);
  const [liveActivity, setLiveActivity] = React.useState<{ id: string; action: string; at: string }[] | null>(null);
  React.useEffect(() => {
    if (!isLive || !u) return;
    let cancelled = false;
    setLiveActivity(null);
    liveFetch<{ activity: { id: string; action: string; at: string }[] }>(`/users/${encodeURIComponent(u.id)}?type=${u.kind}`)
      .then(r => { if (!cancelled) setLiveActivity(r.activity); })
      .catch(() => { if (!cancelled) setLiveActivity([]); });
    return () => { cancelled = true; };
  }, [isLive, u]);
  const activity = isLive ? liveActivity ?? [] : mockActivity;
  return (
    <Sheet open={!!u} onOpenChange={o => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {u && (
          <>
            <SheetHeader className="text-left">
              <div className="flex items-center gap-3">
                <UserAvatar name={u.name} size="lg" tone={u.kind === 'internal' ? 'emerald' : u.kind === 'attorney' ? 'amber' : 'blue'} />
                <div className="min-w-0">
                  <SheetTitle className="truncate">{u.name}</SheetTitle>
                  <SheetDescription className="truncate">{u.email}</SheetDescription>
                  <div className="mt-1 flex flex-wrap gap-1.5"><StatusBadge status={u.status} />{lockOf(u).locked && <StatusBadge status="Locked" />}<Badge variant="neutral">{u.role}</Badge><MfaBadge on={u.mfa} /></div>
                </div>
              </div>
            </SheetHeader>
            <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              {[
                ['Type', kindLabel(u)],
                ['Phone', u.phone || '—'],
                ['Practices', u.practices.join(', ')],
                [u.kind === 'attorney' ? 'Law firm' : 'Company', (u.kind === 'attorney' ? u.lawFirm : u.company) || '—'],
                ['Dashboard', u.dashboards[0]?.name || 'Not assigned'],
                ['Created', fmtDate(u.created)],
                ['Last portal access', u.lastPortal ? fmtDateTime(u.lastPortal) : 'Never'],
                ...(scope === 'admin' && u.kind === 'internal' ? [['Last extension access', u.lastExtension ? fmtDateTime(u.lastExtension) : 'Never']] : []),
                ['Sign-ins (30 days)', String(u.logins30d)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="font-medium tabular">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6">
              <p className="mb-2 text-sm font-semibold">Recent activity</p>
              {isLive && liveActivity === null && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader className="h-4 w-4" /> Loading…</p>}
              {isLive && liveActivity?.length === 0 && <p className="text-sm text-muted-foreground">No activity recorded yet.</p>}
              <ul className="space-y-2">
                {activity.map(l => (
                  <li key={l.id} className="flex items-center gap-2 text-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-secondary-500" />
                    <span className="flex-1">{l.action}</span>
                    <span className="text-xs tabular text-muted-foreground">{fmtDateTime(l.at)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex gap-2">
              <Button className="flex-1" onClick={() => onSettings(u)}><Settings2 className="h-4 w-4" /> User settings</Button>
              {scope === 'admin' && (isLive ? u.status === 'Active' && !lockOf(u).locked : u.status !== 'Revoked') && <Button variant="outline" onClick={() => onLive(u)}><Eye className="h-4 w-4" /> Live preview</Button>}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
