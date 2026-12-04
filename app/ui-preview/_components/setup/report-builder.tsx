'use client';

import * as React from 'react';
import { toast } from 'sonner';
import {
  CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { ArrowLeft, GripVertical, BarChart3, Database, Layers, Plus, Trash2, X, ChevronDown, Save, Table2, AlertTriangle, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Bars, Donut, SERIES, TrendArea } from '../charts';
import { BOARDS, boardRows, fmtMoney } from '../../_mock/data';
import {
  PORTAL_FIELDS, TIMEZONES, mondayFields, type ReportField, type ReportFilter, type SetupReport,
} from '../../_mock/setup';

import { Loader } from '@/components/ui/loader';
import { liveFetch } from '../live-api';
import { DropLine, DropZone, dragSource, dropTarget, placeKey, useDnd, type DragPayload, type DropPos } from '@/components/builder/dnd';
/* ---------------- helpers shared with the list page ---------------- */

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? 'AM' : 'PM'}`;
const tzShort = (id: string) => TIMEZONES.find(t => t.id === id)?.label.match(/\((.+)\)/)?.[1] || 'UTC';

export function scheduleText(s: SetupReport['schedule']) {
  if (!s.enabled) return 'Not scheduled';
  const when =
    s.frequency === 'daily' ? 'Every day' :
    s.frequency === 'weekly' ? `Every ${DAYS[s.dayOfWeek]}` :
    s.monthlyMode === 'first' ? '1st of every month' : s.monthlyMode === 'last' ? 'Last day of every month' : `Day ${s.dayOfMonth} of every month`;
  return `${when} at ${hourLabel(s.hour)} ${tzShort(s.timezone)}`;
}

/** Next send time (ms) using the timezone's standard offset. */
export function nextSend(s: SetupReport['schedule'], now = Date.now()): number | null {
  if (!s.enabled) return null;
  const off = (TIMEZONES.find(t => t.id === s.timezone)?.offset ?? 0) * 3600000;
  const local = new Date(now + off);
  for (let i = 0; i < 70; i++) {
    const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i, s.hour));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    const ok =
      s.frequency === 'daily' ||
      (s.frequency === 'weekly' && d.getUTCDay() === s.dayOfWeek) ||
      (s.frequency === 'monthly' && (s.monthlyMode === 'first' ? d.getUTCDate() === 1 : s.monthlyMode === 'last' ? d.getUTCDate() === last : d.getUTCDate() === Math.min(s.dayOfMonth, last)));
    if (ok && d.getTime() > local.getTime()) return d.getTime() - off;
  }
  return null;
}

export function countdown(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  return d ? `${d}d ${h}h ${mm}m` : h ? `${h}h ${mm}m` : `${mm}m`;
}

/** Live mode: a practice's Monday boards (boards + board_columns in the AWS database). */
export interface ReportBoardDef { slug: string; name: string; columns: { id: string; title: string; type: string; options?: string[]; money?: boolean }[] }
/** A report that carries its practice's board definitions (live mode). Without defs the sample boards are used. */
export type WithDefs = { defs?: ReportBoardDef[] };
/** A field; live fields also carry status labels and whether the number is money. */
export type LiveField = ReportField & { options?: string[]; money?: boolean };
/** Live mode: a report run on the AWS data (report-run.ts). Rows are keyed by field key. */
export interface LiveResult {
  total: number; truncated: boolean; rows: Record<string, any>[]; values?: Record<string, string[]>;
  chart: { data: { label: string; value: number }[]; groupLabel: string; valueLabel: string; money: boolean };
}

function liveFields(slugs: string[], defs: ReportBoardDef[]): LiveField[] {
  return defs.filter(b => slugs.includes(b.slug)).flatMap(b =>
    b.columns.map(c => ({ key: `${b.slug}:${c.id}`, label: c.title, type: c.type, source: 'monday' as const, group: b.name, board: b.slug, options: c.options, money: c.money })));
}

/** Fields for a source. Live mode passes `defs` and the server's `portal` fields; mock mode uses the sample lists. */
export function allFields(source: SetupReport['source'], boards: string[], defs?: ReportBoardDef[], portal?: LiveField[]): LiveField[] {
  return [...(source !== 'portal' ? (defs ? liveFields(boards, defs) : mondayFields(boards)) : []), ...(source !== 'monday' ? (portal ?? (defs ? [] : PORTAL_FIELDS)) : [])];
}

/** Live mode: the parts of a report that change its rows (sent to the server). */
export const specOf = (r: SetupReport) => ({ source: r.source, boards: r.boards, fields: r.fields, filters: r.filters, groupBy: r.groupBy, sort: r.sort, timezone: r.schedule.timezone });

/** Deterministic sample value for a live column (no Monday data in the preview). */
function sampleValue(type: string, colId: string, i: number): any {
  const s = seededNum(i * 31 + colId.length * 7);
  switch (type) {
    case 'name': return ['Elena Duarte', 'Marcus Webb', 'Priya Shah', 'Tom Alvarez', 'Grace Kim', 'Noah Brooks'][i % 6] + ` #${100 + i}`;
    case 'status': return ['New referral', 'In treatment', 'Discharged', 'Settled', 'Closed'][Math.floor(s * 5)];
    case 'date': return new Date(2026, 8 + Math.floor(s * 3), 1 + Math.floor(seededNum(i + 3) * 28)).toISOString();
    case 'numbers': return Math.round(200 + s * 9800);
    case 'people': return ['Dr. Raman', 'Dr. Ortiz', 'Dr. Chen'][i % 3];
    case 'checkbox': return s > 0.5;
    case 'file': return s > 0.4 ? 'report.pdf' : '';
    default: return ['Mercer & Associates', 'Harbor Legal Group', 'Walk-in', 'Google'][Math.floor(s * 4)];
  }
}
function seededNum(n: number) { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); }

const OPS: Record<string, { id: string; label: string; value: 'none' | 'text' | 'number' | 'date' | 'range' | 'multi' }[]> = {
  text: [
    { id: 'equals', label: 'Equals', value: 'text' }, { id: 'not_equals', label: 'Not equals', value: 'text' }, { id: 'contains', label: 'Contains', value: 'text' },
    { id: 'starts_with', label: 'Starts with', value: 'text' }, { id: 'is_empty', label: 'Is empty', value: 'none' }, { id: 'not_empty', label: 'Is not empty', value: 'none' },
  ],
  number: [
    { id: 'equals', label: 'Equals', value: 'number' }, { id: 'not_equals', label: 'Not equals', value: 'number' }, { id: 'gt', label: 'Greater than', value: 'number' },
    { id: 'lt', label: 'Less than', value: 'number' }, { id: 'is_empty', label: 'Is empty', value: 'none' }, { id: 'not_empty', label: 'Is not empty', value: 'none' },
  ],
  date: [
    { id: 'equals', label: 'Equals', value: 'date' }, { id: 'gt', label: 'After', value: 'date' }, { id: 'lt', label: 'Before', value: 'date' },
    { id: 'today', label: 'Today', value: 'none' }, { id: 'yesterday', label: 'Yesterday', value: 'none' }, { id: 'tomorrow', label: 'Tomorrow', value: 'none' },
    { id: 'last_7', label: 'In last 7 days', value: 'none' }, { id: 'last_30', label: 'In last 30 days', value: 'none' }, { id: 'this_week', label: 'This week', value: 'none' },
    { id: 'this_month', label: 'This month', value: 'none' }, { id: 'custom_range', label: 'Custom range', value: 'range' },
    { id: 'is_empty', label: 'Is empty', value: 'none' }, { id: 'not_empty', label: 'Is not empty', value: 'none' },
  ],
  status: [
    { id: 'equals', label: 'Is any of', value: 'multi' }, { id: 'not_equals', label: 'Is none of', value: 'multi' },
    { id: 'is_empty', label: 'Is empty', value: 'none' }, { id: 'not_empty', label: 'Is not empty', value: 'none' },
  ],
};
const kindOf = (t?: string) => (t === 'numbers' ? 'number' : t === 'date' ? 'date' : t === 'status' || t === 'dropdown' || t === 'checkbox' ? 'status' : 'text');
export const opsFor = (t?: string) => OPS[kindOf(t)];

const TODAY = new Date(2026, 11, 2);
const dayDiff = (iso: string) => Math.floor((new Date(iso).setHours(0, 0, 0, 0) - TODAY.getTime()) / 86400000);

function matches(v: any, f: ReportFilter, type?: string) {
  const k = kindOf(type);
  const empty = v === undefined || v === null || v === '' || v === 0;
  if (f.operator === 'is_empty') return empty;
  if (f.operator === 'not_empty') return !empty;
  if (k === 'status') {
    const set = f.value.split(',').filter(Boolean);
    if (!set.length) return true;
    return f.operator === 'not_equals' ? !set.includes(String(v)) : set.includes(String(v));
  }
  if (k === 'number') {
    const n = Number(f.value);
    if (f.value === '') return true;
    return f.operator === 'gt' ? v > n : f.operator === 'lt' ? v < n : f.operator === 'not_equals' ? v !== n : v === n;
  }
  if (k === 'date') {
    if (!v) return false;
    const dd = dayDiff(v);
    switch (f.operator) {
      case 'today': return dd === 0;
      case 'yesterday': return dd === -1;
      case 'tomorrow': return dd === 1;
      case 'last_7': return dd <= 0 && dd > -7;
      case 'last_30': return dd <= 0 && dd > -30;
      case 'this_week': return dd > -TODAY.getDay() - 1 && dd <= 6 - TODAY.getDay();
      case 'this_month': return new Date(v).getMonth() === TODAY.getMonth() || new Date(v).getMonth() === TODAY.getMonth() - 1; // sample data ends in November
      case 'custom_range': return (!f.value || v >= f.value) && (!f.value2 || v <= `${f.value2}T23:59`);
      case 'gt': return !f.value || v > f.value;
      case 'lt': return !f.value || v < f.value;
      default: return !f.value || v.slice(0, 10) === f.value;
    }
  }
  const s = String(v ?? '').toLowerCase();
  const x = f.value.toLowerCase();
  if (!x) return true;
  return f.operator === 'not_equals' ? s !== x : f.operator === 'contains' ? s.includes(x) : f.operator === 'starts_with' ? s.startsWith(x) : s === x;
}

const PORTAL_SAMPLE = (i: number) => ({
  'portal:user_name': ['Avery Lane', 'Jordan Park', 'Riley Ellis', 'Casey Hart'][i % 4],
  'portal:user_role': ['Attorney', 'Internal user', 'External user'][i % 3],
  'portal:last_login': new Date(2026, 10, 1 + (i % 30)).toISOString(),
  'portal:intake_submitted': new Date(2026, 9 + (i % 2), 1 + ((i * 7) % 28)).toISOString(),
  'portal:intake_language': ['English', 'Spanish', 'Vietnamese', 'Chinese'][i % 4],
  'portal:case_submitted_by': ['Mercer & Associates', 'Harbor Legal Group'][i % 2],
});

/** Rows the report would produce, keyed by field key. */
export function reportRows(r: Pick<SetupReport, 'source' | 'boards' | 'filters' | 'sort' | 'fields'> & WithDefs) {
  const fields = allFields(r.source, r.boards, r.defs);
  const board = r.source === 'portal' ? null : r.boards[0];
  const def = board && r.defs ? r.defs.find(b => b.slug === board) : undefined;
  const base: Record<string, any>[] = board && !r.defs ? boardRows(board) : Array.from({ length: 60 }, (_, i) => ({ id: `pt${i}` }));
  let rows = base.map((row, i) => {
    const out: Record<string, any> = { id: row.id };
    if (def) def.columns.forEach(c => { out[`${board}:${c.id}`] = sampleValue(c.type, c.id, i); });
    else if (board) BOARDS.find(b => b.slug === board)?.columns.forEach(c => { out[`${board}:${c.id}`] = row[c.id]; });
    if (r.source !== 'monday') Object.assign(out, PORTAL_SAMPLE(i));
    return out;
  });
  for (const f of r.filters) {
    if (!f.field) continue;
    const t = fields.find(x => x.key === f.field)?.type;
    rows = rows.filter(row => matches(row[f.field], f, t));
  }
  for (const s of [...r.sort].reverse()) {
    if (!s.field) continue;
    rows = [...rows].sort((a, b) => {
      const x = a[s.field], y = b[s.field];
      const c = typeof x === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
      return s.dir === 'asc' ? c : -c;
    });
  }
  return rows;
}

export function chartData(r: Pick<SetupReport, 'source' | 'boards' | 'filters' | 'sort' | 'fields' | 'groupBy'> & WithDefs, rows = reportRows(r)) {
  const fields = allFields(r.source, r.boards, r.defs);
  const numeric = r.fields.map(f => fields.find(x => x.key === f.key)).find(f => f?.type === 'numbers');
  const groupKey = r.groupBy || r.fields.map(f => fields.find(x => x.key === f.key)).find(f => f && ['status', 'text', 'dropdown', 'people'].includes(f.type))?.key;
  const groups = new Map<string, number>();
  for (const row of rows) {
    const g = groupKey ? String(row[groupKey] ?? '(empty)') : 'All rows';
    groups.set(g, (groups.get(g) || 0) + (numeric ? Number(row[numeric.key]) || 0 : 1));
  }
  const data = Array.from(groups, ([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 10);
  return { data, groupLabel: fields.find(f => f.key === groupKey)?.label || 'None', valueLabel: numeric ? `Sum of ${numeric.label}` : 'Count', money: !!numeric && /charge|amount|billed|paid/i.test(numeric.label) };
}

export function ReportChart({ type, data, money, height = 260 }: { type: SetupReport['chartType']; data: { label: string; value: number }[]; money?: boolean; height?: number }) {
  if (!data.length) return <div className="flex items-center justify-center text-sm text-muted-foreground" style={{ height }}>No chart data available</div>;
  if (type === 'bar') return <Bars data={data} keys={[{ key: 'value', name: 'Value' }]} money={money} height={height} />;
  if (type === 'area') return <TrendArea data={data} keys={[{ key: 'value', name: 'Value' }]} money={money} height={height} />;
  if (type === 'donut') return <Donut data={data.map(d => ({ name: d.label, value: d.value }))} height={Math.min(height, 220)} />;
  if (type === 'pie') {
    const total = data.reduce((a, d) => a + d.value, 0) || 1;
    return (
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Tooltip formatter={(v: any) => (money ? fmtMoney(Number(v)) : Number(v).toLocaleString())} />
          <Pie data={data} dataKey="value" nameKey="label" outerRadius="80%" stroke="#fff" strokeWidth={2} label={({ label, value }: any) => `${label} ${Math.round((value / total) * 100)}%`} labelLine={false} fontSize={11} animationDuration={600}>
            {data.map((d, i) => <Cell key={d.label} fill={SERIES[i % SERIES.length]} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#E6EAF0" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: '#6B7686', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#6B7686', fontSize: 11 }} axisLine={false} tickLine={false} width={money ? 56 : 32} tickFormatter={v => (money ? `$${Math.round(v / 1000)}k` : v)} />
        <Tooltip formatter={(v: any) => (money ? fmtMoney(Number(v)) : Number(v).toLocaleString())} />
        <Line type="monotone" dataKey="value" name="Value" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 3 }} animationDuration={600} />
      </LineChart>
    </ResponsiveContainer>
  );
}

const MONEY_FIELD = /charge|billed|paid|amount|balance|usd|\$/i;

export function cellOut(v: any, type?: string, label?: string, money?: boolean) {
  if (v === undefined || v === null || v === '') return '—';
  if (type === 'date') {
    // Plain dates (YYYY-MM-DD) are calendar days: show them as-is, not shifted by the browser's timezone.
    const m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : new Date(v).toLocaleDateString('en-US');
  }
  if (type === 'numbers') return (money ?? (!!label && MONEY_FIELD.test(label))) && !Number.isNaN(Number(v)) ? fmtMoney(Number(v)) : String(v);
  if (type === 'checkbox') return v ? 'Yes' : 'No';
  return String(v);
}

/** CSV of a report. Live mode passes the rows from the server and its portal fields. */
export function toCsv(r: SetupReport & WithDefs, rows?: Record<string, any>[], portal?: LiveField[]) {
  const fields = allFields(r.source, r.boards, r.defs, portal);
  const cols = r.fields.map(f => ({ ...f, def: fields.find(x => x.key === f.key) }));
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = cols.map(c => esc(c.rename || c.def?.label || c.key)).join(',');
  const body = (rows ?? reportRows(r)).map(row => cols.map(c => {
    const v = row[c.key];
    // Live: numbers stay plain in the CSV so spreadsheets can sum them.
    return esc(rows && c.def?.type === 'numbers' && v !== null && v !== undefined ? String(v) : cellOut(v, c.def?.type, c.def?.label, c.def?.money));
  }).join(','));
  return [head, ...body].join('\n');
}

/* ---------------- builder ---------------- */

export function blankReport(practiceId: string): SetupReport {
  return {
    id: '', name: '', description: '', practiceId, source: 'monday', type: 'table', chartType: 'bar', boards: [], fields: [], filters: [], groupBy: '', sort: [],
    schedule: { enabled: false, frequency: 'weekly', dayOfWeek: 1, monthlyMode: 'first', dayOfMonth: 1, hour: 8, timezone: 'America/New_York', recipients: [] },
    active: true, lastRun: null, lastStatus: 'Draft', createdBy: { name: 'Morgan Hale', type: 'admin' }, created: '2026-12-02',
  };
}

export function ReportBuilder({ initial, isEdit, role, boardsAvailable, saving, onSave, onCancel, variant = 'dialog', boardDefs, live }: {
  initial: SetupReport; isEdit: boolean; role: 'admin' | 'medical'; boardsAvailable: string[]; saving: boolean; onSave: (r: SetupReport) => void; onCancel: () => void;
  /** 'page' renders a full page with a sticky action bar instead of a dialog. */
  variant?: 'dialog' | 'page';
  /** Live mode: the practice's boards (boards + board_columns). */
  boardDefs?: ReportBoardDef[];
  /** Live mode: the practice and the portal fields; the preview runs the report on the AWS data. */
  live?: { clientId: string; portalFields: LiveField[] };
}) {
  const isPage = variant === 'page';
  const [r, setR] = React.useState<SetupReport & WithDefs>(() => (boardDefs ? { ...initial, defs: boardDefs } : initial));
  const [tab, setTab] = React.useState('basic');
  const [fieldQ, setFieldQ] = React.useState('');
  const [recipientsText, setRecipientsText] = React.useState(initial.schedule.recipients.join(', '));
  const [previewMode, setPreviewMode] = React.useState<'chart' | 'rows'>(initial.type === 'chart' ? 'chart' : 'rows');
  const set = (p: Partial<SetupReport>) => setR(x => ({ ...x, ...p }));
  const setS = (p: Partial<SetupReport['schedule']>) => setR(x => ({ ...x, schedule: { ...x.schedule, ...p } }));

  const fields = allFields(r.source, r.boards, r.defs, live?.portalFields);
  const fieldDef = (k: string) => fields.find(f => f.key === k);
  // Live: rows come from the server (report-run.ts), refreshed shortly after the report changes.
  const specKey = live ? JSON.stringify(specOf(r)) : '';
  const [liveRes, setLiveRes] = React.useState<LiveResult | null>(null);
  const [liveBusy, setLiveBusy] = React.useState(false);
  const [liveErr, setLiveErr] = React.useState('');
  React.useEffect(() => {
    if (!live) return;
    const spec = JSON.parse(specKey);
    if (!spec.fields.length) { setLiveRes(null); setLiveErr(''); return; }
    let stale = false;
    const t = setTimeout(() => {
      setLiveBusy(true);
      liveFetch<LiveResult>(`/reports/preview?client=${encodeURIComponent(live.clientId)}&spec=${encodeURIComponent(specKey)}`)
        .then(res => { if (!stale) { setLiveRes(res); setLiveErr(''); } })
        .catch(e => { if (!stale) setLiveErr(e instanceof Error ? e.message : 'Could not load the preview.'); })
        .finally(() => { if (!stale) setLiveBusy(false); });
    }, 350);
    return () => { stale = true; clearTimeout(t); };
  }, [live, specKey]);
  const rows = React.useMemo(() => (live ? liveRes?.rows ?? [] : reportRows(r)), [live, liveRes, r]);
  const total = live ? liveRes?.total ?? 0 : rows.length;
  const chart = React.useMemo(() => (live ? liveRes?.chart ?? { data: [], groupLabel: 'None', valueLabel: 'Count', money: false } : chartData(r, rows)), [live, liveRes, r, rows]);
  const recipients = recipientsText.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
  const badEmails = recipients.filter(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

  const errors = {
    basic: !r.name.trim() ? 'Name the report' : '',
    data: r.source !== 'portal' && r.boards.length === 0 ? 'Pick at least one board' : r.fields.length === 0 ? 'Pick at least one field' : '',
    schedule: r.schedule.enabled && recipients.length === 0 ? 'Add at least one recipient' : badEmails.length ? `Check ${badEmails[0]}` : '',
  };

  const submit = () => {
    if (errors.basic || (r.source !== 'portal' && r.boards.length === 0)) { toast.error('Please fill in all required fields'); setTab(errors.basic ? 'basic' : 'data'); return; }
    if (r.fields.length === 0) { toast.error('Please select at least one field'); setTab('data'); return; }
    if (errors.schedule) { toast.error(errors.schedule); setTab('schedule'); return; }
    onSave({ ...r, schedule: { ...r.schedule, recipients } });
  };

  const grouped = fields.filter(f => `${f.label} ${f.type} ${f.group}`.toLowerCase().includes(fieldQ.toLowerCase())).reduce<Record<string, ReportField[]>>((a, f) => ((a[f.group] ||= []).push(f), a), {});
  const toggleField = (k: string) => set({ fields: r.fields.some(f => f.key === k) ? r.fields.filter(f => f.key !== k) : [...r.fields, { key: k, rename: '' }] });

  // Drag fields from the list into the report columns; drag columns to reorder them.
  const dnd = useDnd();
  const draggingField = dnd.payload?.kind === 'field' || dnd.payload?.kind === 'column';
  const dropColumn = (targetKey: string | null, payload: DragPayload, pos: DropPos) => {
    const key = payload.id;
    const order = placeKey(r.fields.map(f => f.key), key, targetKey, pos);
    const byKey = new Map(r.fields.map(f => [f.key, f]));
    set({ fields: order.map(k => byKey.get(k) ?? { key: k, rename: '' }) });
  };

  // Sort rules apply top to bottom, so their order matters: drag to reorder.
  const dropSort = (from: number, to: number, pos: DropPos) => {
    if (from === to) return;
    const list = [...r.sort];
    const [item] = list.splice(from, 1);
    let at = to > from ? to - 1 : to;
    if (pos === 'after') at += 1;
    list.splice(at, 0, item);
    set({ sort: list });
  };

  const tabLabel = (id: string, label: string, err?: string) => (
    <TabsTrigger value={id} className="gap-1.5">
      {label}
      {err && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" title={err} />}
    </TabsTrigger>
  );

  const Shell = isPage ? PageShell : DialogContent;

  return (
    <Shell className={isPage ? 'w-full' : 'max-h-[94vh] max-w-[min(1320px,96vw)] overflow-hidden p-0'}>
      <div className={isPage ? '' : 'flex max-h-[94vh] flex-col'}>
        {isPage ? (
          <div className="sticky top-16 z-20 -mx-6 -mt-6 mb-6 border-b bg-background/90 px-6 py-3 backdrop-blur lg:-mx-8 lg:-mt-8 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving} className="-ml-2 shrink-0"><ArrowLeft className="h-4 w-4" /> Custom reports</Button>
                <div className="h-6 w-px bg-border" />
                <div className="min-w-0">
                  <h1 className="truncate text-lg font-semibold leading-tight">{r.name.trim() || (isEdit ? 'Edit report' : 'New report')}</h1>
                  <p className="truncate text-xs text-muted-foreground">{isEdit ? 'Edit report' : 'Create report'} · Pick the data, filter it, and choose when it is emailed</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-muted-foreground md:inline">{Object.values(errors).filter(Boolean)[0] || 'Ready to save'}</span>
                <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>Cancel</Button>
                <Button size="sm" onClick={submit} disabled={saving}>{saving ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />} {isEdit ? 'Update report' : 'Create report'}</Button>
              </div>
            </div>
          </div>
        ) : (
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{isEdit ? 'Edit report' : 'Create report'}</DialogTitle>
          <DialogDescription>Pick the data, filter it, and choose when it is emailed. The preview on the right updates as you go.</DialogDescription>
        </DialogHeader>
        )}
        <div className={isPage ? 'grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : 'grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}>
          <div className={isPage ? 'min-w-0' : 'min-h-0 overflow-y-auto border-r px-6 py-4'}>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList className="mb-4 w-full justify-start overflow-x-auto">
                {tabLabel('basic', 'Basic info', errors.basic)}
                {tabLabel('data', 'Data & fields', errors.data)}
                {tabLabel('filters', 'Filters & sorting')}
                {tabLabel('schedule', 'Schedule', errors.schedule)}
              </TabsList>

              <TabsContent value="basic" className="space-y-4">
                <div className="space-y-1.5"><Label htmlFor="rb-name">Report name <span className="text-rose-600">*</span></Label><Input id="rb-name" value={r.name} onChange={e => set({ name: e.target.value })} placeholder="e.g. Weekly case summary" /></div>
                <div className="space-y-1.5"><Label htmlFor="rb-desc">Description</Label><Textarea id="rb-desc" rows={2} value={r.description} onChange={e => set({ description: e.target.value })} placeholder="What this report is for" /></div>
                <div className="space-y-1.5">
                  <Label>Data source <span className="text-rose-600">*</span></Label>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {([['monday', 'Monday.com boards', Layers], ['portal', 'Portal database', Database], ['combined', 'Combined', Layers]] as const).map(([id, label, Icon]) => (
                      <button key={id} type="button" onClick={() => set({ source: id, fields: [] })} className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors', r.source === id ? 'border-secondary-500 bg-secondary-50 ring-1 ring-secondary-500' : 'hover:bg-muted/50')}>
                        <Icon className="h-4 w-4 text-muted-foreground" /> {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Report type <span className="text-rose-600">*</span></Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {([['table', 'Table report', Table2], ['chart', 'Chart report', BarChart3]] as const).map(([id, label, Icon]) => (
                      <button key={id} type="button" onClick={() => { set({ type: id }); setPreviewMode(id === 'chart' ? 'chart' : 'rows'); }} className={cn('flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors', r.type === id ? 'border-secondary-500 bg-secondary-50 ring-1 ring-secondary-500' : 'hover:bg-muted/50')}>
                        <Icon className="h-4 w-4 text-muted-foreground" /> {label}
                      </button>
                    ))}
                  </div>
                  {r.type === 'chart' && <p className="text-xs text-muted-foreground">The chart shows in the portal. Scheduled emails carry the CSV.</p>}
                </div>
                {r.type === 'chart' && (
                  <div className="space-y-1.5">
                    <Label>Chart type</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {(['bar', 'line', 'pie', 'donut', 'area'] as const).map(c => (
                        <Button key={c} type="button" size="sm" variant={r.chartType === c ? 'secondary' : 'outline'} onClick={() => set({ chartType: c })} className="capitalize">{c}</Button>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="data" className="space-y-5">
                {r.source !== 'portal' && (
                  <div>
                    <Label>Boards to include <span className="text-rose-600">*</span></Label>
                    {boardsAvailable.length === 0 ? (
                      <p className="mt-2 text-sm text-muted-foreground">This practice may not have Monday.com boards set up yet.</p>
                    ) : (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {(boardDefs ?? BOARDS).filter(b => boardsAvailable.includes(b.slug)).map(b => {
                          const on = r.boards.includes(b.slug);
                          return (
                            <label key={b.slug} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm', on && 'border-secondary-300 bg-secondary-50/60')}>
                              <Checkbox checked={on} onCheckedChange={() => set({ boards: on ? r.boards.filter(x => x !== b.slug) : [...r.boards, b.slug], fields: on ? r.fields.filter(f => !f.key.startsWith(`${b.slug}:`)) : r.fields })} />
                              <span className="flex-1">{b.name}</span>
                              <Badge variant="neutral">Monday</Badge>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <Label>Fields to include <span className="text-rose-600">*</span></Label>
                    <span className="text-xs tabular text-muted-foreground">{r.fields.length} selected</span>
                  </div>
                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-9" placeholder="Search fields…" value={fieldQ} onChange={e => setFieldQ(e.target.value)} />
                  </div>
                  {fields.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">Pick a board above to see its fields.</p>
                  ) : (
                    <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border p-3">
                      {Object.entries(grouped).map(([g, fs]) => (
                        <div key={g}>
                          <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted-foreground">{g} <Badge variant={fs[0].source === 'portal' ? 'brand' : 'neutral'} className="text-[10px]">{fs[0].source === 'portal' ? 'Portal' : 'Monday'}</Badge></p>
                          {fs.map(f => (
                            <label key={f.key} {...dragSource({ kind: 'field', id: f.key }, { effect: 'copy' })} title="Drag into the report columns" className="group flex cursor-grab items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50 active:cursor-grabbing">
                              <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-500" />
                              <Checkbox checked={r.fields.some(x => x.key === f.key)} onCheckedChange={() => toggleField(f.key)} />
                              <span className="flex-1">{f.label}</span>
                              <span className="text-[11px] text-muted-foreground">{f.type}</span>
                            </label>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {(r.fields.length > 0 || fields.length > 0) && (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label>Report columns</Label>
                      <span className="text-[11px] text-muted-foreground">Drag fields here, drag rows to reorder</span>
                    </div>
                    {r.fields.length === 0 && (
                      <DropZone active={draggingField} over={dnd.overKey === 'col:end'} className="mt-2 py-6"
                        {...dropTarget({ key: 'col:end', accept: ['field', 'column'], mode: 'inside', onDrop: (pl, pos) => dropColumn(null, pl, pos) })}>
                        {draggingField ? 'Drop to add this column' : 'Drag fields from the list above, or tick them.'}
                      </DropZone>
                    )}
                    <ul className="mt-2 space-y-1.5">
                      {r.fields.map(f => (
                        <li key={f.key}
                          {...dropTarget({ key: `col:${f.key}`, accept: ['field', 'column'], onDrop: (pl, pos) => dropColumn(f.key, pl, pos) })}
                          className={cn('relative flex items-center gap-2 rounded-md', dnd.payload?.kind === 'column' && dnd.payload.id === f.key && 'opacity-40')}>
                          <DropLine show={dnd.overKey === `col:${f.key}`} pos={dnd.pos} />
                          <span {...dragSource({ kind: 'column', id: f.key })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag column" title="Drag to reorder"><GripVertical className="h-4 w-4" /></span>
                          <span className="w-36 shrink-0 truncate text-sm">{fieldDef(f.key)?.label}</span>
                          <Input className="h-8" value={f.rename} placeholder={`Rename column in report (default: ${fieldDef(f.key)?.label})`} onChange={e => set({ fields: r.fields.map(x => (x.key === f.key ? { ...x, rename: e.target.value } : x)) })} />
                          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Remove field" onClick={() => toggleField(f.key)}><X className="h-3.5 w-3.5" /></Button>
                        </li>
                      ))}
                    </ul>
                    {r.fields.length > 0 && draggingField && (
                      <DropZone active over={dnd.overKey === 'col:end'} className="mt-2 py-2.5 text-xs"
                        {...dropTarget({ key: 'col:end', accept: ['field', 'column'], mode: 'inside', onDrop: (pl, pos) => dropColumn(null, pl, pos) })}>
                        Drop here to put it last
                      </DropZone>
                    )}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="filters" className="space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <Label>Filters <span className="font-normal text-muted-foreground">(optional)</span></Label>
                    <Button size="sm" variant="outline" disabled={!fields.length} onClick={() => set({ filters: [...r.filters, { id: `f${Date.now()}`, field: '', operator: 'equals', value: '' }] })}><Plus className="h-3.5 w-3.5" /> Add filter</Button>
                  </div>
                  {r.filters.length === 0 && <p className="text-sm text-muted-foreground">No filters. Every row is included.</p>}
                  <ul className="space-y-2">
                    {r.filters.map((f, i) => (
                      <FilterRow key={f.id} f={f} fields={fields} rowsForOptions={rows} seen={liveRes?.values?.[f.field]} index={i}
                        onChange={p => set({ filters: r.filters.map(x => (x.id === f.id ? { ...x, ...p } : x)) })}
                        onRemove={() => set({ filters: r.filters.filter(x => x.id !== f.id) })} />
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <Label>Group by <span className="font-normal text-muted-foreground">{role === 'medical' && r.type === 'chart' ? '(recommended for charts)' : '(optional)'}</span></Label>
                  <Select value={r.groupBy || '__none'} onValueChange={v => set({ groupBy: v === '__none' ? '' : v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none">None</SelectItem>
                      {fields.map(f => <SelectItem key={f.key} value={f.key}>{f.label} <span className="text-muted-foreground">· {f.group}</span></SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <Label>Sort by <span className="font-normal text-muted-foreground">(optional)</span></Label>
                    <Button size="sm" variant="outline" disabled={!fields.length} onClick={() => set({ sort: [...r.sort, { field: '', dir: 'asc' }] })}><Plus className="h-3.5 w-3.5" /> Add sort</Button>
                  </div>
                  <ul className="space-y-2">
                    {r.sort.map((s, i) => (
                      <li key={i}
                        {...dropTarget({ key: `sort:${i}`, accept: ['sort-rule'], onDrop: (pl, pos) => dropSort(Number(pl.id), i, pos) })}
                        className={cn('relative flex items-center gap-2 rounded-md', dnd.payload?.kind === 'sort-rule' && dnd.payload.id === String(i) && 'opacity-40')}>
                        <DropLine show={dnd.overKey === `sort:${i}`} pos={dnd.pos} />
                        <span {...dragSource({ kind: 'sort-rule', id: String(i) })} className="cursor-grab rounded p-0.5 text-slate-300 hover:bg-muted hover:text-slate-500 active:cursor-grabbing" aria-label="Drag sort rule" title="Drag to change sort priority"><GripVertical className="h-4 w-4" /></span>
                        <span className="w-12 text-xs text-muted-foreground">{i === 0 ? 'Sort' : 'then'}</span>
                        <Select value={s.field || undefined} onValueChange={v => set({ sort: r.sort.map((x, j) => (j === i ? { ...x, field: v } : x)) })}>
                          <SelectTrigger className="h-9"><SelectValue placeholder="Field" /></SelectTrigger>
                          <SelectContent>{fields.map(f => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={s.dir} onValueChange={v => set({ sort: r.sort.map((x, j) => (j === i ? { ...x, dir: v as any } : x)) })}>
                          <SelectTrigger className="h-9 w-[220px]"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="asc">Ascending (A-Z, 0-9, oldest first)</SelectItem>
                            <SelectItem value="desc">Descending (Z-A, 9-0, newest first)</SelectItem>
                          </SelectContent>
                        </Select>
                        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Remove sort" onClick={() => set({ sort: r.sort.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </li>
                    ))}
                  </ul>
                </div>
              </TabsContent>

              <TabsContent value="schedule" className="space-y-4">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                  <Checkbox className="mt-0.5" checked={r.schedule.enabled} onCheckedChange={v => setS({ enabled: !!v })} />
                  <span><span className="block text-sm font-medium">Send this report on a schedule</span><span className="text-xs text-muted-foreground">The report is generated and emailed automatically.</span></span>
                </label>
                <div className={cn('space-y-4', !r.schedule.enabled && 'pointer-events-none opacity-50')}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Frequency</Label>
                      <Select value={r.schedule.frequency} onValueChange={v => setS({ frequency: v as any })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem></SelectContent>
                      </Select>
                    </div>
                    {r.schedule.frequency === 'weekly' && (
                      <div className="space-y-1.5">
                        <Label>Day of week</Label>
                        <Select value={String(r.schedule.dayOfWeek)} onValueChange={v => setS({ dayOfWeek: Number(v) })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>{DAYS.map((d, i) => <SelectItem key={d} value={String(i)}>{d}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    )}
                    {r.schedule.frequency === 'monthly' && (
                      <div className="space-y-1.5">
                        <Label>Day of month</Label>
                        <div className="flex gap-2">
                          <Select value={r.schedule.monthlyMode} onValueChange={v => setS({ monthlyMode: v as any })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="first">1st of the month</SelectItem><SelectItem value="last">Last day of the month</SelectItem><SelectItem value="specific">Specific day</SelectItem></SelectContent>
                          </Select>
                          {r.schedule.monthlyMode === 'specific' && (
                            <Select value={String(r.schedule.dayOfMonth)} onValueChange={v => setS({ dayOfMonth: Number(v) })}>
                              <SelectTrigger className="w-20" aria-label="Day of month"><SelectValue /></SelectTrigger>
                              <SelectContent>{Array.from({ length: 31 }, (_, i) => <SelectItem key={i} value={String(i + 1)}>{i + 1}</SelectItem>)}</SelectContent>
                            </Select>
                          )}
                        </div>
                        {r.schedule.monthlyMode === 'specific' && r.schedule.dayOfMonth > 28 && <p className="text-xs text-amber-800">Shorter months send on their last day.</p>}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label>Delivery time</Label>
                      <Select value={String(r.schedule.hour)} onValueChange={v => setS({ hour: Number(v) })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{Array.from({ length: 24 }, (_, h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Timezone</Label>
                      <Select value={r.schedule.timezone} onValueChange={v => setS({ timezone: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{TIMEZONES.map(t => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="rb-rec">Email recipients</Label>
                    <Textarea id="rb-rec" rows={3} value={recipientsText} onChange={e => setRecipientsText(e.target.value)} placeholder="One per line, or separated by commas" />
                    <div className="flex flex-wrap gap-1.5">
                      {recipients.map(e => <Badge key={e} variant={badEmails.includes(e) ? 'warning' : 'neutral'} className="font-normal">{e}</Badge>)}
                    </div>
                    {badEmails.length > 0 && <p className="flex items-center gap-1.5 text-xs text-amber-800"><AlertTriangle className="h-3.5 w-3.5" /> {badEmails.length} address{badEmails.length === 1 ? ' looks' : 'es look'} wrong.</p>}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>

          <div className={isPage ? 'flex min-h-0 flex-col overflow-y-auto rounded-xl border bg-slate-50/70 p-4 lg:sticky lg:top-[8.5rem] lg:max-h-[calc(100vh-10rem)]' : 'flex min-h-0 flex-col overflow-y-auto bg-slate-50/70 px-6 py-4'}>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Live preview</p>
              <div className="flex gap-1 rounded-md border bg-card p-0.5">
                <Button size="sm" variant={previewMode === 'chart' ? 'secondary' : 'ghost'} className="h-7 px-2 text-xs" onClick={() => setPreviewMode('chart')}><BarChart3 className="h-3.5 w-3.5" /> Chart</Button>
                <Button size="sm" variant={previewMode === 'rows' ? 'secondary' : 'ghost'} className="h-7 px-2 text-xs" onClick={() => setPreviewMode('rows')}><Table2 className="h-3.5 w-3.5" /> Rows</Button>
              </div>
            </div>
            <div className="mb-3 rounded-lg border bg-card px-4 py-3 text-sm">
              <p className="font-medium">{r.name || 'Untitled report'}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {scheduleText({ ...r.schedule, recipients })}{r.schedule.enabled && ` to ${recipients.length} recipient${recipients.length === 1 ? '' : 's'}`} ·{' '}
                <span className="tabular">{total}</span> rows · {r.filters.filter(f => f.field).length} filters
                {live && liveBusy && <Loader className="ml-1.5 inline h-3 w-3 align-[-2px]" />}
              </p>
              {live && liveErr && <p className="mt-1 text-xs text-rose-700">{liveErr}</p>}
            </div>
            {r.fields.length === 0 ? (
              <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">Pick boards and fields to see the report.</div>
            ) : previewMode === 'chart' ? (
              <div className="rounded-lg border bg-card p-3">
                <p className="mb-1 px-2 text-xs text-muted-foreground">Grouped by {chart.groupLabel} · {chart.valueLabel}</p>
                <ReportChart type={r.type === 'chart' ? r.chartType : 'bar'} data={chart.data} money={chart.money} height={300} />
              </div>
            ) : (
              <div className="overflow-auto rounded-lg border bg-card">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>{r.fields.map(f => <th key={f.key} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{f.rename || fieldDef(f.key)?.label}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 12).map(row => (
                      <tr key={row.id} className="border-t">
                        {r.fields.map(f => <td key={f.key} className="whitespace-nowrap px-3 py-1.5 tabular">{cellOut(row[f.key], fieldDef(f.key)?.type, fieldDef(f.key)?.label, fieldDef(f.key)?.money)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {total > 12 && <p className="border-t px-3 py-2 text-xs text-muted-foreground">Showing 12 of <span className="tabular">{total}</span> rows</p>}
                {total === 0 && !(live && (liveBusy || !liveRes)) && <p className="px-3 py-6 text-center text-xs text-muted-foreground">No rows match these filters.</p>}
              </div>
            )}
          </div>
        </div>
        {!isPage && (
        <DialogFooter className="border-t px-6 py-3">
          <span className="mr-auto self-center text-xs text-muted-foreground">{Object.values(errors).filter(Boolean)[0] || 'Ready to save'}</span>
          <Button variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>{saving ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />} {isEdit ? 'Update report' : 'Create report'}</Button>
        </DialogFooter>
        )}
      </div>
    </Shell>
  );
}

function PageShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}

function FilterRow({ f, fields, rowsForOptions, seen, onChange, onRemove, index }: { f: ReportFilter; fields: LiveField[]; rowsForOptions: Record<string, any>[]; seen?: string[]; onChange: (p: Partial<ReportFilter>) => void; onRemove: () => void; index: number }) {
  const def = fields.find(x => x.key === f.field);
  const ops = opsFor(def?.type);
  const op = ops.find(o => o.id === f.operator) || ops[0];
  // Status labels come from the board column (live); otherwise the values seen in the rows.
  const opts = React.useMemo(() => (op.value !== 'multi' ? [] : def?.options?.length ? Array.from(new Set([...def.options, ...f.value.split(',').filter(Boolean)]))
    : Array.from(new Set([...(seen ?? []), ...rowsForOptions.map(r => r[f.field]).filter(v => v !== undefined && v !== null && v !== ''), ...f.value.split(',').filter(Boolean)])).map(String).sort()), [op.value, rowsForOptions, seen, f.field, def, f.value]);
  const groups = fields.reduce<Record<string, ReportField[]>>((a, x) => ((a[x.group] ||= []).push(x), a), {});
  const selected = f.value.split(',').filter(Boolean);
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
      <span className="w-10 text-xs text-muted-foreground">{index === 0 ? 'Where' : 'and'}</span>
      <Select value={f.field || undefined} onValueChange={v => onChange({ field: v, operator: opsFor(fields.find(x => x.key === v)?.type)[0].id, value: '', value2: '' })}>
        <SelectTrigger className="h-8 w-[170px]"><SelectValue placeholder="Field" /></SelectTrigger>
        <SelectContent>
          {Object.entries(groups).map(([g, fs]) => (
            <SelectGroup key={g}><SelectLabel>{g}</SelectLabel>{fs.map(x => <SelectItem key={x.key} value={x.key}>{x.label}</SelectItem>)}</SelectGroup>
          ))}
        </SelectContent>
      </Select>
      <Select value={op.id} onValueChange={v => onChange({ operator: v })}>
        <SelectTrigger className="h-8 w-[150px]"><SelectValue /></SelectTrigger>
        <SelectContent>{ops.map(o => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
      </Select>
      {op.value === 'none' && <span className="text-xs text-muted-foreground">No value needed</span>}
      {(op.value === 'text' || op.value === 'number') && <Input className="h-8 w-40" type={op.value === 'number' ? 'number' : 'text'} placeholder={op.value === 'number' ? 'Enter number' : 'Enter value'} value={f.value} onChange={e => onChange({ value: e.target.value })} />}
      {op.value === 'date' && <Input className="h-8 w-40" type="date" value={f.value} onChange={e => onChange({ value: e.target.value })} />}
      {op.value === 'range' && (
        <>
          <Input className="h-8 w-36" type="date" aria-label="From" value={f.value} onChange={e => onChange({ value: e.target.value })} />
          <span className="text-xs text-muted-foreground">to</span>
          <Input className="h-8 w-36" type="date" aria-label="To" value={f.value2 || ''} onChange={e => onChange({ value2: e.target.value })} />
        </>
      )}
      {op.value === 'multi' && (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-8 max-w-[220px] justify-between gap-2 font-normal">
              <span className="truncate">{selected.length ? selected.join(', ') : 'Choose values'}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-2" align="start">
            {opts.length === 0 ? <p className="px-2 py-3 text-xs text-muted-foreground">No options</p> : opts.map(o => (
              <label key={o} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted/50">
                <Checkbox checked={selected.includes(o)} onCheckedChange={() => onChange({ value: (selected.includes(o) ? selected.filter(x => x !== o) : [...selected, o]).join(',') })} />
                {o}
              </label>
            ))}
          </PopoverContent>
        </Popover>
      )}
      <Button variant="ghost" size="icon" className="ml-auto h-8 w-8" aria-label="Remove filter" onClick={onRemove}><Trash2 className="h-3.5 w-3.5" /></Button>
    </li>
  );
}
