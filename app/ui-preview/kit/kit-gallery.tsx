'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { Users, Building2, LayoutDashboard, Activity, Plus, Download, Trash2, Mail, MoreHorizontal } from 'lucide-react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard, EmptyState, Section } from '@/components/layout/page-kit';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DashboardFormModal } from '@/components/admin/dashboard-form-modal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { BrandLoader, Loader } from '@/components/ui/loader';
import { Skeleton } from '@/components/ui/skeleton';
import { DashboardLoadingScreen } from '@/components/dashboard/loading-screen';

type SampleUser = { id: string; name: string; email: string; type: string; practice: string; status: string; created: string };

const FIRST = ['Avery', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Quinn', 'Rowan', 'Skyler', 'Emerson', 'Hayden', 'Parker', 'Reese'];
const LAST = ['Lane', 'Park', 'Ellis', 'Hart', 'Brooks', 'Reyes', 'Shah', 'Okafor', 'Nguyen', 'Silva'];
const TYPES = ['Internal', 'External', 'Attorney', 'Company admin'];
const PRACTICES = ['Northside Spine', 'Lakeview Ortho', 'Harbor Pain Clinic'];
const STATUSES = ['Active', 'Invited', 'Disabled'];

const SAMPLE: SampleUser[] = Array.from({ length: 64 }, (_, i) => {
  const f = FIRST[i % FIRST.length];
  const l = LAST[(i * 7) % LAST.length];
  return {
    id: `u${i}`,
    name: `${f} ${l}`,
    email: `${f}.${l}${i}@example.com`.toLowerCase(),
    type: TYPES[(i * 3) % TYPES.length],
    practice: PRACTICES[i % PRACTICES.length],
    status: STATUSES[i % 7 === 0 ? 2 : i % 5 === 0 ? 1 : 0],
    created: new Date(2026, (i * 5) % 11, ((i * 11) % 27) + 1).toISOString(),
  };
});

const SAMPLE_BOARDS = [
  {
    id: '1001', name: 'Patients', boardSlug: 'patients',
    columns: [
      { id: 'name', name: 'Name', type: 'name' }, { id: 'status', name: 'Case Status', type: 'status' },
      { id: 'date4', name: 'Date of Injury', type: 'date' }, { id: 'email', name: 'Attorney Email', type: 'email' },
      { id: 'numbers', name: 'Total Charges', type: 'numbers' }, { id: 'files', name: 'Records', type: 'file' },
      { id: 'text', name: 'Insurance', type: 'text' },
    ],
  },
  {
    id: '1002', name: 'Appointments', boardSlug: 'appointments',
    columns: [
      { id: 'name', name: 'Appointment', type: 'name' }, { id: 'date', name: 'Visit Date', type: 'date' },
      { id: 'status', name: 'Visit Status', type: 'status' }, { id: 'numbers', name: 'Charges', type: 'numbers' },
      { id: 'connect', name: 'Patient', type: 'board_relation' },
    ],
  },
];

const statusVariant = (s: string) => (s === 'Active' ? 'success' : s === 'Invited' ? 'info' : 'neutral') as any;

export function UiPreview() {
  const [loading, setLoading] = React.useState(true);
  React.useEffect(() => {
    const t = setTimeout(() => setLoading(false), 900);
    return () => clearTimeout(t);
  }, []);

  const columns = React.useMemo<ColumnDef<SampleUser, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-secondary-100 to-blue-100 text-xs font-semibold text-primary">
              {row.original.name.split(' ').map(n => n[0]).join('')}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{row.original.name}</p>
              <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      { accessorKey: 'email', header: 'Email', meta: { title: 'Email' } },
      { accessorKey: 'type', header: 'User type' },
      { accessorKey: 'practice', header: 'Practice' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ getValue }) => <Badge variant={statusVariant(getValue())}>{getValue()}</Badge>,
      },
      {
        accessorKey: 'created',
        header: 'Created',
        cell: ({ getValue }) => <span className="tabular text-muted-foreground">{new Date(getValue()).toLocaleDateString()}</span>,
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: () => (
          <div className="flex justify-end" onClick={e => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>Edit settings</DropdownMenuItem>
                <DropdownMenuItem>Resend invite</DropdownMenuItem>
                <DropdownMenuItem className="text-destructive">Disable</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    []
  );

  const router = useRouter();
  return (
    <div
      className="flex min-h-screen bg-background"
      onClickCapture={e => {
        // Gallery only: the real sidebar links to /dashboard (needs sign-in), so send them to the matching preview page.
        const a = (e.target as HTMLElement).closest('a[href^="/dashboard"]') as HTMLAnchorElement | null;
        if (a) {
          e.preventDefault();
          e.stopPropagation();
          router.push(toPreviewHref(a.getAttribute('href') || '/dashboard'));
        }
      }}
    >
      <Sidebar userRole="medical" />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 p-6 lg:p-8">
          <PageHeader
            title="All users"
            description="Everyone who can sign in, across practices. Open a user to set their dashboard, boards and permissions."
            actions={
              <>
                <Button variant="outline">
                  <Download className="h-4 w-4" /> Export list
                </Button>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4" /> Add user
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add user</DialogTitle>
                      <DialogDescription>They get an email with a link to set their password.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-2">
                      <div className="grid gap-1.5">
                        <Label htmlFor="pv-name">Full name</Label>
                        <Input id="pv-name" placeholder="Jordan Park" />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor="pv-email">Email</Label>
                        <Input id="pv-email" type="email" placeholder="jordan@practice.com" />
                      </div>
                      <div className="grid gap-1.5">
                        <Label>User type</Label>
                        <Select defaultValue="Internal">
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox defaultChecked /> Send the invitation email now
                      </label>
                    </div>
                    <DialogFooter>
                      <Button variant="outline">Cancel</Button>
                      <Button>Add user</Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </>
            }
          />

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Total users" value="64" icon={Users} trend={{ value: 12, label: 'vs last month' }} spark={[30, 34, 33, 40, 45, 52, 58, 64]} loading={loading} />
            <StatCard label="Practices" value="3" icon={Building2} tone="teal" hint="All connected to Monday" loading={loading} />
            <StatCard label="Custom dashboards" value="11" icon={LayoutDashboard} tone="amber" spark={[4, 5, 5, 7, 8, 9, 11]} loading={loading} />
            <StatCard label="Sign-ins today" value="27" icon={Activity} tone="slate" trend={{ value: -4, label: 'vs yesterday' }} spark={[31, 29, 35, 28, 30, 28, 27]} loading={loading} />
          </div>

          <div className="mb-6 flex items-center justify-between rounded-xl border bg-card p-4 shadow-surface">
            <div>
              <p className="text-sm font-semibold">Dashboard builder with live preview</p>
              <p className="text-sm text-muted-foreground">Opens the real builder with two sample boards.</p>
            </div>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="secondary"><LayoutDashboard className="h-4 w-4" /> Open builder</Button>
              </DialogTrigger>
              <DashboardFormModal clientBoards={SAMPLE_BOARDS as any} clientId="preview" savingDashboard={false} onSave={() => {}} onCancel={() => {}} />
            </Dialog>
          </div>

          <Tabs defaultValue="all" className="space-y-4">
            <TabsList>
              <TabsTrigger value="all">All users</TabsTrigger>
              <TabsTrigger value="internal">Internal</TabsTrigger>
              <TabsTrigger value="external">External</TabsTrigger>
              <TabsTrigger value="empty">Empty state</TabsTrigger>
            </TabsList>
            <TabsContent value="all">
              <DataTable
                data={SAMPLE}
                columns={columns}
                getRowId={r => r.id}
                loading={loading}
                storageKey="ui-preview-users"
                searchPlaceholder="Search name or email…"
                searchColumns={['name', 'email']}
                facets={[
                  { columnId: 'type', title: 'User type' },
                  { columnId: 'status', title: 'Status' },
                  { columnId: 'practice', title: 'Practice' },
                ]}
                columnKinds={{ created: 'date' }}
                enableRowSelection
                initialSorting={[{ id: 'name', desc: false }]}
                bulkActions={(rows, clear) => (
                  <>
                    <Button size="sm" variant="outline"><Mail className="h-3.5 w-3.5" /> Resend invites</Button>
                    <Button size="sm" variant="outline"><LayoutDashboard className="h-3.5 w-3.5" /> Assign dashboard</Button>
                    <Button size="sm" variant="destructive" onClick={clear}><Trash2 className="h-3.5 w-3.5" /> Disable {rows.length}</Button>
                  </>
                )}
                onRowClick={() => {}}
              />
            </TabsContent>
            <TabsContent value="internal">
              <DataTable data={SAMPLE.filter(u => u.type === 'Internal')} columns={columns} getRowId={r => r.id} facets={[{ columnId: 'status', title: 'Status' }]} />
            </TabsContent>
            <TabsContent value="external">
              <DataTable data={SAMPLE.filter(u => u.type === 'External')} columns={columns} getRowId={r => r.id} />
            </TabsContent>
            <TabsContent value="empty">
              <EmptyState icon={Users} title="No users in this practice yet" description="Add the first user and choose which dashboard they see." action={<Button><Plus className="h-4 w-4" /> Add user</Button>} />
            </TabsContent>
          </Tabs>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Section id="pv-notify" title="Notifications" description="Which emails this practice receives.">
              <div className="space-y-4">
                {['Weekly activity report', 'New case submitted', 'Intake form completed'].map((l, i) => (
                  <div key={l} className="flex items-center justify-between">
                    <Label className="font-normal">{l}</Label>
                    <Switch defaultChecked={i !== 1} />
                  </div>
                ))}
              </div>
            </Section>
            <Section id="pv-badges" title="Status badges" description="One colour per meaning, everywhere.">
              <div className="flex flex-wrap gap-2">
                <Badge variant="success">Active</Badge>
                <Badge variant="info">Invited</Badge>
                <Badge variant="warning">Needs review</Badge>
                <Badge variant="destructive">Failed</Badge>
                <Badge variant="neutral">Disabled</Badge>
                <Badge variant="brand">Primary board</Badge>
                <Badge variant="outline">Draft</Badge>
              </div>
            </Section>
          </div>

          <Section id="pv-loading" title="Loading" description="One loading language across the app. No spinning rings." className="mt-8">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-background p-8">
                <BrandLoader label="Loading patients" />
                <p className="mt-2 text-xs text-muted-foreground">Page and panel loading</p>
              </div>
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl p-8" style={{ background: '#0F2240' }}>
                <BrandLoader label="Syncing with Monday.com" tone="dark" />
                <p className="mt-2 text-xs text-white/60">On dark surfaces</p>
              </div>
              <div className="flex flex-col justify-center gap-4 rounded-xl border bg-background p-8">
                <div className="flex flex-wrap gap-2">
                  <Button disabled><Loader /> Saving…</Button>
                  <Button variant="outline" disabled><Loader /> Refreshing</Button>
                  <Button variant="secondary" disabled><Loader className="h-3.5 w-3.5" /></Button>
                </div>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader className="text-secondary-500" /> Loading values</p>
                <p className="text-xs text-muted-foreground">Buttons and small spots</p>
              </div>
              <div className="space-y-3 self-start rounded-xl border bg-background p-6">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-24 w-full" />
                <p className="text-xs text-muted-foreground">Skeletons sweep instead of blinking</p>
              </div>
              <div className="lg:col-span-2">
                <DashboardLoadingScreen heading="Loading patient data" steps={[
                  { label: 'Fetching upcoming client appointments', threshold: 0 },
                  { label: 'Syncing medical records & treatment notes', threshold: 35 },
                  { label: 'Consolidating liens, bills & balances', threshold: 70 },
                  { label: 'Preparing patient details', threshold: 95 },
                ]} />
              </div>
            </div>
          </Section>
        </main>
      </div>
    </div>
  );
}

const PREVIEW_SECTIONS = new Set([
  'boards', 'clients', 'custom-dashboards', 'custom-reports', 'entity', 'extension-configs', 'external-companies',
  'intake-forms', 'law-firm-template', 'logs', 'manage-admins', 'monday', 'patients', 'profile', 'settings', 'submit-case', 'users',
]);
const PREVIEW_ROLES = new Set(['admin', 'medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin']);

/** /dashboard/medical/users -> /ui-preview/medical/users; unknown pages fall back to that role's home. */
function toPreviewHref(href: string) {
  const [path, query] = href.split('?');
  const parts = path.split('/').filter(Boolean).slice(1); // drop "dashboard"
  const role = PREVIEW_ROLES.has(parts[0]) ? parts[0] : 'medical';
  const rest = PREVIEW_ROLES.has(parts[0]) ? parts.slice(1) : parts;
  const target = rest.length && PREVIEW_SECTIONS.has(rest[0]) ? `/ui-preview/${role}/${rest.join('/')}` : `/ui-preview/${role}`;
  return query ? `${target}?${query}` : target;
}
