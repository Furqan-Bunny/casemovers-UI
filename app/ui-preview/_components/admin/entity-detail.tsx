'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  Building2, User as UserIcon, Users, Activity, Crown, UserPlus, MoreHorizontal, Shield, ShieldOff, KeyRound, Lock, Unlock, Send, Trash2, Undo2,
  MonitorPlay, Clock, Plus, LayoutDashboard, Ban, RotateCcw, Pencil, Mail, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/data-table/data-table';
import { EmptyState, StatCard } from '@/components/layout/page-kit';
import { CLIENTS, EXT_COMPANIES, companyMembers, type CompanyMember, type PreviewCompany } from '../../_mock/admin';
import { DASHBOARDS, LOGS, USERS, fmtDate, fmtDateTime, initials } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { BackLink, CredentialsDialog, Field, InfoRow, StatusBadge, tempPassword, useConfirm, type ConfirmSpec } from './shared';
import { useRouter } from 'next/navigation';
import { useLiveAction } from '../live-api';
import { openLivePreview } from '../users/live-preview';
import type { CompanyDetailData, UserDetailData } from '@/lib/v2/repo/clients-types';

const NOT_LIVE = 'This action is not connected to the database yet.';

type EntityType = 'company' | 'external' | 'internal' | 'attorney';

const DASH_OPTIONS = ['Not assigned', ...DASHBOARDS.filter(d => d.active).map(d => d.name)];

/** Lock details the live user detail carries (lib/v2/repo/entity-detail.ts). */
type LockedUser = { lockedAt?: string | null; lockedBy?: string | null; lockReason?: string | null };
const lockPath = (id: string) => `/users/${encodeURIComponent(id)}/lock`;

function timeAgo(iso: string, live?: boolean) {
  const diff = (live ? Date.now() : new Date('2026-12-02T10:00:00Z').getTime()) - new Date(iso).getTime();
  const h = Math.floor(diff / 3600000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : fmtDate(iso);
}

export function EntityDetail({ type, id, live }: { type: EntityType; id: string; live?: CompanyDetailData | UserDetailData }) {
  if (live) {
    if (type === 'company' && 'company' in live) return <CompanyDetail company={live.company} live={live} />;
    if (type !== 'company' && 'user' in live) return <UserDetail userId={live.user.id} type={type} live={live} />;
    return <NotFound />;
  }
  if (type === 'company') {
    const co = EXT_COMPANIES.find(c => c.id === id);
    if (!co) return <NotFound />;
    return <CompanyDetail company={co} />;
  }
  const u = USERS.find(x => x.id === id);
  if (!u) return <NotFound />;
  return <UserDetail userId={id} type={type} />;
}

function NotFound() {
  return (
    <div>
      <BackLink href={P('admin', '/users')}>Back to users</BackLink>
      <EmptyState icon={Ban} title="This record could not be found" description="It may have been removed, or the link is no longer valid." action={<Button asChild variant="outline"><Link href={P('admin', '/users')}>Go to all users</Link></Button>} />
    </div>
  );
}

/* ================= Company ================= */

function CompanyDetail({ company, live }: { company: PreviewCompany; live?: CompanyDetailData }) {
  const [co, setCo] = React.useState(company);
  const [members, setMembers] = React.useState<CompanyMember[]>(() => live?.members ?? companyMembers(company.id));
  React.useEffect(() => { if (live) { setCo(live.company); setMembers(live.members); } }, [live]);
  const run = useLiveAction();
  const coPath = `/entity/company/${encodeURIComponent(company.id)}`;
  const memberPath = (m: CompanyMember) => `/entity/${m.memberType}/${encodeURIComponent(m.id)}`;
  const memberRun = async (m: CompanyMember, action: string, ok: string, extra: Record<string, unknown> = {}) => {
    const r = await run<{ email?: string; password?: string }>(memberPath(m), 'POST', { action, ...extra }, ok);
    if (r?.password && r.email) setCreds({ email: r.email, password: r.password });
    return r;
  };
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [adminOpen, setAdminOpen] = React.useState(false);
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);
  const [mfaUser, setMfaUser] = React.useState<CompanyMember | null>(null);
  const [tab, setTab] = React.useState('users');
  const [confirm, confirmNode] = useConfirm();
  const admin = members.find(m => m.isAdmin);
  const allPractices: { id: string; name: string; status: string }[] = live?.practices ?? CLIENTS;
  const practices = allPractices.filter(c => co.practices.includes(c.id));
  const [addPractice, setAddPractice] = React.useState('');

  const patchMembers = (ids: string[], p: Partial<CompanyMember>) => setMembers(ms => ms.map(m => (ids.includes(m.id) ? { ...m, ...p } : m)));

  // Each bulk action: who it applies to, what it does, and why others are skipped.
  const runBulk = (rows: CompanyMember[], clear: () => void, spec: { title: string; label: string; lines: string[]; destructive?: boolean; eligible: (m: CompanyMember) => string | null; apply: (ids: string[]) => void; done: string; liveAction?: string; liveLock?: boolean }) => {
    if (live && !spec.liveAction && spec.liveLock === undefined) return void toast.info(`${spec.done}: ${NOT_LIVE}`);
    const ok = rows.filter(m => !spec.eligible(m));
    const skipped = rows.filter(m => spec.eligible(m));
    confirm({
      title: spec.title.replace('{n}', `${ok.length} user${ok.length === 1 ? '' : 's'}`),
      confirmLabel: spec.label,
      destructive: spec.destructive,
      confirmDisabled: ok.length === 0,
      description: (
        <>
          {spec.lines.map(l => <p key={l}>{l}</p>)}
          {skipped.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              <p className="mb-1 font-medium">{skipped.length} will be skipped</p>
              {skipped.slice(0, 4).map(m => <p key={m.id}>{m.name}: {spec.eligible(m)}</p>)}
            </div>
          )}
        </>
      ),
      onConfirm: async () => {
        if (live && (spec.liveAction || spec.liveLock !== undefined)) {
          let done = 0;
          for (const m of ok) {
            const r = spec.liveLock !== undefined
              ? await run(lockPath(m.id), 'POST', { type: m.memberType, lock: spec.liveLock })
              : await run(memberPath(m), 'POST', { action: spec.liveAction });
            if (r) done++;
          }
          clear();
          if (done) toast.success(`${spec.done}: done for ${done} user${done === 1 ? '' : 's'}${skipped.length ? `, ${skipped.length} skipped` : ''}`);
          return;
        }
        spec.apply(ok.map(m => m.id));
        clear();
        toast.success(`${spec.done}: done for ${ok.length} user${ok.length === 1 ? '' : 's'}${skipped.length ? `, ${skipped.length} skipped` : ''}`);
      },
    });
  };

  const notAdmin = (m: CompanyMember) => (m.isAdmin ? 'Company admin' : null);
  const columns = React.useMemo<ColumnDef<CompanyMember, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'User',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">{initials(row.original.name)}</span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate font-medium">{row.original.name}{row.original.isAdmin && <Crown className="h-3.5 w-3.5 text-amber-500" />}</p>
              <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      { accessorKey: 'email', header: 'Email', meta: { title: 'Email' } },
      { accessorKey: 'role', header: 'Role', cell: ({ getValue }) => <Badge variant="neutral">{getValue()}</Badge> },
      { accessorKey: 'status', header: 'Status', cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      {
        accessorKey: 'dashboard',
        header: 'Dashboard',
        cell: ({ row }) => <DashboardCell m={row.original} live={!!live} onAssign={d => { if (live) return void toast.info(`Assigning dashboards: ${NOT_LIVE}`); patchMembers([row.original.id], { dashboard: d }); toast.success(`${row.original.name} now uses ${d === 'Not assigned' ? 'no dashboard' : d}`); }} />,
      },
      { id: 'mfa', accessorFn: r => (r.mfa ? 'On' : 'Off'), header: '2FA', cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      { accessorKey: 'lastLogin', header: 'Last sign-in', cell: ({ getValue }) => <span className="tabular text-muted-foreground">{getValue() ? timeAgo(getValue(), !!live) : 'Never'}</span> },
      { accessorKey: 'logins', header: 'Sign-ins', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => <MemberMenu m={row.original} onAction={(a, m) => memberAction(a, m)} />,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  function memberAction(a: string, m: CompanyMember) {
    const one = (spec: ConfirmSpec) => confirm(spec);
    if (live) return liveMemberAction(a, m, one);
    switch (a) {
      case 'preview':
        toast.success(`Opening the portal as ${m.name} (read-only preview)`);
        break;
      case '2fa':
        setMfaUser(m);
        break;
      case 'reset':
        if (m.mfa) return toast.warning('2FA is on for this user. Password reset is blocked until temporary-password sign-in also asks for the 2FA code.');
        one({ title: `Reset password for ${m.name}?`, confirmLabel: 'Reset password', description: <><p>Their current password stops working and they are signed out of the portal.</p><p>They are signed out of the Chrome extension too, within a minute.</p></>, onConfirm: () => toast.success(`Temporary password emailed to ${m.email}`) });
        break;
      case 'resend':
        patchMembers([m.id], { status: 'Pending' });
        toast.success('Invitation resent');
        break;
      case 'lock':
        one({ title: `Lock ${m.name}?`, confirmLabel: 'Lock', destructive: true, description: <><p>Their current password stops working and they are signed out of the portal.</p><p>They are signed out of the Chrome extension too, within a minute.</p></>, onConfirm: () => { patchMembers([m.id], { status: 'Locked' }); toast.success('Account locked'); } });
        break;
      case 'unlock':
        patchMembers([m.id], { status: 'Active' });
        toast.success('Account unlocked. They can sign in with their existing password.');
        break;
      case 'revoke':
        one({ title: `Revoke access for ${m.name}?`, confirmLabel: 'Revoke access', destructive: true, description: <p>They can no longer sign in. You can restore access later.</p>, onConfirm: () => { patchMembers([m.id], { status: 'Revoked' }); toast.success('Access revoked'); } });
        break;
      case 'restore':
        one({ title: `Restore access for ${m.name}?`, confirmLabel: 'Restore access', description: <p>They can sign in again with their existing password.</p>, onConfirm: () => { patchMembers([m.id], { status: 'Active' }); toast.success('Access restored'); } });
        break;
      case 'delete':
        one({ title: `Permanently delete ${m.name}?`, confirmLabel: 'Delete permanently', destructive: true, description: <><p>This cannot be undone. Their account and dashboard assignment are removed.</p><p>To stop access but keep the account, lock it instead.</p></>, onConfirm: () => { setMembers(ms => ms.filter(x => x.id !== m.id)); toast.success('User deleted'); } });
        break;
      case 'activity':
        setTab('activity');
        break;
    }
  }

  function liveMemberAction(a: string, m: CompanyMember, one: (spec: ConfirmSpec) => void) {
    const signedOut = <><p>Their current password stops working and they are signed out of the portal.</p><p>They are signed out of the Chrome extension too, within a minute.</p></>;
    switch (a) {
      case '2fa': setMfaUser(m); break;
      case 'activity': setTab('activity'); break;
      case 'reset':
        if (m.mfa) return void toast.warning('2FA is on for this user. Password reset is blocked until temporary-password sign-in also asks for the 2FA code.');
        one({ title: `Reset password for ${m.name}?`, confirmLabel: 'Reset password', description: signedOut, onConfirm: () => void memberRun(m, 'reset', 'Password reset. Share the temporary password below.') });
        break;
      case 'resend': void memberRun(m, 'resend', 'Invitation renewed. Share the temporary password below.'); break;
      case 'revoke': one({ title: `Revoke access for ${m.name}?`, confirmLabel: 'Revoke access', destructive: true, description: <p>They can no longer sign in and are signed out now. You can restore access later.</p>, onConfirm: () => void memberRun(m, 'revoke', 'Access revoked') }); break;
      case 'restore': one({ title: `Restore access for ${m.name}?`, confirmLabel: 'Restore access', description: <p>They can sign in again with their existing password.</p>, onConfirm: () => void memberRun(m, 'restore', 'Access restored') }); break;
      case 'delete': one({ title: `Permanently delete ${m.name}?`, confirmLabel: 'Delete permanently', destructive: true, description: <><p>This cannot be undone. Their account and dashboard assignment are removed.</p><p>To stop access but keep the account, revoke access instead.</p></>, onConfirm: () => void memberRun(m, 'delete', 'User deleted') }); break;
      case 'preview': void openLivePreview(m.memberType, m.id, m.name); break;
      case 'lock': one({ title: `Lock ${m.name}?`, confirmLabel: 'Lock', destructive: true, description: <><p>They are signed out of the portal and the extension now and cannot sign in until unlocked.</p><p>Their account, settings and history are kept.</p></>, onConfirm: () => void run(lockPath(m.id), 'POST', { type: m.memberType, lock: true }, 'Account locked') }); break;
      case 'unlock': void run(lockPath(m.id), 'POST', { type: m.memberType, lock: false }, 'Account unlocked. They can sign in with their existing password.'); break;
      default: toast.info(NOT_LIVE);
    }
  }

  const logs = React.useMemo(() => {
    if (live) return live.logs;
    const names = new Set(members.map(m => m.name));
    const own = LOGS.filter(l => names.has(l.user));
    return own.length ? own : LOGS.filter((_, i) => i % 7 === Number(co.id.replace('co', '')) % 7).slice(0, 30);
  }, [members, co.id, live]);

  return (
    <div>
      <BackLink href={P('admin', '/users')}>Back to users</BackLink>

      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-secondary-700"><Building2 className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-[-0.02em]">{co.name} <StatusBadge value={co.status} /></h2>
          <p className="mt-1 text-sm text-muted-foreground">{co.type} · {co.domain} · company members with their dashboards and recent activity</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><a href={`mailto:${co.adminEmail}`}><Mail className="h-4 w-4" /> Email admin</a></Button>
          <Button onClick={() => (live ? toast.info(`Inviting from this page: ${NOT_LIVE} Use All users to invite.`) : setInviteOpen(true))}><UserPlus className="h-4 w-4" /> Invite user</Button>
        </div>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        {/* Company admin panel */}
        <div className="rounded-xl border bg-card p-4 shadow-surface">
          <div className="mb-3 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><Crown className="h-4 w-4 text-amber-500" /> Company admin</p>
            <Button size="sm" variant="outline" onClick={() => (live ? toast.info(`Changing the company admin: ${NOT_LIVE}`) : setAdminOpen(true))}>{admin ? 'Change' : 'Add admin'}</Button>
          </div>
          {admin ? (
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-sm font-semibold text-amber-800">{initials(admin.name)}</span>
              <div className="min-w-0">
                <p className="truncate font-medium">{admin.name}</p>
                <p className="truncate text-xs text-muted-foreground">{admin.email}</p>
              </div>
              <StatusBadge value={admin.status} className="ml-auto" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No company admin yet. Add one so the company can manage its own users.</p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <StatCard label="Members" value={members.length} icon={Users} tone="slate" />
          <StatCard label="Active" value={members.filter(m => m.status === 'Active').length} tone="teal" hint={`${members.filter(m => m.status === 'Pending').length} pending`} />
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-surface">
          <p className="mb-3 text-sm font-semibold">Linked practices</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {practices.map(p => (
              <Badge key={p.id} variant="brand" className="gap-1">
                {p.name}
                <button aria-label={`Unlink ${p.name}`} onClick={() => confirm({ title: `Unlink ${p.name}?`, destructive: true, confirmLabel: 'Unlink', description: <p>Members of {co.name} lose access to this practice's boards.</p>, onConfirm: () => { if (live) return void run(coPath, 'POST', { action: 'unlink', clientId: p.id }, 'Practice unlinked'); setCo(c => ({ ...c, practices: c.practices.filter(x => x !== p.id) })); toast.success('Practice unlinked'); } })}><X className="h-3 w-3" /></button>
              </Badge>
            ))}
            {!practices.length && <span className="text-sm text-muted-foreground">None</span>}
          </div>
          <div className="flex gap-2">
            <Select value={addPractice} onValueChange={setAddPractice}>
              <SelectTrigger className="h-8"><SelectValue placeholder="Link a practice" /></SelectTrigger>
              <SelectContent>{allPractices.filter(c => c.status === 'Active' && !co.practices.includes(c.id)).map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={!addPractice} onClick={async () => { if (live) { if (await run(coPath, 'POST', { action: 'link', clientId: addPractice }, 'Practice linked')) setAddPractice(''); return; } setCo(c => ({ ...c, practices: [...c.practices, addPractice] })); setAddPractice(''); toast.success('Practice linked'); }}><Plus className="h-3.5 w-3.5" /> Link</Button>
          </div>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="users" className="gap-1.5"><Users className="h-4 w-4" /> Users and dashboards</TabsTrigger>
          <TabsTrigger value="activity" className="gap-1.5"><Activity className="h-4 w-4" /> Company activity</TabsTrigger>
        </TabsList>
        <TabsContent value="users" className="mt-4">
          <DataTable
            data={members}
            columns={columns}
            getRowId={r => r.id}
            storageKey="preview-entity-members"
            searchPlaceholder="Search members…"
            searchColumns={['name', 'email', 'role']}
            facets={[{ columnId: 'status', title: 'Status' }, { columnId: 'role', title: 'Role' }, { columnId: 'dashboard', title: 'Dashboard' }]}
            columnKinds={{ logins: 'number', lastLogin: 'date' }}
            enableRowSelection
            initialPageSize={10}
            bulkActions={(rows, clear) => (
              <>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Remove custom dashboard for {n}?', label: 'Remove dashboard', lines: ['They go back to the dashboard set for their role.', 'The removed dashboard is saved in the audit log, so it can be recovered.'], eligible: m => (m.dashboard === 'Custom' ? null : 'No custom dashboard'), apply: ids => patchMembers(ids, { dashboard: 'External – provider' }), done: 'Remove dashboard' })}><Undo2 className="h-3.5 w-3.5" /> Remove dashboard</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Reset password for {n}?', label: 'Reset password', lines: ['Their current password stops working and they are signed out of the portal.', 'Each user gets an email with a new temporary password.'], eligible: m => notAdmin(m) || (m.mfa ? '2FA is on' : null), apply: () => {}, done: 'Reset password' })}><KeyRound className="h-3.5 w-3.5" /> Reset password</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Lock {n}?', label: 'Lock', destructive: true, lines: ['Their current password stops working and they are signed out of the portal.', 'They are signed out of the Chrome extension too, within a minute.'], eligible: m => notAdmin(m) || (m.status === 'Locked' ? 'Already locked' : null), apply: ids => patchMembers(ids, { status: 'Locked' }), done: 'Locked', liveLock: true })}><Lock className="h-3.5 w-3.5" /> Lock</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Unlock {n}?', label: 'Unlock', lines: ['They can sign in again with their existing password.'], eligible: m => (m.status === 'Locked' ? null : 'Not locked'), apply: ids => patchMembers(ids, { status: 'Active' }), done: 'Unlocked', liveLock: false })}><Unlock className="h-3.5 w-3.5" /> Unlock</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Turn on 2FA for {n}?', label: 'Enable 2FA', lines: ['They will be asked for an SMS code at their next sign-in.'], eligible: m => (m.mfa ? 'Already on' : null), apply: ids => patchMembers(ids, { mfa: true }), done: 'Enable 2FA' })}><Shield className="h-3.5 w-3.5" /> Enable 2FA</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Turn off 2FA for {n}?', label: 'Disable 2FA', destructive: true, lines: ['They will sign in with their password only.'], eligible: m => (m.mfa ? null : 'Already off'), apply: ids => patchMembers(ids, { mfa: false }), done: 'Disable 2FA', liveAction: 'mfa-off' })}><ShieldOff className="h-3.5 w-3.5" /> Disable 2FA</Button>
                <Button size="sm" variant="outline" onClick={() => runBulk(rows, clear, { title: 'Resend invitation to {n}?', label: 'Resend', lines: ['Each user gets a new invitation email with a new temporary password.'], eligible: m => (m.status === 'Pending' || m.status === 'Expired' ? null : 'Invite is not pending'), apply: ids => patchMembers(ids, { status: 'Pending' }), done: 'Resend invite' })}><Send className="h-3.5 w-3.5" /> Resend invite</Button>
                <Button size="sm" variant="outline" className="text-rose-700" onClick={() => runBulk(rows, clear, { title: 'Permanently delete {n}?', label: 'Delete permanently', destructive: true, lines: ['This cannot be undone.', 'To stop access but keep the account, lock it instead.'], eligible: notAdmin, apply: ids => setMembers(ms => ms.filter(m => !ids.includes(m.id))), done: 'Deleted', liveAction: 'delete' })}><Trash2 className="h-3.5 w-3.5" /> Delete</Button>
              </>
            )}
            emptyTitle="No users yet"
            emptyDescription="Invite the first person from this company."
            emptyAction={<Button size="sm" onClick={() => setInviteOpen(true)}><UserPlus className="h-4 w-4" /> Invite user</Button>}
          />
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          <ActivityList logs={logs} />
        </TabsContent>
      </Tabs>

      <InviteUserDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        company={co}
        onInvited={m => {
          setMembers(ms => [...ms, m]);
          setCreds({ email: m.email, password: tempPassword(m.email) });
        }}
      />
      <CompanyAdminDialog
        open={adminOpen}
        onOpenChange={setAdminOpen}
        company={co}
        members={members}
        onDone={(m, invited) => {
          setMembers(ms => [...ms.map(x => ({ ...x, isAdmin: false, role: x.isAdmin ? 'Paralegal' : x.role })).filter(x => x.id !== m.id), { ...m, isAdmin: true, role: 'Company admin' }]);
          setCo(c => ({ ...c, adminName: m.name, adminEmail: m.email }));
          if (invited) setCreds({ email: m.email, password: tempPassword(m.email) });
          toast.success(invited ? 'Company admin invited' : `${m.name} is now the company admin`);
        }}
      />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="Invitation created" />
      <MemberMfaDialog member={mfaUser} onClose={() => setMfaUser(null)} onSave={(m, on, phone) => { if (live) return void memberRun(m, on ? 'mfa-on' : 'mfa-off', `2FA has been ${on ? 'enabled' : 'disabled'} for ${m.name}`, { phone }); patchMembers([m.id], { mfa: on }); toast.success(`2FA has been ${on ? 'enabled' : 'disabled'} for ${m.name}`); }} />
      {confirmNode}
    </div>
  );
}

function DashboardCell({ m, onAssign, live, settingsType }: { m: CompanyMember; onAssign: (d: string) => void; live?: boolean; settingsType?: string }) {
  const [open, setOpen] = React.useState(false);
  const variant = m.dashboard === 'Not assigned' ? 'neutral' : m.dashboard === 'Custom' ? 'brand' : 'info';
  // Live mode: dashboards are assigned on the user's settings page (real dashboards, not the sample list).
  if (live) {
    return (
      <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
        <Badge variant={variant as any} className="gap-1"><LayoutDashboard className="h-3 w-3" /> {m.dashboard}</Badge>
        <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
          <Link href={P('admin', `/users/${encodeURIComponent(m.id)}/settings?type=${settingsType ?? m.memberType}`)} aria-label="Edit dashboard"><Pencil className="h-3.5 w-3.5" /></Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Change dashboard for ${m.name}`}>
            <Badge variant={variant as any} className="cursor-pointer gap-1"><LayoutDashboard className="h-3 w-3" /> {m.dashboard}</Badge>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-1" align="start">
          <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Assign dashboard</p>
          {[...DASH_OPTIONS, 'Custom'].map(d => (
            <button key={d} onClick={() => { onAssign(d); setOpen(false); }} className={cn('flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted', d === m.dashboard && 'font-medium')}>
              {d} {d === m.dashboard && <span className="text-xs text-secondary-700">Current</span>}
            </button>
          ))}
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
        <Link href={P('admin', `/users/${m.id.startsWith('u') ? m.id : 'u104'}/settings`)} aria-label="Edit dashboard"><Pencil className="h-3.5 w-3.5" /></Link>
      </Button>
    </div>
  );
}

function MemberMenu({ m, onAction }: { m: CompanyMember; onAction: (a: string, m: CompanyMember) => void }) {
  return (
    <div className="flex justify-end" onClick={e => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${m.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel className="text-xs text-muted-foreground">{m.name}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => onAction('preview', m)} disabled={m.status !== 'Active'}><MonitorPlay className="h-4 w-4" /> Live preview</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction('activity', m)}><Activity className="h-4 w-4" /> View activity</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction('2fa', m)}><Shield className="h-4 w-4" /> {m.mfa ? 'Manage 2FA' : 'Enable 2FA'}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction('reset', m)}><KeyRound className="h-4 w-4" /> Reset password</DropdownMenuItem>
          {(m.status === 'Pending' || m.status === 'Expired') && <DropdownMenuItem onClick={() => onAction('resend', m)}><Send className="h-4 w-4" /> Resend invitation</DropdownMenuItem>}
          <DropdownMenuSeparator />
          {m.status === 'Locked' ? (
            <DropdownMenuItem onClick={() => onAction('unlock', m)}><Unlock className="h-4 w-4" /> Unlock</DropdownMenuItem>
          ) : (
            !m.isAdmin && <DropdownMenuItem onClick={() => onAction('lock', m)}><Lock className="h-4 w-4" /> Lock</DropdownMenuItem>
          )}
          {m.status === 'Revoked' ? (
            <DropdownMenuItem onClick={() => onAction('restore', m)}><RotateCcw className="h-4 w-4" /> Restore access</DropdownMenuItem>
          ) : (
            !m.isAdmin && m.status === 'Active' && <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => onAction('revoke', m)}><Ban className="h-4 w-4" /> Revoke access</DropdownMenuItem>
          )}
          {!m.isAdmin && <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => onAction('delete', m)}><Trash2 className="h-4 w-4" /> Delete permanently</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ActivityList({ logs }: { logs: { id: string; at: string; user: string; action: string; category: string; ip: string; result: string }[] }) {
  const [q, setQ] = React.useState('');
  const [n, setN] = React.useState(15);
  const shown = logs.filter(l => `${l.user} ${l.action} ${l.ip}`.toLowerCase().includes(q.toLowerCase()));
  if (!logs.length) return <EmptyState icon={Activity} title="No recent activity" />;
  return (
    <div className="rounded-xl border bg-card shadow-surface">
      <div className="border-b p-3"><Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search activity" className="max-w-xs" /></div>
      <ul className="divide-y">
        {shown.slice(0, n).map(l => (
          <li key={l.id} className="flex items-start gap-3 px-4 py-2.5">
            <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', l.result === 'Denied' ? 'bg-rose-50 text-rose-700' : 'bg-blue-50 text-blue-700')}><Activity className="h-3.5 w-3.5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm"><span className="font-medium">{l.user}</span> <span className="text-muted-foreground">{l.action.toLowerCase()}</span> {l.result === 'Denied' && <StatusBadge value="Denied" />}</p>
              <p className="text-xs text-muted-foreground">{l.category} · {l.ip}</p>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-xs tabular text-muted-foreground"><Clock className="h-3 w-3" /> {fmtDateTime(l.at)}</span>
          </li>
        ))}
        {!shown.length && <li className="px-4 py-8 text-center text-sm text-muted-foreground">No activity matches.</li>}
      </ul>
      {shown.length > n && <div className="border-t p-2 text-center"><Button variant="ghost" size="sm" onClick={() => setN(x => x + 15)}>Show more ({shown.length - n} left)</Button></div>}
    </div>
  );
}

/* ---------------- Invite user to company ---------------- */

const CONTACTS = [
  { id: 'm1', name: 'Alana Stone', email: 'alana.stone@{d}', invited: false },
  { id: 'm2', name: 'Victor Cole', email: 'victor@{d}', invited: true },
  { id: 'm3', name: 'Imani Vance', email: 'imani.v@{d}', invited: false },
  { id: 'm4', name: 'Hugo Grant', email: 'hugo@gmail.example', invited: false },
];

function InviteUserDialog({ open, onOpenChange, company, onInvited }: { open: boolean; onOpenChange: (o: boolean) => void; company: PreviewCompany; onInvited: (m: CompanyMember) => void }) {
  const blank = { contact: 'manual', name: '', email: '', role: '', custom: '', practice: company.practices[0] || '', createContact: true };
  const [f, setF] = React.useState(blank);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [domainWarn, setDomainWarn] = React.useState(false);
  React.useEffect(() => { if (open) { setF({ ...blank, practice: company.practices[0] || '' }); setErr({}); setDomainWarn(false); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const set = (k: keyof typeof blank, v: any) => setF(x => ({ ...x, [k]: v }));

  const submit = (force = false) => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter their full name';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Enter a valid email address';
    if (!f.role) e.role = 'Choose a role';
    if (f.role === 'Other' && !f.custom.trim()) e.custom = 'Enter a custom role';
    if (!company.practices.length) e.practice = 'This company has no linked practice to assign the user to';
    setErr(e);
    if (Object.keys(e).length) return;
    if (!force && !f.email.toLowerCase().endsWith('@' + company.domain)) return setDomainWarn(true);
    onOpenChange(false);
    onInvited({ id: `new${Date.now() % 100000}`, name: f.name.trim(), email: f.email.trim().toLowerCase(), role: f.role === 'Other' ? f.custom : f.role, status: 'Pending', dashboard: f.role === 'Attorney' ? 'Law Firm Template' : 'Not assigned', lastLogin: null, logins: 0, docs: 0, mfa: false, isAdmin: false, memberType: f.role === 'Attorney' ? 'attorney' : 'external' });
  };

  return (
    <>
      <Dialog open={open && !domainWarn} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Invite user to {company.name}</DialogTitle>
            <DialogDescription>They get an email with a temporary password. You also see it once.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field label="Monday.com contact directory" hint="Select a contact to fill in name and email, or enter them by hand.">
              <Select value={f.contact} onValueChange={v => {
                set('contact', v);
                const c = CONTACTS.find(x => x.id === v);
                if (c) setF(x => ({ ...x, contact: v, name: c.name, email: c.email.replace('{d}', company.domain) }));
              }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Enter manually</SelectItem>
                  {CONTACTS.map(c => <SelectItem key={c.id} value={c.id} disabled={c.invited}>{c.name} ({c.email.replace('{d}', company.domain)}){c.invited ? ' · already invited' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" required error={err.name}><Input value={f.name} onChange={e => set('name', e.target.value)} placeholder="John Doe" /></Field>
              <Field label="Email address" required error={err.email}><Input type="email" value={f.email} onChange={e => set('email', e.target.value.toLowerCase())} placeholder={`user@${company.domain}`} /></Field>
              <Field label="Role" required error={err.role}>
                <Select value={f.role} onValueChange={v => set('role', v)}>
                  <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                  <SelectContent>{['Attorney', 'Provider', 'Non-provider', 'Other'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              {f.role === 'Other' && <Field label="Custom role" required error={err.custom} hint="Shown in the invitation email."><Input value={f.custom} onChange={e => set('custom', e.target.value)} placeholder="e.g. Paralegal, Case manager" /></Field>}
              <Field label="Practice" error={err.practice}>
                <Select value={f.practice} onValueChange={v => set('practice', v)} disabled={!company.practices.length}>
                  <SelectTrigger><SelectValue placeholder="No linked practice" /></SelectTrigger>
                  <SelectContent>{CLIENTS.filter(c => company.practices.includes(c.id)).map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            </div>
            {f.contact === 'manual' && (
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" checked={f.createContact} onChange={e => set('createContact', e.target.checked)} /> Create a contact directory entry in Monday.com</label>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={() => submit()}>Send invitation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={domainWarn} onOpenChange={o => !o && setDomainWarn(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Different email domain</DialogTitle>
            <DialogDescription><span className="font-medium text-foreground">{f.email}</span> is not on {company.domain}. Company users usually share the company domain.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setDomainWarn(false)}>Go back</Button>
            <Button onClick={() => { setDomainWarn(false); submit(true); }}>Invite anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------------- Company admin (invite new / promote existing) ---------------- */

function CompanyAdminDialog({ open, onOpenChange, company, members, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; company: PreviewCompany; members: CompanyMember[]; onDone: (m: CompanyMember, invited: boolean) => void }) {
  const [mode, setMode] = React.useState<'invite' | 'promote'>('invite');
  const [f, setF] = React.useState({ name: '', email: '', phone: '' });
  const [pick, setPick] = React.useState('');
  const [err, setErr] = React.useState('');
  React.useEffect(() => { if (open) { setMode('invite'); setF({ name: '', email: '', phone: '' }); setPick(''); setErr(''); } }, [open]);
  const candidates = members.filter(m => !m.isAdmin && m.status === 'Active');

  const submit = () => {
    if (mode === 'invite') {
      if (!f.name.trim() || !f.email.trim()) return setErr('Name and email are required');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return setErr('Enter a valid email address');
      onDone({ id: `adm${Date.now() % 100000}`, name: f.name.trim(), email: f.email.trim().toLowerCase(), role: 'Company admin', status: 'Pending', dashboard: 'Company overview', lastLogin: null, logins: 0, docs: 0, mfa: !!f.phone, isAdmin: true, memberType: 'external' }, true);
    } else {
      const m = members.find(x => x.id === pick);
      if (!m) return setErr('Select a user');
      onDone({ ...m, dashboard: 'Company overview' }, false);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Company admin for {company.name}</DialogTitle>
          <DialogDescription>Invite a new person as the company admin, or choose an existing user of this company.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(['invite', 'promote'] as const).map(m => (
            <button key={m} onClick={() => { setMode(m); setErr(''); }} className={cn('rounded-md px-3 py-1.5 text-sm font-medium transition-colors', mode === m ? 'bg-card shadow-xs' : 'text-muted-foreground hover:text-foreground')}>
              {m === 'invite' ? 'Invite new person' : 'Choose existing user'}
            </button>
          ))}
        </div>
        {mode === 'invite' ? (
          <div className="space-y-3">
            <Field label="Full name" required><Input value={f.name} onChange={e => setF(x => ({ ...x, name: e.target.value }))} placeholder="Andy B" /></Field>
            <Field label="Email address" required><Input type="email" value={f.email} onChange={e => setF(x => ({ ...x, email: e.target.value }))} placeholder={`andy@${company.domain}`} /></Field>
            <Field label="Phone number (optional)" hint="For 2FA SMS codes. Include the country code."><Input type="tel" value={f.phone} onChange={e => setF(x => ({ ...x, phone: e.target.value }))} placeholder="+1234567890" /></Field>
            <p className="text-xs text-muted-foreground">They will receive an email with their sign-in details.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <Field label="User" required>
              <Select value={pick} onValueChange={setPick}>
                <SelectTrigger><SelectValue placeholder={candidates.length ? 'Select a user' : 'No active users to choose from'} /></SelectTrigger>
                <SelectContent>{candidates.map(m => <SelectItem key={m.id} value={m.id}>{m.name} · {m.email}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <p className="text-xs text-muted-foreground">They keep their sign-in and will be signed out once so the new role applies.</p>
          </div>
        )}
        {err && <p className="text-sm text-rose-700">{err}</p>}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={mode === 'promote' && !pick}>{mode === 'invite' ? 'Send invitation' : 'Make company admin'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MemberMfaDialog({ member, onClose, onSave }: { member: CompanyMember | null; onClose: () => void; onSave: (m: CompanyMember, on: boolean, phone?: string) => void }) {
  const [phone, setPhone] = React.useState('');
  const [err, setErr] = React.useState('');
  React.useEffect(() => { setPhone(''); setErr(''); }, [member]);
  if (!member) return null;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{member.mfa ? 'Manage 2FA' : 'Turn on 2FA'}</DialogTitle>
          <DialogDescription>{member.name} · {member.email}</DialogDescription>
        </DialogHeader>
        <Field label="Phone number" error={err} hint="SMS codes go to this number."><Input type="tel" value={phone} onChange={e => { setPhone(e.target.value); setErr(''); }} placeholder="+1 555 123 4567" /></Field>
        <DialogFooter className="gap-2">
          {member.mfa && <Button variant="outline" className="text-rose-700" onClick={() => { onSave(member, false); onClose(); }}>Turn off</Button>}
          <Button onClick={() => { if (phone.replace(/\D/g, '').length < 10) return setErr('Please enter a valid phone number'); onSave(member, true, phone.replace(/[^\d+]/g, '')); onClose(); }}>{member.mfa ? 'Update' : 'Turn on'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================= Single user (external / internal / attorney) ================= */

function UserDetail({ userId, type, live }: { userId: string; type: Exclude<EntityType, 'company'>; live?: UserDetailData }) {
  const base = live
    ? ({ ...live.user, type: 'External', practiceId: '', lastSignIn: live.user.lastSignIn ?? '', created: live.user.created ?? '' } as unknown as (typeof USERS)[number])
    : USERS.find(u => u.id === userId)!;
  const [u, setU] = React.useState({ ...base, dashboard: base.dashboard, status: base.status as string });
  React.useEffect(() => { if (live) setU({ ...base, dashboard: base.dashboard, status: base.status as string }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [live]);
  const [mfaOpen, setMfaOpen] = React.useState(false);
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);
  const [confirm, confirmNode] = useConfirm();
  const run = useLiveAction();
  const router = useRouter();
  const logs = React.useMemo(() => {
    if (live) return live.logs;
    const own = LOGS.filter(l => l.user === base.name);
    return own.length ? own : LOGS.filter((_, i) => i % 11 === Number(userId.replace(/\D/g, '')) % 11).slice(0, 20);
  }, [base.name, userId, live]);
  const member: CompanyMember = { id: u.id, name: u.name, email: u.email, role: u.subRole, status: u.status === 'Active' ? 'Active' : u.status === 'Invited' ? 'Pending' : u.status === 'Disabled' ? 'Revoked' : u.status === 'Locked' ? 'Locked' : 'Expired', dashboard: u.dashboard, lastLogin: u.lastSignIn, logins: 0, docs: 0, mfa: u.mfa, isAdmin: false, memberType: type === 'attorney' ? 'attorney' : 'external' };
  const lock = live ? (live.user as UserDetailData['user'] & LockedUser) : null;
  const typeLabel = type === 'external' ? 'External user' : type === 'internal' ? 'Internal user' : 'Attorney';

  const userRun = async (action: string, ok: string, extra: Record<string, unknown> = {}) => {
    const r = await run<{ email?: string; password?: string; deleted?: boolean }>(`/entity/${type}/${encodeURIComponent(u.id)}`, 'POST', { action, ...extra }, ok);
    if (r?.password && r.email) setCreds({ email: r.email, password: r.password });
    if (r?.deleted) router.push(P('admin', '/users'));
    return r;
  };
  const act = (a: string) => {
    if (live) {
      if (a === '2fa') return setMfaOpen(true);
      if (a === 'activity') return document.getElementById('user-activity')?.scrollIntoView({ behavior: 'smooth' });
      if (a === 'resend') return void userRun('resend', 'Invitation renewed. Share the temporary password below.');
      if (a === 'reset' && u.mfa) return void toast.warning('2FA is on for this user. Password reset is blocked until temporary-password sign-in also asks for the 2FA code.');
      const liveSpecs: Record<string, ConfirmSpec> = {
        reset: { title: `Reset password for ${u.name}?`, confirmLabel: 'Reset password', description: <p>Their current password stops working and they are signed out of the portal and the extension.</p>, onConfirm: () => void userRun('reset', 'Password reset. Share the temporary password below.') },
        revoke: { title: `Revoke access for ${u.name}?`, destructive: true, confirmLabel: 'Revoke access', description: <p>They can no longer sign in and are signed out now. You can restore access later.</p>, onConfirm: () => void userRun('revoke', 'Access revoked') },
        restore: { title: `Restore access for ${u.name}?`, confirmLabel: 'Restore access', description: <p>They can sign in again with their existing password.</p>, onConfirm: () => void userRun('restore', 'Access restored') },
        delete: { title: `Permanently delete ${u.name}?`, destructive: true, confirmLabel: 'Delete permanently', description: <p>This cannot be undone.</p>, onConfirm: () => void userRun('delete', 'User deleted') },
      };
      if (a === 'revoke' && u.status === 'Disabled') return confirm(liveSpecs.restore);
      if (liveSpecs[a]) return confirm(liveSpecs[a]);
      if (a === 'preview') return void openLivePreview(type, u.id, u.name);
      if (a === 'unlock') return void run(lockPath(u.id), 'POST', { type, lock: false }, 'Account unlocked. They can sign in with their existing password.');
      if (a === 'lock') return confirm({ title: `Lock ${u.name}?`, destructive: true, confirmLabel: 'Lock', description: <p>They are signed out everywhere now and cannot sign in until unlocked. Their account and settings are kept.</p>, onConfirm: () => void run(lockPath(u.id), 'POST', { type, lock: true }, 'Account locked') });
      return void toast.info(NOT_LIVE);
    }
    if (a === 'preview') return toast.success(`Opening the portal as ${u.name} (read-only preview)`);
    if (a === '2fa') return setMfaOpen(true);
    if (a === 'activity') return document.getElementById('user-activity')?.scrollIntoView({ behavior: 'smooth' });
    if (a === 'resend') { setU(x => ({ ...x, status: 'Invited' })); return toast.success('Invitation resent'); }
    if (a === 'unlock') { setU(x => ({ ...x, status: 'Active' })); return toast.success('Account unlocked'); }
    const specs: Record<string, ConfirmSpec> = {
      reset: { title: `Reset password for ${u.name}?`, confirmLabel: 'Reset password', description: <p>Their current password stops working and they are signed out of the portal and the extension.</p>, onConfirm: () => toast.success(`Temporary password emailed to ${u.email}`) },
      lock: { title: `Lock ${u.name}?`, destructive: true, confirmLabel: 'Lock', description: <p>They are signed out everywhere and cannot sign in until unlocked.</p>, onConfirm: () => { setU(x => ({ ...x, status: 'Locked' })); toast.success('Account locked'); } },
      revoke: { title: `Revoke access for ${u.name}?`, destructive: true, confirmLabel: 'Revoke access', description: <p>They can no longer sign in. You can restore access later.</p>, onConfirm: () => { setU(x => ({ ...x, status: 'Disabled' })); toast.success('Access revoked'); } },
      restore: { title: `Restore access for ${u.name}?`, confirmLabel: 'Restore access', description: <p>They can sign in again with their existing password.</p>, onConfirm: () => { setU(x => ({ ...x, status: 'Active' })); toast.success('Access restored'); } },
      delete: { title: `Permanently delete ${u.name}?`, destructive: true, confirmLabel: 'Delete permanently', description: <p>This cannot be undone.</p>, onConfirm: () => toast.success('User deleted (preview keeps the page open)') },
    };
    if (a === 'revoke' && u.status === 'Disabled') return confirm(specs.restore);
    confirm(specs[a]);
  };

  return (
    <div>
      <BackLink href={P('admin', '/users')}>Back to users</BackLink>
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary-50 text-base font-semibold text-secondary-700">{initials(u.name)}</span>
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-[-0.02em]">{u.name} <StatusBadge value={u.status} /></h2>
          <p className="mt-1 text-sm text-muted-foreground">{typeLabel} · {u.email}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => act('preview')} disabled={u.status !== 'Active'}><MonitorPlay className="h-4 w-4" /> Live preview</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline">Actions <MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => act('2fa')}><Shield className="h-4 w-4" /> {u.mfa ? 'Manage 2FA' : 'Enable 2FA'}</DropdownMenuItem>
              <DropdownMenuItem onClick={() => act('reset')}><KeyRound className="h-4 w-4" /> Reset password</DropdownMenuItem>
              {(u.status === 'Invited' || u.status === 'Password expired') && <DropdownMenuItem onClick={() => act('resend')}><Send className="h-4 w-4" /> Resend invitation</DropdownMenuItem>}
              <DropdownMenuSeparator />
              {u.status === 'Locked' ? <DropdownMenuItem onClick={() => act('unlock')}><Unlock className="h-4 w-4" /> Unlock</DropdownMenuItem> : <DropdownMenuItem onClick={() => act('lock')}><Lock className="h-4 w-4" /> Lock</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => act('revoke')} className={u.status === 'Disabled' ? '' : 'text-rose-700 focus:text-rose-700'}>{u.status === 'Disabled' ? <><RotateCcw className="h-4 w-4" /> Restore access</> : <><Ban className="h-4 w-4" /> Revoke access</>}</DropdownMenuItem>
              <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => act('delete')}><Trash2 className="h-4 w-4" /> Delete permanently</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details" className="gap-1.5"><UserIcon className="h-4 w-4" /> Details</TabsTrigger>
          <TabsTrigger value="activity" className="gap-1.5" id="user-activity"><Activity className="h-4 w-4" /> Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="mt-4">
          <div className="max-w-2xl rounded-xl border bg-card px-5 shadow-surface">
            <InfoRow label="Email">{u.email}</InfoRow>
            <InfoRow label="Role">{u.subRole}</InfoRow>
            <InfoRow label="Status"><StatusBadge value={u.status} /></InfoRow>
            {lock?.lockedAt && <InfoRow label="Locked">{fmtDateTime(lock.lockedAt)}{lock.lockedBy ? ` by ${lock.lockedBy}` : ''}{lock.lockReason ? ` · ${lock.lockReason}` : ''}</InfoRow>}
            <InfoRow label="Practice">{u.practice}</InfoRow>
            {u.company && <InfoRow label="Company">{u.company}</InfoRow>}
            <InfoRow label="Assigned dashboard"><DashboardCell m={member} live={!!live} settingsType={type} onAssign={d => { if (live) return void toast.info(`Assigning dashboards: ${NOT_LIVE}`); setU(x => ({ ...x, dashboard: d })); toast.success('Dashboard updated'); }} /></InfoRow>
            <InfoRow label="2FA">{u.mfa ? <Badge variant="success"><Shield className="h-3 w-3" /> On</Badge> : <Badge variant="neutral">Off</Badge>}</InfoRow>
            <InfoRow label="Last portal access">{u.lastSignIn ? fmtDateTime(u.lastSignIn) : 'Never'}</InfoRow>
            <InfoRow label="Last extension access">{live ? (live.user.lastExtension ? fmtDateTime(live.user.lastExtension) : '—') : type === 'attorney' ? '—' : fmtDateTime(new Date(new Date(u.lastSignIn).getTime() - 3600000 * 5).toISOString())}</InfoRow>
            <InfoRow label="Created">{u.created ? fmtDate(u.created) : '—'}</InfoRow>
          </div>
        </TabsContent>
        <TabsContent value="activity" className="mt-4"><ActivityList logs={logs} /></TabsContent>
      </Tabs>
      <MemberMfaDialog member={mfaOpen ? member : null} onClose={() => setMfaOpen(false)} onSave={(_, on, phone) => { if (live) return void userRun(on ? 'mfa-on' : 'mfa-off', `2FA has been ${on ? 'enabled' : 'disabled'}`, { phone }); setU(x => ({ ...x, mfa: on })); toast.success(`2FA has been ${on ? 'enabled' : 'disabled'}`); }} />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="Temporary password" />
      {confirmNode}
    </div>
  );
}
