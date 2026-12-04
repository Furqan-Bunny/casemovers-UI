'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  Building2, Users, Database, LayoutGrid, Pencil, Upload, Download, ChevronDown, Eye, Unlink, Link2, ShieldCheck, MessageSquare, Clock, FileText, History, RefreshCw, MoreHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { fmtDate, fmtDateTime } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { BUILDER_BOARDS, TEMPLATE_COMPANIES, TEMPLATE_HISTORY, toFormData } from '../../_mock/setup';
import { ConfirmDelete, Notice, downloadFile } from './common';
import { readTemplate, writeTemplate } from '../../_mock/dashboard-store';
import { useLiveAction } from '../live-api';
import type { LiveTemplate } from '@/lib/v2/repo/templates';

type Company = { id: string; name: string; mode: string; users: number; practices: string; since: string };

const FILTER_TEXT: Record<string, string> = {
  none: 'Every row',
  match_user_email: "Rows where the attorney's email matches the signed-in user",
  match_item_via_relation: 'Rows linked to the firm',
  match_column_value: 'Rows with a fixed value',
  match_conditions: 'Rows matching several conditions',
};

export function LawFirmTemplatePage({ live }: { live?: LiveTemplate }) {
  const boards = live?.boards ?? BUILDER_BOARDS;
  const router = useRouter();
  const run = useLiveAction();
  const [data, setData] = React.useState<any>(() => live?.data ?? toFormData(null, boards, true));
  const [companies, setCompanies] = React.useState<Company[]>(live?.companies ?? TEMPLATE_COMPANIES);
  const [detach, setDetach] = React.useState<Company | null>(null);
  const [history, setHistory] = React.useState(live?.history ?? TEMPLATE_HISTORY);
  React.useEffect(() => { if (live) { setData(live.data); setCompanies(live.companies); setHistory(live.history); } }, [live]);
  // Template edits happen on the full-page builder; both pages share this tab's copy.
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    if (live) return;
    const t = readTemplate(() => ({ data: toFormData(null, boards, true), history: TEMPLATE_HISTORY }));
    setData(t.data);
    setHistory(t.history);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  React.useEffect(() => {
    if (ready && !live) writeTemplate({ data, history });
  }, [ready, data, history, live]);
  const setMode = async (c: Company, mode: 'link' | 'detach') => {
    const ok = await run(`/templates/lawFirm/companies/${encodeURIComponent(c.id)}`, 'PATCH', { mode },
      mode === 'link' ? `${c.name} is linked to the template again` : `${c.name} now has its own copy`);
    return !!ok;
  };
  const openBuilder = () => router.push(P('admin', '/law-firm-template/edit'));
  const fileRef = React.useRef<HTMLInputElement>(null);

  const linked = companies.filter(c => c.mode === 'Linked to template');
  const seenBy = linked.reduce((a, c) => a + c.users, 0);
  const widgets: any[] = data.widgetsConfig?.widgets || [];

  const cols: ColumnDef<Company, any>[] = [
    {
      accessorKey: 'name', header: 'Company', meta: { title: 'Company' },
      cell: ({ row }) => (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Building2 className="h-4 w-4" /></span>
          <div className="min-w-0">
            <p className="font-medium">{row.original.name}</p>
            <p className="truncate text-xs text-muted-foreground">{row.original.practices}</p>
          </div>
        </div>
      ),
    },
    { accessorKey: 'mode', header: 'Dashboard', cell: ({ getValue }) => <Badge variant={getValue() === 'Linked to template' ? 'info' : 'neutral'}>{getValue()}</Badge> },
    { accessorKey: 'users', header: 'Users', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
    { accessorKey: 'since', header: 'Since', cell: ({ getValue }) => <span className="tabular text-muted-foreground">{fmtDate(getValue())}</span> },
    {
      id: 'actions', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => {
        const c = row.original;
        return (
          <div className="flex justify-end" onClick={e => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Company actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild><Link href={P('admin', `/users/${c.id}/settings?type=company`)}>Open company settings</Link></DropdownMenuItem>
                <DropdownMenuItem onClick={() => toast.info(`Read-only preview as ${c.name} opens in a new tab in the real portal.`)}><Eye className="mr-2 h-4 w-4" /> Preview as this firm</DropdownMenuItem>
                <DropdownMenuSeparator />
                {c.mode === 'Linked to template' ? (
                  <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => setDetach(c)}><Unlink className="mr-2 h-4 w-4" /> Detach (own copy)</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={() => { if (live) { setMode(c, 'link'); return; } setCompanies(cs => cs.map(x => (x.id === c.id ? { ...x, mode: 'Linked to template' } : x))); toast.success(`${c.name} is linked to the template again`); }}><Link2 className="mr-2 h-4 w-4" /> Link to template</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <PageHeader
        title="Law firm template"
        description="The shared dashboard every linked law firm sees, each with its own cases."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={async e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                const j = JSON.parse(await f.text());
                if (live) {
                  await run('/templates/lawFirm', 'PUT', { form: { ...data, ...(j.config || j) }, change: `Imported ${f.name.slice(0, 120)}` }, 'Template imported and saved');
                  return;
                }
                setData({ ...data, ...(j.config || j) });
                toast.success('Template loaded from file. Review it, then save.');
              } catch {
                toast.error('Could not read file - invalid JSON.');
              }
            }} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Import JSON</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline"><Download className="h-4 w-4" /> Export <ChevronDown className="h-3.5 w-3.5" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => { downloadFile('law-firm-template.json', JSON.stringify({ version: 1, config: data }, null, 2)); toast.success('Template exported'); }}>Export JSON (full)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { downloadFile('law-firm-template-for-ai.json', JSON.stringify({ boards: data.selectedBoards.map((id: string) => boards.find(b => b.id === id)?.name), widgets: widgets.map(w => w.title) }, null, 2)); toast.success('Exported a clean copy for AI tools'); }}>Export for AI (clean)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={openBuilder}><Pencil className="h-4 w-4" /> Edit template</Button>
          </>
        }
      />

      <Notice tone="warning" className="mb-6" title="Changes here reach every linked law firm">
        New law firms are linked to this template automatically, and every linked company sees these boards and widgets with its own cases. Scope boards by the company (relation or cascade filters), never by a firm&apos;s name.
      </Notice>

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Linked firms" value={linked.length} icon={Building2} hint={`${companies.length - linked.length} with their own copy`} />
        <StatCard label="People who see it" value={seenBy} icon={Users} tone="teal" />
        <StatCard label="Boards" value={data.selectedBoards.length} icon={Database} tone="amber" />
        <StatCard label="Home widgets" value={widgets.length} icon={LayoutGrid} tone="slate" />
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-3">
          <div className="rounded-xl border bg-card shadow-surface">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div>
                <p className="text-[15px] font-semibold">What firms see</p>
                <p className="text-xs text-muted-foreground">A plain summary of the template. Edit opens the dashboard builder.</p>
              </div>
              <Button variant="ghost" size="sm" onClick={openBuilder}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
            </div>
            <ul className="divide-y">
              {data.selectedBoards.map((id: string) => {
                const b = boards.find(x => x.id === id);
                if (!b) return null;
                const cols: string[] = data.boardConfigs[id] || [];
                const f = data.boardFilters[id]?.filterType || 'none';
                return (
                  <li key={id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Database className="h-4 w-4 text-muted-foreground" />
                      <p className="font-medium">{data.boardLabels[id] || b.name}</p>
                      {data.isPrimaryBoard[id] && <Badge variant="brand">Primary</Badge>}
                      {data.showInSidebar[id] !== false && <Badge variant="neutral">In sidebar</Badge>}
                      {data.exportConfigs[id]?.enabled && <Badge variant="neutral">Export {data.exportConfigs[id].formats.join(', ').toUpperCase()}</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span className="tabular">{cols.length}</span> columns: {cols.map(c => data.columnLabels[id]?.[c] || b.columns.find(x => x.id === c)?.name).join(', ')}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs">
                      <ShieldCheck className={f === 'none' ? 'h-3.5 w-3.5 text-amber-600' : 'h-3.5 w-3.5 text-emerald-600'} />
                      <span className={f === 'none' ? 'text-amber-800' : 'text-emerald-800'}>Row access: {FILTER_TEXT[f] || f}</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { icon: MessageSquare, title: 'Updates tab', on: data.updatesConfig.enabled, text: data.updatesConfig.visibilityMode === 'tagged_only' ? `Only updates tagged ${data.updatesConfig.allowedTags.join(', ') || '(none yet)'}` : 'All updates' },
              { icon: Clock, title: 'Timeline tab', on: data.timelineConfig.enabled, text: [data.timelineConfig.showCaseCreated && 'Case created', data.timelineConfig.showNotes && 'Notes'].filter(Boolean).join(' · ') || 'Board cards only' },
              { icon: FileText, title: 'Overview tab', on: Object.values(data.overviewConfigs || {}).some((o: any) => o?.enabled), text: 'Sections chosen in the builder' },
            ].map(x => (
              <div key={x.title} className="rounded-xl border bg-card p-4 shadow-surface">
                <div className="flex items-center justify-between">
                  <x.icon className="h-4 w-4 text-muted-foreground" />
                  <Badge variant={x.on ? 'success' : 'neutral'}>{x.on ? 'On' : 'Off'}</Badge>
                </div>
                <p className="mt-2 text-sm font-medium">{x.title}</p>
                <p className="text-xs text-muted-foreground">{x.text}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border bg-card shadow-surface">
            <div className="border-b px-5 py-3.5"><p className="text-[15px] font-semibold">Home widgets</p></div>
            {widgets.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted-foreground">No widgets. Firms see their boards only.</p>
            ) : (
              <ul className="grid gap-3 p-4 sm:grid-cols-3">
                {widgets.map(w => (
                  <li key={w.id} className="rounded-lg border border-dashed p-3">
                    <p className="text-sm font-medium">{w.title || 'Untitled'}</p>
                    <p className="text-xs text-muted-foreground">{w.type === 'count' ? `Metric · ${w.aggregation || 'count'}` : w.type === 'pie_chart' ? 'Pie chart' : w.type === 'line_chart' ? 'Line chart' : 'List'} · {w.boardSlug}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-2">
          <div className="rounded-xl border bg-card p-4 shadow-surface">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[15px] font-semibold">Law firms using it</p>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Refresh" onClick={() => { if (live) router.refresh(); toast.success('Up to date'); }}><RefreshCw className="h-3.5 w-3.5" /></Button>
            </div>
            <DataTable
              data={companies}
              columns={cols}
              getRowId={c => c.id}
              searchPlaceholder="Search firms…"
              facets={[{ columnId: 'mode', title: 'Dashboard' }]}
              initialPageSize={10}
              pageSizeOptions={[5, 10, 25]}
            />
          </div>

          <div className="rounded-xl border bg-card shadow-surface">
            <div className="flex items-center gap-2 border-b px-5 py-3.5"><History className="h-4 w-4 text-muted-foreground" /><p className="text-[15px] font-semibold">Recent changes</p></div>
            <ul className="divide-y text-sm">
              {history.map((h, i) => (
                <li key={i} className="px-5 py-2.5">
                  <p>{h.change}</p>
                  <p className="text-xs text-muted-foreground">{h.by} · <span className="tabular">{fmtDateTime(h.at)}</span></p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <ConfirmDelete
        open={!!detach}
        onOpenChange={o => !o && setDetach(null)}
        title={`Detach ${detach?.name}?`}
        description="The firm gets its own copy of the template as it is now. Later template changes will not reach it until you link it again."
        confirmLabel="Detach"
        onConfirm={() => {
          const c = detach!;
          setDetach(null);
          if (live) { setMode(c, 'detach'); return; }
          setCompanies(cs => cs.map(x => (x.id === c.id ? { ...x, mode: 'Own copy (detached)' } : x))); toast.success(`${c.name} now has its own copy`);
        }}
      />
    </div>
  );
}

