'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  LayoutDashboard, CheckCircle2, Users, Database, Plus, Upload, Download, Copy, Pencil, Trash2, MoreHorizontal, RefreshCw,
  LayoutGrid, Rows3, AlertTriangle, ChevronDown, Filter, ArrowRight, UserCog, Building2, Stethoscope, Briefcase, Scale, Inbox,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard, EmptyState } from '@/components/layout/page-kit';
import { PRACTICES, fmtDate } from '../../_mock/data';
import { P } from '../../_mock/nav';
import {
  ROLE_OPTIONS, boardsForPractice, customHolders, roleLabel, toFormData, type BuilderBoard, type SetupDashboard,
} from '../../_mock/setup';
import { readDashboards, writeDashboards } from '../../_mock/dashboard-store';
import { ConfirmDelete, Notice, Pager, PracticePicker, SearchBox, SortSelect, downloadFile, slug, usePaged } from './common';
import { useLiveAction } from '../live-api';
import type { LiveDashboards } from '@/lib/v2/repo/dashboards';

import { Loader } from '@/components/ui/loader';
const ROLE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  medical_practice: Stethoscope,
  internal_user: UserCog,
  external_user: Users,
  attorney: Scale,
  company_admin: Building2,
};

function subRoleText(d: SetupDashboard) {
  if (d.subRole === 'provider') return 'Provider';
  if (d.subRole === 'non-provider') return 'Non-provider';
  if (d.subRole === 'other') return `Others · ${d.customSubRole}`;
  return '';
}

export function CustomDashboardsPage({ role, live }: { role: 'admin' | 'medical'; live?: LiveDashboards }) {
  const isAdmin = role === 'admin';
  const params = useSearchParams();
  const run = useLiveAction();
  const [clientIdState, setClientIdState] = React.useState(isAdmin ? params.get('client') || 'c1' : 'c1');
  const clientId = live ? live.clientId : clientIdState;
  const [list, setList] = React.useState<SetupDashboard[]>(live?.list ?? []);
  React.useEffect(() => { if (live) setList(live.list); }, [live]);
  const [loading, setLoading] = React.useState(!live);
  const [tab, setTab] = React.useState(params.get('tab') || 'all');
  const [view, setView] = React.useState<'cards' | 'table'>('cards');
  const [q, setQ] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [sort, setSort] = React.useState('updated');
  const router = useRouter();
  const [toDelete, setToDelete] = React.useState<SetupDashboard | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const boards: BuilderBoard[] = React.useMemo(() => (live ? live.boards : boardsForPractice(clientId)), [live, clientId]);
  const practice = (live?.practices ?? PRACTICES).find(p => p.id === clientId);

  const loadedFor = React.useRef<string | null>(null);
  const load = React.useCallback((cid: string, announce = false) => {
    if (live) { router.refresh(); if (announce) toast.success('Boards reloaded'); return; }
    setLoading(true);
    const t = setTimeout(() => {
      setList(readDashboards(cid));
      loadedFor.current = cid;
      setLoading(false);
      const n = boardsForPractice(cid).length;
      if (n === 0) toast.info('This practice has no boards selected. Set up Monday.com boards first.');
      else if (announce) toast.success(`Loaded ${n} board${n === 1 ? '' : 's'}`);
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  React.useEffect(() => { if (!live) return load(clientId); }, [clientId, load, live]);
  // Keep list changes (toggle, duplicate, import, delete) so the builder page sees them.
  React.useEffect(() => {
    if (!live && !loading && loadedFor.current === clientId) writeDashboards(clientId, list);
  }, [list, loading, clientId, live]);
  const setClientId = (v: string) => {
    if (live) router.push(`${P(role, '/custom-dashboards')}?client=${encodeURIComponent(v)}`);
    else setClientIdState(v);
  };

  // Create and edit open the full-page builder.
  const base = P(role, '/custom-dashboards');
  const clientQs = isAdmin ? `?client=${clientId}` : '';
  const openBuilder = (d: SetupDashboard | null) => router.push(d ? `${base}/${encodeURIComponent(d.id)}/edit${clientQs}` : `${base}/new${clientQs}`);

  // Deep link ?edit=<id> opens the builder once loaded.
  const deepEdit = params.get('edit');
  React.useEffect(() => {
    if (!loading && deepEdit) {
      const d = list.find(x => x.id === deepEdit || x.id.startsWith(deepEdit));
      if (d) openBuilder(d);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const overlap = (d: SetupDashboard) => list.filter(o => o.id !== d.id && o.active && d.active && o.userRole === d.userRole && (o.subRole || '') === (d.subRole || '')).length;
  const sameName = (d: SetupDashboard) => list.filter(o => o.id !== d.id && o.name.trim().toLowerCase() === d.name.trim().toLowerCase()).length;

  const rolesPresent = ROLE_OPTIONS.filter(r => list.some(d => d.userRole === r.id));
  const holders = React.useMemo(() => (live ? live.holders : isAdmin ? customHolders(clientId) : []), [live, isAdmin, clientId]);

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    let out = list.filter(d => (tab === 'all' || d.userRole === tab) && (status === 'all' || (status === 'active' ? d.active : !d.active)));
    if (s) out = out.filter(d => [d.name, d.description, roleLabel(d.userRole), subRoleText(d)].join(' ').toLowerCase().includes(s));
    const by: Record<string, (a: SetupDashboard, b: SetupDashboard) => number> = {
      updated: (a, b) => b.updated.localeCompare(a.updated),
      name: (a, b) => a.name.localeCompare(b.name),
      used: (a, b) => b.usedBy - a.usedBy,
      boards: (a, b) => b.boardIds.length - a.boardIds.length,
    };
    return [...out].sort(by[sort]);
  }, [list, tab, status, q, sort]);
  const paged = usePaged(filtered, 6, `${tab}${status}${q}${sort}${clientId}`);

  const toggleActive = async (d: SetupDashboard) => {
    if (live) {
      await run(`/dashboards/${encodeURIComponent(d.id)}`, 'PATCH', { clientId, active: !d.active }, d.active ? 'Dashboard deactivated' : 'Dashboard activated');
      return;
    }
    setList(ls => ls.map(x => (x.id === d.id ? { ...x, active: !x.active } : x)));
    toast.success(d.active ? 'Dashboard deactivated' : 'Dashboard activated');
  };
  const duplicate = async (d: SetupDashboard) => {
    if (live) {
      await run('/dashboards', 'POST', { clientId, duplicateOf: d.id }, 'Dashboard duplicated. It starts inactive.');
      return;
    }
    const copy = { ...d, id: `${d.id}-copy-${Date.now()}`, name: `${d.name} (Copy)`, active: false, usedBy: 0, updated: '2026-12-02', updatedBy: 'Morgan Hale' };
    setList(ls => [copy, ...ls]);
    toast.success('Dashboard duplicated. It starts inactive.');
  };
  const exportJson = (d: SetupDashboard, clean: boolean) => {
    const data = live?.forms[d.id] ?? toFormData(d, boards);
    const payload = clean
      ? { name: data.name, description: data.description, userRole: data.userRole, subRole: data.subRole, boards: data.selectedBoards.map((id: string) => ({ board: boards.find(b => b.id === id)?.name, columns: data.boardConfigs[id] })), widgets: data.widgetsConfig.widgets.map((w: any) => ({ title: w.title, type: w.type, board: w.boardSlug })) }
      : { version: 1, exportedAt: new Date().toISOString(), practice: practice?.name, config: data };
    downloadFile(`${slug(d.name)}${clean ? '-for-ai' : ''}.json`, JSON.stringify(payload, null, 2));
    toast.success(clean ? 'Exported a clean copy for AI tools' : 'Dashboard exported');
  };
  const onImport = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      const cfg = json.config || json;
      if (!cfg.name) throw new Error('The file has no dashboard name.');
      const ids: string[] = (cfg.selectedBoards || []).filter((id: string) => boards.some(b => b.id === id));
      const dropped = (cfg.selectedBoards || []).length - ids.length;
      if (dropped > 0) toast.warning(`${dropped} board${dropped === 1 ? '' : 's'} in the file are not on this practice and were skipped.`);
      if (live) {
        const form = { ...cfg, name: `${cfg.name} (Imported)`, selectedBoards: ids };
        await run('/dashboards', 'POST', { clientId, form, active: false }, 'Dashboard imported. Review it, then activate when ready.');
        return;
      }
      const d: SetupDashboard = {
        id: `imp-${Date.now()}`, name: `${cfg.name} (Imported)`, description: cfg.description || '', userRole: cfg.userRole || 'internal_user', subRole: cfg.subRole || null, customSubRole: cfg.customSubRole || null,
        boardIds: ids, widgets: cfg.widgetsConfig?.widgets?.length || 0, active: false, updated: '2026-12-02', updatedBy: 'Morgan Hale', practiceId: clientId, usedBy: 0,
        details: ids.map(id => ({ boardId: id, visible: (cfg.boardConfigs?.[id] || []).length, editable: (cfg.editableColumns?.[id] || []).length, filtered: !!cfg.boardFilters?.[id] && cfg.boardFilters[id].filterType !== 'none' })),
      };
      setList(ls => [d, ...ls]);
      toast.success('Dashboard imported. Review it, then activate when ready.');
    } catch (e: any) {
      toast.error(e instanceof SyntaxError ? 'Could not read file - invalid JSON.' : e.message);
    }
  };
  const noBoards = !loading && boards.length === 0;
  const counts = { total: list.length, active: list.filter(d => d.active).length, roles: new Set(list.map(d => d.userRole)).size };

  const actions = (d: SetupDashboard, compact = false) => (
    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
      <label className="mr-1 flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
        <Switch checked={d.active} onCheckedChange={() => toggleActive(d)} aria-label={d.active ? 'Deactivate dashboard' : 'Activate dashboard'} />
        {!compact && (d.active ? 'Active' : 'Inactive')}
      </label>
      <Button variant="ghost" size="sm" onClick={() => openBuilder(d)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onClick={() => duplicate(d)}><Copy className="mr-2 h-4 w-4" /> Duplicate</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Export</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => exportJson(d, false)}><Download className="mr-2 h-4 w-4" /> Export JSON (full)</DropdownMenuItem>
          <DropdownMenuItem onClick={() => exportJson(d, true)}><Download className="mr-2 h-4 w-4" /> Export for AI (clean)</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => setToDelete(d)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const warnings = (d: SetupDashboard) => {
    if (!isAdmin) return null;
    const o = overlap(d);
    const n = sameName(d);
    if (!o && !n) return null;
    return (
      <div className="mt-2 space-y-1">
        {o > 0 && <p className="flex items-center gap-1.5 text-xs text-amber-800"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> Shown together with {o} other active dashboard{o === 1 ? '' : 's'} for the same role</p>}
        {n > 0 && <p className="flex items-center gap-1.5 text-xs text-amber-800"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> {n} other dashboard{n === 1 ? ' has' : 's have'} the same name</p>}
      </div>
    );
  };

  const roleBadge = (d: SetupDashboard) => {
    const Icon = ROLE_ICON[d.userRole] || Users;
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <Badge variant="info" className="gap-1"><Icon className="h-3 w-3" /> {roleLabel(d.userRole)}</Badge>
        {subRoleText(d) && <Badge variant="neutral">{subRoleText(d)}</Badge>}
      </span>
    );
  };

  const tableCols: ColumnDef<SetupDashboard, any>[] = [
    {
      accessorKey: 'name', header: 'Name', meta: { title: 'Name' },
      cell: ({ row }) => (
        <div className="min-w-[220px]">
          <p className="font-medium text-foreground">{row.original.name}</p>
          {row.original.description && <p className="line-clamp-1 text-xs text-muted-foreground">{row.original.description}</p>}
          {warnings(row.original)}
        </div>
      ),
    },
    { id: 'role', accessorFn: d => `${roleLabel(d.userRole)} ${subRoleText(d)}`, header: 'Role', cell: ({ row }) => roleBadge(row.original) },
    { id: 'boards', accessorFn: d => d.boardIds.length, header: 'Boards', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
    { accessorKey: 'widgets', header: 'Widgets', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
    ...(isAdmin ? [{ accessorKey: 'usedBy', header: 'Used by', cell: ({ getValue }: any) => <span className="tabular">{getValue()} people</span> } as ColumnDef<SetupDashboard, any>] : []),
    { accessorKey: 'updated', header: 'Updated', cell: ({ row }) => <span className="text-xs text-muted-foreground"><span className="tabular">{fmtDate(row.original.updated)}</span><br />{row.original.updatedBy}</span> },
    { id: 'actions', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => <div className="flex justify-end">{actions(row.original, true)}</div> },
  ];

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'Custom dashboards' : 'Role-based dashboards'}
        description={isAdmin ? 'Decide which boards, columns and home widgets each role sees, per practice.' : 'Decide which boards, columns and home widgets each role in your practice sees.'}
        actions={
          <>
            {!isAdmin && <Button variant="outline" onClick={() => load(clientId, true)}>{loading ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Refresh boards</Button>}
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }} />
            <Button variant="outline" disabled={noBoards || loading} onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Import JSON</Button>
            <Button disabled={noBoards || loading} onClick={() => openBuilder(null)}><Plus className="h-4 w-4" /> Create dashboard</Button>
          </>
        }
      >
        {isAdmin && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <PracticePicker value={clientId} practices={live?.practices} onChange={v => { setClientId(v); setTab('all'); }} />
            {!loading && <span className="text-xs text-muted-foreground">{boards.length} board{boards.length === 1 ? '' : 's'} available from Monday.com</span>}
          </div>
        )}
      </PageHeader>

      {noBoards && (
        <Notice tone="warning" className="mb-6" title="No Monday.com boards for this practice">
          {isAdmin ? <>Choose boards for {practice?.name} on the <Link className="underline" href={P('admin', '/monday')}>Monday.com configuration</Link> page, then come back to build dashboards.</> : 'No Monday.com boards are configured for this practice. Please contact your administrator.'}
        </Notice>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total dashboards" value={counts.total} icon={LayoutDashboard} loading={loading} />
        <StatCard label="Active" value={counts.active} icon={CheckCircle2} tone="teal" loading={loading} hint={`${counts.total - counts.active} inactive`} />
        <StatCard label="User roles covered" value={counts.roles} icon={Users} tone="amber" loading={loading} hint="of 5 roles" />
        <StatCard label="Available boards" value={boards.length} icon={Database} tone="slate" loading={loading} />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="mb-4 overflow-x-auto">
          <TabsList>
            <TabsTrigger value="all">All <span className="ml-1.5 tabular text-muted-foreground">{list.length}</span></TabsTrigger>
            {rolesPresent.map(r => {
              const Icon = ROLE_ICON[r.id];
              return (
                <TabsTrigger key={r.id} value={r.id} className="gap-1.5">
                  <Icon className="h-3.5 w-3.5" /> {r.label} <span className="tabular text-muted-foreground">{list.filter(d => d.userRole === r.id).length}</span>
                </TabsTrigger>
              );
            })}
            {isAdmin && holders.length > 0 && <TabsTrigger value="custom">Custom <span className="ml-1.5 tabular text-muted-foreground">{holders.length}</span></TabsTrigger>}
          </TabsList>
        </div>
      </Tabs>

      {tab === 'custom' ? (
        <CustomHolders holders={holders} practice={practice?.name || ''} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="Search dashboards…" />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-[140px]" aria-label="Status"><Filter className="h-3.5 w-3.5 text-muted-foreground" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <SortSelect value={sort} onChange={setSort} options={[{ id: 'updated', label: 'Last updated' }, { id: 'name', label: 'Name' }, { id: 'used', label: 'Most used' }, { id: 'boards', label: 'Most boards' }]} />
            <ToggleGroup type="single" value={view} onValueChange={v => v && setView(v as any)} className="ml-auto rounded-md border bg-card p-0.5">
              <ToggleGroupItem value="cards" aria-label="Card view" className="h-8 gap-1.5 px-2.5 text-xs"><LayoutGrid className="h-3.5 w-3.5" /> Cards</ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label="Table view" className="h-8 gap-1.5 px-2.5 text-xs"><Rows3 className="h-3.5 w-3.5" /> Table</ToggleGroupItem>
            </ToggleGroup>
          </div>

          {loading ? (
            <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={list.length === 0 ? 'No dashboards yet' : 'No dashboards match'}
              description={list.length === 0 ? 'Create your first dashboard to decide what each role sees.' : 'Try another search, status or role tab.'}
              action={list.length === 0 && !noBoards ? <Button onClick={() => openBuilder(null)}><Plus className="h-4 w-4" /> Create dashboard</Button> : <Button variant="outline" onClick={() => { setQ(''); setStatus('all'); setTab('all'); }}>Clear filters</Button>}
            />
          ) : view === 'table' ? (
            <DataTable data={filtered} columns={tableCols} getRowId={d => d.id} hideToolbar initialPageSize={10} onRowClick={d => openBuilder(d)} rowClassName={d => (d.active ? undefined : 'opacity-70')} />
          ) : (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <AnimatePresence initial={false}>
                  {paged.slice.map(d => (
                    <motion.div key={d.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.18 }}
                      className={cn('flex flex-col rounded-xl border bg-card shadow-surface', !d.active && 'bg-slate-50/60')}>
                      <div className="flex items-start justify-between gap-3 px-5 pt-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[15px] font-semibold">{d.name}</p>
                            <Badge variant={d.active ? 'success' : 'neutral'}>{d.active ? 'Active' : 'Inactive'}</Badge>
                          </div>
                          {d.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{d.description}</p>}
                        </div>
                      </div>
                      <div className="flex-1 px-5 pb-4 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {roleBadge(d)}
                          {isAdmin && <span className="ml-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" /> Used by <span className="tabular font-medium text-foreground">{d.usedBy}</span> {d.usedBy === 1 ? 'person' : 'people'}</span>}
                        </div>
                        {warnings(d)}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {d.boardIds.map(id => <Badge key={id} variant="outline" className="font-normal">{boards.find(b => b.id === id)?.name || id}</Badge>)}
                          <Badge variant="outline" className="font-normal text-muted-foreground">{d.widgets} widget{d.widgets === 1 ? '' : 's'}</Badge>
                        </div>
                        {d.details.length > 0 && (
                          <Collapsible className="mt-2">
                            <CollapsibleTrigger className="group flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                              <ChevronDown className="h-3.5 w-3.5 transition-transform group-data-[state=open]:rotate-180" /> Details
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <ul className="mt-2 divide-y rounded-lg border text-xs">
                                {d.details.map(x => (
                                  <li key={x.boardId} className="flex items-center gap-3 px-3 py-1.5">
                                    <span className="font-medium">{boards.find(b => b.id === x.boardId)?.name}</span>
                                    <span className="tabular text-muted-foreground">{x.visible} visible</span>
                                    <span className="tabular text-muted-foreground">{x.editable} editable</span>
                                    {x.filtered && <Badge variant="warning" className="ml-auto">Filtered</Badge>}
                                  </li>
                                ))}
                              </ul>
                            </CollapsibleContent>
                          </Collapsible>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5">
                        <span className="text-xs text-muted-foreground">Updated <span className="tabular">{fmtDate(d.updated)}</span> by {d.updatedBy}</span>
                        {actions(d)}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
              <Pager {...paged} noun="dashboards" />
            </>
          )}
        </>
      )}

      <ConfirmDelete
        open={!!toDelete}
        onOpenChange={o => !o && setToDelete(null)}
        title={`Delete "${toDelete?.name}"?`}
        description={<>{isAdmin && toDelete && toDelete.usedBy > 0 ? `${toDelete.usedBy} people use this dashboard. They will fall back to other dashboards for their role. ` : ''}This cannot be undone. Export it first if you may need it again.</>}
        confirmLabel="Delete dashboard"
        onConfirm={async () => {
          const d = toDelete!;
          setToDelete(null);
          if (live) { await run(`/dashboards/${encodeURIComponent(d.id)}?client=${encodeURIComponent(clientId)}`, 'DELETE', undefined, 'Dashboard deleted'); return; }
          setList(ls => ls.filter(x => x.id !== d.id)); toast.success('Dashboard deleted');
        }}
      />
    </div>
  );
}

function CustomHolders({ holders, practice }: { holders: ReturnType<typeof customHolders>; practice: string }) {
  const [q, setQ] = React.useState('');
  const [kind, setKind] = React.useState('all');
  const kinds = Array.from(new Set(holders.map(h => h.kind)));
  const list = holders.filter(h => (kind === 'all' || h.kind === kind) && `${h.name} ${h.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const paged = usePaged(list, 9, `${q}${kind}`);
  return (
    <div>
      <p className="mb-3 text-sm text-muted-foreground">People and companies at {practice} with their own dashboard instead of the role-based one.</p>
      <div className="mb-4 flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search people and companies…" />
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="h-9 w-[170px]" aria-label="Type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {kinds.map(k => <SelectItem key={k} value={k}>{k}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={Inbox} title="No custom dashboards" description="Nobody at this practice has their own dashboard." />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {paged.slice.map(h => (
              <Link key={h.id} href={P('admin', `/users/${h.id}/settings?type=${h.kind === 'Company' ? 'company' : h.kind === 'Attorney' ? 'attorney' : h.kind === 'Internal user' ? 'internal' : 'external'}`)}
                className="group rounded-xl border bg-card p-4 shadow-surface transition-[border-color,box-shadow] hover:border-primary-200 hover:shadow-raised">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary-50 text-secondary-700">
                    {h.kind === 'Company' ? <Building2 className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                  </span>
                  <div className="flex gap-1">
                    <Badge variant="brand">Custom</Badge>
                    {h.notUsed && <Badge variant="warning" title="Company admins always see the company's dashboard">Not used</Badge>}
                  </div>
                </div>
                <p className="mt-3 truncate font-medium">{h.name}</p>
                <p className="truncate text-xs text-muted-foreground">{h.email}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{h.kind}{h.kind === 'Company' && <> · used by <span className="tabular">{h.usedBy}</span> people</>}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
          <Pager {...paged} noun="custom dashboards" />
        </>
      )}
    </div>
  );
}
