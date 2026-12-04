// Activity logs: one normalized view over every log table, the way the portal's /api/admin/logs merges them.
// actor = performed_by || admin_email || email || updated_by. Paginated, filtered and searched in SQL.
// Admins see every table; a practice sees its own client_id rows only (no admin_activity_logs, audit_logs, webhook_logs).
import { q } from '../db';
import { bad, iso, type Viewer } from '../guard';

interface Source {
  key: string;
  table: string;
  label: string;
  adminOnly?: boolean;
  actor: string;
  actorId: string;
  client: string;     // SQL for the row's practice (clients.id), or NULL
  action: string;
  desc: string;
  status: string;
  ip: string;
  ua: string;
  meta: string;
}

const humanAction = (col = 'action') => `initcap(replace(${col}, '_', ' '))`;

// Every expression below is a constant: no input ever reaches these strings.
const SOURCES: Source[] = [
  { key: 'admin', table: 'admin_activity_logs', label: 'Admin', adminOnly: true,
    actor: 'coalesce(admin_email, email)', actorId: 'coalesce(user_id, admin_email, email)', client: 'target_client_id', action: 'action',
    desc: `coalesce(details->>'description', ${humanAction()} || coalesce(' · ' || target_email, ''))`, status: 'status', ip: 'ip_address', ua: 'user_agent', meta: 'details' },
  { key: 'practice', table: 'medical_practice_logs', label: 'Medical practice',
    actor: 'performed_by', actorId: 'coalesce(performed_by_user_id, user_id, client_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'status', ip: `coalesce(ip_address, metadata->>'ipAddress')`, ua: `coalesce(user_agent, metadata->>'userAgent')`, meta: 'metadata' },
  { key: 'internal_user', table: 'internal_user_logs', label: 'Internal user',
    actor: 'performed_by', actorId: 'coalesce(performed_by_user_id, user_id, internal_user_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'status', ip: `coalesce(ip_address, metadata->>'ipAddress')`, ua: `coalesce(user_agent, metadata->>'userAgent')`, meta: 'metadata' },
  { key: 'external_user', table: 'external_user_logs', label: 'External user',
    actor: 'coalesce(performed_by, user_email)', actorId: 'coalesce(performed_by_user_id, user_id, external_user_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'status', ip: `coalesce(ip_address, metadata->>'ipAddress')`, ua: `coalesce(user_agent, metadata->>'userAgent')`, meta: 'metadata' },
  { key: 'attorney', table: 'attorney_logs', label: 'Attorney',
    actor: 'coalesce(performed_by, email)', actorId: 'coalesce(performed_by_user_id, user_id, attorney_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'status', ip: `coalesce(ip_address, metadata->>'ipAddress')`, ua: `coalesce(user_agent, metadata->>'userAgent')`, meta: 'metadata' },
  { key: 'external_company', table: 'external_company_logs', label: 'External company',
    actor: 'performed_by', actorId: 'coalesce(performed_by_user_id, user_id, company_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()}) || coalesce(' · ' || company_name, '')`, status: 'status', ip: 'ip_address', ua: 'user_agent', meta: 'metadata' },
  { key: 'company_admin', table: 'company_admin_logs', label: 'Company admin',
    actor: 'performed_by', actorId: 'coalesce(target_user_id, company_id)', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'NULL::text', ip: 'NULL::text', ua: 'NULL::text', meta: 'metadata' },
  { key: 'phi_access', table: 'phi_access_logs', label: 'PHI access',
    actor: 'email', actorId: 'user_id', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()} || coalesce(' · ' || resource_type, '') || coalesce(' ' || resource_id, ''))`, status: 'NULL::text', ip: 'ip_address', ua: 'user_agent',
    meta: `jsonb_build_object('role', role, 'resourceType', resource_type, 'resourceId', resource_id)` },
  { key: 'audit', table: 'audit_logs', label: 'Audit (PHI export)', adminOnly: true,
    actor: 'email', actorId: 'user_id', client: 'client_id', action: 'action',
    desc: `'Exported ' || coalesce(record_count, 0) || ' row(s)' || coalesce(', ' || column_count || ' field(s)', '') || ' as ' || upper(coalesce(export_type, 'file')) || coalesce(' from ' || board_slug, '')`,
    status: 'NULL::text', ip: 'ip_address', ua: 'user_agent',
    meta: `jsonb_build_object('exportType', export_type, 'recordCount', record_count, 'boardSlug', board_slug, 'role', role)` },
  { key: 'item_update', table: 'item_update_logs', label: 'Item edit',
    actor: 'updated_by', actorId: 'user_id', client: 'client_id', action: `'item_edit'`,
    desc: `'Edited "' || coalesce(item_name, item_id, 'item') || '" on ' || coalesce(board_name, board_slug, 'board') || coalesce(' (columns: ' || array_to_string(columns_updated, ', ') || ')', '')`,
    status: `CASE WHEN success = false THEN 'FAILED' ELSE NULL END`, ip: 'NULL::text', ua: 'NULL::text',
    meta: `jsonb_build_object('boardSlug', board_slug, 'columns', column_details, 'role', user_role)` },
  { key: 'failed_login', table: 'failed_login_logs', label: 'Failed login',
    actor: 'email', actorId: 'email', client: 'NULL::text', action: `'failed_login'`,
    desc: `coalesce(reason, 'Failed sign-in')`, status: `'FAILED'`, ip: 'ip_address', ua: 'NULL::text',
    meta: `jsonb_build_object('userType', user_type, 'reason', reason)` },
  { key: 'webhook', table: 'webhook_logs', label: 'Monday.com webhook', adminOnly: true,
    actor: 'performed_by', actorId: 'performed_by_user_id', client: 'client_id', action: 'action',
    desc: `coalesce(description, ${humanAction()})`, status: 'NULL::text', ip: 'NULL::text', ua: 'NULL::text', meta: 'NULL::jsonb' },
];

export const LOG_SOURCES = SOURCES.map(s => ({ key: s.key, label: s.label, adminOnly: !!s.adminOnly }));

/** Emails that belong to a practice: used to scope failed_login_logs (which have no client_id). */
const PRACTICE_EMAILS = `(
  SELECT lower(email) FROM clients WHERE id = $1
  UNION SELECT lower(email) FROM internal_users WHERE client_id = $1
  UNION SELECT lower(email) FROM external_users WHERE client_id = $1 OR clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text))
  UNION SELECT lower(email) FROM attorneys WHERE client_id = $1 OR clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text))
)`;

/** UNION ALL of the allowed tables with normalized columns. $1 = the practice id when scoped. */
function unionSql(scoped: boolean, withRaw: boolean): string {
  return SOURCES.filter(s => !(scoped && s.adminOnly)).map(s => {
    let where = '';
    if (scoped) where = s.key === 'failed_login' ? `WHERE lower(t.email) IN ${PRACTICE_EMAILS}` : `WHERE ${s.client} = $1`;
    return `SELECT '${s.key}'::text AS src, '${s.label}'::text AS src_label, '${s.table}'::text AS collection, t.id::text AS id, t."timestamp" AS ts,
      coalesce(${s.actor}, 'System')::text AS actor, coalesce(${s.actorId}, '')::text AS actor_id, (${s.client})::text AS client_id,
      coalesce(${s.action}, 'unknown')::text AS action, coalesce(${s.desc}, '')::text AS description, (${s.status})::text AS status,
      (${s.ip})::text AS ip, (${s.ua})::text AS ua, (${s.meta})::jsonb AS meta, ${withRaw ? `(to_jsonb(t) - 'timestamp')` : 'NULL::jsonb'} AS raw
      FROM ${s.table} t ${where}`;
  }).join('\nUNION ALL\n');
}

// Category and result, derived the same way for filters, stats and rows.
const CATEGORY = `CASE
  WHEN src = 'phi_access' THEN 'PHI access'
  WHEN src = 'audit' OR action ILIKE '%export%' OR action ILIKE '%download%' THEN 'Export'
  WHEN src = 'failed_login' OR action ILIKE '%login%' OR action ILIKE '%logout%' OR action ILIKE '%password%' OR action ILIKE '%mfa%' THEN 'Auth'
  WHEN src = 'item_update' THEN 'Edit'
  WHEN src = 'webhook' THEN 'Webhook'
  WHEN src = 'admin' THEN 'Admin'
  WHEN src IN ('external_company', 'company_admin') OR action ILIKE '%invit%' OR action ILIKE '%created%' OR action ILIKE '%revoked%' OR action ILIKE '%deleted%' OR action ILIKE '%assigned%' OR action ILIKE '%added%' THEN 'Accounts'
  ELSE 'Activity' END`;
const DENIED = `(src = 'failed_login' OR upper(coalesce(status, '')) IN ('FAILED', 'ERROR', 'DENIED'))`;
const SIGNIN = `(lower(action) IN ('login', 'extension_login') AND NOT ${DENIED})`;

export interface LogFilters {
  from?: string | null; to?: string | null; user?: string | null; category?: string | null;
  practice?: string | null; result?: string | null; search?: string | null; source?: string | null;
}

export interface LiveLogRow {
  id: string; at: string; user: string; email: string; userId: string; userType: string; practice: string; practiceId: string;
  action: string; category: string; description: string; ip: string; result: 'OK' | 'Denied'; userAgent: string; collection: string;
  metadata: Record<string, any>; raw?: Record<string, any>;
}

export function parseFilters(sp: URLSearchParams): LogFilters & { page: number; pageSize: number } {
  const d = (v: string | null) => {
    if (!v) return null;
    const t = new Date(v);
    if (Number.isNaN(t.getTime())) throw bad('Invalid date in the filter.');
    return t.toISOString();
  };
  const s = (v: string | null, max = 200) => (v && v !== 'all' ? v.slice(0, max) : null);
  const page = Math.max(1, Math.min(10_000, parseInt(sp.get('page') || '1', 10) || 1));
  const pageSize = Math.max(5, Math.min(100, parseInt(sp.get('pageSize') || '25', 10) || 25));
  const result = s(sp.get('result'));
  if (result && result !== 'OK' && result !== 'Denied') throw bad('Invalid result filter.');
  return {
    from: d(sp.get('from')), to: d(sp.get('to')), user: s(sp.get('user')), category: s(sp.get('category')),
    practice: s(sp.get('practice')), result, search: s(sp.get('search')), source: s(sp.get('source')), page, pageSize,
  };
}

/** Builds the scoped union + WHERE for the filters. Returns SQL fragments and params. */
function build(v: Viewer, f: LogFilters, withRaw: boolean) {
  const scoped = v.role !== 'admin';
  if (scoped && !v.clientId) throw bad('Your account is not linked to a practice.');
  const params: unknown[] = scoped ? [v.clientId] : [];
  const p = (x: unknown) => { params.push(x); return `$${params.length}`; };
  const where: string[] = [];
  if (f.from) where.push(`ts >= ${p(f.from)}`);
  if (f.to) where.push(`ts <= ${p(f.to)}`);
  if (f.user) where.push(`lower(actor) = lower(${p(f.user)})`);
  if (f.category) where.push(`(${CATEGORY}) = ${p(f.category)}`);
  if (f.source) where.push(`src = ${p(f.source)}`);
  if (f.result === 'Denied') where.push(DENIED);
  if (f.result === 'OK') where.push(`NOT ${DENIED}`);
  if (f.practice && !scoped) where.push(`client_id = ${p(f.practice)}`);
  if (f.search) {
    const s = p(`%${f.search.replace(/[\\%_]/g, m => '\\' + m)}%`);
    where.push(`(actor ILIKE ${s} OR action ILIKE ${s} OR description ILIKE ${s} OR coalesce(ip, '') ILIKE ${s} OR src_label ILIKE ${s})`);
  }
  return { base: `(${unionSql(scoped, withRaw)})`, where: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

const ACTION_LABEL: Record<string, string> = {
  login: 'Signed in', logout: 'Signed out', failed_login: 'Failed sign-in', extension_login: 'Signed in (extension)',
  view_patient: 'Viewed patient', view_board: 'Viewed board', view_updates: 'Viewed updates', view_events: 'Viewed events', view_file: 'Viewed file',
  update_item: 'Updated item', item_edit: 'Edited item', bulk_download: 'Downloaded files', export_data: 'Exported data', phi_export: 'Exported PHI',
  document_viewed: 'Viewed document', document_downloaded: 'Downloaded document', submit_case: 'Submitted case',
};
export const actionLabel = (a: string) => {
  const k = a.toLowerCase();
  if (ACTION_LABEL[k]) return ACTION_LABEL[k];
  const s = k.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const SECRET_KEY = /session_?id|token|password|hash|secret|api_?key|csrf|code$/i;
/** Masks anything that looks like a session id, token or secret to its last 6 characters. */
export function scrub(x: any, depth = 0): any {
  if (depth > 6 || x === null || x === undefined) return x;
  if (Array.isArray(x)) return x.slice(0, 50).map(v => scrub(v, depth + 1));
  if (typeof x === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(x)) {
      if (SECRET_KEY.test(k) && v !== null && v !== undefined && v !== '') out[k] = typeof v === 'string' ? `…${v.slice(-6)}` : '…';
      else out[k] = scrub(v, depth + 1);
    }
    return out;
  }
  return x;
}

function toRow(r: Record<string, any>, practices: Map<string, string>): LiveLogRow {
  const denied = r.src === 'failed_login' || ['FAILED', 'ERROR', 'DENIED'].includes(String(r.status || '').toUpperCase());
  return {
    id: `${r.src}:${r.id}`, at: iso(r.ts) ?? '', user: r.actor, email: r.actor, userId: r.actor_id || '', userType: r.src_label,
    practice: r.client_id ? practices.get(r.client_id) ?? r.client_id : '—', practiceId: r.client_id ?? '',
    action: actionLabel(r.action), category: r.category, description: r.description, ip: r.ip ? String(r.ip).split(',')[0].trim() : '',
    result: denied ? 'Denied' : 'OK', userAgent: r.ua || '', collection: r.collection,
    metadata: scrub(r.meta || {}), raw: r.raw ? scrub(r.raw) : undefined,
  };
}

async function practiceNames(): Promise<Map<string, string>> {
  const rows = await q<{ id: string; name: string }>('SELECT id, coalesce(name, practice_name, email) AS name FROM clients');
  return new Map(rows.map(r => [r.id, r.name]));
}

export interface LogsPage {
  rows: LiveLogRow[]; total: number; totalAll: number; page: number; pageSize: number;
  stats: { signins: number; failed: number; phi: number };
  chart: { label: string; ok: number; denied: number; t: number }[];
  users: { id: string; name: string }[];
  categories: string[];
  practices: { id: string; name: string }[];
}

export async function queryLogs(v: Viewer, f: LogFilters & { page: number; pageSize: number; hourly?: boolean }): Promise<LogsPage> {
  const { base, where, params } = build(v, f, true);
  const lean = build(v, f, false).base;
  const all = build(v, {}, false);
  const offset = (f.page - 1) * f.pageSize;
  const bucket = f.hourly ? 'hour' : 'day';
  const [rows, agg, chart, totalAll, users, names] = await Promise.all([
    q(`SELECT u.*, ${CATEGORY} AS category FROM ${base} u ${where} ORDER BY ts DESC, id LIMIT ${f.pageSize} OFFSET ${offset}`, params),
    q<{ total: number; signins: number; failed: number; phi: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE ${SIGNIN})::int AS signins, count(*) FILTER (WHERE ${DENIED})::int AS failed,
              count(*) FILTER (WHERE src = 'phi_access')::int AS phi
       FROM ${lean} u ${where}`, params),
    q<{ b: Date; ok: number; denied: number }>(
      `SELECT date_trunc('${bucket}', ts) AS b, count(*) FILTER (WHERE NOT ${DENIED})::int AS ok, count(*) FILTER (WHERE ${DENIED})::int AS denied
       FROM ${lean} u ${where} GROUP BY 1 ORDER BY 1 DESC LIMIT 31`, params),
    q<{ n: number }>(`SELECT count(*)::int AS n FROM ${all.base} u`, all.params),
    q<{ actor: string }>(`SELECT actor, count(*) AS n FROM ${all.base} u GROUP BY actor ORDER BY n DESC LIMIT 300`, all.params),
    practiceNames(),
  ]);
  const categories = ['Accounts', 'Activity', 'Admin', 'Auth', 'Edit', 'Export', 'PHI access', 'Webhook']
    .filter(c => v.role === 'admin' || (c !== 'Admin' && c !== 'Webhook'));
  return {
    rows: rows.map(r => toRow(r, names)),
    total: agg[0]?.total ?? 0, totalAll: totalAll[0]?.n ?? 0, page: f.page, pageSize: f.pageSize,
    stats: { signins: agg[0]?.signins ?? 0, failed: agg[0]?.failed ?? 0, phi: agg[0]?.phi ?? 0 },
    chart: chart.reverse().map(c => {
      const d = new Date(c.b);
      return { label: f.hourly ? `${d.getHours()}:00` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), ok: c.ok, denied: c.denied, t: d.getTime() };
    }),
    users: users.map(u => ({ id: u.actor, name: u.actor })).sort((a, b) => a.name.localeCompare(b.name)),
    categories,
    practices: v.role === 'admin' ? Array.from(names, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)) : [],
  };
}

export const EXPORT_LIMIT = 10_000;

/** The filtered set for CSV export (no raw payloads), newest first, capped at EXPORT_LIMIT. */
export async function exportLogs(v: Viewer, f: LogFilters): Promise<{ rows: LiveLogRow[]; capped: boolean }> {
  const { base, where, params } = build(v, f, false);
  const [rows, names] = await Promise.all([
    q(`SELECT u.*, ${CATEGORY} AS category FROM ${base} u ${where} ORDER BY ts DESC, id LIMIT ${EXPORT_LIMIT + 1}`, params),
    practiceNames(),
  ]);
  return { rows: rows.slice(0, EXPORT_LIMIT).map(r => toRow(r, names)), capped: rows.length > EXPORT_LIMIT };
}

const cell = (x: unknown) => {
  let s = x === null || x === undefined ? '' : String(x);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // no formula injection in Excel
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function logsCsv(v: Viewer, rows: LiveLogRow[]): string {
  const admin = v.role === 'admin';
  const header = ['Timestamp', 'User type', 'Action', 'Category', 'Description', 'Performed by', 'User ID', 'IP address', 'Status', 'Collection', ...(admin ? ['Practice'] : [])];
  const lines = rows.map(r => [r.at, r.userType, r.action, r.category, r.description, r.email, r.userId, r.ip, r.result, r.collection, ...(admin ? [r.practice] : [])].map(cell).join(','));
  return [header.join(','), ...lines].join('\r\n');
}
