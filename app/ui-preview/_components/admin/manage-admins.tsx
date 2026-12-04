'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  ShieldCheck, Crown, Shield, Plus, RefreshCw, MoreHorizontal, KeyRound, Power, Trash2, Activity, Lock, Users, UserCheck, Smartphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { ADMINS, ADMIN_PAGE_CATALOG, ALL_PERMISSIONS, type PreviewAdmin } from '../../_mock/admin';
import { fmtDate, fmtDateTime } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Avatar, Field, PasswordChecklist, PasswordInput, StatusBadge, passwordOk, useConfirm } from './shared';

import { Loader } from '@/components/ui/loader';
import { useRouter } from 'next/navigation';
import { useLiveAction } from '../live-api';
const LABEL = Object.fromEntries(ADMIN_PAGE_CATALOG.flatMap(g => g.pages.map(p => [p.key, p.label])));

function accessSummary(a: PreviewAdmin) {
  if (a.fullAccess) return 'Full access';
  if (!a.permissions.length) return 'No access';
  const groups = ADMIN_PAGE_CATALOG.filter(g => g.pages.some(p => a.permissions.includes(p.key))).map(g =>
    g.pages.length > 1 && !g.pages.every(p => a.permissions.includes(p.key)) ? `${g.group} (${g.pages.filter(p => a.permissions.includes(p.key)).map(p => p.label).join(', ')})` : g.group
  );
  return groups.join(', ');
}

/* ---------- Permission picker ---------- */

function PermissionsPicker({ full, setFull, perms, setPerms }: { full: boolean; setFull: (v: boolean) => void; perms: string[]; setPerms: (p: string[]) => void }) {
  const has = (k: string) => perms.includes(k);
  const setMany = (keys: string[], on: boolean) => setPerms(on ? Array.from(new Set([...perms, ...keys])) : perms.filter(p => !keys.includes(p)));
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3 rounded-lg border p-3">
        <Checkbox checked={full} onCheckedChange={v => setFull(!!v)} className="mt-0.5" />
        <span>
          <span className="block text-sm font-medium">Full access (all pages)</span>
          <span className="block text-xs text-muted-foreground">Includes pages added later. Manage admins stays reserved for the primary admin.</span>
        </span>
      </label>
      {!full && (
        <div className="rounded-lg border">
          <div className="flex items-center justify-between border-b bg-slate-50/70 px-3 py-2">
            <p className="text-sm font-medium">Pages this admin can access <span className="text-muted-foreground tabular">({perms.length}/{ALL_PERMISSIONS.length})</span></p>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setPerms([...ALL_PERMISSIONS])}>Select all</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setPerms([])}>Clear</Button>
            </div>
          </div>
          <div className="grid gap-x-6 gap-y-3 p-3 sm:grid-cols-2">
            {ADMIN_PAGE_CATALOG.map(g => {
              const keys = g.pages.map(p => p.key);
              const n = keys.filter(has).length;
              return (
                <div key={g.group}>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <Checkbox checked={n === 0 ? false : n === keys.length ? true : 'indeterminate'} onCheckedChange={v => setMany(keys, !!v)} />
                    {g.group}
                  </label>
                  {g.pages.length > 1 && (
                    <div className="ml-6 mt-1.5 space-y-1.5">
                      {g.pages.map(p => (
                        <label key={p.key} className="flex items-center gap-2 text-sm text-slate-700">
                          <Checkbox checked={has(p.key)} onCheckedChange={v => setMany([p.key], !!v)} /> {p.label}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Page ---------- */

export function ManageAdmins({ live }: { live?: { admins: PreviewAdmin[] } }) {
  const [admins, setAdmins] = React.useState<PreviewAdmin[]>(live?.admins ?? ADMINS);
  React.useEffect(() => { if (live) setAdmins(live.admins); }, [live]);
  const run = useLiveAction();
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [resetFor, setResetFor] = React.useState<PreviewAdmin | null>(null);
  const [accessFor, setAccessFor] = React.useState<PreviewAdmin | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);
  const [confirm, confirmNode] = useConfirm();
  const patch = (id: string, p: Partial<PreviewAdmin>) => setAdmins(as => as.map(a => (a.id === id ? { ...a, ...p } : a)));
  const sessionsFor = (a: PreviewAdmin) => (a.logins % 3) + 1;

  const toggle = (a: PreviewAdmin) =>
    confirm({
      title: a.active ? `Disable ${a.name}?` : `Enable ${a.name}?`,
      description: a.active ? 'They are signed out everywhere right away and cannot sign in until enabled again.' : 'They can sign in again with their current password.',
      confirmLabel: a.active ? 'Disable' : 'Enable',
      destructive: a.active,
      onConfirm: () => {
        if (live) {
          void run<{ sessionsEnded: number }>(`/admins/${encodeURIComponent(a.id)}`, 'PATCH', { active: !a.active },
            r => (a.active ? `${a.name} disabled. ${r.sessionsEnded} active session${r.sessionsEnded === 1 ? ' was' : 's were'} ended.` : `${a.name} enabled`));
          return;
        }
        patch(a.id, { active: !a.active });
        toast.success(a.active ? `${a.name} disabled. ${sessionsFor(a)} active session${sessionsFor(a) > 1 ? 's were' : ' was'} ended (preview).` : `${a.name} enabled (preview)`);
      },
    });

  const del = (a: PreviewAdmin) =>
    confirm({
      title: `Delete ${a.name}?`,
      description: `${a.email} loses access immediately and all their sessions end. Their past actions stay in the activity log. This cannot be undone.`,
      confirmLabel: 'Delete admin',
      destructive: true,
      onConfirm: () => {
        if (live) {
          void run<{ sessionsEnded: number }>(`/admins/${encodeURIComponent(a.id)}`, 'DELETE', undefined,
            r => `${a.name} deleted. ${r.sessionsEnded} session${r.sessionsEnded === 1 ? '' : 's'} ended.`);
          return;
        }
        setAdmins(as => as.filter(x => x.id !== a.id));
        toast.success(`${a.name} deleted. ${sessionsFor(a)} session${sessionsFor(a) > 1 ? 's' : ''} ended (preview).`);
      },
    });

  const columns = React.useMemo<ColumnDef<PreviewAdmin, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Admin',
        cell: ({ row }) => {
          const a = row.original;
          return (
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar name={a.name} />
                <span className={cn('absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-card', a.primary ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600')}>
                  {a.primary ? <Crown className="h-2.5 w-2.5" /> : <Shield className="h-2.5 w-2.5" />}
                </span>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-medium">{a.name} {a.primary && <Badge variant="warning">Primary</Badge>}</p>
                <p className="truncate text-xs text-muted-foreground">{a.email}</p>
              </div>
            </div>
          );
        },
      },
      { accessorKey: 'email', header: 'Email', meta: { title: 'Email' } },
      { accessorKey: 'role', header: 'Role', cell: ({ getValue }) => <Badge variant={getValue() === 'Admin' ? 'info' : 'neutral'}>{getValue()}</Badge> },
      { id: 'status', header: 'Status', accessorFn: a => (a.active ? 'Active' : 'Disabled'), cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      {
        id: 'mfa',
        header: 'MFA',
        accessorFn: a => (a.mfa ? 'On' : 'Off'),
        cell: ({ row }) => (row.original.mfa ? <Badge variant="success"><Smartphone className="h-3 w-3" /> On</Badge> : <Badge variant="warning">Off</Badge>),
      },
      {
        id: 'access',
        header: 'Access',
        accessorFn: accessSummary,
        cell: ({ getValue, row }) => <span className={cn('block max-w-[260px] truncate text-sm', row.original.fullAccess ? 'font-medium' : 'text-slate-700')} title={getValue()}>{getValue()}</span>,
      },
      {
        id: 'lastLogin',
        header: 'Last login',
        accessorFn: a => a.lastLogin || '',
        cell: ({ row }) => (
          <div className="text-sm">
            <span className="tabular">{row.original.lastLogin ? fmtDateTime(row.original.lastLogin) : 'Never'}</span>
            <p className="text-xs text-muted-foreground tabular">{row.original.logins.toLocaleString()} logins</p>
          </div>
        ),
      },
      { accessorKey: 'createdBy', header: 'Created by', cell: ({ row }) => <div className="text-sm">{row.original.createdBy}<p className="text-xs text-muted-foreground tabular">{fmtDate(row.original.created)}</p></div> },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const a = row.original;
          return (
            <div className="flex justify-end gap-1" onClick={e => e.stopPropagation()}>
              {a.primary ? (
                <span className="flex items-center gap-1 px-2 text-xs text-muted-foreground"><Lock className="h-3 w-3" /> Protected</span>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setAccessFor(a)}>Edit access</Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${a.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem asChild><Link href={`${P('admin', '/logs')}?user=${encodeURIComponent(a.email)}`}><Activity className="h-4 w-4" /> View activity</Link></DropdownMenuItem>
                  {!a.primary && (
                    <>
                      <DropdownMenuItem onClick={() => setResetFor(a)}><KeyRound className="h-4 w-4" /> Reset password</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => toggle(a)}><Power className="h-4 w-4" /> {a.active ? 'Disable' : 'Enable'}</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-rose-600 focus:text-rose-700" onClick={() => del(a)}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [admins]
  );

  return (
    <div>
      <PageHeader
        title="Manage admins"
        description="Admin accounts and the pages each one can open. Only the primary admin can see this page."
        actions={
          <>
            <Button variant="outline" disabled={refreshing} onClick={() => { setRefreshing(true); if (live) router.refresh(); setTimeout(() => setRefreshing(false), 700); }}>
              {refreshing ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Refresh
            </Button>
            <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create admin</Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Admins" value={admins.length} icon={Users} tone="navy" />
        <StatCard label="Active" value={admins.filter(a => a.active).length} icon={UserCheck} tone="teal" hint={`${admins.filter(a => !a.active).length} disabled`} />
        <StatCard label="Full access" value={admins.filter(a => a.fullAccess).length} icon={ShieldCheck} tone="slate" />
        <StatCard label="Without MFA" value={admins.filter(a => !a.mfa).length} icon={Smartphone} tone="rose" hint="Should turn MFA on" />
      </div>

      <DataTable
        data={admins}
        columns={columns}
        getRowId={a => a.id}
        searchPlaceholder="Search admins by name or email…"
        searchColumns={['name', 'email']}
        facets={[{ columnId: 'status', title: 'Status' }, { columnId: 'role', title: 'Role' }, { columnId: 'mfa', title: 'MFA' }]}
        columnKinds={{ lastLogin: 'date' }}
        storageKey="preview-admins"
        initialPageSize={10}
        onRowClick={a => !a.primary && setAccessFor(a)}
        emptyTitle="No admin accounts found"
        emptyDescription="Create one to get started."
      />

      <CreateAdminDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        existing={admins.map(a => a.email)}
        onCreate={async (a, pw, forceMfa) => {
          if (live) {
            const r = await run('/admins', 'POST', { email: a.email, name: a.name, password: pw, role: a.role, fullAccess: a.fullAccess, permissions: a.permissions, forceMfa }, `${a.name} created. They can sign in now.`);
            if (r) setCreateOpen(false);
            return;
          }
          setAdmins(as => [...as, a]); setCreateOpen(false); toast.success(`${a.name} created. They can sign in now (preview).`);
        }}
      />
      <ResetPasswordDialog
        admin={resetFor}
        onClose={() => setResetFor(null)}
        onDone={async (a, pw) => {
          if (live) {
            const r = await run<{ sessionsEnded: number }>(`/admins/${encodeURIComponent(a.id)}`, 'PATCH', { password: pw },
              x => `Password reset for ${a.email}. ${x.sessionsEnded} session${x.sessionsEnded === 1 ? ' was' : 's were'} ended.`);
            if (r) setResetFor(null);
            return;
          }
          setResetFor(null); toast.success(`Password reset for ${a.email}. ${sessionsFor(a)} session${sessionsFor(a) > 1 ? 's were' : ' was'} ended (preview).`);
        }}
      />
      <EditAccessDialog
        admin={accessFor}
        onClose={() => setAccessFor(null)}
        onSave={async (full, perms) => {
          if (live && accessFor) {
            const r = await run(`/admins/${encodeURIComponent(accessFor.id)}`, 'PATCH', { fullAccess: full, permissions: full ? [] : perms }, 'Access saved');
            if (r) setAccessFor(null);
            return;
          }
          if (accessFor) patch(accessFor.id, { fullAccess: full, permissions: full ? ALL_PERMISSIONS : perms }); setAccessFor(null); toast.success('Saved (preview)');
        }}
      />
      {confirmNode}
    </div>
  );
}

function CreateAdminDialog({ open, onOpenChange, onCreate, existing }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (a: PreviewAdmin, password: string, forceMfa: boolean) => void; existing: string[] }) {
  const [email, setEmail] = React.useState('');
  const [name, setName] = React.useState('');
  const [pw, setPw] = React.useState('');
  const [role, setRole] = React.useState<'Admin' | 'Auditor'>('Admin');
  const [full, setFull] = React.useState(false);
  const [perms, setPerms] = React.useState<string[]>(['dashboard']);
  const [forceMfa, setForceMfa] = React.useState(true);
  React.useEffect(() => {
    if (open) { setEmail(''); setName(''); setPw(''); setRole('Admin'); setFull(false); setPerms(['dashboard']); setForceMfa(true); }
  }, [open]);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const dup = existing.includes(email.trim().toLowerCase());
  const can = emailOk && !dup && passwordOk(pw) && (full || perms.length > 0);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create admin</DialogTitle>
          <DialogDescription>The new admin signs in with this password and should change it at first sign-in.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" required error={dup ? 'An admin with this email already exists' : email && !emailOk ? 'Enter a valid email address' : undefined}>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value.toLowerCase())} placeholder="name@casemovers.example" />
          </Field>
          <Field label="Display name">
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="First Last" />
          </Field>
          <Field label="Password" required className="sm:col-span-2">
            <PasswordInput value={pw} onChange={setPw} autoComplete="new-password" />
            <PasswordChecklist value={pw} />
          </Field>
          <Field label="Role" hint={role === 'Auditor' ? 'Auditors can view pages but cannot change anything.' : 'Admins can view and change the pages they have access to.'}>
            <Select value={role} onValueChange={v => setRole(v as 'Admin' | 'Auditor')}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Admin">Admin</SelectItem>
                <SelectItem value="Auditor">Auditor</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <label className="flex items-center justify-between gap-3 self-end rounded-lg border px-3 py-2.5 text-sm">
            <span>Require MFA at first sign-in</span>
            <Switch checked={forceMfa} onCheckedChange={setForceMfa} />
          </label>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Page access</p>
          <PermissionsPicker full={full} setFull={setFull} perms={perms} setPerms={setPerms} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!can}
            onClick={() =>
              onCreate({
                id: `a${Date.now()}`, name: name.trim() || email.split('@')[0], email: email.trim(), role, primary: false, active: true, mfa: false,
                fullAccess: full, permissions: full ? ALL_PERMISSIONS : perms, lastLogin: null, logins: 0, createdBy: 'Morgan Hale', created: new Date().toISOString(),
              }, pw, forceMfa)
            }
          >
            Create admin
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ admin, onClose, onDone }: { admin: PreviewAdmin | null; onClose: () => void; onDone: (a: PreviewAdmin, password: string) => void }) {
  const [pw, setPw] = React.useState('');
  React.useEffect(() => setPw(''), [admin]);
  return (
    <Dialog open={!!admin} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reset password</DialogTitle>
          <DialogDescription>For {admin?.email}. All their current sessions end and they must sign in again with the new password.</DialogDescription>
        </DialogHeader>
        <Field label="New password" required>
          <PasswordInput value={pw} onChange={setPw} autoComplete="new-password" />
        </Field>
        <PasswordChecklist value={pw} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!passwordOk(pw)} onClick={() => admin && onDone(admin, pw)}><KeyRound className="h-4 w-4" /> Reset password</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditAccessDialog({ admin, onClose, onSave }: { admin: PreviewAdmin | null; onClose: () => void; onSave: (full: boolean, perms: string[]) => void }) {
  const [full, setFull] = React.useState(false);
  const [perms, setPerms] = React.useState<string[]>([]);
  React.useEffect(() => {
    if (admin) { setFull(admin.fullAccess); setPerms(admin.fullAccess ? [] : admin.permissions); }
  }, [admin]);
  const added = admin ? perms.filter(p => !admin.permissions.includes(p)) : [];
  const removed = admin && !admin.fullAccess ? admin.permissions.filter(p => !perms.includes(p)) : [];
  return (
    <Dialog open={!!admin} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit page access</DialogTitle>
          <DialogDescription>{admin?.name} · {admin?.email}. Changes apply on their next page load.</DialogDescription>
        </DialogHeader>
        <PermissionsPicker full={full} setFull={setFull} perms={perms} setPerms={setPerms} />
        {!full && (added.length > 0 || removed.length > 0) && (
          <p className="text-xs text-muted-foreground">
            {added.length > 0 && <>Adds: <span className="text-emerald-700">{added.map(k => LABEL[k]).join(', ')}</span>. </>}
            {removed.length > 0 && <>Removes: <span className="text-rose-700">{removed.map(k => LABEL[k]).join(', ')}</span>.</>}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!full && perms.length === 0} onClick={() => onSave(full, perms)}>Save access</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
