'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { AlertTriangle, Ban, Info, Mail, MoreHorizontal, Pencil, Plus, RotateCcw, Send, ShieldCheck, Trash2, UserCheck, UserX, Users, MailPlus, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { fmtDate } from '../../_mock/data';
import { COMPANY_CONTACTS, COMPANY_MEMBERS, type CompanyMember } from '../../_mock/users';
import { ConfirmDialog, CredentialsDialog, UserAvatar, makePassword, type ConfirmState, type Credentials } from './dialogs';
import { StatusBadge } from './users-directory';
import { useLiveAction } from '../live-api';

const COMPANY = 'Harbor Legal Group';
const DOMAIN = 'harbor-legal.example';
const ROLES = ['Attorney', 'Provider', 'Non-provider', 'Other'];

type Member = CompanyMember & { type?: 'external' | 'attorney' | 'internal' };
/** Live mode (AWS database): the company admin's own company and its users. */
export interface CompanyUsersLive {
  company: { id: string; name: string; domain: string };
  members: Member[];
}

export function CompanyUsers({ live }: { live?: CompanyUsersLive } = {}) {
  const run = useLiveAction();
  const COMPANY = live?.company.name ?? 'Harbor Legal Group';
  const DOMAIN = live?.company.domain ?? 'harbor-legal.example';
  const [members, setMembers] = React.useState<Member[]>(live?.members ?? COMPANY_MEMBERS);
  React.useEffect(() => { if (live) setMembers(live.members); }, [live]);
  const [credsTitle, setCredsTitle] = React.useState<string | undefined>(undefined);
  const path = (m: Member) => `/users/${encodeURIComponent(m.id)}`;
  const showCreds = (title: string, r: { name?: string; email?: string; tempPassword?: string } | null) => {
    if (!r?.tempPassword || !r.email) return;
    setCredsTitle(title);
    setCreds({ name: r.name || r.email, email: r.email, password: r.tempPassword });
  };
  const [addOpen, setAddOpen] = React.useState(false);
  const [creds, setCreds] = React.useState<Credentials | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [editRole, setEditRole] = React.useState<Member | null>(null);

  const patch = (id: string, p: Partial<CompanyMember>) => setMembers(ms => ms.map(m => (m.id === id ? { ...m, ...p } : m)));

  const columns: ColumnDef<Member, any>[] = [
    {
      id: 'user',
      accessorFn: m => `${m.name} ${m.email}`,
      header: 'User',
      meta: { title: 'User' },
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <UserAvatar name={row.original.name} tone={row.original.you ? 'teal' : 'blue'} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium">{row.original.name}{row.original.you && <Badge variant="outline" className="px-1.5 py-0 text-[10px]">You</Badge>}</div>
            <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        </div>
      ),
    },
    { accessorKey: 'role', header: 'Role', meta: { title: 'Role' }, cell: ({ getValue }) => <Badge variant={getValue() === 'Company admin' ? 'brand' : 'neutral'}>{getValue()}</Badge> },
    { accessorKey: 'status', header: 'Status', meta: { title: 'Status' }, cell: ({ getValue }) => <StatusBadge status={getValue()} /> },
    {
      id: 'lastLogin',
      accessorFn: m => m.lastLogin || '',
      header: 'Last sign-in',
      meta: { title: 'Last sign-in' },
      cell: ({ getValue }) => <span className="tabular text-sm">{getValue() ? fmtDate(getValue()) : <span className="text-muted-foreground">Never</span>}</span>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const m = row.original;
        return (
          <div className="text-right">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" disabled={m.you || (!!live && m.role === 'Company admin')} aria-label={`Actions for ${m.name}`} title={m.you ? 'You cannot change your own account here' : undefined}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="text-xs text-muted-foreground">{m.name}</DropdownMenuLabel>
                {!(live && m.type === 'attorney') && <DropdownMenuItem onClick={() => setEditRole(m)}><Pencil className="h-4 w-4" /> Change role</DropdownMenuItem>}
                {(m.status === 'Pending' || (live && m.status === 'Expired')) && <DropdownMenuItem onClick={async () => {
                  if (!live) { toast.success(`Invitation re-sent to ${m.email}`); return; }
                  showCreds('Invitation renewed', await run(path(m), 'PATCH', { type: m.type, action: 'resend' }, `Invitation renewed for ${m.email}`));
                }}><Mail className="h-4 w-4" /> Resend invite</DropdownMenuItem>}
                {m.status === 'Active' && (
                  <DropdownMenuItem
                    onClick={() => setConfirm({ title: `Revoke access for ${m.name}?`, description: 'They are signed out and cannot sign in until you restore access.', confirmLabel: 'Revoke access', destructive: true, onConfirm: () => {
                      if (live) { run(path(m), 'PATCH', { type: m.type, action: 'revoke' }, 'Access revoked'); return; }
                      patch(m.id, { status: 'Revoked' }); toast.success('Access revoked');
                    } })}
                  >
                    <Ban className="h-4 w-4" /> Revoke access
                  </DropdownMenuItem>
                )}
                {m.status === 'Revoked' && <DropdownMenuItem onClick={() => { if (live) { run(path(m), 'PATCH', { type: m.type, action: 'restore' }, 'Access restored'); return; } patch(m.id, { status: 'Active' }); toast.success('Access restored'); }}><RotateCcw className="h-4 w-4" /> Restore access</DropdownMenuItem>}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-rose-700"
                  onClick={() => setConfirm({ title: `Delete ${m.name} permanently?`, description: 'Their account is removed. This cannot be undone.', confirmLabel: 'Delete user', destructive: true, onConfirm: () => {
                    if (live) { run(`${path(m)}?type=${m.type}`, 'DELETE', undefined, `${m.name} deleted`); return; }
                    setMembers(ms => ms.filter(x => x.id !== m.id)); toast.success(`${m.name} deleted`);
                  } })}
                >
                  <Trash2 className="h-4 w-4" /> Delete user
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  const count = (s: string) => members.filter(m => m.status === s).length;

  return (
    <div>
      <PageHeader
        title="Company users"
        description={`People from ${COMPANY} who can sign in to the portal.`}
        actions={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add user</Button>}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={members.length} icon={Users} />
        <StatCard label="Active users" value={count('Active')} icon={UserCheck} tone="teal" />
        <StatCard label="Pending invites" value={count('Pending')} icon={MailPlus} tone="amber" />
        <StatCard label="Revoked access" value={count('Revoked')} icon={UserX} tone="rose" />
      </div>

      <DataTable
        data={members}
        columns={columns}
        getRowId={m => m.id}
        searchPlaceholder="Search by name or email"
        facets={[{ columnId: 'role', title: 'Role' }, { columnId: 'status', title: 'Status' }]}
        columnKinds={{ lastLogin: 'date' }}
        initialPageSize={10}
        emptyTitle="No users found"
        emptyDescription="Try adjusting your search."
        rowClassName={m => (m.status === 'Revoked' ? 'opacity-60' : undefined)}
      />

      <p className="mt-4 flex items-start gap-2 rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-secondary-600" />
        Users you add see only the cases shared with {COMPANY}. Every sign-in and patient view is logged for HIPAA.
      </p>

      <AddMemberDialog
        open={addOpen}
        company={COMPANY}
        domain={DOMAIN}
        live={!!live}
        onClose={() => setAddOpen(false)}
        onCreated={async m => {
          if (live) {
            const r = await run<{ name: string; email: string; tempPassword: string }>('/users', 'POST', { name: m.name, email: m.email, role: m.role }, `Invitation created for ${m.email}`);
            if (!r) return false;
            setAddOpen(false);
            showCreds('User created', r);
            return true;
          }
          setMembers(ms => [...ms, m]);
          setAddOpen(false);
          setCreds({ name: m.name, email: m.email, password: makePassword(m.email) });
          return true;
        }}
      />
      <RoleDialog member={editRole} live={!!live} onClose={() => setEditRole(null)} onSave={(id, role) => {
        if (live) { const m = members.find(x => x.id === id); if (m) run(path(m), 'PATCH', { type: m.type, action: 'role', role }, 'Role updated'); return; }
        patch(id, { role }); toast.success('Role updated');
      }} />
      <CredentialsDialog creds={creds} onClose={() => { setCreds(null); setCredsTitle(undefined); }} title={credsTitle} />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function AddMemberDialog({ open, onClose, onCreated, company: COMPANY, domain: DOMAIN, live }: { open: boolean; onClose: () => void; onCreated: (m: CompanyMember) => boolean | Promise<boolean>; company: string; domain: string; live: boolean }) {
  const [contact, setContact] = React.useState('manual');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState('');
  const [custom, setCustom] = React.useState('');
  const [error, setError] = React.useState('');
  const [domainWarn, setDomainWarn] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  React.useEffect(() => {
    if (open) {
      setContact('manual'); setName(''); setEmail(''); setRole(''); setCustom(''); setError(''); setDomainWarn(false); setSending(false);
    }
  }, [open]);

  const send = (skipDomain = false) => {
    setError('');
    if (!name.trim() || !email.trim() || !role) return setError('Fill in every field marked with *.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.');
    if (role === 'Other' && !custom.trim()) return setError('Enter the custom role.');
    if (!skipDomain && !email.toLowerCase().endsWith('@' + DOMAIN)) {
      setDomainWarn(true);
      return;
    }
    setDomainWarn(false);
    setSending(true);
    const m: CompanyMember = { id: `cm-${Date.now()}`, name: name.trim(), email: email.trim().toLowerCase(), role: role === 'Other' ? `Other: ${custom.trim()}` : role, status: 'Pending' };
    if (live) {
      Promise.resolve(onCreated(m)).finally(() => setSending(false));
      return;
    }
    setTimeout(() => {
      onCreated(m);
    }, 600);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={o => !o && onClose()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add user to {COMPANY}</DialogTitle>
            <DialogDescription>They get an email with a temporary password.</DialogDescription>
          </DialogHeader>
          {error && <p className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-inset ring-rose-600/20"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</p>}
          <div className="space-y-3">
            {!live && <div className="space-y-1.5">
              <Label>Pick from the contact directory</Label>
              <Select
                value={contact}
                onValueChange={v => {
                  setContact(v);
                  const c = COMPANY_CONTACTS[Number(v)];
                  if (v !== 'manual' && c) { setName(c.name); setEmail(c.email); }
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Enter manually</SelectItem>
                  {COMPANY_CONTACTS.map((c, i) => (
                    <SelectItem key={c.email} value={String(i)} disabled={c.invited}>{c.name} ({c.email}) · {c.practices}{c.invited ? ' · already invited' : ''}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>}
            <div className="space-y-1.5"><Label htmlFor="cm-name">Full name <span className="text-rose-600">*</span></Label><Input id="cm-name" value={name} onChange={e => setName(e.target.value)} placeholder="Jordan Lane" /></div>
            <div className="space-y-1.5"><Label htmlFor="cm-email">Email <span className="text-rose-600">*</span></Label><Input id="cm-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={`name@${DOMAIN}`} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role <span className="text-rose-600">*</span></Label>
                <Select value={role} onValueChange={setRole}>
                  <SelectTrigger><SelectValue placeholder="Choose a role" /></SelectTrigger>
                  <SelectContent>{ROLES.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {role === 'Other' && (
                <div className="space-y-1.5"><Label htmlFor="cm-custom">Custom role <span className="text-rose-600">*</span></Label><Input id="cm-custom" value={custom} onChange={e => setCustom(e.target.value)} placeholder="e.g. Paralegal, Case manager" /></div>
              )}
            </div>
            {role === 'Other' && <p className="text-xs text-muted-foreground">Shown to them in the invitation email. Custom roles get non-provider access.</p>}
            <p className="flex gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20">
              <Info className="mt-px h-3.5 w-3.5 shrink-0" /> What happens next: we email a temporary password and also show it to you once, so you can pass it on.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={() => send()} disabled={sending}><Send className="h-4 w-4" /> {sending ? 'Sending invitation…' : 'Send invitation'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={domainWarn} onOpenChange={setDomainWarn}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800"><AlertTriangle className="h-5 w-5" /> Different email domain</DialogTitle>
            <DialogDescription>{name} ({email}) is not on {DOMAIN}. Make sure this person works for {COMPANY}.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDomainWarn(false)}>Cancel</Button>
            <Button onClick={() => send(true)}><ShieldCheck className="h-4 w-4" /> Yes, send invitation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function RoleDialog({ member, onClose, onSave, live }: { member: CompanyMember | null; onClose: () => void; onSave: (id: string, role: string) => void; live?: boolean }) {
  const [role, setRole] = React.useState('');
  const [custom, setCustom] = React.useState('');
  React.useEffect(() => {
    if (!member) return;
    const other = member.role.startsWith('Other: ');
    setRole(other ? 'Other' : member.role);
    setCustom(other ? member.role.slice(7) : '');
  }, [member]);
  return (
    <Dialog open={!!member} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>{member?.name} sees boards for the new role at their next sign-in.</DialogDescription>
        </DialogHeader>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{(live ? ROLES.filter(r => r !== 'Attorney') : ROLES).map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
        </Select>
        {role === 'Other' && <Input value={custom} onChange={e => setCustom(e.target.value)} placeholder="e.g. Paralegal" />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={role === 'Other' && !custom.trim()} onClick={() => { onSave(member!.id, role === 'Other' ? `Other: ${custom.trim()}` : role); onClose(); }}>Save role</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
