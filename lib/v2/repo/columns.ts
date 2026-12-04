// Board and column definitions for the setup builders, read from the AWS tables:
// boards (name/slug) + board_columns (title/type/position/settings) for the boards each practice
// selected in clients.monday_config.selectedBoards. One query per set of practices.
// Server only.
import { q } from '../db';
import { bad, clientScope, forbidden, type Viewer } from '../guard';

export interface LiveColumn {
  id: string; name: string; type: string;
  /** Monday-shaped settings for the builders: status labels as {"0": label}, relations as boardIds[]. */
  settings?: Record<string, any>;
  /** Status / dropdown labels in board order (from board_columns.settings.labels). */
  options?: string[];
}
export interface LiveBoard { id: string; name: string; boardSlug: string; columns: LiveColumn[] }

/** board_columns row -> builder column. */
export function toColumn(c: { id: string; title: string; type: string; settings: any }): LiveColumn {
  const s = c.settings && typeof c.settings === 'object' ? c.settings : {};
  const out: LiveColumn = { id: c.id, name: c.title || c.id, type: c.type || 'text' };
  const settings: Record<string, any> = {};
  let options: string[] = [];
  if (s.labels && typeof s.labels === 'object') {
    // Stored as label -> colour (or a Monday list); the builders expect {"0": label}.
    options = Array.isArray(s.labels)
      ? s.labels.map((l: any) => (typeof l === 'string' ? l : l?.name)).filter((x: any) => typeof x === 'string' && x)
      : Object.keys(s.labels).filter(Boolean);
    settings.labels = Object.fromEntries(options.map((l, i) => [String(i), l]));
    if (!Array.isArray(s.labels)) settings.labelColors = s.labels;
  }
  const rel = Array.isArray(s.boardIds) ? s.boardIds : s.boardId ? [s.boardId] : [];
  if (rel.length) settings.boardIds = rel.map((x: any) => Number(x)).filter((n: number) => Number.isFinite(n));
  if (s.unit) settings.unit = s.unit;
  if (Object.keys(settings).length) out.settings = settings;
  if (options.length) out.options = options;
  return out;
}

const COLS_SQL = `(SELECT coalesce(jsonb_agg(jsonb_build_object('id', bc.column_id, 'title', bc.title, 'type', bc.type, 'settings', bc.settings)
                    ORDER BY bc.position, bc.column_id), '[]'::jsonb) FROM board_columns bc WHERE bc.board_id = %ID%)`;

/**
 * The active selected boards of each practice, in their configured order, with columns from
 * board_columns. Practices without a Monday config get an empty list.
 */
export async function boardsForClients(clientIds: string[] | 'all'): Promise<Record<string, LiveBoard[]>> {
  const all = clientIds === 'all';
  const ids = all ? [] : Array.from(new Set(clientIds.filter(Boolean)));
  const out: Record<string, LiveBoard[]> = Object.fromEntries(ids.map(id => [id, []]));
  if (!all && !ids.length) return out;
  const rows = await q(
    `WITH sel AS (
       SELECT c.id AS client_id, s.ord, s.b, coalesce(s.b->>'boardId', s.b->>'id') AS board_id
       FROM clients c
       CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.monday_config->'selectedBoards') = 'array' THEN c.monday_config->'selectedBoards' ELSE '[]'::jsonb END)
         WITH ORDINALITY AS s(b, ord)
       WHERE ($1::text[] IS NULL OR c.id = ANY($1)) AND coalesce(s.b->>'isActive', 'true') <> 'false'
     )
     SELECT sel.client_id, sel.board_id, coalesce(bd.name, sel.b->>'boardName', sel.board_id) AS name,
            coalesce(bd.slug, sel.b->>'boardSlug', sel.b->>'primaryPurpose', sel.board_id) AS slug,
            ${COLS_SQL.replace('%ID%', 'sel.board_id')} AS columns
     FROM sel LEFT JOIN boards bd ON bd.id = sel.board_id
     WHERE sel.board_id IS NOT NULL
     ORDER BY sel.client_id, sel.ord`, [all ? null : ids]);
  for (const r of rows) {
    (out[r.client_id] ??= []).push({ id: String(r.board_id), name: r.name, boardSlug: r.slug, columns: (r.columns as any[]).map(toColumn) });
  }
  return out;
}

export async function boardsForClient(clientId: string): Promise<LiveBoard[]> {
  return (await boardsForClients([clientId]))[clientId] ?? [];
}

/** Boards by id (e.g. a template's own boards, or a relation's linked board). Unknown ids are skipped. */
export async function boardsByIds(boardIds: string[]): Promise<LiveBoard[]> {
  const ids = Array.from(new Set(boardIds.filter(Boolean).map(String)));
  if (!ids.length) return [];
  const rows = await q(
    `SELECT b.id, b.name, b.slug, ${COLS_SQL.replace('%ID%', 'b.id')} AS columns FROM boards b WHERE b.id = ANY($1)`, [ids]);
  const byId = new Map(rows.map(r => [String(r.id), r]));
  return ids.filter(id => byId.has(id)).map(id => {
    const r = byId.get(id)!;
    return { id, name: r.name, boardSlug: r.slug, columns: (r.columns as any[]).map(toColumn) };
  });
}

/* ---------------- API for the dashboard builder (DashboardFormModal) ---------------- */

/** The practice the viewer may configure (admin: any existing, medical: own). */
function scopedClient(v: Viewer, clientId: unknown): string {
  const id = typeof clientId === 'string' && clientId ? clientId : v.role === 'medical' ? v.clientId ?? '' : '';
  if (!id || id.length > 100) throw bad('Choose a practice.');
  const scope = clientScope(v);
  if (scope !== null && !scope.includes(id)) throw forbidden();
  return id;
}

/**
 * Column definitions of linked boards, in the portal's /monday/columns response shape. Only boards the
 * practice selected, or boards their relation columns point at, are returned.
 */
export async function linkedBoardColumns(v: Viewer, b: any) {
  const clientId = scopedClient(v, b?.clientId);
  const wanted: string[] = Array.isArray(b?.boardIds) ? b.boardIds.slice(0, 20).map((x: unknown) => String(x)).filter((x: string) => /^[0-9A-Za-z_-]{1,40}$/.test(x)) : [];
  if (!wanted.length) return { columns: {} };
  const own = await boardsForClient(clientId);
  const allowed = new Set<string>(own.map(x => x.id));
  for (const bd of own) for (const c of bd.columns) for (const id of c.settings?.boardIds ?? []) allowed.add(String(id));
  const ok = wanted.filter(id => allowed.has(id));
  const fromOwn = own.filter(x => ok.includes(x.id));
  const rest = await boardsByIds(ok.filter(id => !fromOwn.some(x => x.id === id)));
  const columns: Record<string, { boardName: string; columns: { id: string; title: string; type: string; settings?: Record<string, any> }[] }> = {};
  for (const bd of [...fromOwn, ...rest]) {
    columns[bd.id] = { boardName: bd.name, columns: bd.columns.map(c => ({ id: c.id, title: c.name, type: c.type, ...(c.settings ? { settings: c.settings } : {}) })) };
  }
  return { columns };
}

/** Custom display roles of the practice's external users (for the "Other" sub-role). */
export async function displayRoles(v: Viewer, clientId: string | null) {
  const id = scopedClient(v, clientId);
  const rows = await q(
    `SELECT DISTINCT trim(display_role) AS r FROM external_users e
     WHERE (e.client_id = $1 OR coalesce(e.clients, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))
       AND coalesce(trim(display_role), '') <> '' ORDER BY 1`, [id]);
  return { displayRoles: rows.map(r => r.r) };
}
