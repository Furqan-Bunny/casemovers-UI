// Boards for the new UI's live mode: rows come from synced_board_items (copies of Monday items),
// columns/labels/editability from the viewer's EFFECTIVE dashboard config (per-user/company custom
// config merged over the practice's role-based dashboard_configs, same rules as the portal's
// lib/resolve-user-dashboards.ts + lib/dashboard-role-match.ts).
//
// Scoping is enforced here, not in the UI: a viewer only gets items whose client_id is one of their
// practices AND whose board is enabled for them at that practice, and only the columns that practice's
// config makes visible. Writes re-check the same rules.
import { cache } from 'react';
import crypto from 'node:crypto';
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';
import { matchRoleConfigs } from '@/lib/dashboard-role-match';
import { itemMatchesConditions, matchConditionsColumnIds, matchConditionsHasRules } from '@/lib/utils/filter-rules';
import type { PreviewBoard, PreviewColumn, Row } from '@/app/ui-preview/_mock/data';

export type Meta = { ip: string; ua: string };

/** Board slug -> Monday board id used by the seed / test data (configs can override per practice). */
export const BOARD_IDS: Record<string, string> = {
  patients: '7100000001', appointments: '7100000002', billing: '7100000003', 'funding-batches': '7100000004', 'records-requests': '7100000005',
};
export const SLUG_ORDER = ['patients', 'appointments', 'billing', 'funding-batches', 'records-requests'];
const DESCRIPTIONS: Record<string, string> = {
  patients: 'Every injury case and where it stands.', appointments: 'Visits across all locations.', billing: 'Bills, balances and payments per case.',
  'funding-batches': 'Each batch groups the appointments a funder paid for.', 'records-requests': 'Requests for medical records and their progress.',
};
const ICONS: Record<string, PreviewBoard['icon']> = { patients: 'users', appointments: 'calendar', billing: 'dollar', 'funding-batches': 'layers', 'records-requests': 'file' };
const DEFAULT_FIELD_MAPPINGS: Record<string, string> = { patientName: 'name', status: 'status', dateOfInjury: 'date4' };
const MAX_ROWS = 5000;

// ---------------------------------------------------------------------------------------------
// Who is asking: scope (practices) and the inputs of the dashboard-config match
// ---------------------------------------------------------------------------------------------

export interface Actor {
  v: Viewer;
  /** Role string the portal uses in configs and logs. */
  userRole: 'medical_practice' | 'internal_user' | 'provider' | 'non-provider' | 'company_admin' | 'attorney';
  actualRole: string | null;
  displayRole: string | null;
  row: Record<string, any>;
  company: Record<string, any> | null;
  /** Practices (clients.id) the viewer is assigned to. Switched-off practices are filtered out by practiceConfigs(). */
  scope: string[];
}

const ids = (list: unknown): string[] =>
  Array.isArray(list) ? list.map((c: any) => String(c?.clientId ?? '')).filter(Boolean) : [];
const uniq = (a: (string | null | undefined)[]) => Array.from(new Set(a.filter(Boolean) as string[]));

/** Cached per request (the layout, page and API share one lookup for the same viewer object). */
export const actorFor = cache(actorForImpl);
async function actorForImpl(v: Viewer): Promise<Actor> {
  if (v.kind === 'admin') throw forbidden('Boards are shown per practice user. Sign in as a practice, staff, company or attorney account.');
  const table = { practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' }[v.kind];
  const row = await one<Record<string, any>>(`SELECT * FROM ${table} WHERE id = $1`, [v.id]);
  if (!row) throw forbidden();
  let company: Record<string, any> | null = null;
  let scope: string[] = [];
  let userRole: Actor['userRole'];
  let actualRole: string | null = null;
  if (v.kind === 'practice') { userRole = 'medical_practice'; scope = [row.id]; }
  else if (v.kind === 'internal') { userRole = 'internal_user'; actualRole = row.role ?? null; scope = uniq([row.client_id]); }
  else if (v.kind === 'attorney') { userRole = 'attorney'; scope = uniq([row.client_id, ...ids(row.clients)]); }
  else {
    company = row.company_id ? await one('SELECT * FROM external_companies WHERE company_id = $1 LIMIT 1', [row.company_id]) : null;
    if (company && (company.status === 'revoked' || company.status === 'suspended')) throw forbidden('Your company no longer has access.');
    const isAdmin = !!row.is_company_admin || row.role === 'company_admin';
    userRole = isAdmin ? 'company_admin' : row.role === 'provider' ? 'provider' : 'non-provider';
    actualRole = isAdmin ? 'company_admin' : row.role ?? null;
    scope = uniq([row.client_id, ...ids(row.clients), ...(isAdmin ? ids(company?.clients) : [])]);
  }
  // Practices that no longer exist or are switched off are dropped where the practices are read (practiceConfigs,
  // submit-case targets), which saves a round trip here. A practice account that is switched off has no scope.
  if (v.kind === 'practice' && String(row.status || '') === 'inactive') scope = [];
  return { v, userRole, actualRole, displayRole: row.display_role ?? row.custom_role_label ?? null, row, company, scope };
}

// ---------------------------------------------------------------------------------------------
// Effective dashboard config
// ---------------------------------------------------------------------------------------------

async function resolveTemplate(cfg: any): Promise<any | null> {
  if (!cfg?.templateId) return cfg;
  const t = await one<{ custom_dashboard_config: any }>('SELECT custom_dashboard_config FROM dashboard_templates WHERE id = $1', [String(cfg.templateId)]);
  const content = t?.custom_dashboard_config;
  if (!content?.enabled) return null;
  const out: any = { ...cfg, ...JSON.parse(JSON.stringify(content)), enabled: true, templateId: cfg.templateId };
  if (cfg.companyDocId) {
    const co = await one<{ clients: any }>('SELECT clients FROM external_companies WHERE id = $1', [String(cfg.companyDocId)]);
    const allowed = new Set(ids(co?.clients));
    if (allowed.size) out.boards = (out.boards || []).filter((b: any) => !b.clientId || allowed.has(String(b.clientId)));
  }
  return out;
}

/** Per-user / per-company custom config (null when none is enabled). */
export async function customConfig(a: Actor): Promise<any | null> {
  let cfg: any = null;
  if (a.userRole === 'provider' || a.userRole === 'non-provider') {
    cfg = a.row.custom_dashboard_config?.enabled ? a.row.custom_dashboard_config : a.company?.custom_dashboard_config?.enabled ? a.company.custom_dashboard_config : null;
  } else if (a.userRole === 'company_admin') {
    cfg = a.company?.custom_dashboard_config?.enabled ? a.company.custom_dashboard_config : null;
  } else {
    cfg = a.row.custom_dashboard_config?.enabled ? a.row.custom_dashboard_config : null;
  }
  return cfg ? resolveTemplate(cfg) : null;
}

export interface PracticeCfg {
  id: string;
  name: string;
  fieldMappings: Record<string, string>;
  /** Effective boards for this viewer at this practice (enabled only). */
  boards: any[];
  overviewConfig: any | null;
  timelineEnabled: boolean;
  updatesEnabled: boolean;
  /** Monday column definitions (board_columns) by board id, then column id. Shared by every practice entry. */
  cols: Record<string, Record<string, ColMeta>>;
  /** Board names from the boards table, by board id. */
  boardNames: Record<string, string>;
}

/** One row of board_columns: Monday's own column model (title, type, order, status labels). */
export interface ColMeta { title: string; type: string; position: number; settings: Record<string, any> }

/** Column definitions for the given boards plus every board referenced by these practices' dashboard configs. One round trip. */
async function loadColumnMeta(clientIds: string[], extraBoardIds: string[]) {
  const rows = await q<{ board_id: string; column_id: string; title: string; type: string; position: number; settings: any; board_name: string | null }>(
    `SELECT bc.board_id, bc.column_id, bc.title, bc.type, bc.position, bc.settings, bo.name AS board_name
       FROM board_columns bc LEFT JOIN boards bo ON bo.id = bc.board_id
      WHERE bc.board_id = ANY($2) OR bc.board_id IN (
        SELECT DISTINCT b->>'boardId'
          FROM clients c,
               jsonb_array_elements(CASE WHEN jsonb_typeof(c.dashboard_configs) = 'array' THEN c.dashboard_configs ELSE '[]'::jsonb END) d,
               jsonb_array_elements(CASE WHEN jsonb_typeof(d->'boards') = 'array' THEN d->'boards' ELSE '[]'::jsonb END) b
         WHERE c.id = ANY($1))`,
    [clientIds, extraBoardIds]);
  const cols: Record<string, Record<string, ColMeta>> = {};
  const names: Record<string, string> = {};
  for (const r of rows) {
    (cols[r.board_id] ||= {})[r.column_id] = { title: r.title, type: r.type, position: Number(r.position) || 0, settings: r.settings || {} };
    if (r.board_name) names[r.board_id] = r.board_name;
  }
  return { cols, names };
}

/** Effective boards per practice in the viewer's scope. Never includes the Monday API key. */
export const practiceConfigs = cache(practiceConfigsImpl);
async function practiceConfigsImpl(a: Actor): Promise<PracticeCfg[]> {
  if (!a.scope.length) return [];
  // Independent lookups run together (each round trip to the database is slow from a dev machine).
  const [rows, custom, meta] = await Promise.all([
    q<Record<string, any>>(`SELECT id, name, dashboard_configs, monday_config->'fieldMappings' AS field_mappings FROM clients WHERE id = ANY($1) AND coalesce(status, '') <> 'inactive'`, [a.scope]),
    customConfig(a),
    loadColumnMeta(a.scope, uniq([...Object.values(BOARD_IDS), ...collectBoardIds(a.row.custom_dashboard_config), ...collectBoardIds(a.company?.custom_dashboard_config)])),
  ]);
  const byId = new Map(rows.map(r => [r.id, r]));
  return a.scope.filter(id => byId.has(id)).map(id => {
    const r = byId.get(id)!;
    const roleDash = matchRoleConfigs(r.dashboard_configs, a.userRole, a.actualRole, a.displayRole);
    const roleBoards: any[] = roleDash.flatMap((d: any) => d.boards || []).filter((b: any) => b && b.enabled !== false && (!b.clientId || b.clientId === id));
    let boards = roleBoards;
    if (custom?.boards?.length) {
      const merged = (custom.boards as any[])
        .filter(b => b && b.enabled !== false && (!b.clientId || b.clientId === id))
        .map(cb => {
          const rb = roleBoards.find(x => x.boardSlug === cb.boardSlug);
          if (!rb) return cb;
          return {
            ...cb, boardId: cb.boardId || rb.boardId, filterConfig: cb.filterConfig || rb.filterConfig,
            fileColumns: cb.fileColumns?.length ? cb.fileColumns : rb.fileColumns || [], exportConfig: cb.exportConfig ?? rb.exportConfig,
          };
        });
      const slugs = new Set(merged.map(b => b.boardSlug));
      boards = [...merged, ...roleBoards.filter(b => !slugs.has(b.boardSlug))];
    }
    // One entry per slug (first wins), in a stable order.
    const seen = new Set<string>();
    boards = boards.filter(b => b.boardSlug && !seen.has(b.boardSlug) && seen.add(b.boardSlug));
    const overview = custom?.overviewConfig?.enabled ? custom.overviewConfig : roleDash.find((d: any) => d.overviewConfig?.enabled)?.overviewConfig ?? null;
    const timeline = custom?.timelineConfig ?? roleDash.find((d: any) => d.timelineConfig)?.timelineConfig;
    const updates = custom?.updatesConfig ?? roleDash.find((d: any) => d.updatesConfig)?.updatesConfig;
    return {
      id, name: r.name, fieldMappings: { ...DEFAULT_FIELD_MAPPINGS, ...(r.field_mappings || {}) }, boards, overviewConfig: overview,
      timelineEnabled: timeline?.enabled !== false, updatesEnabled: updates?.enabled !== false, cols: meta.cols, boardNames: meta.names,
    };
  });
}

export const boardIdOf = (b: any, slug: string) => String(b?.boardId || BOARD_IDS[slug] || '');

const collectBoardIds = (cfg: any): string[] => (Array.isArray(cfg?.boards) ? cfg.boards.map((b: any) => String(b?.boardId || '')).filter(Boolean) : []);

/** board_columns row for a column of this practice's board (undefined when the column is not described there). */
export const metaOf = (p: PracticeCfg, b: any, slug: string, id: string): ColMeta | undefined => p.cols?.[boardIdOf(b, slug)]?.[id];
/** All described columns of this practice's board. */
export const colsOf = (p: PracticeCfg, b: any, slug: string): Record<string, ColMeta> => p.cols?.[boardIdOf(b, slug)] || {};

// ---------------------------------------------------------------------------------------------
// Columns and values
// ---------------------------------------------------------------------------------------------

const KNOWN_TITLES: Record<string, string> = {
  name: 'Name', status: 'Status', text_dob: 'Date of birth', person: 'Assigned to', phone: 'Phone', link_attorney: 'Attorney',
  date: 'Date', provider: 'Provider', location: 'Location', numbers_charge: 'Charge', numbers_billed: 'Billed', numbers_paid: 'Paid',
  numbers_balance: 'Balance', file_bills: 'Bills', numbers_amount: 'Amount', date_funded: 'Funded on', subitems: 'Subitems',
  date_requested: 'Requested on', file_records: 'Records',
};
const FIELD_TITLES: Record<string, string> = { patientName: 'Patient', status: 'Status', dateOfInjury: 'Date of injury', dateOfBirth: 'Date of birth' };

export function colType(id: string, meta?: any): PreviewColumn['type'] {
  const t = String(meta?.type || '').toLowerCase();
  const map: Record<string, PreviewColumn['type']> = {
    name: 'name', status: 'status', color: 'status', date: 'date', numbers: 'numbers', numeric: 'numbers', file: 'file', email: 'email', phone: 'phone',
    people: 'people', person: 'people', checkbox: 'checkbox', boolean: 'checkbox', dropdown: 'dropdown', board_relation: 'board_relation',
    text: 'text', long_text: 'text', link: 'text', mirror: 'text', subtasks: 'board_relation',
  };
  if (map[t]) return map[t];
  // Fallback only for columns that board_columns does not describe.
  if (id === 'name') return 'name';
  if (id.startsWith('status')) return 'status';
  if (id.startsWith('date')) return 'date';
  if (id.startsWith('numbers') || id.startsWith('numeric')) return 'numbers';
  if (id.startsWith('file')) return 'file';
  if (id.startsWith('person') || id.startsWith('people')) return 'people';
  if (id.startsWith('phone')) return 'phone';
  if (id.startsWith('email')) return 'email';
  if (id.startsWith('check')) return 'checkbox';
  if (id.startsWith('dropdown')) return 'dropdown';
  return 'text';
}

function humanize(s: string) {
  const t = s.replace(/_/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : s;
}

/**
 * Column title. board_columns (Monday's own title) wins, unless the practice's dashboard config gives the column an
 * explicit label of its own (not just the column id or the portal's auto-derived "dob"/"charge"-style label).
 * The id-based guess is only a fallback for columns board_columns does not describe.
 */
export function colTitle(id: string, b: any, fm: Record<string, string>, slug: string, meta?: ColMeta): string {
  const label = b?.columnLabels?.[id] ?? b?.columns?.find?.((c: any) => c?.id === id)?.title;
  const auto = id.replace(/^(numbers|text|date|file|link|status)_?/, '').replace(/_/g, ' ') || id; // what the seed/portal derive by default
  const weak = !label || /^\d+$/.test(String(label)) || String(label) === id || String(label).length <= 2 || String(label).toLowerCase() === auto.toLowerCase()
    || (id === 'name' && String(label).toLowerCase() === 'name');
  if (!weak) return humanize(String(label));
  if (meta?.title) return meta.title;
  if (id === 'name') return slug === 'patients' ? 'Patient' : 'Name';
  const field = Object.keys(fm).find(k => fm[k] === id);
  if (field && FIELD_TITLES[field]) return FIELD_TITLES[field];
  return KNOWN_TITLES[id] || humanize(id.replace(/^(numbers|text|date|file|link|status)_?/, '') || id);
}

/** Raw value of a Monday column on a synced item. */
export function rawValue(item: Record<string, any>, col: string, fm: Record<string, string>): any {
  if (col === 'name') return item.item_name ?? '';
  const field = Object.keys(fm).find(k => fm[k] === col && k !== 'patientName');
  if (field && item.fields && item.fields[field] !== undefined) return item.fields[field];
  if (item.custom_fields && item.custom_fields[col] !== undefined) return item.custom_fields[col];
  if (item.fields && item.fields[col] !== undefined) return item.fields[col];
  return item.extra?.columnValues?.[col] ?? null;
}

function uiValue(type: PreviewColumn['type'], v: any): any {
  if (v === null || v === undefined || v === '') return type === 'file' ? 0 : null;
  if (type === 'numbers') { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (type === 'checkbox') return v === true || v === 'true' || v === 'v' || v?.checked === true;
  if (type === 'file') return Array.isArray(v) ? v.length : typeof v === 'number' ? v : 1;
  if (typeof v === 'object') return v.text ?? v.label ?? v.name ?? JSON.stringify(v);
  return v;
}

/** A file in a file column, as the UI gets it: the name and the item_files id (never an S3 key or URL). */
export interface LiveFile { name: string; fileId: string }

/** Entries of a file column ({ name, fileId } JSON) that still have a live item_files row. */
export function fileEntries(v: any, live?: Set<string>): LiveFile[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((f: any) => f && typeof f === 'object' && typeof f.fileId === 'string' && (!live || live.has(f.fileId)))
    .map((f: any) => ({ name: String(f.name || 'file'), fileId: String(f.fileId) }));
}

/** Where a column is written back to on the synced copy. */
function writeTarget(col: string, fm: Record<string, string>): { kind: 'name' } | { kind: 'fields'; key: string } | { kind: 'custom'; key: string } {
  if (col === 'name') return { kind: 'name' };
  const field = Object.keys(fm).find(k => fm[k] === col && k !== 'patientName');
  return field ? { kind: 'fields', key: field } : { kind: 'custom', key: col };
}

export const visibleCols = (b: any): string[] => {
  const v: string[] = Array.isArray(b?.visibleColumns) && b.visibleColumns.length ? b.visibleColumns.map(String) : ['name', 'status'];
  return v.includes('name') ? v : ['name', ...v];
};
/** Columns whose value may be edited inline (file columns are managed through fileCols instead). */
export const editableCols = (b: any, cols: Record<string, ColMeta> = {}): string[] =>
  (Array.isArray(b?.editableColumns) ? b.editableColumns.map(String) : []).filter((c: string) => visibleCols(b).includes(c) && colType(c, cols[c]) !== 'file');
/** Visible file columns where this viewer may add and delete files (dashboard config fileColumns, or a file column listed as editable). */
export const fileCols = (b: any, cols: Record<string, ColMeta> = {}): string[] => {
  const listed = [...(Array.isArray(b?.fileColumns) ? b.fileColumns : []), ...(Array.isArray(b?.editableColumns) ? b.editableColumns : [])].map(String);
  return Array.from(new Set(listed)).filter(c => visibleCols(b).includes(c) && colType(c, cols[c]) === 'file');
};


// ---------------------------------------------------------------------------------------------
// Row-level access: the board config's filterConfig (same rules as the portal's lib/row-level-access.ts
// and the stakeholder board stream). THE one place this rule lives: every list, edit, export, patient
// page, file and update path calls rowFilter()/rowVisible().
//
//  - email / match_user_email: keep an item only when the filter column holds the viewer's email
//    (case-insensitive, exact per entry; the column may hold one email, a comma list, or an array).
//  - match_column_value: the filter column equals the admin-set filterValue (status label, text, list entry).
//  - match_conditions: grouped AND-of-OR conditions, evaluated with the portal's own engine (lib/utils/filter-rules).
//  - match_item_via_relation, cascadeFilterConfig / cascadingFilters, and any unknown type need Monday relation
//    data that synced_board_items does not hold: fail closed (no rows).
//  - Practice accounts (medical_practice) own every row of their practice: identity-based filters (email,
//    relation, cascade) do not apply to them; value/condition filters still do.
// ---------------------------------------------------------------------------------------------

export type RowCheck = (item: Record<string, any>) => boolean;
const IDENTITY_FILTERS = new Set(['email', 'match_user_email', 'match_item_via_relation']);
/** Filter types that need Monday relation data we do not have; they always show nothing. */
export const FAIL_CLOSED_FILTERS = ['match_item_via_relation', 'cascadeFilterConfig', 'cascadingFilters'];
const DENY: RowCheck = () => false;

/** Flat, lower-cased string entries of a column value (string, comma list, array, or { email/text/label/name } objects). */
function valueEntries(v: unknown): string[] {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v.flatMap(valueEntries);
  if (typeof v === 'object') {
    const o = v as Record<string, any>;
    if (Array.isArray(o.personsAndTeams)) return o.personsAndTeams.flatMap((x: any) => valueEntries(x?.email ?? x?.name));
    if (Array.isArray(o.chosenValues)) return o.chosenValues.flatMap((x: any) => valueEntries(x?.name));
    return valueEntries(o.email ?? o.text ?? o.label ?? o.name ?? o.value ?? null);
  }
  return String(v).split(/[,;]/).map(x => x.trim().toLowerCase()).filter(Boolean);
}

/** The synced item in the Monday column_values shape the portal's condition engine reads. */
function asMondayItem(item: Record<string, any>, cols: string[], fm: Record<string, string>) {
  return {
    id: item.id, name: item.item_name, updated_at: item.monday_updated_at,
    column_values: cols.map(id => {
      const raw = rawValue(item, id, fm);
      const text = raw === null || raw === undefined ? '' : typeof raw === 'object' ? valueEntries(raw).join(', ') : String(raw);
      const checked = raw === true || raw === 'true' || (raw as any)?.checked === true;
      return { id, text, value: typeof raw === 'boolean' || (raw as any)?.checked !== undefined ? JSON.stringify({ checked }) : raw == null ? null : JSON.stringify(raw) };
    }),
  };
}

/** Row predicate for one (practice, board) config. null = no row filter on this board. */
export function rowFilter(a: Actor, p: PracticeCfg, b: any): RowCheck | null {
  const fc = b?.filterConfig;
  const cascade = !!b?.cascadeFilterConfig || (Array.isArray(b?.cascadingFilters) && b.cascadingFilters.length > 0);
  if (!fc && !cascade) return null;
  const type = String(fc?.filterType || '');
  const practice = a.v.kind === 'practice';
  if (practice && (!fc || IDENTITY_FILTERS.has(type))) return null;
  if (cascade && !practice) return DENY;
  const fm = p.fieldMappings;
  if (type === 'email' || type === 'match_user_email') {
    const col = String(fc.filterColumnId || '');
    const email = String(a.v.email || '').trim().toLowerCase();
    if (!col || !email) return DENY;
    return item => valueEntries(rawValue(item, col, fm)).includes(email);
  }
  if (type === 'match_column_value') {
    const col = String(fc.filterColumnId || '');
    const want = String(fc.filterValue ?? '').trim().toLowerCase();
    if (!col || !want) return DENY;
    return item => valueEntries(rawValue(item, col, fm)).includes(want) || String(rawValue(item, col, fm) ?? '').trim().toLowerCase() === want;
  }
  if (type === 'match_conditions') {
    if (!matchConditionsHasRules(fc)) return DENY;
    const cols = matchConditionsColumnIds(fc);
    return item => itemMatchesConditions(asMondayItem(item, cols, fm), fc);
  }
  return DENY; // match_item_via_relation, unknown types: fail closed
}

/** Whether this item passes its board's row filter for this viewer. */
export const rowVisible = (a: Actor, p: PracticeCfg, b: any, item: Record<string, any>) => { const f = rowFilter(a, p, b); return !f || f(item); };

// ---------------------------------------------------------------------------------------------
// Logs
// ---------------------------------------------------------------------------------------------

type PhiEntry = { action: string; clientId?: string | null; resourceId?: string | null; resource?: string | null; resourceType?: string; description: string; extra?: Record<string, unknown> };

export async function phiLog(a: Actor, action: string, p: Omit<PhiEntry, 'action'>, meta?: Meta) {
  return phiLogMany(a, [{ ...p, action }], meta);
}

/** Several phi_access_logs rows in one INSERT (one round trip). */
export async function phiLogMany(a: Actor, entries: PhiEntry[], meta?: Meta) {
  if (!entries.length) return;
  const params: unknown[] = [];
  const tuples = entries.map(p => {
    const base = params.length;
    params.push(crypto.randomUUID(), a.v.id, a.v.email, a.userRole, p.clientId ?? a.v.clientId, p.action, p.resourceId ?? null, p.resource ?? null, p.resourceType ?? null,
      p.description, meta?.ip ?? null, meta?.ua ?? null, JSON.stringify({ ...(p.extra || {}), source: 'new-ui' }));
    return `(${Array.from({ length: 12 }, (_, i) => `$${base + i + 1}`).join(',')},now(),$${base + 13})`;
  });
  await q(`INSERT INTO phi_access_logs (id, user_id, email, role, client_id, action, resource_id, resource, resource_type, description, ip_address, user_agent, "timestamp", extra)
           VALUES ${tuples.join(',')}`, params);
}

/**
 * audit() from guard.ts, except for attorneys: guard.ts's attorney branch lists 8 columns but only 7
 * placeholders, so it throws. Until that is fixed there, attorney rows are written here (same table/shape).
 */
export async function logAudit(v: Viewer, action: string, description: string, metadata: Record<string, unknown> = {}, meta?: Meta) {
  if (v.kind !== 'attorney') return audit(v, action, description, metadata, meta);
  await q(`INSERT INTO attorney_logs (id, log_id, attorney_id, client_id, action, description, performed_by, ip_address, user_agent, metadata, "timestamp")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())`,
    [crypto.randomUUID(), `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, v.id, v.clientId, action, description, v.email,
      meta?.ip ?? null, meta?.ua ?? null, JSON.stringify({ ...metadata, source: 'new-ui' })]);
}

// ---------------------------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------------------------

export interface LiveRow extends Row { _practice: string; _clientId: string; _edit: string[]; _files?: string[] }

/** (client_id|board_id) keys of the boards each practice enables for this viewer. Items are only read through these. */
export const pairKeys = (entries: { p: PracticeCfg; b: any; slug?: string }[], slug?: string) =>
  uniq(entries.map(e => `${e.p.id}|${boardIdOf(e.b, e.slug ?? slug ?? String(e.b?.boardSlug))}`));

/** Patients-board items in scope, for linking other boards' rows to a patient page. */
export async function patientIndex(a: Actor, pcs: PracticeCfg[]): Promise<Map<string, string>> {
  const entries = pcs.flatMap(p => { const b = p.boards.find(x => x.boardSlug === 'patients'); return b ? [{ p, b, slug: 'patients' }] : []; });
  const keys = pairKeys(entries);
  if (!keys.length) return new Map();
  const rows = await q<{ id: string; client_id: string; board_id: string; item_name: string; fields: any; custom_fields: any }>(
    `SELECT id, client_id, board_id, item_name, fields, custom_fields FROM synced_board_items WHERE client_id || '|' || board_id = ANY($1)`, [keys]);
  // Only patients this viewer may see on the Patients board get a link.
  const byKey = new Map(entries.map(e => [`${e.p.id}|${boardIdOf(e.b, 'patients')}`, e]));
  return indexPatients(rows.filter(r => { const e = byKey.get(`${r.client_id}|${r.board_id}`); return !!e && rowVisible(a, e.p, e.b, r); }));
}

export function indexPatients(rows: { id: string; client_id: string; item_name: string }[]) {
  const m = new Map<string, string>();
  for (const r of rows) if (r.item_name) m.set(`${r.client_id}|${r.item_name.trim().toLowerCase()}`, r.id);
  return m;
}

export function toRow(item: Record<string, any>, slug: string, p: PracticeCfg, b: any, pIndex?: Map<string, string>, liveFiles?: Set<string>): LiveRow {
  const cols = colsOf(p, b, slug);
  const row: LiveRow = { id: item.id, _practice: p.name, _clientId: p.id, _edit: editableCols(b, cols), _files: fileCols(b, cols) };
  for (const c of visibleCols(b)) {
    const type = colType(c, cols[c]);
    const raw = rawValue(item, c, p.fieldMappings);
    row[c] = type === 'file' ? fileEntries(raw, liveFiles) : uiValue(type, raw);
  }
  const pName = String(item.fields?.patientName || '').trim();
  if (slug === 'patients') row.patientId = item.id;
  else if (pName) row.patientId = pIndex?.get(`${p.id}|${pName.toLowerCase()}`) ?? item.id;
  if (slug === 'funding-batches' && Array.isArray(item.extra?.subitems)) row._subitemIds = item.extra.subitems.map(String);
  row._updated = item.monday_updated_at ?? iso(item.last_synced_at);
  return row;
}

/** A column as the live UI gets it: the PreviewColumn shape plus status label colours from board_columns. */
export type LiveColumn = PreviewColumn & { labels?: Record<string, string>; unit?: string };

export interface LiveBoard {
  board: PreviewBoard;
  rows: LiveRow[];
  statusOptions: Record<string, string[]>;
  searchable: string[];
  exportFormats: string[];
  practices: { id: string; name: string }[];
  lastSynced: string | null;
}

/** Column definitions = union of what each practice's config shows (row values stay per practice), in board_columns order. */
export function boardShape(slug: string, entries: { p: PracticeCfg; b: any }[]): { board: PreviewBoard; searchable: string[]; exportFormats: string[] } {
  const first = entries[0];
  const cols: (LiveColumn & { _pos: number; _seq: number })[] = [];
  const searchable = new Set<string>();
  for (const { p, b } of entries) {
    const meta = colsOf(p, b, slug);
    const ed = editableCols(b, meta);
    const fc = fileCols(b, meta);
    const sums: string[] = Array.isArray(b.sumColumns) ? b.sumColumns : [];
    for (const id of visibleCols(b)) {
      const existing = cols.find(c => c.id === id);
      if (existing) { if (ed.includes(id) || fc.includes(id)) existing.editable = true; continue; }
      const m = meta[id];
      const type = colType(id, m);
      const labels = type === 'status' && m?.settings?.labels && typeof m.settings.labels === 'object' ? Object.fromEntries(Object.entries(m.settings.labels).map(([k, v]) => [String(k), String(v)])) : undefined;
      cols.push({
        id, title: colTitle(id, b, p.fieldMappings, slug, m), type, editable: ed.includes(id) || fc.includes(id) || undefined, sum: sums.includes(id) || undefined,
        labels, unit: m?.settings?.unit ? String(m.settings.unit) : undefined, _pos: m ? m.position : 10_000, _seq: cols.length,
      });
    }
    (Array.isArray(b.searchableColumns) ? b.searchableColumns : []).forEach((c: string) => searchable.add(String(c)));
  }
  // Name first, then Monday's column order; columns board_columns does not describe keep their config order at the end.
  cols.sort((x, y) => (x.id === 'name' ? -1 : y.id === 'name' ? 1 : x._pos - y._pos || x._seq - y._seq));
  const exportOn = entries.some(e => e.b.exportConfig?.enabled);
  const bid = first ? boardIdOf(first.b, slug) : '';
  return {
    board: {
      slug, name: String(first?.b.boardLabel || first?.p.boardNames?.[bid] || first?.b.boardName || slug), description: DESCRIPTIONS[slug] || '', icon: ICONS[slug] || 'file',
      columns: cols.map(({ _pos, _seq, ...c }) => c), rowCount: 0, exportEnabled: exportOn, rowClick: slug === 'funding-batches' ? 'subitems' : 'patient',
    },
    searchable: Array.from(searchable),
    exportFormats: exportOn ? ['csv'] : [],
  };
}

/** Items of these (practice, board) entries in one query, after each board's row filter. */
async function itemsFor(a: Actor, entries: { p: PracticeCfg; b: any }[], slug: string): Promise<{ item: Record<string, any>; p: PracticeCfg; b: any }[]> {
  const keys = pairKeys(entries, slug);
  if (!keys.length) return [];
  const rows = await q<Record<string, any>>(
    `SELECT * FROM synced_board_items WHERE client_id || '|' || board_id = ANY($1) ORDER BY lower(item_name), id LIMIT ${MAX_ROWS}`, [keys]);
  const byKey = new Map(entries.map(e => [`${e.p.id}|${boardIdOf(e.b, slug)}`, { ...e, check: rowFilter(a, e.p, e.b) }]));
  return rows.flatMap(item => {
    const e = byKey.get(`${item.client_id}|${item.board_id}`);
    return e && (!e.check || e.check(item)) ? [{ item, p: e.p, b: e.b }] : [];
  });
}

/** Ids of the live (not deleted) item_files rows on these (practice, board) entries. */
async function liveFileIds(keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = await q<{ id: string }>(`SELECT id FROM item_files WHERE deleted_at IS NULL AND client_id || '|' || board_id = ANY($1)`, [keys]);
  return new Set(rows.map(r => r.id));
}

/**
 * Options a status editor offers: the column's labels in board_columns (settings.labels). Only when a column has no
 * labels there, the labels from the config and the values already used on the loaded rows.
 */
export const statusOpts = (board: PreviewBoard, rows: Row[], entries: { b: any }[]) => {
  const out: Record<string, string[]> = {};
  for (const c of board.columns.filter(c => c.type === 'status') as LiveColumn[]) {
    if (c.labels && Object.keys(c.labels).length) { out[c.id] = Object.keys(c.labels); continue; }
    const fromCfg = entries.flatMap(e => e.b.columnOptions?.[c.id] || e.b.statusLabels?.[c.id] || []);
    out[c.id] = uniq([...fromCfg.map(String), ...rows.map(r => r[c.id]).filter((x: any) => typeof x === 'string' && x)]).sort();
  }
  return out;
};

/** Everything the board page needs, scoped to the viewer. null = board not enabled for them. */
export async function loadBoard(v: Viewer, slug: string, meta?: Meta): Promise<LiveBoard | null> {
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const entries = pcs.map(p => ({ p, b: p.boards.find(b => b.boardSlug === slug) })).filter(e => e.b) as { p: PracticeCfg; b: any }[];
  if (!entries.length) return null;
  const { board, searchable, exportFormats } = boardShape(slug, entries);
  const keys = pairKeys(entries, slug);
  const hasFiles = board.columns.some(c => c.type === 'file');
  const [pIndex, items, files, subs] = await Promise.all([
    slug === 'patients' ? Promise.resolve(undefined) : patientIndex(a, pcs),
    itemsFor(a, entries, slug),
    hasFiles ? liveFileIds(keys) : Promise.resolve(undefined),
    slug === 'funding-batches' ? batchAppointments(a, pcs, keys) : Promise.resolve([]),
    // The access log does not depend on the rows (the visible count needs the row filter, so it is not in the log).
    phiLog(a, 'view_board', {
      clientId: entries.length === 1 ? entries[0].p.id : v.clientId, resourceId: boardIdOf(entries[0].b, slug), resource: slug, resourceType: 'board',
      description: `Viewed ${board.name} board`, extra: { boardSlug: slug, practices: entries.map(e => e.p.id), rowFiltered: entries.some(e => !!rowFilter(a, e.p, e.b)) },
    }, meta),
  ]);
  const rows = items.map(({ item, p, b }) => toRow(item, slug, p, b, pIndex, files));
  if (slug === 'funding-batches') attachSubitems(rows, subs, pIndex);
  board.rowCount = rows.length;
  const lastSynced = items.reduce<string | null>((m, { item }) => { const t = iso(item.last_synced_at); return t && (!m || t > m) ? t : m; }, null);
  return { board, rows, statusOptions: statusOpts(board, rows, entries), searchable, exportFormats, practices: entries.map(e => ({ id: e.p.id, name: e.p.name })), lastSynced };
}

/**
 * Appointments referenced by the funding batches on these (practice, board) keys (extra.subitems), limited to the
 * appointments boards this viewer has at the same practice.
 */
export async function batchAppointments(a: Actor, pcs: PracticeCfg[], batchKeys: string[]): Promise<Record<string, any>[]> {
  const apptEntries = pcs.flatMap(p => { const b = p.boards.find(x => x.boardSlug === 'appointments'); return b ? [{ p, b, slug: 'appointments' }] : []; });
  const apptKeys = pairKeys(apptEntries);
  if (!apptKeys.length || !batchKeys.length) return [];
  const byKey = new Map(apptEntries.map(e => [`${e.p.id}|${boardIdOf(e.b, 'appointments')}`, e]));
  const rows = await q(`SELECT s.id, s.client_id, s.board_id, s.item_name, s.fields, s.custom_fields FROM synced_board_items s
             WHERE s.client_id || '|' || s.board_id = ANY($1)
               AND s.id IN (SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(f.extra->'subitems') = 'array' THEN f.extra->'subitems' ELSE '[]'::jsonb END)
                              FROM synced_board_items f WHERE f.client_id || '|' || f.board_id = ANY($2))`, [apptKeys, batchKeys]);
  // Appointments the viewer may not see on the Appointments board are not listed.
  return rows.filter(r => { const e = byKey.get(`${r.client_id}|${r.board_id}`); return !!e && rowVisible(a, e.p, e.b, r); });
}

/** Funding-batch rows get their appointments (row.subitems, what the batch sheet lists) and the sheet's summary. */
export function attachSubitems(rows: Row[], appts: Record<string, any>[], pIndex?: Map<string, string>) {
  const byId = new Map(appts.map(a => [`${a.client_id}|${a.id}`, a]));
  for (const r of rows) {
    const ids: string[] = Array.isArray(r._subitemIds) ? r._subitemIds : [];
    const subs = ids.map(id => byId.get(`${r._clientId}|${id}`)).filter(Boolean).map(a => {
      const patient = String(a!.fields?.patientName || '').trim();
      const n = Number(a!.custom_fields?.numbers_charge);
      return {
        id: a!.id, name: String(a!.item_name || ''), patient, patientId: (patient && pIndex?.get(`${r._clientId}|${patient.toLowerCase()}`)) || '',
        date: String(a!.custom_fields?.date || ''), amount: Number.isFinite(n) ? n : 0,
      };
    });
    r.subitems = subs as any;
    r.appts = ids.length;
    delete r._subitemIds;
  }
}

/** Boards (slug list) the viewer has at any of their practices, in the standard order. */
export async function viewerSlugs(a: Actor, pcs?: PracticeCfg[]): Promise<string[]> {
  const list = pcs ?? (await practiceConfigs(a));
  const s = new Set(list.flatMap(p => p.boards.map(b => String(b.boardSlug))));
  return [...SLUG_ORDER.filter(x => s.has(x)), ...Array.from(s).filter(x => !SLUG_ORDER.includes(x))];
}

// ---------------------------------------------------------------------------------------------
// Inline edit
// ---------------------------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanValue(type: PreviewColumn['type'], v: unknown, title: string): unknown {
  if (v === null || v === '') return null;
  switch (type) {
    case 'numbers': {
      const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
      if (!Number.isFinite(n) || Math.abs(n) > 1e12) throw bad(`${title} must be a number.`);
      return n;
    }
    case 'checkbox':
      if (typeof v !== 'boolean') throw bad(`${title} must be checked or unchecked.`);
      return v;
    case 'date': {
      const s = String(v).slice(0, 10);
      if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s + 'T12:00:00Z')) || new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) !== s) throw bad(`${title} must be a valid date.`);
      return s;
    }
    case 'email': {
      const s = String(v).trim();
      if (s.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw bad(`${title} must be a valid email.`);
      return s;
    }
    case 'phone': {
      const s = String(v).trim();
      if (s.replace(/\D/g, '').length < 7 || s.length > 30) throw bad(`${title} must be a valid phone number.`);
      return s;
    }
    default: {
      if (typeof v !== 'string' && typeof v !== 'number') throw bad(`${title} has an invalid value.`);
      const s = String(v).trim();
      if (s.length > (type === 'status' ? 100 : 2000)) throw bad(`${title} is too long.`);
      if (type === 'name' && !s) throw bad('The name cannot be empty.');
      return s;
    }
  }
}

/** Find an item the viewer may see on this board (404 for anything outside their scope). */
export async function scopedItem(a: Actor, slug: string, itemId: string, pcs?: PracticeCfg[]) {
  const list = pcs ?? (await practiceConfigs(a));
  const entries = list.map(p => ({ p, b: p.boards.find(b => b.boardSlug === slug) })).filter(e => e.b) as { p: PracticeCfg; b: any }[];
  if (!entries.length || !itemId || itemId.length > 200) throw missing('Item');
  const item = await one<Record<string, any>>(
    `SELECT * FROM synced_board_items WHERE id = $1 AND client_id = ANY($2) AND board_id = ANY($3) LIMIT 1`,
    [itemId, entries.map(e => e.p.id), uniq(entries.map(e => boardIdOf(e.b, slug)))]);
  const e = item && entries.find(x => x.p.id === item.client_id && boardIdOf(x.b, slug) === item.board_id);
  if (!item || !e || !rowVisible(a, e.p, e.b, item)) throw missing('Item');
  return { item, p: e.p, b: e.b, pcs: list };
}

export async function updateItem(v: Viewer, slug: string, itemId: string, body: any, meta: Meta) {
  const a = await actorFor(v);
  const { item, p, b } = await scopedItem(a, slug, itemId);
  const values = body?.values;
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw bad('Nothing to save.');
  const keys = Object.keys(values);
  if (!keys.length || keys.length > 30) throw bad('Nothing to save.');
  const cols = colsOf(p, b, slug);
  const allowed = editableCols(b, cols);
  const details: { columnId: string; columnTitle: string; newValue: unknown; oldValue: unknown }[] = [];
  let itemName: string = item.item_name;
  const fields = { ...(item.fields || {}) };
  const custom = { ...(item.custom_fields || {}) };
  for (const col of keys) {
    if (!allowed.includes(col)) throw forbidden(`You cannot edit "${colTitle(col, b, p.fieldMappings, slug, cols[col])}" on this board.`);
    const type = colType(col, cols[col]);
    const title = colTitle(col, b, p.fieldMappings, slug, cols[col]);
    const clean = cleanValue(type, values[col], title);
    const labels = type === 'status' ? cols[col]?.settings?.labels : null;
    if (clean !== null && labels && typeof labels === 'object' && Object.keys(labels).length && !Object.prototype.hasOwnProperty.call(labels, String(clean))) {
      throw bad(`"${clean}" is not one of the ${title} labels.`);
    }
    const old = rawValue(item, col, p.fieldMappings);
    const t = writeTarget(col, p.fieldMappings);
    if (t.kind === 'name') itemName = String(clean ?? '');
    else if (t.kind === 'fields') fields[t.key] = clean;
    else custom[t.key] = clean;
    details.push({ columnId: col, columnTitle: title, newValue: clean, oldValue: old });
  }
  const updated = await tx(async c => {
    const r = await c.query(
      `UPDATE synced_board_items SET item_name = $3, fields = $4, custom_fields = $5, monday_updated_at = $6,
         extra = extra || $7 WHERE board_id = $1 AND id = $2 RETURNING *`,
      [item.board_id, item.id, itemName, JSON.stringify(fields), JSON.stringify(custom), new Date().toISOString(),
        JSON.stringify({ lastEditedBy: v.email, lastEditedAt: new Date().toISOString(), pendingMondayPush: true })]);
    await c.query(
      `INSERT INTO item_update_logs (id, item_id, item_name, board_id, board_slug, board_name, client_id, updated_by, user_role, user_id, columns_updated, column_details, success, "timestamp", extra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,now(),$13)`,
      [crypto.randomUUID(), item.id, itemName, item.board_id, slug, b.boardName || slug, item.client_id, v.email, a.userRole, v.id,
        details.map(d => d.columnId), JSON.stringify(details.map(({ columnId, columnTitle, newValue }) => ({ columnId, columnTitle, newValue }))),
        JSON.stringify({ source: 'new-ui', mondayPushed: false, previous: Object.fromEntries(details.map(d => [d.columnId, d.oldValue])) })]);
    return r.rows[0];
  });
  await phiLog(a, 'update_item', {
    clientId: item.client_id, resourceId: item.id, resource: slug, resourceType: 'item',
    description: `Updated ${details.map(d => d.columnTitle).join(', ')} on ${b.boardName || slug} item`, extra: { boardId: item.board_id, columns: details.map(d => d.columnId) },
  }, meta);
  await logAudit(v, 'update_item', `Updated ${details.map(d => d.columnTitle).join(', ')} on a ${b.boardName || slug} item`, { boardSlug: slug, itemId: item.id, columns: details.map(d => d.columnId) }, meta);
  return { row: toRow(updated, slug, p, b) };
}

// ---------------------------------------------------------------------------------------------
// Export (CSV built on the server from rows/columns the viewer may see)
// ---------------------------------------------------------------------------------------------

const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportBoard(v: Viewer, slug: string, body: any, meta: Meta) {
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const entries = pcs.map(p => ({ p, b: p.boards.find(b => b.boardSlug === slug) })).filter(e => e.b && e.b.exportConfig?.enabled) as { p: PracticeCfg; b: any }[];
  if (!entries.length) throw forbidden('Export is not turned on for this board.');
  if ((body?.format ?? 'csv') !== 'csv') throw bad('Only CSV export is available here.');
  const wantIds: string[] | null = Array.isArray(body?.itemIds) ? body.itemIds.map(String).slice(0, MAX_ROWS) : null;
  const wantCols: string[] | null = Array.isArray(body?.columnIds) ? body.columnIds.map(String) : null;
  const { board } = boardShape(slug, entries);
  const cols = board.columns.filter(c => c.type !== 'file' && (!wantCols || wantCols.includes(c.id)));
  if (!cols.length) throw bad('Choose at least one field.');
  const items = await itemsFor(a, entries, slug);
  const chosen = wantIds ? items.filter(x => wantIds.includes(x.item.id)) : items;
  // Rows outside the viewer's row filter are skipped (counted in skipped_count); asking only for such rows is a 404.
  if (!chosen.length && wantIds?.length) throw missing('Item');
  if (!chosen.length) throw bad('There are no rows to export.');
  const lines = [cols.map(c => csvCell(c.title)).join(',')];
  for (const { item, p, b } of chosen) {
    const excluded: string[] = b.exportConfig?.excludedColumns || [];
    const visible = visibleCols(b);
    lines.push(cols.map(c => (visible.includes(c.id) && !excluded.includes(c.id) ? csvCell(uiValue(c.type, rawValue(item, c.id, p.fieldMappings))) : '')).join(','));
  }
  const clientIds = uniq(chosen.map(x => x.p.id));
  await q(`INSERT INTO audit_logs (id, action, export_type, record_count, requested_count, skipped_count, column_count, column_ids, exported_item_ids, board_id, board_slug, client_id, user_id, email, role, ip_address, user_agent, "timestamp", extra)
           VALUES ($1,'PHI_EXPORT','csv',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now(),$16)`,
    [crypto.randomUUID(), chosen.length, wantIds ? wantIds.length : items.length, (wantIds ? wantIds.length : items.length) - chosen.length, cols.length,
      cols.map(c => c.id), chosen.map(x => x.item.id), boardIdOf(entries[0].b, slug), slug, clientIds.length === 1 ? clientIds[0] : v.clientId,
      v.id, v.email, a.userRole, meta.ip, meta.ua, JSON.stringify({ source: 'new-ui', clientIds })]);
  await phiLog(a, 'export_data', { clientId: clientIds.length === 1 ? clientIds[0] : v.clientId, resourceId: boardIdOf(entries[0].b, slug), resource: slug, resourceType: 'board', description: `Exported ${chosen.length} ${board.name} rows (CSV)` }, meta);
  await logAudit(v, 'export_board', `Exported ${chosen.length} rows from ${board.name} (CSV)`, { boardSlug: slug, rows: chosen.length, columns: cols.map(c => c.id) }, meta);
  const stamp = new Date().toISOString().slice(0, 10);
  return { csv: '﻿' + lines.join('\r\n'), filename: `${slug}-${stamp}.csv`, count: chosen.length };
}

// ---------------------------------------------------------------------------------------------
// Saved filters (table saved_filters; one owner = the viewer). Shape matches SavedFilter in
// app/ui-preview/_mock/patient.ts. Stored filters use the portal's SearchFilter[] shape; the
// AND/OR join lives in extra.join.
// ---------------------------------------------------------------------------------------------

export interface UiSavedFilter { id: string; name: string; join: 'and' | 'or'; rules: { id: string; columnId: string; operator: string; value: string }[]; isDefault?: boolean }

const OP_FROM_PORTAL: Record<string, string> = { is: 'equals', is_not: 'not_equals', equals: 'equals', not_equals: 'not_equals' };
const OPERATORS = new Set(['equals', 'not_equals', 'contains', 'not_contains', 'starts_with', 'ends_with', 'is_empty', 'is_not_empty', 'gt', 'gte', 'lt', 'lte', 'before', 'after', 'on', 'between', 'is', 'is_not']);
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

function toUiFilter(r: Record<string, any>): UiSavedFilter {
  const rules = (Array.isArray(r.filters) ? r.filters : []).map((f: any, i: number) => ({
    id: String(f?.id || `f${i}`), columnId: String(f?.columnId || ''), operator: OP_FROM_PORTAL[f?.operator] || String(f?.operator || 'equals'), value: f?.value == null ? '' : String(f.value),
  }));
  return { id: r.id, name: r.name, join: r.extra?.join === 'or' ? 'or' : 'and', rules, isDefault: !!r.is_default };
}

const ownerSql = `user_id = $1 AND lower(coalesce(user_email, '')) = lower($2)`;

export async function listSavedFilters(v: Viewer, slug: string): Promise<UiSavedFilter[]> {
  if (!SLUG_RE.test(slug)) throw bad('Unknown board.');
  const rows = await q(`SELECT * FROM saved_filters WHERE ${ownerSql} AND board_slug = $3 ORDER BY created_at NULLS LAST, name`, [v.id, v.email, slug]);
  return rows.map(toUiFilter);
}

/** Saved filters for several boards at once (patient page). */
export async function savedFiltersBySlug(v: Viewer, slugs: string[]): Promise<Record<string, UiSavedFilter[]>> {
  const out: Record<string, UiSavedFilter[]> = Object.fromEntries(slugs.map(s => [s, []]));
  if (!slugs.length) return out;
  const rows = await q(`SELECT * FROM saved_filters WHERE ${ownerSql} AND board_slug = ANY($3) ORDER BY created_at NULLS LAST, name`, [v.id, v.email, slugs]);
  for (const r of rows) (out[r.board_slug] ||= []).push(toUiFilter(r));
  return out;
}

function cleanRules(rules: unknown) {
  if (!Array.isArray(rules) || !rules.length || rules.length > 20) throw bad('A saved filter needs between 1 and 20 rules.');
  return rules.map((r: any, i: number) => {
    const columnId = String(r?.columnId || '');
    const operator = String(r?.operator || '');
    if (!/^[A-Za-z0-9_:-]{1,100}$/.test(columnId)) throw bad('A rule has an invalid column.');
    if (!OPERATORS.has(operator)) throw bad('A rule has an invalid operator.');
    const value = r?.value == null ? '' : String(r.value);
    if (value.length > 500) throw bad('A rule value is too long.');
    return { id: String(r?.id || `f${i}`).slice(0, 60), columnId, operator, value };
  });
}

const roleLabel = (v: Viewer) => ({ practice: 'medical_practice', internal: 'internal_user', external: v.role === 'company-admin' ? 'company_admin' : v.role, attorney: 'attorney', admin: 'admin' }[v.kind]);

export async function createSavedFilter(v: Viewer, body: any, meta: Meta) {
  const slug = String(body?.boardSlug || '');
  if (!SLUG_RE.test(slug)) throw bad('Unknown board.');
  const a = await actorFor(v);
  if (!(await viewerSlugs(a)).includes(slug)) throw forbidden('You do not have this board.');
  const name = String(body?.name || '').trim();
  if (!name || name.length > 80) throw bad('Give the filter a name (up to 80 characters).');
  const rules = cleanRules(body?.rules);
  const join = body?.join === 'or' ? 'or' : 'and';
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM saved_filters WHERE ${ownerSql} AND board_slug = $3`, [v.id, v.email, slug]);
  if ((count?.n ?? 0) >= 50) throw bad('You have reached the limit of 50 saved filters for this board.');
  if (await one(`SELECT 1 FROM saved_filters WHERE ${ownerSql} AND board_slug = $3 AND lower(name) = lower($4)`, [v.id, v.email, slug, name])) throw bad('You already have a saved filter with this name.');
  const id = crypto.randomBytes(15).toString('base64url').slice(0, 20);
  const isDefault = !!body?.isDefault;
  await tx(async c => {
    if (isDefault) await c.query(`UPDATE saved_filters SET is_default = false, updated_at = now() WHERE ${ownerSql} AND board_slug = $3`, [v.id, v.email, slug]);
    await c.query(`INSERT INTO saved_filters (id, user_id, attorney_id, user_email, user_role, name, board_slug, filters, is_default, created_at, updated_at, extra)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now(),now(),$10)`,
      [id, v.id, v.kind === 'attorney' ? v.id : null, v.email, roleLabel(v), name, slug,
        JSON.stringify(rules.map(r => ({ ...r, columnName: r.columnId }))), isDefault, JSON.stringify({ join, source: 'new-ui' })]);
  });
  await logAudit(v, 'saved_filter_created', `Saved filter "${name}" on ${slug}`, { boardSlug: slug, filterId: id }, meta);
  return { filter: { id, name, join, rules, isDefault } as UiSavedFilter };
}

async function ownFilter(v: Viewer, id: string) {
  const r = await one<Record<string, any>>(`SELECT * FROM saved_filters WHERE id = $3 AND ${ownerSql}`, [v.id, v.email, id]);
  if (!r) throw missing('Saved filter');
  return r;
}

export async function updateSavedFilter(v: Viewer, id: string, body: any, meta: Meta) {
  const r = await ownFilter(v, id);
  if (typeof body?.isDefault === 'boolean') {
    await tx(async c => {
      if (body.isDefault) await c.query(`UPDATE saved_filters SET is_default = false, updated_at = now() WHERE ${ownerSql} AND board_slug = $3`, [v.id, v.email, r.board_slug]);
      await c.query('UPDATE saved_filters SET is_default = $2, updated_at = now() WHERE id = $1', [id, body.isDefault]);
    });
  }
  if (body?.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name || name.length > 80) throw bad('Give the filter a name (up to 80 characters).');
    await q('UPDATE saved_filters SET name = $2, updated_at = now() WHERE id = $1', [id, name]);
  }
  if (body?.rules !== undefined) {
    const rules = cleanRules(body.rules);
    await q(`UPDATE saved_filters SET filters = $2, extra = extra || $3, updated_at = now() WHERE id = $1`,
      [id, JSON.stringify(rules.map(x => ({ ...x, columnName: x.columnId }))), JSON.stringify({ join: body.join === 'or' ? 'or' : 'and' })]);
  }
  await logAudit(v, 'saved_filter_updated', `Updated saved filter "${r.name}"`, { boardSlug: r.board_slug, filterId: id }, meta);
  return toUiFilter((await one('SELECT * FROM saved_filters WHERE id = $1', [id]))!);
}

export async function deleteSavedFilter(v: Viewer, id: string, meta: Meta) {
  const r = await ownFilter(v, id);
  await q('DELETE FROM saved_filters WHERE id = $1', [id]);
  await logAudit(v, 'saved_filter_deleted', `Deleted saved filter "${r.name}"`, { boardSlug: r.board_slug, filterId: id }, meta);
  return { ok: true };
}
