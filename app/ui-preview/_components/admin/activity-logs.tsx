'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { Activity, LogIn, ShieldAlert, FileLock2, RefreshCw, Download, Eye, ChevronLeft, ChevronRight, X, ChevronDown, Radio, CalendarRange } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { ChartCard, Bars } from '../charts';
import { LOGS, PRACTICES, USERS, seeded, fmtDateTime } from '../../_mock/data';
import { CLIENTS } from '../../_mock/admin';
import { InfoRow, StatusBadge, downloadCsv } from './shared';
import { liveFetch } from '../live-api';
import type { LogsPage } from '@/lib/v2/repo/logs';

import { Loader } from '@/components/ui/loader';
const NOW = new Date(2026, 11, 2, 0, 30).getTime();
const DAY = 86400000;

type LogRow = {
  id: string;
  at: string;
  user: string;
  email: string;
  userId: string;
  userType: string;
  practice: string;
  practiceId: string;
  action: string;
  category: string;
  description: string;
  ip: string;
  result: 'OK' | 'Denied';
  userAgent: string;
  collection: string;
  metadata: Record<string, any>;
  raw?: Record<string, any>;
};

const USER_TYPE: Record<string, string> = { Internal: 'Internal user', External: 'External user', Attorney: 'Attorney', 'Company admin': 'Company admin', 'Practice admin': 'Practice' };
const EXTRA_ACTIONS = [
  ['Signed in', 'Auth'], ['Viewed patient', 'PHI access'], ['Exported board (CSV)', 'Export'], ['Updated column "Case status"', 'Edit'], ['Uploaded file to Records', 'Files'],
  ['Failed sign-in', 'Auth'], ['Downloaded file', 'Files'], ['Viewed patient', 'PHI access'], ['Signed out', 'Auth'], ['Submitted case', 'Edit'],
] as const;
const UAS = ['Chrome 131 on Windows', 'Edge 131 on Windows', 'Safari 18 on iPhone', 'CaseMovers extension 4.33.0', 'Chrome 130 on macOS'];

function describe(action: string, user: string, i: number) {
  if (action.startsWith('Viewed patient')) return `${user} opened the patient page for case #${3100 + (i % 400)}`;
  if (action.startsWith('Exported')) return `Exported ${40 + (i % 120)} rows from Patients`;
  if (action.startsWith('Updated')) return 'Case status changed from "In treatment" to "Treatment complete"';
  if (action.startsWith('Uploaded')) return `Uploaded MRI_report_${i}.pdf (${(0.4 + (i % 9) / 3).toFixed(1)} MB)`;
  if (action === 'Failed sign-in') return 'Wrong password (attempt 2 of 5)';
  if (action.startsWith('Downloaded')) return `Downloaded Bill_${24100 + (i % 90)}.pdf`;
  if (action.startsWith('Changed dashboard')) return 'Changed widgets on "Front desk" dashboard';
  if (action.startsWith('Invited')) return 'Invited a new external user';
  if (action === 'Submitted case') return 'Submitted a new case through Submit case';
  return action;
}

function buildRows(): LogRow[] {
  const base: LogRow[] = LOGS.map((l, i) => {
    const u = USERS.find(x => x.email === l.email)!;
    return {
      id: l.id, at: l.at, user: l.user, email: l.email, userId: u.id, userType: l.category === 'Admin' && i % 3 === 0 ? 'Admin' : USER_TYPE[l.role] || 'External user',
      practice: l.practice, practiceId: u.practiceId, action: l.action, category: l.category, description: describe(l.action, l.user, i), ip: l.ip, result: l.result as 'OK' | 'Denied',
      userAgent: UAS[i % UAS.length], collection: l.category === 'PHI access' ? 'phi_access_logs' : l.category === 'Auth' ? 'auth_logs' : 'activity_logs', metadata: {},
    };
  });
  const older: LogRow[] = Array.from({ length: 420 }, (_, k) => {
    const i = k + 1000;
    const u = USERS[Math.floor(seeded(i * 3) * USERS.length)];
    const [action, category] = EXTRA_ACTIONS[Math.floor(seeded(i * 7) * EXTRA_ACTIONS.length)];
    const at = new Date(NOW - DAY - Math.floor(seeded(i * 11) * 29 * DAY)).toISOString();
    return {
      id: `lo${k}`, at, user: u.name, email: u.email, userId: u.id, userType: USER_TYPE[u.type], practice: u.practice, practiceId: u.practiceId, action, category,
      description: describe(action, u.name, i), ip: `10.4.${Math.floor(seeded(i * 5) * 200)}.${Math.floor(seeded(i * 9) * 250)}`, result: action === 'Failed sign-in' ? 'Denied' : 'OK',
      userAgent: UAS[k % UAS.length], collection: category === 'PHI access' ? 'phi_access_logs' : category === 'Auth' ? 'auth_logs' : 'activity_logs', metadata: {},
    };
  });
  return [...base, ...older]
    .map(r => ({ ...r, metadata: { userId: r.userId, practiceId: r.practiceId, source: r.userAgent.includes('extension') ? 'extension' : 'portal', ...(r.category === 'PHI access' ? { patientId: `p${r.id.length * 7}`, fields: ['name', 'dob', 'charges'] } : {}) } }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

const PRESETS = [
  { id: '24h', label: 'Last 24 hours', ms: DAY },
  { id: '7d', label: 'Last 7 days', ms: 7 * DAY },
  { id: '30d', label: 'Last 30 days', ms: 30 * DAY },
  { id: 'all', label: 'All time', ms: 0 },
  { id: 'custom', label: 'Custom range', ms: 0 },
];

const actionTone = (a: string) => (a.includes('Failed') ? 'rose' : a.includes('Viewed') ? 'amber' : a.includes('Export') || a.includes('Download') ? 'info' : a.includes('Signed') ? 'success' : 'neutral');

function ActionBadge({ a }: { a: string }) {
  const t = actionTone(a);
  if (t === 'rose') return <Badge className="border-transparent bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20">{a}</Badge>;
  return <Badge variant={t === 'amber' ? 'warning' : (t as 'info' | 'success' | 'neutral')}>{a}</Badge>;
}

/** Live mode (AWS database): the first page, loaded by the server page with the default filters. */
export interface ActivityLogsLive { initial: LogsPage }

/** Query string for /api/preview-data/logs and /logs/export. Dates are sent as ISO instants. */
function liveQuery(f: { preset: string; from: string; to: string; user: string; category: string; practice: string; result: string; search: string }, extra: Record<string, string> = {}, now = Date.now()) {
  const sp = new URLSearchParams();
  const p = PRESETS.find(x => x.id === f.preset)!;
  if (f.preset === 'custom') {
    sp.set('from', new Date(f.from + 'T00:00').toISOString());
    sp.set('to', new Date(f.to + 'T23:59:59').toISOString());
  } else if (p.ms) sp.set('from', new Date(now - p.ms).toISOString());
  if (f.user !== 'all') sp.set('user', f.user);
  if (f.category !== 'all') sp.set('category', f.category);
  if (f.practice !== 'all') sp.set('practice', f.practice);
  if (f.result !== 'all') sp.set('result', f.result);
  if (f.search.trim()) sp.set('search', f.search.trim());
  if (f.preset === '24h') sp.set('hourly', '1');
  Object.entries(extra).forEach(([k, v]) => sp.set(k, v));
  return sp.toString();
}

export function ActivityLogs({ scope, live: liveData }: { scope: string; live?: ActivityLogsLive }) {
  const isAdmin = scope === 'admin';
  const isLive = !!liveData;
  const params = useSearchParams();
  const [lp, setLp] = React.useState<LogsPage | null>(liveData?.initial ?? null);
  React.useEffect(() => { if (liveData) setLp(liveData.initial); }, [liveData]);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [search, setSearch] = React.useState('');
  const [debounced, setDebounced] = React.useState('');
  React.useEffect(() => { const t = setTimeout(() => setDebounced(search), 350); return () => clearTimeout(t); }, [search]);
  const [all, setAll] = React.useState<LogRow[]>(() => {
    const rows = buildRows();
    return isAdmin ? rows : rows.filter(r => r.practiceId === 'c1');
  });
  const [preset, setPreset] = React.useState('7d');
  const [from, setFrom] = React.useState('2026-11-20');
  const [to, setTo] = React.useState('2026-12-01');
  const [user, setUser] = React.useState('all');
  const [category, setCategory] = React.useState('all');
  const [practice, setPractice] = React.useState(isAdmin ? params.get('practice') || 'all' : isLive ? 'all' : 'c1');
  const [result, setResult] = React.useState('all');
  const [loading, setLoading] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [live, setLive] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [fresh, setFresh] = React.useState<Set<string>>(new Set());

  // Live: fetch the page from the server whenever a filter, the search or the page changes.
  const filterState = { preset, from, to, user, category, practice, result, search: debounced };
  // "Last 7 days" etc. are measured from this instant; Refresh and the live tail move it forward.
  const [anchor, setAnchor] = React.useState(() => Date.now());
  const quietNext = React.useRef(false);
  const qs = liveQuery(filterState, { page: String(page), pageSize: String(pageSize) }, anchor);
  const reqId = React.useRef(0);
  const loadLive = React.useCallback(async (opts: { quiet?: boolean } = {}) => {
    const id = ++reqId.current;
    if (!opts.quiet) setLoading(true);
    try {
      const next = await liveFetch<LogsPage>(`/logs?${qs}`);
      if (id !== reqId.current) return null;
      setLp(prev => {
        if (opts.quiet && prev) {
          const known = new Set(prev.rows.map(r => r.id));
          const added = next.rows.filter(r => !known.has(r.id)).map(r => r.id);
          if (added.length) setFresh(f => { const n = new Set(f); added.forEach(a => n.add(a)); return n; });
        }
        return next;
      });
      return next;
    } catch (e) {
      if (!opts.quiet) toast.error(e instanceof Error ? e.message : 'Could not load the logs.');
      return null;
    } finally {
      if (id === reqId.current && !opts.quiet) setLoading(false);
    }
  }, [qs]);

  // Feel of a server round-trip whenever a filter changes (mock), or the real fetch (live).
  const firstRun = React.useRef(true);
  React.useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (isLive) {
      const quiet = quietNext.current;
      quietNext.current = false;
      void loadLive({ quiet });
      return;
    }
    setLoading(true);
    const t = setTimeout(() => setLoading(false), 380);
    return () => clearTimeout(t);
  }, [preset, from, to, user, category, practice, result, isLive, loadLive]);
  // Back to page 1 when the filters change (live).
  React.useEffect(() => { setPage(1); }, [preset, from, to, user, category, practice, result, debounced, pageSize]);

  // Live tail: the user turns it on; a new event arrives every few seconds.
  React.useEffect(() => {
    if (!live || !isLive) return;
    const t = setInterval(() => { if (page === 1) { quietNext.current = true; setAnchor(Date.now()); } }, 8000);
    return () => clearInterval(t);
  }, [live, isLive, page]);
  React.useEffect(() => {
    if (!live || isLive) return;
    let n = 0;
    const t = setInterval(() => {
      n++;
      const u = USERS[(n * 13 + 7) % USERS.length];
      const [action, cat] = EXTRA_ACTIONS[n % EXTRA_ACTIONS.length];
      const row: LogRow = {
        id: `live${Date.now()}`, at: new Date(NOW + n * 60000).toISOString(), user: u.name, email: u.email, userId: u.id, userType: USER_TYPE[u.type], practice: isAdmin ? u.practice : PRACTICES[0].name,
        practiceId: isAdmin ? u.practiceId : 'c1', action, category: cat, description: describe(action, u.name, n), ip: `10.4.9.${n}`, result: action === 'Failed sign-in' ? 'Denied' : 'OK', userAgent: UAS[n % UAS.length], collection: 'activity_logs', metadata: { live: true },
      };
      setAll(a => [row, ...a]);
      setFresh(f => new Set(f).add(row.id));
    }, 4000);
    return () => clearInterval(t);
  }, [live, isAdmin, isLive]);

  const mockFiltered = React.useMemo(() => {
    if (isLive) return [] as LogRow[];
    const p = PRESETS.find(x => x.id === preset)!;
    const lo = preset === 'custom' ? new Date(from + 'T00:00').getTime() : p.ms ? NOW - p.ms : -Infinity;
    const hi = preset === 'custom' ? new Date(to + 'T23:59').getTime() : Infinity;
    return all.filter(r => {
      const t = new Date(r.at).getTime();
      if (t < lo || t > hi) return false;
      if (user !== 'all' && r.userId !== user) return false;
      if (category !== 'all' && r.category !== category) return false;
      if (isAdmin && practice !== 'all' && r.practiceId !== practice) return false;
      if (result !== 'all' && r.result !== result) return false;
      return true;
    });
  }, [all, preset, from, to, user, category, practice, result, isAdmin, isLive]);
  const filtered: LogRow[] = isLive ? ((lp?.rows ?? []) as LogRow[]) : mockFiltered;
  const matching = isLive ? lp?.total ?? 0 : filtered.length;
  const totalAll = isLive ? lp?.totalAll ?? 0 : all.length;
  const practiceList = isLive ? lp?.practices ?? [] : CLIENTS.map(c => ({ id: c.id, name: c.name }));

  const usersInScope = React.useMemo(() => {
    if (isLive) return lp?.users ?? [];
    const m = new Map<string, string>();
    all.forEach(r => m.set(r.userId, r.user));
    return Array.from(m, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [all, isLive, lp]);
  const categories = isLive ? lp?.categories ?? [] : Array.from(new Set(all.map(r => r.category))).sort();

  const mockChart = React.useMemo(() => {
    if (isLive) return [];
    const span = preset === '24h' ? 'hour' : 'day';
    const buckets = new Map<string, { label: string; ok: number; denied: number; t: number }>();
    filtered.forEach(r => {
      const d = new Date(r.at);
      const key = span === 'hour' ? `${d.getDate()}-${d.getHours()}` : `${d.getMonth()}-${d.getDate()}`;
      const label = span === 'hour' ? `${d.getHours()}:00` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const b = buckets.get(key) || { label, ok: 0, denied: 0, t: d.getTime() };
      if (r.result === 'OK') b.ok++;
      else b.denied++;
      buckets.set(key, b);
    });
    return Array.from(buckets.values()).sort((a, b) => a.t - b.t).slice(-31);
  }, [filtered, preset, isLive]);
  const chart = isLive ? lp?.chart ?? [] : mockChart;

  const chips: { label: string; clear: () => void }[] = [];
  if (preset !== '7d') chips.push({ label: preset === 'custom' ? `${from} to ${to}` : PRESETS.find(p => p.id === preset)!.label, clear: () => setPreset('7d') });
  if (user !== 'all') chips.push({ label: `User: ${usersInScope.find(u => u.id === user)?.name}`, clear: () => setUser('all') });
  if (category !== 'all') chips.push({ label: `Category: ${category}`, clear: () => setCategory('all') });
  if (isAdmin && practice !== 'all') chips.push({ label: `Practice: ${practiceList.find(c => c.id === practice)?.name ?? practice}`, clear: () => setPractice('all') });
  if (result !== 'all') chips.push({ label: `Result: ${result}`, clear: () => setResult('all') });
  if (isLive && debounced.trim()) chips.push({ label: `Search: ${debounced.trim()}`, clear: () => setSearch('') });
  const clearAll = () => { setPreset('7d'); setUser('all'); setCategory('all'); if (isAdmin) setPractice('all'); setResult('all'); setSearch(''); };

  const [exporting, setExporting] = React.useState(false);
  const exportCsv = async () => {
    if (isLive) {
      // The server builds the CSV of the whole filtered set (not just this page) and records the export.
      setExporting(true);
      try {
        const res = await fetch(`/api/preview-data/logs/export?${liveQuery(filterState)}`, { credentials: 'same-origin' });
        if (res.status === 401) { window.location.assign('/ui-preview/auth/signin?reason=expired'); return; }
        if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || 'Export failed.'); }
        const blob = await res.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
        const n = Number(res.headers.get('X-Record-Count') || 0);
        toast.success(`Exported ${n.toLocaleString()} matching records${res.headers.get('X-Capped') === '1' ? ' (first 10,000 only, narrow the filters for the rest)' : ''}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Export failed.');
      } finally {
        setExporting(false);
      }
      return;
    }
    downloadCsv(
      `activity-logs-2026-12-02.csv`,
      ['Timestamp', 'User type', 'Action', 'Description', 'Performed by', 'User ID', 'IP address', 'Status', 'Collection', ...(isAdmin ? ['Practice'] : [])],
      filtered.map(r => [r.at, r.userType, r.action, r.description, r.email, r.userId, r.ip, r.result, r.collection, ...(isAdmin ? [r.practice] : [])])
    );
    toast.success(`Exported ${filtered.length.toLocaleString()} matching records`);
  };

  const columns = React.useMemo<ColumnDef<LogRow, any>[]>(
    () => [
      {
        accessorKey: 'at',
        header: 'Time',
        cell: ({ row, getValue }) => (
          <span className="flex items-center gap-2 whitespace-nowrap tabular text-muted-foreground">
            {fresh.has(row.original.id) && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" title="New" />}
            {fmtDateTime(getValue())}
          </span>
        ),
      },
      {
        accessorKey: 'user',
        header: 'Performed by',
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.user}</p>
            <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      { accessorKey: 'userType', header: 'User type', cell: ({ getValue }) => <Badge variant="neutral">{getValue()}</Badge> },
      { accessorKey: 'action', header: 'Action', cell: ({ getValue }) => <ActionBadge a={getValue()} /> },
      { accessorKey: 'description', header: 'Description', cell: ({ getValue }) => <span className="line-clamp-1 max-w-[280px] text-slate-700" title={getValue()}>{getValue()}</span> },
      ...(isAdmin ? [{ accessorKey: 'practice', header: 'Practice', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-slate-700">{getValue()}</span> } as ColumnDef<LogRow, any>] : []),
      { accessorKey: 'ip', header: 'IP address', cell: ({ getValue }) => <span className="font-mono text-xs text-muted-foreground">{getValue()}</span> },
      { accessorKey: 'result', header: 'Result', cell: ({ getValue }) => <StatusBadge value={getValue()} /> },
      {
        id: 'view',
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">View</span>,
        cell: ({ row }) => <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="View details" onClick={e => { e.stopPropagation(); setOpenId(row.original.id); }}><Eye className="h-4 w-4" /></Button>,
      },
    ],
    [isAdmin, fresh]
  );

  const idx = filtered.findIndex(r => r.id === openId);
  const open = idx >= 0 ? filtered[idx] : null;

  return (
    <div>
      <PageHeader
        title="Activity logs"
        description={isAdmin ? 'Every sign-in, patient view, edit and export across all practices. Kept for HIPAA audits.' : 'Every sign-in, patient view, edit and export for your practice. Kept for HIPAA audits.'}
        actions={
          <>
            <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-1.5">
              <Switch id="live" checked={live} onCheckedChange={v => { setLive(v); if (v) toast.message(isLive ? 'Live updates on. The first page refreshes every few seconds.' : 'Live updates on. New events appear at the top.'); }} />
              <Label htmlFor="live" className="flex items-center gap-1.5 text-sm font-normal">
                <Radio className={cn('h-3.5 w-3.5', live ? 'text-emerald-600' : 'text-muted-foreground')} /> Live
              </Label>
            </div>
            <Button variant="outline" onClick={async () => { if (isLive) { setRefreshing(true); setAnchor(Date.now()); setTimeout(() => setRefreshing(false), 600); return; } setRefreshing(true); setLoading(true); setTimeout(() => { setRefreshing(false); setLoading(false); toast.success('Logs refreshed'); }, 700); }} disabled={refreshing}>
              {refreshing ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />} Refresh
            </Button>
            <Button onClick={() => void exportCsv()} disabled={!matching || exporting}>{exporting ? <Loader className="h-4 w-4" /> : <Download className="h-4 w-4" />} Export CSV</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Matching records" value={matching.toLocaleString()} icon={Activity} hint={`of ${totalAll.toLocaleString()} in total`} loading={loading} />
        <StatCard label="Sign-ins" value={isLive ? lp?.stats.signins ?? 0 : filtered.filter(r => r.action === 'Signed in').length} icon={LogIn} tone="teal" hint="In this range" loading={loading} onClick={() => { setCategory('Auth'); setResult('OK'); }} />
        <StatCard label={isLive ? 'Failed or denied' : 'Failed sign-ins'} value={isLive ? lp?.stats.failed ?? 0 : filtered.filter(r => r.result === 'Denied').length} icon={ShieldAlert} tone="rose" hint="Click to filter" loading={loading} onClick={() => setResult('Denied')} />
        <StatCard label="PHI access" value={isLive ? lp?.stats.phi ?? 0 : filtered.filter(r => r.category === 'PHI access').length} icon={FileLock2} tone="amber" hint="Patient records opened" loading={loading} onClick={() => setCategory('PHI access')} />
      </div>

      <ChartCard title="Activity over time" description={preset === '24h' ? 'Events per hour' : 'Events per day'} className="mb-4">
        <Bars data={chart} keys={[{ key: 'ok', name: 'Allowed' }, { key: 'denied', name: 'Denied' }]} height={170} />
      </ChartCard>

      {/* Filter bar */}
      <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 p-3 shadow-surface backdrop-blur">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1.5"><CalendarRange className="h-3.5 w-3.5" /> {preset === 'custom' ? `${from} to ${to}` : PRESETS.find(p => p.id === preset)!.label} <ChevronDown className="h-3.5 w-3.5 opacity-60" /></Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 space-y-3" align="start">
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.filter(p => p.id !== 'custom').map(p => (
                <Button key={p.id} size="sm" variant={preset === p.id ? 'default' : 'outline'} onClick={() => setPreset(p.id)}>{p.label}</Button>
              ))}
            </div>
            <div className="space-y-2 border-t pt-3">
              <p className="text-xs font-medium text-muted-foreground">Custom range</p>
              <div className="grid grid-cols-2 gap-2">
                <div><Label className="text-xs">From</Label><Input type="date" value={from} max={to} onChange={e => { setFrom(e.target.value); setPreset('custom'); }} className="h-8" /></div>
                <div><Label className="text-xs">To</Label><Input type="date" value={to} min={from} onChange={e => { setTo(e.target.value); setPreset('custom'); }} className="h-8" /></div>
              </div>
            </div>
          </PopoverContent>
        </Popover>
        {isLive && (
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search email, action, description, IP…" className="h-8 w-64" aria-label="Search logs" />
        )}
        <Select value={user} onValueChange={setUser}>
          <SelectTrigger className="h-8 w-44"><SelectValue placeholder="User" /></SelectTrigger>
          <SelectContent className="max-h-72"><SelectItem value="all">All users</SelectItem>{usersInScope.map(u => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        {isAdmin && (
          <Select value={practice} onValueChange={setPractice}>
            <SelectTrigger className="h-8 w-52"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All practices</SelectItem>{practiceList.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <Select value={result} onValueChange={setResult}>
          <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Any result</SelectItem><SelectItem value="OK">Allowed</SelectItem><SelectItem value="Denied">Denied</SelectItem></SelectContent>
        </Select>
        <AnimatePresence>
          {chips.map(c => (
            <motion.span key={c.label} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <Badge variant="brand" className="h-7 gap-1.5 px-2">{c.label}<button onClick={c.clear} aria-label={`Remove ${c.label}`}><X className="h-3 w-3" /></button></Badge>
            </motion.span>
          ))}
        </AnimatePresence>
        {chips.length > 0 && <Button variant="ghost" size="sm" onClick={clearAll} className="text-muted-foreground">Reset filters</Button>}
      </div>

      {isLive ? (
        <LiveTable
          rows={filtered}
          columns={columns}
          loading={loading}
          page={page}
          pageSize={pageSize}
          total={matching}
          onPage={setPage}
          onPageSize={setPageSize}
          onRowClick={r => setOpenId(r.id)}
        />
      ) : (
      <DataTable
        data={filtered}
        columns={columns}
        getRowId={r => r.id}
        loading={loading}
        storageKey={`preview-logs-${scope}`}
        searchPlaceholder="Search email, action, description, IP…"
        searchColumns={['user', 'action', 'description', 'ip', 'userType']}
        facets={[{ columnId: 'userType', title: 'User type' }, { columnId: 'action', title: 'Action' }]}
        columnKinds={{ at: 'date' }}
        initialSorting={[{ id: 'at', desc: true }]}
        initialPageSize={25}
        onRowClick={r => setOpenId(r.id)}
        rowClassName={r => (r.result === 'Denied' ? 'bg-rose-50/40' : undefined)}
        emptyTitle="No logs found"
        emptyDescription="Try a wider date range or fewer filters."
      />
      )}

      <Sheet open={!!open} onOpenChange={o => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {open && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle className="flex flex-wrap items-center gap-2">{open.action} <StatusBadge value={open.result} /></SheetTitle>
                <SheetDescription>{fmtDateTime(open.at)} · record {isLive ? (page - 1) * pageSize + idx + 1 : idx + 1} of {matching.toLocaleString()}</SheetDescription>
              </SheetHeader>
              <div className="my-4 flex gap-2">
                <Button variant="outline" size="sm" disabled={idx <= 0} onClick={() => setOpenId(filtered[idx - 1].id)}><ChevronLeft className="h-4 w-4" /> Newer</Button>
                <Button variant="outline" size="sm" disabled={idx >= filtered.length - 1} onClick={() => setOpenId(filtered[idx + 1].id)}>Older <ChevronRight className="h-4 w-4" /></Button>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => { setUser(isLive ? open.email : open.userId); setOpenId(null); }}>All from this user</Button>
              </div>
              <div className="rounded-lg border px-4">
                <InfoRow label="Timestamp"><span className="tabular">{new Date(open.at).toLocaleString('en-US')}</span></InfoRow>
                <InfoRow label="User type"><Badge variant="neutral">{open.userType}</Badge></InfoRow>
                <InfoRow label="Action"><ActionBadge a={open.action} /></InfoRow>
                <InfoRow label="Description">{open.description}</InfoRow>
                <InfoRow label="Performed by">{open.user} · {open.email}</InfoRow>
                <InfoRow label="User ID"><span className="font-mono text-xs">{open.userId}</span></InfoRow>
                {isAdmin && <InfoRow label="Practice">{open.practice}</InfoRow>}
                <InfoRow label="IP address"><span className="font-mono text-xs">{open.ip}</span></InfoRow>
                <InfoRow label="Status">{open.result === 'OK' ? 'Allowed' : 'Denied'}</InfoRow>
                <InfoRow label="User agent">{open.userAgent}</InfoRow>
                <InfoRow label="Source collection"><span className="font-mono text-xs">{open.collection}</span></InfoRow>
              </div>
              <p className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Metadata</p>
              <pre className="overflow-x-auto rounded-lg border bg-slate-50 p-3 text-xs">{JSON.stringify(open.metadata, null, 2)}</pre>
              <Collapsible className="mt-3">
                <CollapsibleTrigger asChild><Button variant="ghost" size="sm" className="px-0"><ChevronDown className="h-4 w-4" /> Raw data</Button></CollapsibleTrigger>
                <CollapsibleContent>
                  <pre className="mt-1 overflow-x-auto rounded-lg border bg-slate-50 p-3 text-xs">{JSON.stringify(isLive ? open.raw ?? open : open, null, 2)}</pre>
                </CollapsibleContent>
              </Collapsible>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* Live mode: the server already paginated and sorted (newest first), so this table only renders one page. */
function LiveTable({ rows, columns, loading, page, pageSize, total, onPage, onPageSize, onRowClick }: {
  rows: LogRow[]; columns: ColumnDef<LogRow, any>[]; loading: boolean; page: number; pageSize: number; total: number;
  onPage: (p: number) => void; onPageSize: (n: number) => void; onRowClick: (r: LogRow) => void;
}) {
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: r => r.id, manualPagination: true });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-surface">
      <div className="relative overflow-x-auto">
        {loading && <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60"><Loader className="h-5 w-5" /></div>}
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80 text-xs text-slate-600">
            {table.getHeaderGroups().map(hg => (
              <tr key={hg.id}>{hg.headers.map(h => <th key={h.id} className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">{h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}</th>)}</tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map(r => (
              <tr key={r.id} onClick={() => onRowClick(r.original)} className={cn('cursor-pointer border-t border-border/70 hover:bg-blue-50/40', r.original.result === 'Denied' && 'bg-rose-50/40')}>
                {r.getVisibleCells().map(c => <td key={c.id} className="px-3 py-2.5 align-middle">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
              </tr>
            ))}
            {!rows.length && !loading && (
              <tr><td colSpan={columns.length} className="px-3 py-12 text-center"><p className="font-medium">No logs found</p><p className="text-sm text-muted-foreground">Try a wider date range or fewer filters.</p></td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50/50 px-4 py-2.5 text-sm">
        <p className="text-muted-foreground tabular">Showing <span className="font-medium text-foreground">{from.toLocaleString()}–{to.toLocaleString()}</span> of <span className="font-medium text-foreground">{total.toLocaleString()}</span></p>
        <div className="flex items-center gap-3">
          <Select value={String(pageSize)} onValueChange={v => onPageSize(Number(v))}>
            <SelectTrigger className="h-8 w-[72px]"><SelectValue /></SelectTrigger>
            <SelectContent>{[25, 50, 100].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="sm" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}><ChevronLeft className="h-4 w-4" /> Previous</Button>
          <span className="tabular text-muted-foreground">Page {page} of {pages.toLocaleString()}</span>
          <Button variant="outline" size="sm" disabled={page >= pages || loading} onClick={() => onPage(page + 1)}>Next <ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}
