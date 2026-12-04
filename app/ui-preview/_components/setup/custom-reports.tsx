'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  FileText, CalendarClock, CheckCircle2, Activity, Plus, Play, Download, Copy, Pencil, Trash2, MoreHorizontal, Mail, Filter, Layers, Database, BarChart3, Table2, Inbox, XCircle, AlertTriangle, RefreshCw, Clock, Send, ArrowRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard, EmptyState } from '@/components/layout/page-kit';
import { PRACTICES, fmtDate, fmtDateTime } from '../../_mock/data';
import { allReports, reportsForPractice, runsFor, type SetupReport } from '../../_mock/setup';
import { P } from '../../_mock/nav';
import { readReports, writeReports } from '../../_mock/dashboard-store';
import { ConfirmDelete, Pager, PracticePicker, SearchBox, SortSelect, downloadFile, slug, usePaged } from './common';
import { ReportChart, allFields, cellOut, chartData, countdown, nextSend, reportRows, scheduleText, toCsv, type LiveResult } from './report-builder';
import { liveFetch, useLiveAction } from '../live-api';
import type { LiveReports } from '@/lib/v2/repo/reports';

import { Loader } from '@/components/ui/loader';
type Run = ReturnType<typeof runsFor>[number];
const SOURCE: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  monday: { label: 'Monday.com', icon: Layers },
  portal: { label: 'Portal database', icon: Database },
  combined: { label: 'Monday + portal', icon: Layers },
};
const RUN_BADGE: Record<string, 'success' | 'info' | 'warning' | 'destructive' | 'neutral'> = { Sent: 'success', Downloaded: 'info', Partial: 'warning', Failed: 'destructive', Draft: 'neutral' };

export function CustomReportsPage({ role, live }: { role: 'admin' | 'medical'; live?: LiveReports }) {
  const isAdmin = role === 'admin';
  const [mode, setMode] = React.useState<'mine' | 'tracking'>('mine');
  const router = useRouter();
  const params = useSearchParams();
  const run = useLiveAction();
  const [clientIdState, setClientIdState] = React.useState(isAdmin ? params.get('client') || '' : 'c1');
  const clientId = live ? live.clientId : clientIdState;
  const setClientId = (v: string) => {
    if (live) router.push(`${P(role, '/custom-reports')}?client=${encodeURIComponent(v)}`);
    else setClientIdState(v);
  };
  const [reports, setReports] = React.useState<SetupReport[]>(live?.reports ?? []);
  const [runs, setRuns] = React.useState<Record<string, Run[]>>(live?.runs ?? {});
  React.useEffect(() => { if (live) { setReports(live.reports); setRuns(live.runs); } }, [live]);
  // Live: reports carry their practice's board definitions; rows come from the server (report-run.ts).
  const wd = <T extends SetupReport>(r: T) => (live ? { ...r, defs: live.defs } : r);
  const [liveResult, setLiveResult] = React.useState<LiveResult | null>(null);
  const [csvBusy, setCsvBusy] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [tab, setTab] = React.useState('all');
  const [q, setQ] = React.useState('');
  const [sort, setSort] = React.useState('name');
  const [running, setRunning] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<SetupReport | null>(null);
  const [toDelete, setToDelete] = React.useState<SetupReport | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const loadedFor = React.useRef<string | null>(null);

  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  React.useEffect(() => {
    if (!clientId || live) return;
    setLoading(true);
    const t = setTimeout(() => {
      const rs = readReports<SetupReport>(clientId, () => reportsForPractice(clientId));
      setReports(rs);
      loadedFor.current = clientId;
      setRuns(Object.fromEntries(rs.map(r => [r.id, runsFor(r)])));
      setLoading(false);
    }, 450);
    return () => clearTimeout(t);
  }, [clientId, live]);

  // Keep list changes so the full-page builder sees them.
  React.useEffect(() => {
    if (!live && clientId && !loading && loadedFor.current === clientId) writeReports(clientId, reports);
  }, [reports, loading, clientId, live]);
  // Create and edit open the full-page builder.
  const openBuilder = (pid: string, id?: string) => {
    const qs = isAdmin ? `?client=${pid}` : '';
    router.push(id ? `${P(role, '/custom-reports')}/${encodeURIComponent(id)}/edit${qs}` : `${P(role, '/custom-reports')}/new${qs}`);
  };


  const filtered = React.useMemo(() => {
    const s = q.toLowerCase();
    let out = reports.filter(r => (tab === 'all' || tab === 'history' || (tab === 'scheduled' ? r.schedule.enabled : r.active)) && `${r.name} ${r.description}`.toLowerCase().includes(s));
    const by: Record<string, (a: SetupReport, b: SetupReport) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      lastRun: (a, b) => (b.lastRun || '').localeCompare(a.lastRun || ''),
      next: (a, b) => (nextSend(a.schedule, now) ?? Infinity) - (nextSend(b.schedule, now) ?? Infinity),
      created: (a, b) => b.created.localeCompare(a.created),
    };
    out = [...out].sort(by[sort]);
    return out;
  }, [reports, tab, q, sort, now]);
  const paged = usePaged(filtered, tab === 'history' ? 4 : 6, `${tab}${q}${sort}${clientId}`);

  const last24 = Object.values(runs).flat().filter(r => now - new Date(r.at).getTime() < 86400000 * 2).length;

  const addRun = (r: SetupReport, status: Run['status']) => {
    setRuns(rs => ({ ...rs, [r.id]: [{ id: `${r.id}-m${Date.now()}`, at: new Date().toISOString(), status, trigger: 'manual', recipients: 0, runBy: isAdmin ? 'Morgan Hale' : 'Dr. Priya Raman', rows: reportRows(r).length }, ...(rs[r.id] || [])] }));
    setReports(rs => rs.map(x => (x.id === r.id ? { ...x, lastRun: new Date().toISOString(), lastStatus: status } : x)));
  };
  const runNow = async (r: SetupReport) => {
    if (live) {
      setRunning(r.id);
      const ok = await run<{ rows: number; result: LiveResult }>(`/reports/${encodeURIComponent(r.id)}/runs`, 'POST', {}, x => `Report generated: ${x.rows} row${x.rows === 1 ? '' : 's'}`);
      setRunning(null);
      if (ok) { setLiveResult(ok.result); setResult(r); }
      return;
    }
    setRunning(r.id);
    setTimeout(() => {
      setRunning(null);
      setResult(r);
      addRun(r, 'Downloaded');
      toast.success(r.type === 'chart' ? 'Report generated' : 'Report generated and downloaded');
    }, 700);
  };
  const csv = async (r: SetupReport) => {
    if (live) {
      // The dialog's result when it is this report; otherwise run it on the server first.
      let res = result?.id === r.id ? liveResult : null;
      if (!res) {
        setCsvBusy(r.id);
        try { res = await liveFetch<LiveResult>(`/reports/${encodeURIComponent(r.id)}/result`); }
        catch (e) { toast.error(e instanceof Error ? e.message : 'Could not run the report.'); return; }
        finally { setCsvBusy(null); }
      }
      downloadFile(`${slug(r.name)}.csv`, toCsv(wd(r), res.rows, live.portalFields), 'text/csv');
      toast.success(res.truncated ? `CSV downloaded (first ${res.rows.length} of ${res.total} rows)` : 'CSV downloaded');
      return;
    }
    downloadFile(`${slug(r.name)}.csv`, toCsv(wd(r)), 'text/csv');
    toast.success('CSV downloaded');
  };
  const duplicate = async (r: SetupReport) => {
    if (live) { await run('/reports', 'POST', { clientId, duplicateOf: r.id }, 'Report duplicated. Scheduling is off on the copy.'); return; }
    const c = { ...r, id: `${r.id}-copy${Date.now()}`, name: `${r.name} (Copy)`, active: false, lastRun: null, lastStatus: 'Draft' as const, schedule: { ...r.schedule, enabled: false } };
    setReports(rs => [c, ...rs]);
    toast.success('Report duplicated. Scheduling is off on the copy.');
  };
  const card = (r: SetupReport) => {
    const fields = allFields(r.source, r.boards, live?.defs, live?.portalFields);
    const Src = SOURCE[r.source];
    const nxt = nextSend(r.schedule, now);
    return (
      <div key={r.id} className="flex flex-col rounded-xl border bg-card shadow-surface">
        <div className="flex-1 px-5 pb-4 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-semibold">{r.name}</p>
            <Badge variant={r.active ? 'success' : 'neutral'}>{r.active ? 'Active' : 'Inactive'}</Badge>
            <Badge variant={r.schedule.enabled ? 'info' : 'outline'} className="gap-1 font-normal"><CalendarClock className="h-3 w-3" /> {scheduleText(r.schedule)}</Badge>
          </div>
          {r.description && <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge variant="outline" className="gap-1 font-normal"><Src.icon className="h-3 w-3" /> {Src.label}</Badge>
            <Badge variant="outline" className="gap-1 font-normal">{r.type === 'chart' ? <><BarChart3 className="h-3 w-3" /> {r.chartType} chart</> : <><Table2 className="h-3 w-3" /> Table</>}</Badge>
            <Badge variant="outline" className="font-normal"><span className="tabular">{r.fields.length}</span>&nbsp;fields</Badge>
            {r.filters.length > 0 && <Badge variant="outline" className="gap-1 font-normal"><Filter className="h-3 w-3" /> Filters: {r.filters.length} active</Badge>}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            <div><dt className="text-muted-foreground">Last run</dt><dd className="mt-0.5 flex items-center gap-1.5">{r.lastRun ? <><span className="tabular">{fmtDateTime(r.lastRun)}</span><Badge variant={RUN_BADGE[r.lastStatus]} className="px-1.5 py-0 text-[10px]">{r.lastStatus}</Badge></> : 'Never'}</dd></div>
            <div><dt className="text-muted-foreground">Next send</dt><dd className="mt-0.5 tabular">{nxt ? `in ${countdown(nxt - now)}` : 'Not scheduled'}</dd></div>
            <div className="col-span-2"><dt className="sr-only">Recipients</dt><dd className="flex items-center gap-1.5 truncate text-muted-foreground"><Mail className="h-3.5 w-3.5 shrink-0" /> {r.schedule.recipients.length ? r.schedule.recipients.join(', ') : 'No recipients'}</dd></div>
          </dl>
          {r.lastStatus === 'Failed' && <p className="mt-2 flex items-center gap-1.5 text-xs text-rose-700"><XCircle className="h-3.5 w-3.5" /> {live ? 'The last run failed. It will try again at the next send.' : 'Last send failed: Monday.com timed out. It will try again at the next send.'}</p>}
          {!fields.length && <p className="mt-2 text-xs text-amber-800">No fields available for this source.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1 border-t px-4 py-2.5">
          <Button size="sm" onClick={() => runNow(r)} disabled={running === r.id}>{running === r.id ? <Loader className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} Run now</Button>
          <Button size="sm" variant="outline" onClick={() => csv(r)} disabled={csvBusy === r.id}>{csvBusy === r.id ? <Loader className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />} CSV</Button>
          <Button size="sm" variant="ghost" onClick={() => openBuilder(clientId, r.id)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          <div className="ml-auto flex items-center gap-1">
            <Switch checked={r.active} aria-label={r.active ? 'Deactivate report' : 'Activate report'} onCheckedChange={v => { if (live) { run(`/reports/${encodeURIComponent(r.id)}`, 'PATCH', { active: v }, v ? 'Report activated' : 'Report deactivated'); return; } setReports(rs => rs.map(x => (x.id === r.id ? { ...x, active: v } : x))); toast.success(v ? 'Report activated' : 'Report deactivated'); }} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => duplicate(r)}><Copy className="mr-2 h-4 w-4" /> Duplicate</DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setTab('history'); setQ(r.name); }}><Clock className="mr-2 h-4 w-4" /> Run history</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-rose-700 focus:text-rose-700" onClick={() => setToDelete(r)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    );
  };

  const historyCard = (r: SetupReport) => {
    const nxt = nextSend(r.schedule, now);
    const list = runs[r.id] || [];
    return (
      <div key={r.id} className="rounded-xl border bg-card shadow-surface">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-3.5">
          <div>
            <p className="font-semibold">{r.name}</p>
            <p className="text-xs text-muted-foreground">{scheduleText(r.schedule)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Next send</p>
            {nxt ? (
              <p className="text-sm"><span className="tabular font-semibold">in {countdown(nxt - now)}</span> <span className="text-xs text-muted-foreground tabular">· {fmtDateTime(new Date(nxt).toISOString())}</span></p>
            ) : <p className="text-sm text-muted-foreground">Not scheduled</p>}
          </div>
        </div>
        <div className="px-5 py-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Recent runs</p>
          {list.length === 0 ? <p className="text-sm text-muted-foreground">No runs yet.</p> : (
            <ul className="divide-y text-sm">
              {list.slice(0, 5).map(x => (
                <li key={x.id} className="flex flex-wrap items-center gap-2 py-2">
                  {x.status === 'Failed' ? <XCircle className="h-4 w-4 text-rose-600" /> : x.status === 'Partial' ? <AlertTriangle className="h-4 w-4 text-amber-600" /> : x.status === 'Sent' ? <Send className="h-4 w-4 text-emerald-600" /> : <Download className="h-4 w-4 text-blue-600" />}
                  <Badge variant={RUN_BADGE[x.status]}>{x.status}</Badge>
                  <Badge variant="outline" className="font-normal">{x.trigger}</Badge>
                  <span className="text-xs text-muted-foreground">{x.trigger === 'manual' ? `by ${x.runBy}` : `${x.recipients} recipient${x.recipients === 1 ? '' : 's'}`}</span>
                  <span className="text-xs tabular text-muted-foreground">{x.rows} rows</span>
                  <span className="ml-auto text-xs tabular text-muted-foreground">{fmtDateTime(x.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };

  const rc = result ? (live ? liveResult?.chart ?? null : chartData(wd(result))) : null;
  const resultFields = result ? allFields(result.source, result.boards, live?.defs, live?.portalFields) : [];
  const resultRows = result ? (live ? liveResult?.rows ?? [] : reportRows(wd(result))) : [];
  const resultTotal = live ? liveResult?.total ?? 0 : resultRows.length;

  return (
    <div>
      <PageHeader
        title="Custom reports"
        description={isAdmin ? 'Build reports from Monday.com boards and portal data, run them, and email them on a schedule.' : 'Build reports from your boards and portal data, run them, and email them on a schedule.'}
        actions={mode === 'mine' && clientId ? <Button onClick={() => openBuilder(clientId)}><Plus className="h-4 w-4" /> Create report</Button> : undefined}
      >
        {isAdmin && (
          <Tabs value={mode} onValueChange={v => setMode(v as any)} className="mt-4">
            <TabsList>
              <TabsTrigger value="mine">Reports by practice</TabsTrigger>
              <TabsTrigger value="tracking">Report tracking (all practices)</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
      </PageHeader>

      {mode === 'tracking' ? (
        <Tracking live={!!live} onOpen={(pid, id) => openBuilder(pid, id)} />
      ) : (
        <>
          {isAdmin && (
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <PracticePicker value={clientId} practices={live?.practices} onChange={v => { setClientId(v); setTab('all'); }} placeholder="Choose a practice to manage reports…" />
              {!clientId && <span className="text-sm text-muted-foreground">Reports belong to a practice. Choose one to see and build its reports.</span>}
            </div>
          )}

          {!clientId ? (
            <EmptyState icon={FileText} title="Choose a practice" description="Pick a practice above, or open Report tracking to see every report across practices." action={(() => { const first = (live?.practices ?? PRACTICES)[0]; return first ? <Button variant="outline" onClick={() => setClientId(first.id)}>Open {first.name}</Button> : undefined; })()} />
          ) : (
            <>
              <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard label="Total reports" value={reports.length} icon={FileText} loading={loading} />
                <StatCard label="Scheduled" value={reports.filter(r => r.schedule.enabled).length} icon={CalendarClock} tone="teal" loading={loading} />
                <StatCard label="Active" value={reports.filter(r => r.active).length} icon={CheckCircle2} tone="amber" loading={loading} />
                <StatCard label="Runs in last 48 h" value={last24} icon={Activity} tone="slate" loading={loading} />
              </div>

              <div className="mb-4 flex flex-wrap items-center gap-2">
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList>
                    <TabsTrigger value="all">All reports</TabsTrigger>
                    <TabsTrigger value="scheduled">Scheduled</TabsTrigger>
                    <TabsTrigger value="active">Active</TabsTrigger>
                    <TabsTrigger value="history">History</TabsTrigger>
                  </TabsList>
                </Tabs>
                <div className="ml-auto flex flex-wrap gap-2">
                  <SearchBox value={q} onChange={setQ} placeholder="Search reports…" />
                  <SortSelect value={sort} onChange={setSort} options={[{ id: 'name', label: 'Name' }, { id: 'lastRun', label: 'Last run' }, { id: 'next', label: 'Next send' }, { id: 'created', label: 'Newest' }]} />
                </div>
              </div>

              {loading ? (
                <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}</div>
              ) : filtered.length === 0 ? (
                <EmptyState icon={Inbox} title={reports.length ? 'No reports match' : 'No reports for this practice'} description={reports.length ? 'Try another search or tab.' : 'Create the first report to start sending numbers by email.'}
                  action={reports.length ? <Button variant="outline" onClick={() => { setQ(''); setTab('all'); }}>Clear filters</Button> : <Button onClick={() => openBuilder(clientId)}><Plus className="h-4 w-4" /> Create report</Button>} />
              ) : (
                <>
                  <div className={cn('grid gap-4', tab === 'history' ? 'lg:grid-cols-2' : 'lg:grid-cols-2')}>{paged.slice.map(r => (tab === 'history' ? historyCard(r) : card(r)))}</div>
                  <Pager {...paged} noun="reports" />
                </>
              )}
            </>
          )}
        </>
      )}

      <Dialog open={!!result} onOpenChange={o => { if (!o) { setResult(null); setLiveResult(null); } }}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{result?.name}</DialogTitle>
            <DialogDescription>
              <span className="tabular">{resultTotal}</span> total records{result?.type === 'chart' && rc ? ` | Grouped by: ${rc.groupLabel} | Values: ${rc.valueLabel}` : ''}
              {live && result?.type !== 'chart' && resultTotal > 50 && <span className="mt-1 block text-xs text-muted-foreground">Showing the first 50 rows. The CSV has all of them.</span>}
            </DialogDescription>
          </DialogHeader>
          {result && (result.type === 'chart' && rc ? (
            <ReportChart type={result.chartType} data={rc.data} money={rc.money} height={360} />
          ) : (
            <div className="max-h-[50vh] overflow-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
                  <tr>{result.fields.map(f => <th key={f.key} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{f.rename || resultFields.find(x => x.key === f.key)?.label || f.key}</th>)}</tr>
                </thead>
                <tbody>
                  {resultRows.slice(0, 50).map(row => (
                    <tr key={row.id} className="border-t">{result.fields.map(f => <td key={f.key} className="whitespace-nowrap px-3 py-1.5 tabular">{(() => { const def = resultFields.find(x => x.key === f.key); return cellOut(row[f.key], def?.type, def?.label, def?.money); })()}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          <DialogFooter>
            <Button variant="outline" onClick={() => result && csv(result)}><Download className="h-4 w-4" /> Download CSV</Button>
            <Button variant="ghost" onClick={() => { setResult(null); setLiveResult(null); }}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete open={!!toDelete} onOpenChange={o => !o && setToDelete(null)} title={`Delete "${toDelete?.name}"?`}
        description={toDelete?.schedule.enabled ? `Scheduled emails to ${toDelete.schedule.recipients.length} recipients stop. Run history is kept for 90 days.` : 'This cannot be undone.'}
        confirmLabel="Delete report" onConfirm={() => {
          const d = toDelete!;
          setToDelete(null);
          if (live) { run(`/reports/${encodeURIComponent(d.id)}`, 'DELETE', undefined, 'Report deleted'); return; }
          setReports(rs => rs.filter(x => x.id !== d.id)); toast.success('Report deleted');
        }} />
    </div>
  );
}

type TrackRow = ReturnType<typeof allReports>[number];

function Tracking({ onOpen, live }: { onOpen: (practiceId: string, id: string) => void; live?: boolean }) {
  const [rows, setRows] = React.useState<TrackRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const load = React.useCallback(() => {
    setLoading(true);
    if (live) {
      liveFetch<{ rows: TrackRow[] }>('/reports')
        .then(r => setRows(r.rows))
        .catch(e => toast.error(e instanceof Error ? e.message : 'Could not load reports.'))
        .finally(() => setLoading(false));
      return;
    }
    setTimeout(() => { setRows(allReports()); setLoading(false); }, 400);
  }, [live]);
  React.useEffect(load, [load]);
  const cols: ColumnDef<TrackRow, any>[] = [
    { accessorKey: 'name', header: 'Report', meta: { title: 'Report' }, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { accessorKey: 'practice', header: 'Practice' },
    { id: 'createdBy', accessorFn: r => (r.createdBy.type === 'admin' ? 'Admin' : 'Medical practice'), header: 'Created by', cell: ({ row }) => <span className="flex items-center gap-1.5"><Badge variant={row.original.createdBy.type === 'admin' ? 'info' : 'brand'}>{row.original.createdBy.type === 'admin' ? 'Admin' : 'Practice'}</Badge><span className="text-xs text-muted-foreground">{row.original.createdBy.name}</span></span> },
    { id: 'source', accessorFn: r => SOURCE[r.source].label, header: 'Source' },
    { id: 'schedule', accessorFn: r => scheduleText(r.schedule), header: 'Schedule', cell: ({ getValue }) => <span className="text-xs">{getValue()}</span> },
    { id: 'status', accessorFn: r => (r.active ? 'Active' : 'Inactive'), header: 'Status', cell: ({ getValue }) => <Badge variant={getValue() === 'Active' ? 'success' : 'neutral'}>{getValue()}</Badge> },
    { accessorKey: 'created', header: 'Created', cell: ({ getValue }) => <span className="tabular text-muted-foreground">{fmtDate(getValue())}</span> },
    { id: 'lastRun', accessorFn: r => r.lastRun || '', header: 'Last run', cell: ({ row }) => (row.original.lastRun ? <span className="flex items-center gap-1.5"><span className="tabular text-muted-foreground">{fmtDate(row.original.lastRun)}</span><Badge variant={RUN_BADGE[row.original.lastStatus]} className="px-1.5 py-0 text-[10px]">{row.original.lastStatus}</Badge></span> : <span className="text-muted-foreground">Never</span>) },
    { id: 'open', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Open</span>, cell: ({ row }) => <Button variant="ghost" size="sm" onClick={e => { e.stopPropagation(); onOpen(row.original.practiceId, row.original.id); }}>Open <ArrowRight className="h-3.5 w-3.5" /></Button> },
  ];
  return (
    <div className="rounded-xl border bg-card p-4 shadow-surface">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold">All reports</p>
          <p className="text-xs text-muted-foreground">Every custom report across all practices, including the ones practices built themselves.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>{loading ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh</Button>
      </div>
      <DataTable
        data={rows}
        columns={cols}
        loading={loading}
        getRowId={r => r.id}
        searchPlaceholder="Search report, practice or creator…"
        facets={[{ columnId: 'practice', title: 'Practice' }, { columnId: 'createdBy', title: 'Created by' }, { columnId: 'status', title: 'Status' }, { columnId: 'source', title: 'Source' }]}
        columnKinds={{ created: 'date', lastRun: 'date' }}
        enableAdvancedFilter
        onRowClick={r => onOpen(r.practiceId, r.id)}
        storageKey="preview-report-tracking"
        emptyTitle="No reports found."
      />
    </div>
  );
}
