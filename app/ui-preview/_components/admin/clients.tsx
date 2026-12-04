'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Building2, Users, UserRound, Link2, Plus, MoreHorizontal, Settings2, ShieldCheck, ShieldOff, Power, PowerOff, Download, CheckCircle2,
  Clock, CircleSlash, ChevronDown, Check, ChevronLeft, ChevronRight, Mail, Phone, MapPin, Globe, Activity, Info, X, ExternalLink, Puzzle, Eye, Lock, LockOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { CLIENTS, EMR_OPTIONS, OAUTH_APPS, SPECIALTIES, type ClientStatus, type PreviewClient } from '../../_mock/admin';
import { LOGS, USERS, fmtDate, fmtDateTime, initials } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { CredentialsDialog, Field, InfoRow, StatusBadge, downloadCsv, tempPassword, useConfirm } from './shared';
import { liveFetch, useLiveAction } from '../live-api';
import { openLivePreview } from '../users/live-preview';
import type { ClientDrawerData, LiveClient } from '@/lib/v2/repo/clients-types';

const STATUS_OPTIONS: ClientStatus[] = ['Active', 'Inactive', 'Pending setup', 'Invited'];

function MondayChip({ c }: { c: PreviewClient }) {
  const icon = c.monday === 'Connected' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : c.monday === 'Pending' ? <Clock className="h-3.5 w-3.5 text-amber-600" /> : <CircleSlash className="h-3.5 w-3.5 text-slate-400" />;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1.5 text-sm">
          {icon}
          <span className={cn(c.monday === 'Connected' ? 'text-foreground' : 'text-muted-foreground')}>{c.monday}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {c.monday === 'Connected' ? `${c.boards} boards · last sync ${fmtDateTime(c.lastSync!)}` : c.monday === 'Pending' ? 'API key not saved yet' : 'No Monday.com API key'}
      </TooltipContent>
    </Tooltip>
  );
}

/** Live rows carry the practice sign-in lock (lib/v2/repo/clients.ts LiveClientRow). */
const lockedOf = (c: PreviewClient) => c as PreviewClient & { locked?: boolean; lockedBy?: string | null; lockReason?: string | null };

export function ClientsPage({ live }: { live?: { clients: LiveClient[] } }) {
  const router = useRouter();
  const [clients, setClients] = React.useState<PreviewClient[]>(live?.clients ?? CLIENTS);
  const run = useLiveAction();
  React.useEffect(() => {
    if (!live) return;
    setClients(live.clients);
    setDetail(d => (d ? live.clients.find(c => c.id === d.id) ?? null : d));
  }, [live]);
  const [statFilter, setStatFilter] = React.useState<'all' | 'active' | 'monday'>('all');
  const [addOpen, setAddOpen] = React.useState(false);
  const [detail, setDetail] = React.useState<PreviewClient | null>(null);
  const [mfaFor, setMfaFor] = React.useState<PreviewClient | null>(null);
  const [creds, setCreds] = React.useState<{ email: string; password: string } | null>(null);
  const [confirm, confirmNode] = useConfirm();

  const update = (ids: string[], patch: Partial<PreviewClient>) => {
    setClients(cs => cs.map(c => (ids.includes(c.id) ? { ...c, ...patch } : c)));
    setDetail(d => (d && ids.includes(d.id) ? { ...d, ...patch } : d));
  };

  const askDeactivate = (list: PreviewClient[], clear?: () => void) =>
    confirm({
      title: list.length === 1 ? 'Deactivate client account?' : `Deactivate ${list.length} client accounts?`,
      destructive: true,
      confirmLabel: 'Deactivate account' + (list.length > 1 ? 's' : ''),
      description: (
        <>
          <p>This immediately blocks access to the portal and the extension for everyone at {list.length === 1 ? 'this practice' : 'these practices'}.</p>
          <div className="rounded-lg border bg-slate-50 p-3 text-foreground">
            {list.slice(0, 4).map(c => (
              <p key={c.id} className="text-sm"><span className="font-medium">{c.name}</span> <span className="text-muted-foreground">· {c.email}</span></p>
            ))}
            {list.length > 4 && <p className="text-xs text-muted-foreground">and {list.length - 4} more</p>}
          </div>
          <p className="flex items-start gap-1.5 text-xs"><Info className="mt-0.5 h-3.5 w-3.5" /> The account can be reactivated later. All data is kept.</p>
        </>
      ),
      onConfirm: async () => {
        if (live) {
          const r = await run('/clients/status', 'POST', { ids: list.map(c => c.id), active: false }, list.length === 1 ? `${list[0].name} deactivated. Their sessions were signed out.` : `${list.length} clients deactivated`);
          if (r) clear?.();
          return;
        }
        update(list.map(c => c.id), { status: 'Inactive' });
        clear?.();
        toast.success(list.length === 1 ? `${list[0].name} deactivated. Notification email sent.` : `${list.length} clients deactivated`);
      },
    });

  const reactivate = async (list: PreviewClient[], clear?: () => void) => {
    if (live) {
      const r = await run('/clients/status', 'POST', { ids: list.map(c => c.id), active: true }, list.length === 1 ? `${list[0].name} reactivated` : `${list.length} clients reactivated`);
      if (r) clear?.();
      return;
    }
    update(list.map(c => c.id), { status: 'Active' });
    clear?.();
    toast.success(list.length === 1 ? `${list[0].name} reactivated. Notification email sent.` : `${list.length} clients reactivated`);
  };

  const shown = statFilter === 'active' ? clients.filter(c => c.status === 'Active') : statFilter === 'monday' ? clients.filter(c => c.monday === 'Connected') : clients;
  const totals = {
    all: clients.length,
    active: clients.filter(c => c.status === 'Active').length,
    users: clients.reduce((a, c) => a + c.users, 0),
    patients: clients.reduce((a, c) => a + c.patients, 0),
    monday: clients.filter(c => c.monday === 'Connected').length,
    boards: clients.reduce((a, c) => a + c.boards, 0),
  };

  const columns = React.useMemo<ColumnDef<PreviewClient, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Practice',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary-50 text-xs font-semibold text-secondary-700">{initials(row.original.name)}</span>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{row.original.name}</p>
              <p className="text-xs text-muted-foreground">{row.original.type}</p>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Contact',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate text-sm">{row.original.contactName}</p>
            <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      { accessorKey: 'monday', header: 'Monday.com', cell: ({ row }) => <MondayChip c={row.original} /> },
      {
        accessorKey: 'status', header: 'Status',
        cell: ({ row }) => (
          <span className="flex flex-wrap items-center gap-1">
            <StatusBadge value={row.original.status} />
            {lockedOf(row.original).locked && <span title={lockedOf(row.original).lockReason || `Sign-in locked by ${lockedOf(row.original).lockedBy || 'an administrator'}`}><StatusBadge value="Locked" /></span>}
          </span>
        ),
      },
      {
        id: 'mfa',
        accessorFn: r => (r.mfaEnabled ? 'Enabled' : 'Disabled'),
        header: '2FA',
        cell: ({ getValue }) => (getValue() === 'Enabled' ? <Badge variant="success"><ShieldCheck className="h-3 w-3" /> Enabled</Badge> : <Badge variant="neutral">Disabled</Badge>),
      },
      { accessorKey: 'users', header: 'Users', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
      { accessorKey: 'patients', header: 'Patients', cell: ({ getValue }) => <span className="tabular">{getValue().toLocaleString()}</span> },
      { accessorKey: 'created', header: 'Created', cell: ({ getValue }) => <span className="tabular text-muted-foreground">{fmtDate(getValue())}</span> },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
              <Button variant="outline" size="sm" asChild>
                <Link href={P('admin', `/clients/${c.id}/settings`)}><Settings2 className="h-3.5 w-3.5" /> Settings</Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${c.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem onClick={() => setDetail(c)}><Info className="h-4 w-4" /> View details</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => router.push(P('admin', `/clients/${c.id}/settings`))}><Settings2 className="h-4 w-4" /> Dashboard settings</DropdownMenuItem>
                  {c.status === 'Active' && (
                    <DropdownMenuItem onClick={() => setMfaFor(c)}><ShieldCheck className="h-4 w-4" /> {c.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => router.push(P('admin', `/logs?practice=${c.id}`))}><Activity className="h-4 w-4" /> View activity</DropdownMenuItem>
                  {live && c.status === 'Active' && !lockedOf(c).locked && <DropdownMenuItem onClick={() => void openLivePreview('practice', c.id, c.name)}><Eye className="h-4 w-4" /> Live preview</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  {live && (lockedOf(c).locked
                    ? <DropdownMenuItem onClick={() => void run(`/users/${encodeURIComponent(c.id)}/lock`, 'POST', { type: 'practice', lock: false }, `${c.name} can sign in again`)}><LockOpen className="h-4 w-4" /> Unlock practice sign-in</DropdownMenuItem>
                    : <DropdownMenuItem onClick={() => confirm({ title: `Lock sign-in for ${c.name}?`, confirmLabel: 'Lock', destructive: true, description: <><p>The practice account ({c.email}) is signed out now and cannot sign in until unlocked.</p><p>Their staff accounts are not affected. To block everyone, deactivate the client instead.</p></>, onConfirm: () => void run(`/users/${encodeURIComponent(c.id)}/lock`, 'POST', { type: 'practice', lock: true }, `Sign-in locked for ${c.name}`) })}><Lock className="h-4 w-4" /> Lock practice sign-in</DropdownMenuItem>)}
                  {c.status === 'Inactive' ? (
                    <DropdownMenuItem onClick={() => reactivate([c])}><Power className="h-4 w-4" /> Reactivate client</DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => askDeactivate([c])}><PowerOff className="h-4 w-4" /> Deactivate client</DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <TooltipProvider delayDuration={200}>
      <PageHeader
        title="Clients"
        description="Medical practices on CaseMovers. Invite a practice, connect its Monday.com account and choose what its people see."
        actions={
          <>
            <Button variant="outline" onClick={() => downloadCsv('clients.csv', ['Practice', 'Contact', 'Email', 'Status', 'Monday', '2FA', 'Users', 'Patients'], clients.map(c => [c.name, c.contactName, c.email, c.status, c.monday, c.mfaEnabled ? 'Enabled' : 'Disabled', c.users, c.patients]))}>
              <Download className="h-4 w-4" /> Export
            </Button>
            <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add client</Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Clients" value={totals.all} icon={Building2} tone="teal" hint={statFilter === 'all' ? `${totals.active} active` : 'Click to show all'} onClick={() => setStatFilter('all')} />
        <StatCard label="Active clients" value={totals.active} icon={CheckCircle2} hint={statFilter === 'active' ? 'Filter on · click again to clear' : 'Click to filter'} onClick={() => setStatFilter(s => (s === 'active' ? 'all' : 'active'))} />
        <StatCard label="Users across clients" value={totals.users} icon={Users} tone="slate" hint={`${totals.patients.toLocaleString()} patients`} href={P('admin', '/users')} />
        <StatCard label="Connected to Monday.com" value={totals.monday} icon={Link2} tone="amber" hint={statFilter === 'monday' ? 'Filter on · click again to clear' : `${totals.boards} boards selected`} onClick={() => setStatFilter(s => (s === 'monday' ? 'all' : 'monday'))} />
      </div>

      <DataTable
        data={shown}
        columns={columns}
        getRowId={r => r.id}
        storageKey="preview-admin-clients"
        searchPlaceholder="Search by practice, contact or email…"
        searchColumns={['name', 'email']}
        facets={[
          { columnId: 'status', title: 'Status' },
          { columnId: 'monday', title: 'Monday.com' },
          { columnId: 'mfa', title: '2FA' },
        ]}
        columnKinds={{ users: 'number', patients: 'number', created: 'date' }}
        initialSorting={[{ id: 'name', desc: false }]}
        enableRowSelection
        onRowClick={c => setDetail(c)}
        toolbarLeft={
          statFilter !== 'all' ? (
            <Badge variant="brand" className="h-8 gap-1.5 px-2.5">
              {statFilter === 'active' ? 'Active only' : 'Monday connected'}
              <button onClick={() => setStatFilter('all')} aria-label="Remove card filter"><X className="h-3 w-3" /></button>
            </Badge>
          ) : null
        }
        bulkActions={(rows, clear) => (
          <>
            <Button size="sm" variant="outline" onClick={() => reactivate(rows.filter(r => r.status === 'Inactive'), clear)} disabled={!rows.some(r => r.status === 'Inactive')}>
              <Power className="h-3.5 w-3.5" /> Activate
            </Button>
            <Button size="sm" variant="outline" className="text-rose-700" onClick={() => askDeactivate(rows.filter(r => r.status !== 'Inactive'), clear)} disabled={!rows.some(r => r.status !== 'Inactive')}>
              <PowerOff className="h-3.5 w-3.5" /> Deactivate
            </Button>
            <Button size="sm" variant="outline" onClick={() => { downloadCsv('clients-selected.csv', ['Practice', 'Email', 'Status'], rows.map(r => [r.name, r.email, r.status])); clear(); }}>
              <Download className="h-3.5 w-3.5" /> Export
            </Button>
          </>
        )}
        emptyTitle="No clients yet"
        emptyDescription="Add the first medical practice to get started."
        emptyAction={<Button size="sm" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add client</Button>}
      />

      <AddClientDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onLiveCreate={live ? async body => {
          const r = await run<{ id: string; email: string; password: string }>('/clients', 'POST', body, 'Client created. Share the sign-in details below.');
          if (r) setCreds({ email: r.email, password: r.password });
          return !!r;
        } : undefined}
        onCreate={c => {
          setClients(cs => [c, ...cs]);
          toast.success('Client invitation sent');
          setCreds({ email: c.email, password: tempPassword(c.email) });
        }}
      />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="Client created" />
      <ClientDrawer
        live={!!live}
        client={detail}
        onClose={() => setDetail(null)}
        onManage2fa={c => setMfaFor(c)}
        onDeactivate={c => askDeactivate([c])}
        onReactivate={c => reactivate([c])}
      />
      <TwoFactorDialog
        client={mfaFor}
        onClose={() => setMfaFor(null)}
        onSave={async (c, phone) => {
          if (live) {
            await run(`/clients/${encodeURIComponent(c.id)}/mfa`, 'PUT', { phone }, phone ? `2FA is on for ${c.name}. They will get an SMS code at their next sign-in.` : `2FA turned off for ${c.name}`);
            return;
          }
          update([c.id], { mfaEnabled: !!phone, mfaPhone: phone || c.mfaPhone });
          toast.success(phone ? `2FA is on for ${c.name}. They will get an SMS code at their next sign-in.` : `2FA turned off for ${c.name}`);
        }}
      />
      {confirmNode}
    </TooltipProvider>
  );
}

/* ================= Add client: 3-step wizard ================= */

const STEPS = ['Practice', 'Contact', 'Systems', 'Review'];

function AddClientDialog({ open, onOpenChange, onCreate, onLiveCreate }: { open: boolean; onOpenChange: (o: boolean) => void; onCreate: (c: PreviewClient) => void; onLiveCreate?: (body: Record<string, unknown>) => Promise<boolean> }) {
  const blank = { name: '', type: 'Medical practice', otherType: '', email: '', phone: '', website: '', address: '', emr: '', specialties: [] as string[] };
  const [f, setF] = React.useState(blank);
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const set = (k: keyof typeof blank, v: any) => setF(x => ({ ...x, [k]: v }));

  React.useEffect(() => {
    if (open) {
      setF(blank);
      setStep(0);
      setErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!f.name.trim()) e.name = 'Enter the practice name';
      if (f.type === 'Other' && !f.otherType.trim()) e.otherType = 'Say what kind of client this is';
    }
    if (s === 1) {
      if (!f.email.trim()) e.email = 'Enter the practice email';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = 'Enter a valid email address';
      if (f.website && !/^https?:\/\/.+\..+/.test(f.website)) e.website = 'Start with https://';
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const next = () => validate(step) && setStep(s => Math.min(3, s + 1));
  const submit = async () => {
    setBusy(true);
    if (onLiveCreate) {
      const ok = await onLiveCreate({ name: f.name.trim(), type: f.type === 'Other' ? f.otherType.trim() : f.type, email: f.email.trim().toLowerCase(), phone: f.phone, website: f.website, address: f.address, emr: f.emr, specialties: f.specialties });
      setBusy(false);
      if (ok) onOpenChange(false);
      return;
    }
    setTimeout(() => {
      setBusy(false);
      onOpenChange(false);
      const id = `cnew${Date.now() % 100000}`;
      onCreate({
        id, name: f.name.trim(), type: f.type === 'Other' ? f.otherType : f.type, status: 'Invited', contactName: f.name.trim(), email: f.email.trim().toLowerCase(),
        phone: f.phone, website: f.website, address: f.address, emr: f.emr || 'Not set', specialties: f.specialties, mfaEnabled: false, mfaPhone: '', monday: 'Not configured',
        lastSync: null, workspaceId: '', boards: 0, users: 0, patients: 0, created: new Date().toISOString(), invitedBy: 'Morgan Hale', lastLogin: null, totalLogins: 0,
        firstLogin: null, intakeSms: false, submitCase: false, extensionEnabled: false,
      });
    }, 700);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add client</DialogTitle>
          <DialogDescription>Add a medical practice. We email them a sign-in link and a temporary password.</DialogDescription>
        </DialogHeader>

        <ol className="flex items-center gap-2 text-xs">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => i < step && setStep(i)}
                className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular', i < step ? 'border-secondary-600 bg-secondary-600 text-white' : i === step ? 'border-primary bg-primary text-white' : 'bg-card text-muted-foreground')}
              >
                {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </button>
              <span className={cn('hidden sm:inline', i === step ? 'font-medium text-foreground' : 'text-muted-foreground')}>{s}</span>
              {i < STEPS.length - 1 && <span className="h-px flex-1 bg-border" />}
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.15 }} className="min-h-[230px] space-y-4">
            {step === 0 && (
              <>
                <Field label="Practice name" required error={errors.name}>
                  <Input value={f.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Northside Spine & Pain" autoFocus />
                </Field>
                <Field label="Client type" required>
                  <Select value={f.type} onValueChange={v => set('type', v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Medical practice">Medical practice</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                {f.type === 'Other' && (
                  <Field label="Specify the client type" required error={errors.otherType}>
                    <Input value={f.otherType} onChange={e => set('otherType', e.target.value)} placeholder="e.g. Imaging center" />
                  </Field>
                )}
              </>
            )}
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Practice email" required error={errors.email} className="sm:col-span-2" hint="The invitation goes to this address.">
                  <Input type="email" value={f.email} onChange={e => set('email', e.target.value)} placeholder="office@practice.com" />
                </Field>
                <Field label="Phone number">
                  <Input type="tel" value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="+1 (555) 000-0000" />
                </Field>
                <Field label="Website" error={errors.website}>
                  <Input type="url" value={f.website} onChange={e => set('website', e.target.value)} placeholder="https://" />
                </Field>
                <Field label="Address" className="sm:col-span-2">
                  <Textarea rows={2} value={f.address} onChange={e => set('address', e.target.value)} placeholder="Street, city, state, ZIP" />
                </Field>
              </div>
            )}
            {step === 2 && (
              <>
                <Field label="EMR system">
                  <Select value={f.emr} onValueChange={v => set('emr', v)}>
                    <SelectTrigger><SelectValue placeholder="Select the EMR they use" /></SelectTrigger>
                    <SelectContent className="max-h-72">
                      {EMR_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Specialties" hint="Pick all that apply.">
                  <SpecialtyPicker value={f.specialties} onChange={v => set('specialties', v)} />
                </Field>
              </>
            )}
            {step === 3 && (
              <div className="space-y-3">
                <div className="rounded-lg border px-4">
                  <InfoRow label="Practice">{f.name}</InfoRow>
                  <InfoRow label="Type">{f.type === 'Other' ? f.otherType : f.type}</InfoRow>
                  <InfoRow label="Email">{f.email}</InfoRow>
                  <InfoRow label="Phone">{f.phone || '—'}</InfoRow>
                  <InfoRow label="EMR">{f.emr || '—'}</InfoRow>
                  <InfoRow label="Specialties">{f.specialties.join(', ') || '—'}</InfoRow>
                </div>
                <p className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0" /> We send an invitation with a temporary password. They must change it the first time they sign in. You also see the password once after this step.
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => (step ? setStep(s => s - 1) : onOpenChange(false))}>
            {step ? <><ChevronLeft className="h-4 w-4" /> Back</> : 'Cancel'}
          </Button>
          {step < 3 ? (
            <Button onClick={next}>Continue <ChevronRight className="h-4 w-4" /></Button>
          ) : (
            <Button onClick={submit} disabled={busy}>{busy ? 'Sending…' : 'Add client and send invitation'}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SpecialtyPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = React.useState('');
  const toggle = (s: string) => onChange(value.includes(s) ? value.filter(x => x !== s) : [...value, s]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-between font-normal">
          <span className="flex min-w-0 items-center gap-1">
            {value.length === 0 ? <span className="text-muted-foreground">Select specialties</span> : (
              <>
                {value.slice(0, 2).map(v => <Badge key={v} variant="neutral">{v}</Badge>)}
                {value.length > 2 && <span className="text-xs text-muted-foreground">+{value.length - 2} more</span>}
              </>
            )}
          </span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-2" align="start">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search specialties" className="mb-2 h-8" />
        <div className="max-h-56 overflow-y-auto">
          {SPECIALTIES.filter(s => s.toLowerCase().includes(q.toLowerCase())).map(s => (
            <label key={s} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
              <Checkbox checked={value.includes(s)} onCheckedChange={() => toggle(s)} /> {s}
            </label>
          ))}
        </div>
        {value.length > 0 && (
          <div className="mt-2 flex justify-between border-t pt-2 text-xs">
            <span className="text-muted-foreground">{value.length} selected</span>
            <button className="text-blue-700 hover:underline" onClick={() => onChange([])}>Clear</button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/* ================= 2FA dialog ================= */

function TwoFactorDialog({ client, onClose, onSave }: { client: PreviewClient | null; onClose: () => void; onSave: (c: PreviewClient, phone: string | null) => void }) {
  const [phone, setPhone] = React.useState('');
  const [err, setErr] = React.useState('');
  React.useEffect(() => {
    setPhone(client?.mfaEnabled ? client.mfaPhone : '');
    setErr('');
  }, [client]);
  if (!client) return null;
  const save = () => {
    const digits = phone.replace(/[^\d+]/g, '');
    if (digits.length < 10) return setErr('Enter at least 10 digits, starting with the country code (for example +1).');
    onSave(client, digits.startsWith('+') ? digits : `+${digits}`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{client.mfaEnabled ? 'Manage two-step verification' : 'Turn on two-step verification'}</DialogTitle>
          <DialogDescription>An SMS code will be asked for when someone signs in to this practice account from a new device.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-lg border bg-slate-50 p-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary-50 text-xs font-semibold text-secondary-700">{initials(client.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{client.name}</p>
            <p className="truncate text-xs text-muted-foreground">{client.email}</p>
          </div>
          <Badge variant="info">{client.type}</Badge>
          {client.mfaEnabled && <Badge variant="success">2FA on</Badge>}
        </div>
        <Field label="Mobile number" required error={err} hint="Include the country code, for example +1 for the US.">
          <Input type="tel" value={phone} onChange={e => { setPhone(e.target.value); setErr(''); }} placeholder="+1 404 555 0134" />
        </Field>
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          {client.mfaEnabled && (
            <Button variant="outline" className="text-rose-700" onClick={() => { onSave(client, null); onClose(); }}>
              <ShieldOff className="h-4 w-4" /> Turn off 2FA
            </Button>
          )}
          <Button onClick={save} disabled={!phone.trim()}>{client.mfaEnabled ? 'Update 2FA' : 'Turn on 2FA'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ================= Client drawer ================= */

function ClientDrawer({ live, client, onClose, onManage2fa, onDeactivate, onReactivate }: { live?: boolean; client: PreviewClient | null; onClose: () => void; onManage2fa: (c: PreviewClient) => void; onDeactivate: (c: PreviewClient) => void; onReactivate: (c: PreviewClient) => void }) {
  const c = client;
  const [liveData, setLiveData] = React.useState<ClientDrawerData | null>(null);
  React.useEffect(() => {
    if (!live || !c) return;
    let stop = false;
    setLiveData(null);
    liveFetch<ClientDrawerData>(`/clients/${encodeURIComponent(c.id)}/drawer`).then(d => { if (!stop) setLiveData(d); }).catch(e => toast.error(e instanceof Error ? e.message : 'Could not load this practice.'));
    return () => { stop = true; };
  }, [live, c]);
  const users = React.useMemo(() => (live ? liveData?.users ?? [] : c ? USERS.filter(u => u.practiceId === c.id) : []), [c, live, liveData]);
  const logs = React.useMemo(() => (live ? liveData?.logs ?? [] : c ? LOGS.filter(l => l.practice === c.name).slice(0, 25) : []), [c, live, liveData]);
  const apps = live ? { length: liveData?.oauthApps ?? (c as LiveClient | null)?.oauthApps ?? 0 } : c ? OAUTH_APPS[c.id] || [] : [];
  const [userQ, setUserQ] = React.useState('');
  const filteredUsers = users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(userQ.toLowerCase()));

  return (
    <Sheet open={!!c} onOpenChange={o => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {c && (
          <>
            <SheetHeader className="space-y-3 text-left">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary-50 text-sm font-semibold text-secondary-700">{initials(c.name)}</span>
                <div className="min-w-0">
                  <SheetTitle className="flex flex-wrap items-center gap-2">{c.name} <StatusBadge value={c.status} /></SheetTitle>
                  <SheetDescription>{c.type} · added {fmtDate(c.created)} by {c.invitedBy}</SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" asChild><Link href={P('admin', `/clients/${c.id}/settings`)}><Settings2 className="h-3.5 w-3.5" /> Dashboard settings</Link></Button>
                {c.status === 'Active' && <Button size="sm" variant="outline" onClick={() => onManage2fa(c)}><ShieldCheck className="h-3.5 w-3.5" /> {c.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}</Button>}
                {c.status === 'Inactive' ? (
                  <Button size="sm" variant="outline" onClick={() => onReactivate(c)}><Power className="h-3.5 w-3.5" /> Reactivate</Button>
                ) : (
                  <Button size="sm" variant="outline" className="text-rose-700" onClick={() => onDeactivate(c)}><PowerOff className="h-3.5 w-3.5" /> Deactivate</Button>
                )}
              </div>
            </SheetHeader>

            <Tabs defaultValue="overview" className="mt-5">
              <TabsList className="w-full justify-start">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="users">Users <span className="ml-1 tabular text-muted-foreground">{users.length}</span></TabsTrigger>
                <TabsTrigger value="monday">Monday.com</TabsTrigger>
                <TabsTrigger value="activity">Activity</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className="rounded-lg border px-4">
                  <p className="pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Basic information</p>
                  <InfoRow label="Practice name">{c.name}</InfoRow>
                  <InfoRow label="Practice type">{c.type}</InfoRow>
                  <InfoRow label="Status"><StatusBadge value={c.status} /></InfoRow>
                  <InfoRow label="Email"><span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{c.email}</span></InfoRow>
                  <InfoRow label="Phone"><span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{c.phone}</span></InfoRow>
                  <InfoRow label="Website">{c.website ? <a className="inline-flex items-center gap-1.5 text-blue-700 hover:underline" href={c.website} target="_blank" rel="noreferrer"><Globe className="h-3.5 w-3.5" />{c.website.replace('https://', '')}</a> : '—'}</InfoRow>
                  <InfoRow label="Address"><span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-muted-foreground" />{c.address}</span></InfoRow>
                  <InfoRow label="EMR">{c.emr}</InfoRow>
                  <InfoRow label="Specialties">{c.specialties.join(', ')}</InfoRow>
                  <InfoRow label="2FA">{c.mfaEnabled ? <Badge variant="success">On · SMS</Badge> : <Badge variant="neutral">Off</Badge>}</InfoRow>
                </div>
                <div className="rounded-lg border px-4">
                  <p className="pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account activity</p>
                  <InfoRow label="Invited by">{c.invitedBy}</InfoRow>
                  <InfoRow label="Created">{fmtDate(c.created)}</InfoRow>
                  <InfoRow label="First sign-in">{c.firstLogin ? fmtDate(c.firstLogin) : 'Not yet'}</InfoRow>
                  <InfoRow label="Last sign-in">{c.lastLogin ? fmtDateTime(c.lastLogin) : 'Never'}</InfoRow>
                  <InfoRow label="Total sign-ins"><span className="tabular">{c.totalLogins.toLocaleString()}</span></InfoRow>
                </div>
              </TabsContent>

              <TabsContent value="users" className="space-y-3">
                <Input value={userQ} onChange={e => setUserQ(e.target.value)} placeholder="Search users of this practice" />
                {filteredUsers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">{users.length ? 'No users match.' : 'No users at this practice yet.'}</p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {filteredUsers.slice(0, 30).map(u => (
                      <li key={u.id} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">{initials(u.name)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{u.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{u.email} · {u.subRole}</p>
                        </div>
                        <StatusBadge value={u.status} />
                      </li>
                    ))}
                  </ul>
                )}
                <Button variant="outline" size="sm" asChild className="w-full"><Link href={P('admin', '/users')}>Open in All users <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
              </TabsContent>

              <TabsContent value="monday" className="space-y-4">
                <div className="rounded-lg border px-4">
                  <InfoRow label="Connection"><MondayChip c={c} /></InfoRow>
                  <InfoRow label="Last sync">{c.lastSync ? fmtDateTime(c.lastSync) : '—'}</InfoRow>
                  <InfoRow label="Workspace ID"><span className="font-mono text-xs">{c.workspaceId || '—'}</span></InfoRow>
                  <InfoRow label="Boards selected"><span className="tabular">{c.boards}</span></InfoRow>
                  <InfoRow label="Extension OAuth apps"><span className="inline-flex items-center gap-1.5"><Puzzle className="h-3.5 w-3.5 text-muted-foreground" />{apps.length || 'None'}</span></InfoRow>
                </div>
                <Button variant="outline" size="sm" asChild className="w-full"><Link href={P('admin', `/monday?client=${c.id}`)}>Open Monday.com configuration <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
              </TabsContent>

              <TabsContent value="activity">
                {logs.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">No recent activity for this practice.</p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {logs.map(l => (
                      <li key={l.id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                        <UserRound className="mt-0.5 h-4 w-4 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p><span className="font-medium">{l.user}</span> <span className="text-muted-foreground">{l.action.toLowerCase()}</span></p>
                          <p className="text-xs text-muted-foreground">{l.ip}</p>
                        </div>
                        <span className="shrink-0 text-xs tabular text-muted-foreground">{fmtDateTime(l.at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Button variant="outline" size="sm" asChild className="mt-3 w-full"><Link href={P('admin', `/logs?practice=${c.id}`)}>All activity for this practice <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
              </TabsContent>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
