'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  Building2, CheckCircle2, Clock, Ban, MoreHorizontal, Eye, Users, Mail, PauseCircle, PlayCircle, Send, ShieldOff, Plus, Info, Activity, ShieldCheck, X, Crown, Trash2,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useLiveAction } from '../live-api';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { EXT_COMPANIES, companyById, companyMembers, type CompanyMember, type CompanyStatus, type PreviewCompany } from '../../_mock/admin';
import { LOGS, fmtDate, fmtDateTime } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Avatar, BackLink, CredentialsDialog, Field, InfoRow, StatusBadge, tempPassword, useConfirm } from './shared';

import { Loader } from '@/components/ui/loader';
const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Row = PreviewCompany & { active: number; total: number };

/** Live mode (AWS database) extras on each company row. */
export type LiveCompany = Row & { companyId: string; submitCase: boolean; mfa: boolean; shared: boolean; practiceNames?: string[] };
export interface CompaniesLive { companies: LiveCompany[] }
export interface CompanyDetailLive {
  company: LiveCompany;
  members: CompanyMember[];
  activity: { id: string; at: string; user: string; email: string; memberId: string; action: string; category: string; ip: string; result: string }[];
}
type Run = ReturnType<typeof useLiveAction>;
const coPath = (id: string) => `/companies/${encodeURIComponent(id)}`;

/* ---------- set / change the company admin (live mode) ---------- */

export function SetAdminDialog({ company, onClose, onDone }: { company: { id: string; name: string; domain: string } | null; onClose: () => void; onDone?: (r: { name: string; email: string; tempPassword: string | null }) => void }) {
  const run = useLiveAction();
  const [f, setF] = React.useState({ name: '', email: '', phone: '' });
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (company) setF({ name: '', email: '', phone: '' }); }, [company]);
  const submit = async () => {
    if (!EMAIL_RE.test(f.email.trim())) return toast.error('Enter a valid email address.');
    setBusy(true);
    const r = await run<{ name: string; email: string; tempPassword: string | null }>(coPath(company!.id), 'PATCH', { action: 'set_admin', name: f.name, email: f.email, phone: f.phone }, out => `${out.email} is now the company admin`);
    setBusy(false);
    if (!r) return;
    onClose();
    if (r.tempPassword) onDone?.(r);
  };
  return (
    <Dialog open={!!company} onOpenChange={o => !o && !busy && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Company admin for {company?.name}</DialogTitle>
          <DialogDescription>Enter a current member's email to make them the admin, or a new person to invite them. The previous admin becomes a regular user.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Admin email" required hint={company?.domain ? `Usually @${company.domain}` : undefined}><Input type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value.toLowerCase().trim() })} /></Field>
          <Field label="Full name" hint="Needed only for someone new."><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Phone" hint="Optional. Used for two-step sign-in."><Input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} placeholder="+1 404 555 0100" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? <Loader className="h-4 w-4" /> : <Crown className="h-4 w-4" />} Save admin</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function withCounts(c: PreviewCompany): Row {
  const m = companyMembers(c.id);
  return { ...c, active: m.filter(x => x.status === 'Active').length, total: m.length };
}

/* ---------- shared: company actions ---------- */

function useCompanyActions(update: (id: string, patch: Partial<PreviewCompany>) => void, run?: Run, onCreds?: (c: { email: string; password: string }) => void) {
  const [confirm, node] = useConfirm();
  if (run) {
    const shared = (c: PreviewCompany) => !!(c as LiveCompany).shared;
    return {
      node,
      suspend: (c: PreviewCompany) => confirm({
        title: `Suspend ${c.name}?`,
        description: 'Every user in this company is signed out and cannot sign in until you activate the company again. Their accounts and data are kept.',
        confirmLabel: 'Suspend company', destructive: true,
        onConfirm: () => { run(coPath(c.id), 'PATCH', { action: 'suspend' }, `${c.name} suspended`); },
      }),
      activate: (c: PreviewCompany) => confirm({
        title: `Activate ${c.name}?`, description: 'Users can sign in again with their existing passwords.', confirmLabel: 'Activate',
        onConfirm: () => { run(coPath(c.id), 'PATCH', { action: 'activate' }, `${c.name} is active again`); },
      }),
      revoke: (c: PreviewCompany) => confirm(shared(c) ? {
        title: `Remove ${c.name} from your practice?`,
        description: 'This company also works with other practices, so only its access to your cases is removed. You can invite it again later.',
        confirmLabel: 'Remove from practice', destructive: true,
        onConfirm: () => { run(coPath(c.id), 'PATCH', { action: 'revoke' }, `${c.name} removed from your practice`); },
      } : {
        title: `Revoke access for ${c.name}?`,
        description: 'All users in this company lose access to your cases and documents and are signed out. To pause access but keep it easy to restore, suspend instead.',
        confirmLabel: 'Revoke access', destructive: true,
        onConfirm: () => { run(coPath(c.id), 'PATCH', { action: 'revoke' }, `Access revoked for ${c.name}`); },
      }),
      resend: async (c: PreviewCompany) => {
        const r = await run<{ email: string; tempPassword: string }>(coPath(c.id), 'PATCH', { action: 'resend' }, `Invitation renewed for ${c.adminEmail}`);
        if (r?.tempPassword) onCreds?.({ email: r.email, password: r.tempPassword });
      },
      remove: (c: PreviewCompany, after?: () => void) => confirm({
        title: `Delete ${c.name} permanently?`,
        description: 'The company and all of its user accounts are removed, and they are signed out. Activity logs are kept for HIPAA. This cannot be undone.',
        confirmLabel: 'Delete company', destructive: true,
        onConfirm: async () => { const r = await run(coPath(c.id), 'DELETE', undefined, `${c.name} deleted`); if (r) after?.(); },
      }),
    };
  }
  const suspend = (c: PreviewCompany) =>
    confirm({
      title: `Suspend ${c.name}?`,
      description: 'Every user in this company is signed out and cannot sign in until you activate the company again. Their accounts and data are kept.',
      confirmLabel: 'Suspend company',
      destructive: true,
      onConfirm: () => { update(c.id, { status: 'Suspended' }); toast.success(`${c.name} suspended`); },
    });
  const activate = (c: PreviewCompany) =>
    confirm({
      title: `Activate ${c.name}?`,
      description: 'Users can sign in again with their existing passwords.',
      confirmLabel: 'Activate',
      onConfirm: () => { update(c.id, { status: 'Active' }); toast.success(`${c.name} is active again`); },
    });
  const revoke = (c: PreviewCompany) =>
    confirm({
      title: `Revoke access for ${c.name}?`,
      description: 'All users in this company lose access to your cases and documents. To pause access but keep it easy to restore, suspend instead.',
      confirmLabel: 'Revoke access',
      destructive: true,
      onConfirm: () => { update(c.id, { status: 'Revoked' }); toast.success(`Access revoked for ${c.name}`); },
    });
  const resend = (c: PreviewCompany) => { toast.success(`Invitation resent to ${c.adminEmail}`); };
  return { suspend, activate, revoke, resend, node, remove: undefined as undefined | ((c: PreviewCompany, after?: () => void) => void) };
}

/* ---------- invite dialog ---------- */

function InviteCompanyDialog({ open, onOpenChange, onInvited, live }: { open: boolean; onOpenChange: (o: boolean) => void; onInvited: (c: PreviewCompany) => void; live?: boolean }) {
  const run = useLiveAction();
  const empty = { name: '', domain: '', type: 'Law firm', other: '', adminName: '', adminEmail: '' };
  const [f, setF] = React.useState(empty);
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [confirm, node] = useConfirm();
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);

  React.useEffect(() => {
    if (open) { setF(empty); setErr({}); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const send = async () => {
    setBusy(true);
    if (live) {
      const r = await run<{ email: string; tempPassword: string | null }>('/companies', 'POST', {
        name: f.name.trim(), domain: f.domain, type: f.type, typeOther: f.other.trim(), adminName: f.adminName.trim(), adminEmail: f.adminEmail,
      }, `Invitation created for ${f.adminEmail}`);
      setBusy(false);
      if (!r) return;
      onOpenChange(false);
      if (r.tempPassword && r.email) setCreds({ email: r.email, password: r.tempPassword });
      return;
    }
    setTimeout(() => {
      setBusy(false);
      const c: PreviewCompany = {
        id: `co${Date.now()}`, name: f.name.trim(), type: f.type === 'Other' ? f.other.trim() : f.type, domain: f.domain, status: 'Pending',
        adminName: f.adminName.trim(), adminEmail: f.adminEmail, adminPhone: '', practices: ['c1'], created: new Date().toISOString(), activated: null, lastActivity: null, invitedBy: 'Dr. Priya Raman',
      };
      onInvited(c);
      onOpenChange(false);
      toast.success(`Invitation sent to ${c.adminEmail}`);
      setCreds({ email: c.adminEmail, password: tempPassword(c.adminEmail) });
    }, 700);
  };

  const submit = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = 'Enter the company name.';
    if (!DOMAIN_RE.test(f.domain)) e.domain = 'Enter a domain like mercerlaw.com (no @ or https).';
    if (f.type === 'Other' && !f.other.trim()) e.other = 'Say what kind of company this is.';
    if (!f.adminName.trim()) e.adminName = 'Enter the administrator name.';
    if (!EMAIL_RE.test(f.adminEmail)) e.adminEmail = 'Enter a valid email address.';
    setErr(e);
    if (Object.keys(e).length) return;
    const emailDomain = f.adminEmail.split('@')[1];
    if (emailDomain !== f.domain) {
      confirm({
        title: 'Email domain does not match',
        description: (
          <>
            <p>The administrator email ends in <span className="font-medium text-foreground">@{emailDomain}</span> but the company domain is <span className="font-medium text-foreground">{f.domain}</span>.</p>
            <p>Users added later must use {f.domain}. Send the invitation anyway?</p>
          </>
        ),
        confirmLabel: 'Send anyway',
        onConfirm: send,
      });
      return;
    }
    send();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Invite external company</DialogTitle>
            <DialogDescription>Give a law firm or partner access to your portal. Their administrator manages their own users.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Company</p>
              <Field label="Company name" required error={err.name}><Input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Mercer & Associates" /></Field>
              <Field label="Company email domain" required error={err.domain} hint="Only people with this email domain can be added as users.">
                <Input value={f.domain} onChange={e => setF({ ...f, domain: e.target.value.toLowerCase().trim() })} placeholder="mercerlaw.com" />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Company type" required>
                  <Select value={f.type} onValueChange={type => setF({ ...f, type })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="Law firm">Law firm</SelectItem><SelectItem value="Other">Other</SelectItem></SelectContent>
                  </Select>
                </Field>
                {f.type === 'Other' && (
                  <Field label="Specify company type" required error={err.other}><Input value={f.other} onChange={e => setF({ ...f, other: e.target.value })} placeholder="Funding company" /></Field>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Company administrator</p>
              <Field label="Admin full name" required error={err.adminName}><Input value={f.adminName} onChange={e => setF({ ...f, adminName: e.target.value })} placeholder="Daniel Mercer" /></Field>
              <Field label="Admin email" required error={err.adminEmail} hint="Should match the company domain.">
                <Input type="email" value={f.adminEmail} onChange={e => setF({ ...f, adminEmail: e.target.value.toLowerCase().trim() })} placeholder="daniel@mercerlaw.com" />
              </Field>
            </div>
            <p className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" /> The administrator gets an email with a temporary password and must change it at first sign-in.
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={submit} disabled={busy}>{busy ? <Loader className="h-4 w-4" /> : <Send className="h-4 w-4" />} Send invitation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {node}
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="Company invited" />
    </>
  );
}

/* ================= List ================= */

export function ExternalCompaniesList({ live }: { live?: CompaniesLive } = {}) {
  const router = useRouter();
  const run = useLiveAction();
  const [companies, setCompanies] = React.useState<Row[]>(() => live?.companies ?? EXT_COMPANIES.map(withCounts));
  React.useEffect(() => { if (live) setCompanies(live.companies); }, [live]);
  const [statFilter, setStatFilter] = React.useState<CompanyStatus | 'All'>('All');
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);
  const update = (id: string, patch: Partial<PreviewCompany>) => setCompanies(cs => cs.map(c => (c.id === id ? { ...c, ...patch } : c)));
  const actions = useCompanyActions(update, live ? run : undefined, setCreds);

  const count = (s: CompanyStatus) => companies.filter(c => c.status === s).length;
  const data = statFilter === 'All' ? companies : companies.filter(c => c.status === statFilter);

  const columns = React.useMemo<ColumnDef<Row, any>[]>(
    () => [
      {
        accessorKey: 'name', header: 'Company', meta: { title: 'Company' },
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Building2 className="h-4 w-4" /></span>
            <div className="min-w-0">
              <Link href={P('medical', `/external-companies/${row.original.id}`)} onClick={e => e.stopPropagation()} className="font-medium hover:underline">{row.original.name}</Link>
              <p className="text-xs text-muted-foreground">ID: {(row.original as LiveCompany).companyId ?? row.original.id}</p>
            </div>
          </div>
        ),
      },
      { accessorKey: 'type', header: 'Type', meta: { title: 'Type' }, cell: ({ getValue }) => <Badge variant="outline">{getValue()}</Badge> },
      {
        accessorKey: 'adminName', header: 'Admin', meta: { title: 'Admin' },
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="text-sm">{row.original.adminName}</p>
            <p className="text-xs text-muted-foreground">{row.original.adminEmail}</p>
          </div>
        ),
      },
      { accessorKey: 'domain', header: 'Domain', meta: { title: 'Domain' }, cell: ({ getValue }) => <span className="font-mono text-xs text-slate-700">{getValue()}</span> },
      { accessorKey: 'status', header: 'Status', meta: { title: 'Status' }, cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      {
        accessorKey: 'active', header: 'Users', meta: { title: 'Users' },
        cell: ({ row }) => <span className="tabular text-sm"><span className="font-medium">{row.original.active}</span><span className="text-muted-foreground"> / {row.original.total} active</span></span>,
      },
      {
        accessorKey: 'created', header: 'Invited', meta: { title: 'Invited' },
        cell: ({ getValue }) => <span className="tabular text-sm text-muted-foreground">{fmtDate(getValue())}</span>,
      },
      {
        id: 'actions', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div onClick={e => e.stopPropagation()} className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${c.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem onClick={() => router.push(P('medical', `/external-companies/${c.id}`))}><Eye className="h-4 w-4" /> View details</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => router.push(P('medical', `/external-companies/${c.id}?tab=users`))}><Users className="h-4 w-4" /> View users</DropdownMenuItem>
                  <DropdownMenuItem asChild><a href={`mailto:${c.adminEmail}?subject=${encodeURIComponent('CaseMovers portal access')}`}><Mail className="h-4 w-4" /> Contact admin</a></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {c.status === 'Active' && !(c as LiveCompany).shared && <DropdownMenuItem onClick={() => actions.suspend(c)}><PauseCircle className="h-4 w-4" /> Suspend access</DropdownMenuItem>}
                  {(c.status === 'Suspended' || c.status === 'Revoked') && !(c as LiveCompany).shared && <DropdownMenuItem onClick={() => actions.activate(c)}><PlayCircle className="h-4 w-4" /> Activate access</DropdownMenuItem>}
                  {c.status === 'Pending' && c.adminEmail && <DropdownMenuItem onClick={() => actions.resend(c)}><Send className="h-4 w-4" /> Resend invitation</DropdownMenuItem>}
                  {c.status !== 'Revoked' && <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => actions.revoke(c)}><ShieldOff className="h-4 w-4" /> {(c as LiveCompany).shared ? 'Remove from practice' : 'Revoke access'}</DropdownMenuItem>}
                  {actions.remove && !(c as LiveCompany).shared && <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => actions.remove!(c)}><Trash2 className="h-4 w-4" /> Delete permanently</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live]
  );

  const stat = (label: string, s: CompanyStatus | 'All', value: number, icon: any, tone: any, hint: string) => (
    <div className={cn('rounded-xl', statFilter === s && s !== 'All' && 'ring-2 ring-secondary-400 ring-offset-2')}>
      <StatCard label={label} value={value} icon={icon} tone={tone} hint={statFilter === s && s !== 'All' ? 'Filtering the table. Click to clear' : hint} onClick={() => setStatFilter(statFilter === s ? 'All' : s)} />
    </div>
  );

  return (
    <div>
      <PageHeader
        title="External companies"
        description="Law firms and partners that have access to your cases and documents."
        actions={<Button onClick={() => setInviteOpen(true)}><Plus className="h-4 w-4" /> Invite company</Button>}
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stat('Total companies', 'All', companies.length, Building2, 'navy', 'Click a card to filter')}
        {stat('Active', 'Active', count('Active'), CheckCircle2, 'teal', 'Can sign in')}
        {stat('Pending invites', 'Pending', count('Pending'), Clock, 'amber', 'Admin has not signed in yet')}
        {stat('Suspended', 'Suspended', count('Suspended'), Ban, 'rose', `${count('Revoked')} revoked`)}
      </div>

      {statFilter !== 'All' && (
        <div className="mb-3 flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Showing</span>
          <Badge variant="brand" className="gap-1">{statFilter}<button onClick={() => setStatFilter('All')} aria-label="Clear status filter"><X className="h-3 w-3" /></button></Badge>
        </div>
      )}

      <DataTable
        data={data}
        columns={columns}
        getRowId={r => r.id}
        searchPlaceholder="Search by company, admin name or email…"
        searchColumns={['name', 'adminName', 'domain']}
        facets={[{ columnId: 'status', title: 'Status' }, { columnId: 'type', title: 'Type' }]}
        columnKinds={{ active: 'number', created: 'date' }}
        initialSorting={[{ id: 'name', desc: false }]}
        initialPageSize={10}
        onRowClick={r => router.push(P('medical', `/external-companies/${r.id}`))}
        storageKey="preview-medical-companies"
        emptyTitle="No companies yet"
        emptyDescription="Invite a law firm or partner to give them access to their cases."
        emptyAction={<Button size="sm" onClick={() => setInviteOpen(true)}><Plus className="h-4 w-4" /> Invite your first company</Button>}
      />

      <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> Company-based access: each company sees only the cases linked to it, and only people with the company email domain can be added.
      </p>

      <InviteCompanyDialog open={inviteOpen} onOpenChange={setInviteOpen} onInvited={c => setCompanies(cs => [withCounts(c), ...cs])} live={!!live} />
      {actions.node}
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="Invitation renewed" />
    </div>
  );
}

/* ================= Detail ================= */

export function ExternalCompanyDetail({ id, live }: { id: string; live?: CompanyDetailLive }) {
  const search = useSearchParams();
  const router = useRouter();
  const run = useLiveAction();
  const [company, setCompany] = React.useState<PreviewCompany>(() => live?.company ?? companyById(id)!);
  const [members, setMembers] = React.useState<CompanyMember[]>(() => live?.members ?? companyMembers(id));
  React.useEffect(() => { if (live) { setCompany(live.company); setMembers(live.members); } }, [live]);
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);
  const [adminOpen, setAdminOpen] = React.useState(false);
  const lc = live?.company;
  const [tab, setTab] = React.useState(search?.get('tab') || 'users');
  const [activityUser, setActivityUser] = React.useState('all');
  const [drawer, setDrawer] = React.useState<CompanyMember | null>(null);
  const [confirm, confirmNode] = useConfirm();
  const actions = useCompanyActions((_, patch) => setCompany(c => ({ ...c, ...patch })), live ? run : undefined, setCreds);

  const admin = members.find(m => m.isAdmin);
  const active = members.filter(m => m.status === 'Active').length;

  const activity = React.useMemo(
    () =>
      live ? live.activity : LOGS.filter((_, i) => i % 3 === 0).slice(0, 60).map((l, i) => {
        const m = members[i % members.length];
        return { ...l, user: m.name, email: m.email, memberId: m.id };
      }),
    [members, live]
  );
  const shownActivity = activityUser === 'all' ? activity : activity.filter(a => a.memberId === activityUser);

  const revoke = (m: CompanyMember) =>
    confirm({
      title: `Revoke access for ${m.name}?`,
      description: 'They are signed out of the portal and the Chrome extension within a minute. You can restore access later.',
      confirmLabel: 'Revoke access',
      destructive: true,
      onConfirm: () => {
        if (live) { run(`/users/${encodeURIComponent(m.id)}`, 'PATCH', { type: m.memberType, action: 'revoke' }, `Access revoked for ${m.name}`); return; }
        setMembers(ms => ms.map(x => (x.id === m.id ? { ...x, status: 'Revoked' } : x))); toast.success(`Access revoked for ${m.name}`);
      },
    });
  const makeAdmin = (m: CompanyMember) =>
    confirm({
      title: `Make ${m.name} the company admin?`,
      description: `${m.name} will manage this company's users. ${company.adminName || 'The current admin'} becomes a regular user.`,
      confirmLabel: 'Make admin',
      onConfirm: () => { run(coPath(company.id), 'PATCH', { action: 'set_admin', email: m.email }, `${m.name} is now the company admin`); },
    });

  const memberColumns = React.useMemo<ColumnDef<CompanyMember, any>[]>(
    () => [
      {
        accessorKey: 'name', header: 'User', meta: { title: 'User' },
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar name={row.original.name} />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 font-medium">{row.original.name} {row.original.isAdmin && <Badge variant="info">Admin</Badge>}</p>
              <p className="text-xs text-muted-foreground">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      { accessorKey: 'role', header: 'Role', meta: { title: 'Role' }, cell: ({ getValue }) => <Badge variant="outline">{getValue()}</Badge> },
      { accessorKey: 'status', header: 'Status', meta: { title: 'Status' }, cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      {
        accessorKey: 'lastLogin', header: 'Last sign-in', meta: { title: 'Last sign-in' },
        sortingFn: (a, b) => (a.original.lastLogin || '').localeCompare(b.original.lastLogin || ''),
        cell: ({ getValue }) => <span className="tabular text-sm text-muted-foreground">{getValue() ? fmtDateTime(getValue()) : 'Never'}</span>,
      },
      {
        accessorKey: 'logins', header: 'Activity', meta: { title: 'Activity' },
        cell: ({ row }) => <span className="tabular text-sm text-muted-foreground">{row.original.logins} sign-ins · {row.original.docs} docs</span>,
      },
      {
        id: 'actions', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const m = row.original;
          return (
            <div onClick={e => e.stopPropagation()} className="text-right">
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${m.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem onClick={() => setDrawer(m)}><Eye className="h-4 w-4" /> View details</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { setActivityUser(m.id); setTab('activity'); }}><Activity className="h-4 w-4" /> View activity</DropdownMenuItem>
                  {live && !lc?.shared && !m.isAdmin && m.memberType === 'external' && m.status === 'Active' && <DropdownMenuItem onClick={() => makeAdmin(m)}><Crown className="h-4 w-4" /> Make company admin</DropdownMenuItem>}
                  {!m.isAdmin && m.status === 'Active' && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => revoke(m)}><ShieldOff className="h-4 w-4" /> Revoke access</DropdownMenuItem>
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
    [live, lc?.shared, company.adminName]
  );

  const activityColumns = React.useMemo<ColumnDef<(typeof activity)[number], any>[]>(
    () => [
      { accessorKey: 'at', header: 'When', meta: { title: 'When' }, cell: ({ getValue }) => <span className="tabular whitespace-nowrap text-sm text-muted-foreground">{fmtDateTime(getValue())}</span> },
      { accessorKey: 'user', header: 'User', meta: { title: 'User' }, cell: ({ row }) => <div><p className="font-medium">{row.original.user}</p><p className="text-xs text-muted-foreground">{row.original.email}</p></div> },
      { accessorKey: 'action', header: 'Action', meta: { title: 'Action' } },
      { accessorKey: 'category', header: 'Category', meta: { title: 'Category' }, cell: ({ getValue }) => <Badge variant={getValue() === 'PHI access' ? 'warning' : 'neutral'}>{getValue()}</Badge> },
      { accessorKey: 'ip', header: 'IP address', meta: { title: 'IP address' }, cell: ({ getValue }) => <span className="font-mono text-xs">{getValue()}</span> },
      { accessorKey: 'result', header: 'Result', meta: { title: 'Result' }, cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
    ],
    []
  );

  return (
    <div>
      <BackLink href={P('medical', '/external-companies')}>Back to companies</BackLink>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{company.name} <StatusBadge value={company.status} /></span>}
        description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{company.domain}</span><Badge variant="outline">{company.type}</Badge></span>}
        actions={
          <>
            <Button variant="outline" asChild><a href={`mailto:${company.adminEmail}`}><Mail className="h-4 w-4" /> Contact admin</a></Button>
            {company.status === 'Active' && !lc?.shared && <Button variant="outline" onClick={() => actions.suspend(company)}><PauseCircle className="h-4 w-4" /> Suspend company</Button>}
            {(company.status === 'Suspended' || company.status === 'Revoked') && !lc?.shared && <Button onClick={() => actions.activate(company)}><PlayCircle className="h-4 w-4" /> Activate company</Button>}
            {company.status === 'Pending' && company.adminEmail && <Button variant="outline" onClick={() => actions.resend(company)}><Send className="h-4 w-4" /> Resend invitation</Button>}
            {live && company.status !== 'Revoked' && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More company actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {!lc?.shared && <DropdownMenuItem onClick={() => setAdminOpen(true)}><Crown className="h-4 w-4" /> {company.adminEmail ? 'Change company admin' : 'Add company admin'}</DropdownMenuItem>}
                  <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => actions.revoke(company)}><ShieldOff className="h-4 w-4" /> {lc?.shared ? 'Remove from practice' : 'Revoke access'}</DropdownMenuItem>
                  {!lc?.shared && actions.remove && <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => actions.remove!(company, () => router.push(P('medical', '/external-companies')))}><Trash2 className="h-4 w-4" /> Delete permanently</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-4 md:grid-cols-[2fr_1fr_1fr]">
        <div className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-surface">
          <Avatar name={company.adminName} className="h-11 w-11 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Crown className="h-3.5 w-3.5" /> Company administrator</p>
            <p className="font-medium">{company.adminName}</p>
            <p className="truncate text-sm text-muted-foreground">{company.adminEmail}</p>
          </div>
          {admin && <Button variant="ghost" size="sm" onClick={() => setDrawer(admin)}>Details</Button>}
        </div>
        <StatCard label="Active users" value={active} icon={CheckCircle2} tone="teal" onClick={() => setTab('users')} hint={lc?.shared ? 'Linked to your practice' : undefined} />
        <StatCard label="Total users" value={members.length} icon={Users} tone="slate" onClick={() => setTab('users')} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="users">Users ({members.length})</TabsTrigger>
          <TabsTrigger value="activity">Activity log</TabsTrigger>
          <TabsTrigger value="info">Company info</TabsTrigger>
        </TabsList>
        <TabsContent value="users" className="mt-4">
          <DataTable
            data={members}
            columns={memberColumns}
            getRowId={r => r.id}
            searchPlaceholder="Search users…"
            facets={[{ columnId: 'status', title: 'Status' }, { columnId: 'role', title: 'Role' }]}
            columnKinds={{ logins: 'number', lastLogin: 'date' }}
            initialPageSize={10}
            onRowClick={(m: CompanyMember) => setDrawer(m)}
            emptyTitle="No users yet"
            emptyDescription="No users have been added to this company yet."
          />
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          <DataTable
            data={shownActivity}
            columns={activityColumns}
            getRowId={r => r.id}
            searchPlaceholder="Search activity…"
            facets={[{ columnId: 'category', title: 'Category' }, { columnId: 'result', title: 'Result' }]}
            columnKinds={{ at: 'date' }}
            initialSorting={[{ id: 'at', desc: true }]}
            initialPageSize={10}
            toolbarLeft={
              <Select value={activityUser} onValueChange={setActivityUser}>
                <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Everyone in company</SelectItem>
                  {members.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            }
            emptyTitle="No activity to display"
            emptyDescription="Sign-ins, case views and downloads by this company show up here."
          />
        </TabsContent>
        <TabsContent value="info" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border bg-card p-5 shadow-surface">
              <p className="mb-2 text-[15px] font-semibold">Basic information</p>
              <InfoRow label="Company ID"><span className="font-mono text-xs">{lc?.companyId ?? company.id}</span></InfoRow>
              <InfoRow label="Company name">{company.name}</InfoRow>
              <InfoRow label="Email domain">{company.domain}</InfoRow>
              <InfoRow label="Type">{company.type}</InfoRow>
              <InfoRow label="Status"><StatusBadge value={company.status} /></InfoRow>
              {lc?.practiceNames && <InfoRow label="Practices">{lc.practiceNames.join(', ')}</InfoRow>}
            </div>
            <div className="rounded-xl border bg-card p-5 shadow-surface">
              <p className="mb-2 text-[15px] font-semibold">Timeline</p>
              <InfoRow label="Created">{fmtDate(company.created)}</InfoRow>
              <InfoRow label="Activated">{company.activated ? fmtDate(company.activated) : 'Not yet'}</InfoRow>
              <InfoRow label="Last activity">{company.lastActivity ? fmtDate(company.lastActivity) : 'None'}</InfoRow>
              <InfoRow label="Invited by">{company.invitedBy}</InfoRow>
            </div>
          </div>
          {lc && (
            <div className="mt-4 flex items-start justify-between gap-4 rounded-xl border bg-card p-5 shadow-surface">
              <div>
                <Label htmlFor="submit-case" className="text-[15px] font-semibold">Case submission</Label>
                <p className="mt-0.5 text-sm text-muted-foreground">Lets this company's users submit new cases to {lc.shared ? 'the practices it works with' : 'your practice'} from their portal.{lc.shared ? ' Shared with other practices, so only CaseMovers can change it.' : ''}</p>
              </div>
              <Switch
                id="submit-case"
                checked={lc.submitCase}
                disabled={lc.shared}
                onCheckedChange={v => { run(coPath(company.id), 'PATCH', { action: 'submit_case', enabled: v }, v ? 'Case submission turned on' : 'Case submission turned off'); }}
                aria-label="Case submission"
              />
            </div>
          )}
          <p className="mt-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0" /> Company access: only people with an @{company.domain} email can be added to this company, and they see only cases linked to it.
          </p>
        </TabsContent>
      </Tabs>

      <Sheet open={!!drawer} onOpenChange={o => !o && setDrawer(null)}>
        <SheetContent className="w-full sm:max-w-md">
          {drawer && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-3">
                  <Avatar name={drawer.name} className="h-11 w-11 text-sm" />
                  <div>
                    <SheetTitle>{drawer.name}</SheetTitle>
                    <SheetDescription>{drawer.email}</SheetDescription>
                  </div>
                </div>
              </SheetHeader>
              <div className="mt-6">
                <InfoRow label="Role">{drawer.role}</InfoRow>
                <InfoRow label="Status"><StatusBadge value={drawer.status} /></InfoRow>
                <InfoRow label="Dashboard">{drawer.dashboard}</InfoRow>
                <InfoRow label="Two-step verification">{drawer.mfa ? <Badge variant="success">On</Badge> : <Badge variant="neutral">Off</Badge>}</InfoRow>
                <InfoRow label="Last sign-in">{drawer.lastLogin ? fmtDateTime(drawer.lastLogin) : 'Never'}</InfoRow>
                <InfoRow label="Sign-ins">{drawer.logins}</InfoRow>
                <InfoRow label="Documents viewed">{drawer.docs}</InfoRow>
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => { setActivityUser(drawer.id); setTab('activity'); setDrawer(null); }}><Activity className="h-4 w-4" /> View activity</Button>
                <Button variant="outline" asChild><a href={`mailto:${drawer.email}`}><Mail className="h-4 w-4" /> Email</a></Button>
                {!drawer.isAdmin && drawer.status === 'Active' && (
                  <Button variant="outline" className="text-rose-700" onClick={() => { const m = drawer; setDrawer(null); revoke(m); }}><ShieldOff className="h-4 w-4" /> Revoke access</Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      {confirmNode}
      {actions.node}
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="New temporary password" />
      {live && <SetAdminDialog company={adminOpen ? { id: company.id, name: company.name, domain: company.domain } : null} onClose={() => setAdminOpen(false)} onDone={r => r.tempPassword && setCreds({ email: r.email, password: r.tempPassword })} />}
    </div>
  );
}
