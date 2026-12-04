// Runs a custom report against the AWS tables, for one practice:
// - Monday data: synced_board_items of the practice for the report's boards. Columns map through
//   board_columns: 'name' -> item_name, mapped fields (clients.monday_config.fieldMappings) -> fields.*,
//   else custom_fields[columnId] (rawValue in boards.ts). Board relations resolve to linked item names.
// - Portal data: the practice's portal users, completed intake forms and submitted cases.
// Rows from several boards / portal tables are appended (one row per item), as the portal's report
// runner does; each filter applies to the rows of its own board / portal table. Filters, sort, grouping and the chart aggregation are applied after one scoped query.
// Server only.
import { one, q } from '../db';
import { bad } from '../guard';
import { rawValue } from './boards';
import type { LiveBoard } from './columns';

export interface RunField {
  key: string; label: string; type: string; source: 'monday' | 'portal'; group: string; board?: string;
  options?: string[]; money?: boolean;
}
export interface RunFilter { id?: string; field: string; operator: string; value: string; value2?: string }
export interface RunSpec {
  source: 'monday' | 'portal' | 'combined';
  boards: string[];
  fields: { key: string; rename?: string }[];
  filters: RunFilter[];
  groupBy: string;
  sort: { field: string; dir: 'asc' | 'desc' }[];
  timezone?: string;
}
export interface RunResult {
  total: number;
  rows: Record<string, any>[];
  truncated: boolean;
  /** Values seen (before filtering) for filtered choice fields without fixed labels, for the filter pickers. */
  values: Record<string, string[]>;
  chart: { data: { label: string; value: number }[]; groupLabel: string; valueLabel: string; money: boolean };
}

const MAX_ROWS = 5000;
const MAX_CHART_GROUPS = 10;
const KEY_RE = /^[A-Za-z0-9_-]{1,120}:[A-Za-z0-9_-]{1,120}$/;

/* ---------------- portal fields ---------------- */

type PortalKind = 'users' | 'intake' | 'cases';
interface PortalDef extends RunField { kind: PortalKind; col: string }

/** Fields the "Portal database" source offers; each is backed by a column of a portal table. */
const PORTAL: PortalDef[] = ([
  { key: 'portal:user_name', label: 'User name', type: 'text', group: 'Portal users', kind: 'users', col: 'name' },
  { key: 'portal:user_email', label: 'User email', type: 'text', group: 'Portal users', kind: 'users', col: 'email' },
  { key: 'portal:user_role', label: 'User role', type: 'status', group: 'Portal users', kind: 'users', col: 'kind', options: ['Internal user', 'External user', 'Attorney'] },
  { key: 'portal:user_status', label: 'User status', type: 'status', group: 'Portal users', kind: 'users', col: 'status' },
  { key: 'portal:last_login', label: 'Last sign-in', type: 'date', group: 'Portal users', kind: 'users', col: 'last_login' },
  { key: 'portal:login_count', label: 'Sign-ins', type: 'numbers', group: 'Portal users', kind: 'users', col: 'login_count' },
  { key: 'portal:intake_submitted', label: 'Intake submitted on', type: 'date', group: 'Intake submissions', kind: 'intake', col: 'completed_at' },
  { key: 'portal:intake_language', label: 'Intake language', type: 'status', group: 'Intake submissions', kind: 'intake', col: 'language' },
  { key: 'portal:intake_attorney', label: 'Intake attorney', type: 'text', group: 'Intake submissions', kind: 'intake', col: 'attorney_name' },
  { key: 'portal:case_submitted_by', label: 'Case submitted by', type: 'text', group: 'Submitted cases', kind: 'cases', col: 'submitter_name' },
  { key: 'portal:case_submitter_type', label: 'Submitter type', type: 'status', group: 'Submitted cases', kind: 'cases', col: 'submitter_type' },
  { key: 'portal:case_submitted_on', label: 'Case submitted on', type: 'date', group: 'Submitted cases', kind: 'cases', col: 'created_at' },
  { key: 'portal:case_patient', label: 'Case patient', type: 'text', group: 'Submitted cases', kind: 'cases', col: 'patient_name' },
  { key: 'portal:case_status', label: 'Case sync status', type: 'status', group: 'Submitted cases', kind: 'cases', col: 'status' },
] as Omit<PortalDef, 'source'>[]).map(f => ({ ...f, source: 'portal' as const }));

export const PORTAL_FIELDS: RunField[] = PORTAL.map(({ kind: _k, col: _c, ...f }) => f);

/** Every field a report can use for this source and these boards. */
export function reportFields(source: RunSpec['source'], slugs: string[], boards: LiveBoard[]): RunField[] {
  const monday: RunField[] = source === 'portal' ? [] : boards.filter(b => slugs.includes(b.boardSlug)).flatMap(b => b.columns.map(c => ({
    key: `${b.boardSlug}:${c.id}`, label: c.name, type: c.type, source: 'monday' as const, group: b.name, board: b.boardSlug,
    ...(c.options?.length ? { options: c.options } : {}), ...(c.type === 'numbers' && c.settings?.unit === '$' ? { money: true } : {}),
  })));
  return [...monday, ...(source === 'monday' ? [] : PORTAL_FIELDS)];
}

/* ---------------- spec checks ---------------- */

const s = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');

/** Lenient parse of a spec from the client (used by the live preview; saved reports are validated on save). */
export function parseSpec(x: any): RunSpec {
  if (!x || typeof x !== 'object') throw bad('Invalid report.');
  const source = ['monday', 'portal', 'combined'].includes(x.source) ? x.source : 'monday';
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);
  const key = (v: unknown) => { const k = s(v, 250); return KEY_RE.test(k) ? k : ''; };
  return {
    source,
    boards: list(x.boards, 20).map(b => s(b, 120)).filter(Boolean),
    fields: list(x.fields, 100).map((f: any) => ({ key: key(f?.key), rename: s(f?.rename, 120) })).filter(f => f.key),
    filters: list(x.filters, 30).map((f: any) => ({ field: key(f?.field), operator: s(f?.operator, 30), value: s(f?.value, 500), value2: s(f?.value2, 500) })).filter(f => f.field && f.operator),
    groupBy: key(x.groupBy),
    sort: list(x.sort, 10).map((o: any) => ({ field: key(o?.field), dir: o?.dir === 'desc' ? 'desc' as const : 'asc' as const })).filter(o => o.field),
    timezone: /^[A-Za-z_]+(\/[A-Za-z_+-]+)*$/.test(s(x.timezone, 64)) ? s(x.timezone, 64) : undefined,
  };
}

/* ---------------- values ---------------- */

function normalize(type: string, v: any): any {
  if (v === undefined || v === null || v === '') return null;
  if (type === 'numbers') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (type === 'checkbox') return v === true || v === 'true' || v === 'v' || v?.checked === true;
  if (type === 'file') {
    const list = Array.isArray(v) ? v : [v];
    const names = list.map((f: any) => (typeof f === 'string' ? f : f?.name)).filter(Boolean);
    return names.length ? names.join(', ') : null;
  }
  if (type === 'date') {
    if (v instanceof Date) return v.toISOString();
    const str = typeof v === 'object' ? String(v.date ?? v.text ?? '') : String(v);
    return str || null;
  }
  if (Array.isArray(v)) return v.map(x => (typeof x === 'object' ? x?.name ?? x?.text ?? '' : String(x))).filter(Boolean).join(', ') || null;
  if (typeof v === 'object') return v.text ?? v.label ?? v.name ?? JSON.stringify(v);
  return v;
}

const isEmpty = (v: any) => v === undefined || v === null || v === '';
const dateOnly = (v: any) => (typeof v === 'string' ? v.slice(0, 10) : v instanceof Date ? v.toISOString().slice(0, 10) : '');

/** Calendar date (YYYY-MM-DD) in a timezone, shifted by whole days. */
function dayIn(tz: string, shift = 0, base = Date.now()): string {
  const d = new Date(base + shift * 86400000);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function kindOf(type?: string) {
  return type === 'numbers' ? 'number' : type === 'date' ? 'date' : type === 'status' || type === 'dropdown' || type === 'checkbox' ? 'status' : 'text';
}

/** Same operators and meaning as the builder's filter row (report-builder.tsx OPS), plus the portal's legacy names. */
function matches(v: any, f: RunFilter, type: string | undefined, tz: string): boolean {
  const op = ({ greater_than: 'gt', less_than: 'lt', is_not_empty: 'not_empty', in_last_7_days: 'last_7', in_last_30_days: 'last_30' } as Record<string, string>)[f.operator] ?? f.operator;
  if (op === 'is_empty') return isEmpty(v);
  if (op === 'not_empty') return !isEmpty(v);
  const k = kindOf(type);
  if (k === 'status') {
    const set = f.value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
    if (!set.length) return true;
    const val = typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v ?? '').toLowerCase();
    return op === 'not_equals' ? !set.includes(val) : set.includes(val);
  }
  if (k === 'number') {
    if (f.value === '') return true;
    const n = Number(f.value);
    if (!Number.isFinite(n)) return true;
    if (v === null || v === undefined) return op === 'not_equals';
    return op === 'gt' ? v > n : op === 'lt' ? v < n : op === 'not_equals' ? v !== n : v === n;
  }
  if (k === 'date') {
    const d = dateOnly(v);
    const today = dayIn(tz);
    switch (op) {
      case 'today': return d === today;
      case 'yesterday': return d === dayIn(tz, -1);
      case 'tomorrow': return d === dayIn(tz, 1);
      case 'last_7': return !!d && d <= today && d > dayIn(tz, -7);
      case 'last_30': return !!d && d <= today && d > dayIn(tz, -30);
      case 'this_week': {
        // Sunday to Saturday of the current week, in the report's timezone.
        const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
        return !!d && d >= dayIn(tz, -dow) && d <= dayIn(tz, 6 - dow);
      }
      case 'this_month': return !!d && d.slice(0, 7) === today.slice(0, 7);
      case 'custom_range': {
        const [from, to] = f.value.includes('|') && !f.value2 ? f.value.split('|') : [f.value, f.value2 ?? ''];
        if (!from && !to) return true;
        return !!d && (!from || d >= from) && (!to || d <= to);
      }
      case 'gt': return !f.value || (!!d && d > f.value);
      case 'lt': return !f.value || (!!d && d < f.value);
      case 'not_equals': return !f.value || d !== f.value;
      default: return !f.value || d === f.value;
    }
  }
  const str = String(v ?? '').toLowerCase();
  const x = f.value.toLowerCase();
  if (!x) return true;
  return op === 'not_equals' ? str !== x : op === 'contains' ? str.includes(x) : op === 'starts_with' ? str.startsWith(x) : str === x;
}

function compare(a: any, b: any): number {
  const ea = isEmpty(a), eb = isEmpty(b);
  if (ea || eb) return ea && eb ? 0 : ea ? 1 : -1; // empty values last
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
}

/* ---------------- data ---------------- */

const contains = (col: string) => `(${col}.client_id = $1 OR coalesce(${col}.clients, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))`;

const PORTAL_SQL: Record<PortalKind, string> = {
  users: `SELECT 'i:' || id AS id, 'Internal user' AS kind, name, email, status, greatest(last_access_at, last_portal_access_at, last_extension_access_at) AS last_login, coalesce(login_count, 0) AS login_count
            FROM internal_users i WHERE i.client_id = $1
          UNION ALL
          SELECT 'e:' || id, 'External user', name, email, status, greatest(last_access_at, last_portal_access_at, last_extension_access_at), coalesce(login_count, 0)
            FROM external_users e WHERE ${contains('e')}
          UNION ALL
          SELECT 'a:' || id, 'Attorney', name, email, status, greatest(last_access_at, last_portal_access_at, last_extension_access_at), coalesce(login_count, 0)
            FROM attorneys a WHERE ${contains('a')}`,
  intake: `SELECT 't:' || id AS id, completed_at, coalesce(form_data->>'language', extra->>'language') AS language, attorney_name
           FROM intake_tokens WHERE client_id = $1 AND status = 'completed'`,
  cases: `SELECT 'c:' || id AS id, submitter_name, submitter_type, created_at, patient_name, status
          FROM case_submissions WHERE client_id = $1`,
};

/** Runs the report for one practice. `boards` are that practice's boards (columns.ts). */
export async function runReportSpec(clientId: string, spec: RunSpec, boards: LiveBoard[], opts: { limit?: number } = {}): Promise<RunResult & { fields: RunField[] }> {
  const fields = reportFields(spec.source, spec.boards, boards);
  const byKey = new Map(fields.map(f => [f.key, f]));
  const used = Array.from(new Set([...spec.fields.map(f => f.key), ...spec.filters.map(f => f.field), ...spec.sort.map(o => o.field), spec.groupBy].filter(k => k && byKey.has(k))));
  const chosen = spec.fields.map(f => f.key).filter(k => byKey.has(k));

  // Boards and portal tables the report touches (a board with no used column still contributes rows).
  const slugs = spec.source === 'portal' ? [] : spec.boards.filter(sl => boards.some(b => b.boardSlug === sl));
  const boardIds = slugs.map(sl => boards.find(b => b.boardSlug === sl)!.id);
  const kinds = spec.source === 'monday' ? [] : Array.from(new Set(used.map(k => PORTAL.find(p => p.key === k)?.kind).filter(Boolean) as PortalKind[]));

  const [items, cfg, ...portal] = await Promise.all([
    boardIds.length
      ? q(`SELECT id, board_id, item_name, fields, custom_fields, extra FROM synced_board_items WHERE client_id = $1 AND board_id = ANY($2) LIMIT ${MAX_ROWS + 1}`, [clientId, boardIds])
      : Promise.resolve([]),
    boardIds.length ? one(`SELECT monday_config->'fieldMappings' AS fm FROM clients WHERE id = $1`, [clientId]) : Promise.resolve(null),
    ...kinds.map(k => q(PORTAL_SQL[k], [clientId])),
  ]);
  const fm: Record<string, string> = cfg?.fm && typeof cfg.fm === 'object' ? cfg.fm : {};

  // Board relation columns show the linked items' names: one lookup for all linked ids.
  const relCols = used.map(k => byKey.get(k)!).filter(f => f.source === 'monday' && (f.type === 'board_relation' || f.type === 'subtasks'));
  let names = new Map<string, string>();
  if (relCols.length) {
    const ids = new Set<string>();
    for (const it of items) for (const f of relCols) for (const id of relIds(it, f.key.split(':')[1], fm)) ids.add(id);
    if (ids.size) {
      const rows = await q(`SELECT id, item_name FROM synced_board_items WHERE client_id = $1 AND (id = ANY($2) OR monday_item_id = ANY($2))`, [clientId, Array.from(ids)]);
      names = new Map(rows.map(r => [String(r.id), r.item_name]));
    }
  }

  let rows: Record<string, any>[] = [];
  for (const it of items) {
    const slug = slugs[boardIds.indexOf(String(it.board_id))];
    const row: Record<string, any> = { id: `m:${it.id}`, _src: slug };
    for (const k of used) {
      const f = byKey.get(k)!;
      if (f.source !== 'monday' || f.board !== slug) continue;
      const col = k.split(':')[1];
      row[k] = f.type === 'board_relation' || f.type === 'subtasks'
        ? relIds(it, col, fm).map(id => names.get(id) ?? names.get(`monday_${id}`) ?? id).join(', ') || null
        : normalize(f.type, rawValue(it, col, fm));
    }
    rows.push(row);
  }
  kinds.forEach((kind, i) => {
    for (const r of portal[i] as Record<string, any>[]) {
      const row: Record<string, any> = { id: r.id, _src: `portal:${kind}` };
      for (const p of PORTAL) if (p.kind === kind && used.includes(p.key)) row[p.key] = normalize(p.type, r[p.col]);
      rows.push(row);
    }
  });

  // Which rows a field belongs to: its board, or its portal table.
  const srcOf = (def: RunField) => (def.source === 'monday' ? def.board : `portal:${PORTAL.find(p => p.key === def.key)?.kind}`);
  const values: Record<string, string[]> = {};
  for (const f of spec.filters) {
    const def = byKey.get(f.field);
    if (!def || def.options?.length || kindOf(def.type) !== 'status' || values[f.field]) continue;
    values[f.field] = Array.from(new Set(rows.filter(r => r._src === srcOf(def)).map(r => r[f.field]).filter(v => !isEmpty(v)).map(v => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v))))).sort().slice(0, 200);
  }

  const tz = spec.timezone || 'America/New_York';
  for (const f of spec.filters) {
    const def = byKey.get(f.field);
    if (!def) continue;
    // A filter narrows the rows of its own board / portal table; rows from other sources stay (as the portal's runner does).
    const src = srcOf(def);
    rows = rows.filter(r => r._src !== src || matches(r[f.field], f, def.type, tz));
  }
  // Grouping keeps each group together (group order first), then the sort rules apply in order.
  const order = [...(spec.groupBy && byKey.has(spec.groupBy) ? [{ field: spec.groupBy, dir: 'asc' as const }] : []), ...spec.sort.filter(o => byKey.has(o.field))];
  if (order.length) {
    rows.sort((a, b) => {
      for (const o of order) {
        const c = compare(a[o.field], b[o.field]);
        if (c) return o.dir === 'desc' && !isEmpty(a[o.field]) && !isEmpty(b[o.field]) ? -c : c;
      }
      return 0;
    });
  }

  // Chart: grouped by groupBy (else the first status/text column), summing the first number column (else counting).
  const numeric = chosen.map(k => byKey.get(k)!).find(f => f.type === 'numbers');
  const groupKey = (spec.groupBy && byKey.has(spec.groupBy) ? spec.groupBy : '') || chosen.map(k => byKey.get(k)!).find(f => ['status', 'text', 'dropdown', 'people'].includes(f.type))?.key || '';
  const groups = new Map<string, number>();
  for (const r of rows) {
    const g = groupKey ? (isEmpty(r[groupKey]) ? '(empty)' : String(r[groupKey])) : 'All rows';
    groups.set(g, (groups.get(g) || 0) + (numeric ? Number(r[numeric.key]) || 0 : 1));
  }
  let data = Array.from(groups, ([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  if (data.length > MAX_CHART_GROUPS) {
    const rest = data.slice(MAX_CHART_GROUPS - 1);
    data = [...data.slice(0, MAX_CHART_GROUPS - 1), { label: `Other (${rest.length})`, value: rest.reduce((a, d) => a + d.value, 0) }];
  }

  const total = rows.length;
  const limit = Math.min(opts.limit ?? MAX_ROWS, MAX_ROWS);
  const keep = Array.from(new Set([...chosen, ...(groupKey ? [groupKey] : [])]));
  return {
    fields,
    total,
    truncated: total > limit || items.length > MAX_ROWS,
    values,
    rows: rows.slice(0, limit).map(r => Object.fromEntries([['id', r.id], ...keep.map(k => [k, r[k] ?? null])])),
    chart: {
      data,
      groupLabel: groupKey ? byKey.get(groupKey)?.label ?? 'None' : 'None',
      valueLabel: numeric ? `Sum of ${numeric.label}` : 'Count',
      money: !!numeric?.money,
    },
  };
}

/** Linked item ids of a relation column (custom_fields value, or extra.subitems for subitems). */
function relIds(item: Record<string, any>, col: string, fm: Record<string, string>): string[] {
  let v = rawValue(item, col, fm);
  if ((v === null || v === undefined) && col === 'subitems') v = item.extra?.subitems;
  if (v && typeof v === 'object' && !Array.isArray(v)) v = v.linkedPulseIds ?? v.ids ?? v.items ?? [];
  if (typeof v === 'string') v = v.split(',');
  return Array.isArray(v) ? v.map((x: any) => String(x?.linkedPulseId ?? x?.id ?? x).trim()).filter(Boolean) : [];
}
