// Custom reports per practice: custom_reports + custom_report_runs.
// Shapes match SetupReport / runsFor() in app/ui-preview/_mock/setup.ts. Rows are computed from the
// AWS tables by report-run.ts (synced_board_items + portal tables); "Run now" runs the report and
// records the run with its real row count. Scheduled sends are stored only (no email is sent here).
import crypto from 'node:crypto';
import { one, q } from '../db';
import { bad, clientScope, forbidden, iso, missing, type Viewer } from '../guard';
import { boardsForClient, boardsForClients, type LiveBoard } from './columns';
import { PORTAL_FIELDS, parseSpec, runReportSpec, type RunField, type RunResult, type RunSpec } from './report-run';
import { editorNames, isObj, listPractices, logWrite, requireAdminPerm, requireClient, shortId, str, type Meta, type PracticeOpt } from './setup-common';

export interface ReportBoardDef { slug: string; name: string; columns: { id: string; title: string; type: string; options?: string[]; money?: boolean }[] }
export type { RunField, RunResult };
export interface LiveRun { id: string; at: string; status: 'Sent' | 'Downloaded' | 'Partial' | 'Failed' | 'Draft'; trigger: string; recipients: number; runBy: string; rows: number }
export interface LiveReport {
  id: string; name: string; description: string; practiceId: string; source: 'monday' | 'portal' | 'combined'; type: 'table' | 'chart';
  chartType: 'bar' | 'line' | 'pie' | 'donut' | 'area'; boards: string[]; fields: { key: string; rename: string }[];
  filters: { id: string; field: string; operator: string; value: string; value2?: string }[]; groupBy: string; sort: { field: string; dir: 'asc' | 'desc' }[];
  schedule: { enabled: boolean; frequency: 'daily' | 'weekly' | 'monthly'; dayOfWeek: number; monthlyMode: 'first' | 'last' | 'specific'; dayOfMonth: number; hour: number; timezone: string; recipients: string[] };
  active: boolean; lastRun: string | null; lastStatus: LiveRun['status']; createdBy: { name: string; type: 'admin' | 'medical_practice' }; created: string;
}
export interface LiveReports {
  clientId: string; practices: PracticeOpt[]; reports: LiveReport[]; runs: Record<string, LiveRun[]>; defs: ReportBoardDef[]; boardsAvailable: string[];
  /** Fields of the "Portal database" source (backed by portal tables). */
  portalFields: RunField[];
}

const PERM = 'custom_reports';
const MAX_REPORTS = 100;
const SOURCES = ['monday', 'portal', 'combined'];
const CHARTS = ['bar', 'line', 'pie', 'donut', 'area'];
const KEY_RE = /^[A-Za-z0-9_-]{1,120}:[A-Za-z0-9_-]{1,120}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const STATUS: Record<string, LiveRun['status']> = { sent: 'Sent', downloaded: 'Downloaded', partial: 'Partial', failed: 'Failed' };

/* ---------------- read ---------------- */

function defsOf(boards: LiveBoard[]): ReportBoardDef[] {
  return boards.map(b => ({
    slug: b.boardSlug, name: b.name,
    columns: b.columns.map(c => ({
      id: c.id, title: c.name, type: c.type,
      ...(c.options?.length ? { options: c.options } : {}), ...(c.type === 'numbers' && c.settings?.unit === '$' ? { money: true } : {}),
    })),
  }));
}

async function practiceBoards(clientId: string) {
  const boards = await boardsForClient(clientId);
  return { boards, defs: defsOf(boards) };
}

function toUi(r: Record<string, any>, idToSlug: Record<string, string>, names: Record<string, string>, last?: Record<string, any>): LiveReport {
  const x = r.extra ?? {};
  const slugs: string[] = Array.isArray(x.boardSlugs) ? x.boardSlugs : (r.selected_board_ids ?? []).map((id: string) => idToSlug[id] ?? id);
  const first = slugs[0] ?? 'board';
  const full = (k: string) => (!k ? '' : k.includes(':') ? k : `${first}:${k}`);
  const keys: string[] = Array.isArray(x.fieldKeys) ? x.fieldKeys : (r.selected_fields ?? []).map(full);
  const labels = r.field_labels ?? {};
  const s = r.schedule ?? {};
  const hour = Number(String(s.time ?? '08:00').split(':')[0]);
  const byType = r.created_by_type === 'medical_practice' || r.created_by_type === 'practice' ? 'medical_practice' : r.created_by_type === 'admin' ? 'admin' : /@casemovers\./i.test(r.created_by ?? '') ? 'admin' : 'medical_practice';
  return {
    id: r.id, name: r.name, description: r.description ?? '', practiceId: r.client_id,
    source: SOURCES.includes(r.data_source) ? r.data_source : 'monday', type: r.report_type === 'chart' ? 'chart' : 'table',
    chartType: CHARTS.includes(r.chart_type) ? r.chart_type : 'bar', boards: slugs,
    fields: keys.map((k, i) => {
      const raw = (r.selected_fields ?? [])[i];
      const lbl = labels[k] ?? (raw ? labels[raw] : undefined);
      return { key: k, rename: typeof lbl === 'string' && lbl !== k && lbl !== raw ? lbl : '' };
    }),
    filters: (Array.isArray(r.filters) ? r.filters : []).map((f: any, i: number) => ({ id: f.id || `f${i}`, field: full(f.field ?? ''), operator: f.operator ?? 'equals', value: String(f.value ?? ''), ...(f.value2 ? { value2: String(f.value2) } : {}) })),
    groupBy: r.group_by?.[0] ? full(r.group_by[0]) : '',
    sort: (Array.isArray(r.order_by) ? r.order_by : []).map((o: any) => ({ field: full(o.field ?? ''), dir: o.direction === 'desc' ? 'desc' : 'asc' })),
    schedule: {
      enabled: !!s.enabled, frequency: ['daily', 'weekly', 'monthly'].includes(s.frequency) ? s.frequency : 'weekly',
      dayOfWeek: Number.isInteger(s.dayOfWeek) ? s.dayOfWeek : 1, monthlyMode: ['first', 'last', 'specific'].includes(s.monthlyMode) ? s.monthlyMode : 'first',
      dayOfMonth: Number.isInteger(s.dayOfMonth) ? s.dayOfMonth : 1, hour: Number.isFinite(hour) ? hour : 8,
      timezone: s.timezone || 'America/New_York', recipients: Array.isArray(s.recipients) ? s.recipients : [],
    },
    active: r.is_active !== false, lastRun: iso(r.last_run ?? last?.created_at),
    lastStatus: last ? STATUS[last.status] ?? 'Sent' : r.last_run ? 'Sent' : 'Draft',
    createdBy: { name: r.created_by_name || names[String(r.created_by ?? '').toLowerCase()] || r.created_by || 'Unknown', type: byType },
    created: iso(r.created_at) ?? new Date(0).toISOString(),
  };
}

async function hydrate(rows: Record<string, any>[], idToSlug: (clientId: string) => Record<string, string>, preloaded = false) {
  if (!rows.length) return { reports: [] as LiveReport[], runs: {} as Record<string, LiveRun[]> };
  const ids = rows.map(r => r.id);
  // preloaded: the rows carry their last runs in _runs (one query instead of two).
  const runRows = preloaded
    ? rows.flatMap(r => (Array.isArray(r._runs) ? r._runs : []))
    : await q(
      `SELECT * FROM (SELECT r.*, row_number() OVER (PARTITION BY report_id ORDER BY created_at DESC) AS n FROM custom_report_runs r WHERE report_id = ANY($1)) t WHERE n <= 10 ORDER BY created_at DESC`, [ids]);
  const names = await editorNames([...rows.map(r => r.created_by), ...runRows.map(r => r.run_by)].filter(Boolean));
  const runs: Record<string, LiveRun[]> = {};
  for (const x of runRows) {
    (runs[x.report_id] ??= []).push({
      id: x.id, at: iso(x.created_at) ?? new Date(0).toISOString(), status: STATUS[x.status] ?? 'Sent', trigger: x.trigger || 'scheduled',
      recipients: x.recipient_count ?? 0, runBy: x.run_by ? names[String(x.run_by).toLowerCase()] || x.run_by : '', rows: x.row_count ?? 0,
    });
  }
  const latest = Object.fromEntries(Object.entries(runs).map(([id]) => [id, runRows.find(x => x.report_id === id)]));
  return { reports: rows.map(r => toUi(r, idToSlug(r.client_id), names, latest[r.id])), runs };
}

export async function loadReports(v: Viewer, wanted?: string | null): Promise<LiveReports> {
  const practices = await listPractices(v);
  const clientId = (wanted && practices.some(p => p.id === wanted) ? wanted : v.role === 'medical' ? v.clientId : '') || '';
  if (!clientId) return { clientId: '', practices, reports: [], runs: {}, defs: [], boardsAvailable: [], portalFields: PORTAL_FIELDS };
  // clientId is one of the viewer's practices (listPractices is scoped).
  const [{ boards, defs }, rows] = await Promise.all([practiceBoards(clientId), q('SELECT * FROM custom_reports WHERE client_id = $1 ORDER BY name', [clientId])]);
  const map = Object.fromEntries(boards.map(b => [b.id, b.boardSlug]));
  const { reports, runs } = await hydrate(rows, () => map);
  return { clientId, practices, reports, runs, defs, boardsAvailable: boards.map(b => b.boardSlug), portalFields: PORTAL_FIELDS };
}

/** Admin "Report tracking": every report across practices. */
export async function loadAllReports(v: Viewer): Promise<(LiveReport & { practice: string })[]> {
  if (clientScope(v) !== null) throw forbidden();
  const [rows, byClient] = await Promise.all([
    q(`SELECT r.*, coalesce(c.name, r.client_id) AS practice_name FROM custom_reports r LEFT JOIN clients c ON c.id = r.client_id ORDER BY c.name, r.name`),
    boardsForClients('all'),
  ]);
  const maps: Record<string, Record<string, string>> = {};
  for (const r of rows) maps[r.client_id] ??= Object.fromEntries((byClient[r.client_id] ?? []).map(b => [b.id, b.boardSlug]));
  const { reports } = await hydrate(rows, cid => maps[cid] ?? {});
  return reports.map((r, i) => ({ ...r, practice: rows[i].practice_name }));
}

export async function loadReportForm(v: Viewer, wanted: string | null | undefined, id?: string) {
  let clientId = wanted || (v.role === 'medical' ? v.clientId : '') || '';
  const scope = clientScope(v);
  const none = { clientId: '', defs: [] as ReportBoardDef[], boardsAvailable: [] as string[], report: null as LiveReport | null, found: false, portalFields: PORTAL_FIELDS };
  let row: Record<string, any> | null = null;
  let boards: LiveBoard[];
  if (id) {
    // The report row, its practice's boards and its runs in one round trip (joined on the report's own client_id).
    const [r, bs] = await Promise.all([
      one(`SELECT r.*, (SELECT coalesce(jsonb_agg(x ORDER BY x.created_at DESC), '[]'::jsonb) FROM (SELECT * FROM custom_report_runs WHERE report_id = r.id ORDER BY created_at DESC LIMIT 10) x) AS _runs
           FROM custom_reports r WHERE r.id = $1`, [id]),
      clientId && (scope === null || scope.includes(clientId)) ? boardsForClient(clientId) : Promise.resolve(null),
    ]);
    row = r;
    if (!row) return { ...none, clientId };
    if (scope !== null && !scope.includes(row.client_id)) return { ...none, clientId: row.client_id };
    boards = bs && clientId === row.client_id ? bs : await boardsForClient(row.client_id);
    clientId = row.client_id;
  } else {
    if (!clientId) return none;
    if (scope !== null && !scope.includes(clientId)) return { ...none, clientId };
    boards = await boardsForClient(clientId);
  }
  const report = row ? (await hydrate([row], () => Object.fromEntries(boards.map(b => [b.id, b.boardSlug])), true)).reports[0] : null;
  return { clientId, defs: defsOf(boards), boardsAvailable: boards.map(b => b.boardSlug), report, found: !id || !!row, portalFields: PORTAL_FIELDS };
}

/* ---------------- write ---------------- */

function int(x: unknown, min: number, max: number, field: string, dflt: number) {
  if (x === undefined || x === null) return dflt;
  const n = Number(x);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field} is out of range.`);
  return n;
}
const key = (x: unknown, field: string, allowEmpty = false) => {
  const s = str(x, 250, field);
  if (!s && allowEmpty) return '';
  if (!KEY_RE.test(s)) throw bad(`${field} is not a valid field.`);
  return s;
};

/** Validates a SetupReport from the client and maps it to custom_reports columns. */
function toRow(b: any, slugToId: Record<string, string>) {
  if (!isObj(b)) throw bad('Invalid report.');
  const name = str(b.name, 120, 'Name', { required: true });
  const description = str(b.description, 1000, 'Description');
  const source = SOURCES.includes(b.source) ? b.source : null;
  if (!source) throw bad('Choose a data source.');
  const type = b.type === 'chart' ? 'chart' : 'table';
  const chartType = CHARTS.includes(b.chartType) ? b.chartType : 'bar';
  const boards: string[] = Array.isArray(b.boards) ? b.boards.map(String) : [];
  if (boards.length > 20) throw bad('Too many boards.');
  if (source !== 'portal') {
    if (!boards.length) throw bad('Pick at least one board.');
    const unknown = boards.find(s => !slugToId[s]);
    if (unknown) throw bad(`Board "${unknown}" is not selected for this practice.`);
  }
  if (!Array.isArray(b.fields) || !b.fields.length) throw bad('Pick at least one field.');
  if (b.fields.length > 100) throw bad('Too many fields (max 100).');
  const fields = b.fields.map((f: any) => {
    const k = key(f?.key, 'Field');
    const [prefix] = k.split(':');
    if (prefix === 'portal' ? source === 'monday' || !PORTAL_FIELDS.some(p => p.key === k) : source === 'portal' || !boards.includes(prefix)) throw bad(`Field ${k} does not belong to the chosen data.`);
    return { key: k, rename: str(f?.rename, 120, 'Column name') };
  });
  if (!Array.isArray(b.filters ?? []) || (b.filters ?? []).length > 30) throw bad('Too many filters (max 30).');
  const filters = (b.filters ?? []).filter((f: any) => f?.field).map((f: any, i: number) => {
    const op = str(f.operator, 30, 'Filter operator', { required: true });
    if (!/^[a-z_0-9]+$/.test(op)) throw bad('Unknown filter operator.');
    return { id: str(f.id, 40, 'Filter id') || `f${i}`, field: key(f.field, 'Filter field'), operator: op, value: str(f.value, 500, 'Filter value'), ...(f.value2 ? { value2: str(f.value2, 500, 'Filter value') } : {}) };
  });
  const groupBy = key(b.groupBy, 'Group by', true);
  if (!Array.isArray(b.sort ?? []) || (b.sort ?? []).length > 10) throw bad('Too many sort rules (max 10).');
  const sort = (b.sort ?? []).filter((x: any) => x?.field).map((x: any) => ({ field: key(x.field, 'Sort field'), direction: x.dir === 'desc' ? 'desc' : 'asc' }));
  const s = isObj(b.schedule) ? b.schedule : {};
  const recipients: string[] = Array.isArray(s.recipients) ? s.recipients.map((e: any) => String(e).trim().toLowerCase()).filter(Boolean) : [];
  if (recipients.length > 25) throw bad('Too many recipients (max 25).');
  const badEmail = recipients.find(e => e.length > 200 || !EMAIL_RE.test(e));
  if (badEmail) throw bad(`Check the email ${badEmail.slice(0, 60)}.`);
  const tz = str(s.timezone, 64, 'Timezone') || 'America/New_York';
  if (!/^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(tz)) throw bad('Unknown timezone.');
  const hour = int(s.hour, 0, 23, 'Send hour', 8);
  const schedule = {
    enabled: s.enabled === true, frequency: ['daily', 'weekly', 'monthly'].includes(s.frequency) ? s.frequency : 'weekly',
    time: `${String(hour).padStart(2, '0')}:00`, timezone: tz, recipients,
    dayOfWeek: int(s.dayOfWeek, 0, 6, 'Day of week', 1), monthlyMode: ['first', 'last', 'specific'].includes(s.monthlyMode) ? s.monthlyMode : 'first',
    dayOfMonth: int(s.dayOfMonth, 1, 31, 'Day of month', 1),
  };
  if (schedule.enabled && !recipients.length) throw bad('Add at least one recipient for scheduled sends.');
  const col = (k: string) => (k.startsWith('portal:') ? k : k.split(':')[1]);
  return {
    name, description, data_source: source, report_type: type, chart_type: type === 'chart' ? chartType : null,
    selected_fields: fields.map((f: any) => col(f.key)),
    field_labels: Object.fromEntries(fields.filter((f: any) => f.rename).map((f: any) => [f.key, f.rename])),
    selected_board_ids: source === 'portal' ? [] : boards.map(sl => slugToId[sl]),
    filters, group_by: groupBy ? [groupBy] : [], order_by: sort, schedule,
    is_active: b.active !== false,
    extra: { boardSlugs: source === 'portal' ? [] : boards, fieldKeys: fields.map((f: any) => f.key) },
  };
}

async function slugMap(clientId: string) {
  const { boards } = await practiceBoards(clientId);
  return Object.fromEntries(boards.map(b => [b.boardSlug, b.id]));
}

/** The report row after checking the viewer may reach its practice. */
async function target(v: Viewer, id: string) {
  const r = await one('SELECT * FROM custom_reports WHERE id = $1', [id]);
  if (!r) throw missing('Report');
  const scope = clientScope(v);
  if (scope !== null && !scope.includes(r.client_id)) throw forbidden('You can only change your own practice.');
  return r;
}

const creatorType = (v: Viewer) => (v.kind === 'admin' ? 'admin' : 'medical_practice');

export async function createReport(v: Viewer, b: any, meta: Meta) {
  const cid = String(b?.clientId ?? '');
  const [, p, n, slugs] = await Promise.all([
    requireAdminPerm(v, PERM), requireClient(v, b?.clientId),
    one<{ n: number }>('SELECT count(*)::int AS n FROM custom_reports WHERE client_id = $1', [cid]),
    b?.duplicateOf === undefined ? slugMap(cid) : Promise.resolve({} as Record<string, string>),
  ]);
  if ((n?.n ?? 0) >= MAX_REPORTS) throw bad(`A practice can have at most ${MAX_REPORTS} reports.`);
  let row: Record<string, any>;
  if (b.duplicateOf !== undefined) {
    const src = await target(v, String(b.duplicateOf));
    if (src.client_id !== p.id) throw bad('That report belongs to another practice.');
    row = {
      name: `${String(src.name).slice(0, 110)} (Copy)`, description: src.description, data_source: src.data_source, report_type: src.report_type, chart_type: src.chart_type,
      selected_fields: src.selected_fields, field_labels: src.field_labels, selected_board_ids: src.selected_board_ids, filters: src.filters, group_by: src.group_by,
      order_by: src.order_by, schedule: src.schedule ? { ...src.schedule, enabled: false } : null, is_active: false, extra: src.extra ?? {},
    };
  } else {
    row = toRow(b.report, slugs);
  }
  const id = shortId('rpt');
  await q(`INSERT INTO custom_reports (id, client_id, name, description, data_source, report_type, chart_type, selected_fields, field_labels, selected_board_ids,
             filters, group_by, order_by, schedule, is_active, created_at, updated_at, created_by, created_by_type, created_by_name, updated_by, extra)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now(),now(),$16,$17,$18,$16,$19)`,
    [id, p.id, row.name, row.description, row.data_source, row.report_type, row.chart_type, row.selected_fields, JSON.stringify(row.field_labels ?? {}),
      row.selected_board_ids, JSON.stringify(row.filters ?? []), row.group_by ?? [], JSON.stringify(row.order_by ?? []), row.schedule ? JSON.stringify(row.schedule) : null,
      row.is_active, v.email, creatorType(v), v.name, JSON.stringify(row.extra ?? {})]);
  await logWrite(v, p.id, 'custom_report_created', `Created report "${row.name}" for ${p.name}`,
    { reportId: id, reportName: row.name, scheduled: !!row.schedule?.enabled, ...(b.duplicateOf ? { duplicatedFrom: String(b.duplicateOf) } : {}) }, meta);
  return { id, name: row.name };
}

export async function updateReport(v: Viewer, id: string, b: any, meta: Meta) {
  const [, cur] = await Promise.all([requireAdminPerm(v, PERM), target(v, id)]);
  const [p, slugs] = await Promise.all([requireClient(v, cur.client_id), slugMap(cur.client_id)]);
  const row = toRow(b?.report, slugs);
  await q(`UPDATE custom_reports SET name=$2, description=$3, data_source=$4, report_type=$5, chart_type=$6, selected_fields=$7, field_labels=$8, selected_board_ids=$9,
             filters=$10, group_by=$11, order_by=$12, schedule=$13, is_active=$14, updated_at=now(), updated_by=$15, extra = extra || $16 WHERE id=$1`,
    [id, row.name, row.description, row.data_source, row.report_type, row.chart_type, row.selected_fields, JSON.stringify(row.field_labels), row.selected_board_ids,
      JSON.stringify(row.filters), row.group_by, JSON.stringify(row.order_by), JSON.stringify(row.schedule), row.is_active, v.email, JSON.stringify(row.extra)]);
  await logWrite(v, p.id, 'custom_report_updated', `Updated report "${row.name}" for ${p.name}`, { reportId: id, reportName: row.name, scheduled: row.schedule.enabled }, meta);
  return { id, name: row.name };
}

export async function setReportActive(v: Viewer, id: string, b: any, meta: Meta) {
  if (typeof b?.active !== 'boolean') throw bad('Say whether the report is active.');
  const [, cur] = await Promise.all([requireAdminPerm(v, PERM), target(v, id)]);
  await q('UPDATE custom_reports SET is_active = $2, updated_at = now(), updated_by = $3 WHERE id = $1', [id, b.active, v.email]);
  await logWrite(v, cur.client_id, 'custom_report_updated', `${b.active ? 'Activated' : 'Deactivated'} report "${cur.name}"`, { reportId: id, reportName: cur.name, isActive: b.active }, meta);
  return { id, active: b.active };
}

export async function deleteReport(v: Viewer, id: string, meta: Meta) {
  await requireAdminPerm(v, PERM);
  const cur = await target(v, id);
  // Run history stays (the list says it is kept); only the report itself goes.
  await q('DELETE FROM custom_reports WHERE id = $1', [id]);
  await logWrite(v, cur.client_id, 'custom_report_deleted', `Deleted report "${cur.name}"`, { reportId: id, reportName: cur.name }, meta);
  return { id };
}

/* ---------------- run ---------------- */

const specOf = (r: LiveReport): RunSpec => ({ source: r.source, boards: r.boards, fields: r.fields, filters: r.filters, groupBy: r.groupBy, sort: r.sort, timezone: r.schedule.timezone });

/** A saved report, run against the AWS tables (result dialog, CSV). */
async function runSaved(v: Viewer, id: string, limit?: number) {
  const cur = await target(v, id);
  const boards = await boardsForClient(cur.client_id);
  const report = (await hydrate([{ ...cur, _runs: [] }], () => Object.fromEntries(boards.map(b => [b.id, b.boardSlug])), true)).reports[0];
  const result = await runReportSpec(cur.client_id, specOf(report), boards, { limit });
  return { cur, report, result };
}

/** GET result of a saved report (rows for the dialog and the CSV). */
export async function reportResult(v: Viewer, id: string) {
  const { result: { fields: _f, ...result } } = await runSaved(v, id);
  return result;
}

/** Live preview of an unsaved report in the builder (first rows + totals + chart). */
export async function previewReport(v: Viewer, clientId: string | null, rawSpec: string | null) {
  let parsed: unknown;
  try { parsed = JSON.parse(rawSpec || 'null'); } catch { throw bad('Invalid report.'); }
  const spec = parseSpec(parsed);
  const [p, boards] = await Promise.all([requireClient(v, clientId), boardsForClient(String(clientId ?? ''))]);
  const { fields: _f, ...result } = await runReportSpec(p.id, spec, boards, { limit: 100 });
  return result;
}

/** "Run now": runs the report on the AWS data and records a manual run with the real row count. */
export async function runReport(v: Viewer, id: string, _b: any, meta: Meta) {
  const [, { cur, result }] = await Promise.all([requireAdminPerm(v, PERM), runSaved(v, id)]);
  const rows = result.total;
  const runId = `run_${crypto.randomBytes(6).toString('hex')}`;
  await Promise.all([
    q(`INSERT INTO custom_report_runs (report_id, id, report_name, client_id, trigger, status, recipient_count, recipients, row_count, failed_recipients, error, run_by, created_at, extra)
       VALUES ($1,$2,$3,$4,'manual','downloaded',0,'{}',$5,'{}',null,$6,now(),$7)`,
      [id, runId, cur.name, cur.client_id, rows, v.email, JSON.stringify({ source: 'new-ui', truncated: result.truncated })]),
    q('UPDATE custom_reports SET last_run = now() WHERE id = $1', [id]),
  ]);
  await logWrite(v, cur.client_id, 'custom_report_run', `Ran report "${cur.name}" (${rows} rows)`, { reportId: id, reportName: cur.name, runId, rowCount: rows, trigger: 'manual' }, meta);
  const { fields: _f, ...out } = result;
  return { runId, rows, result: out };
}
