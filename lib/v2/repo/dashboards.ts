// Role dashboards per practice: clients.dashboard_configs (DashboardConfig[]).
// The whole array is rewritten inside a transaction (SELECT … FOR UPDATE), like the portal does.
// Shapes match SetupDashboard in app/ui-preview/_mock/setup.ts.
import { one, q, tx } from '../db';
import { bad, clientScope, iso, missing, type Viewer } from '../guard';
import { boardsForClient } from './columns';
import { configToForm, formToConfig } from './dashboard-shape';
import {
  editorNames, listPractices, logWrite, requireAdminPerm, requireClient, shortId,
  type LiveBoard, type Meta, type PracticeOpt,
} from './setup-common';

export interface DashSummary {
  id: string; name: string; description: string; userRole: string; subRole: string | null; customSubRole: string | null;
  boardIds: string[]; widgets: number; active: boolean; updated: string; updatedBy: string; practiceId: string; usedBy: number;
  details: { boardId: string; visible: number; editable: number; filtered: boolean }[];
}
export interface DashHolder { id: string; name: string; email: string; kind: string; notUsed: boolean; usedBy: number }
export interface LiveDashboards {
  clientId: string; practices: PracticeOpt[]; boards: LiveBoard[]; list: DashSummary[]; forms: Record<string, any>; holders: DashHolder[];
}

const MAX_DASHBOARDS = 60;
const PERM = 'custom_dashboards';
const contains = (col: string) => `(${col}.client_id = $1 OR coalesce(${col}.clients, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))`;

async function audience(clientId: string) {
  // One round trip for the three account tables.
  const rows = await q(
    `SELECT 'i' AS k, role, NULL::text AS display_role, false AS ca, count(*)::int AS n FROM internal_users i
       WHERE i.client_id = $1 AND i.custom_dashboard_config IS NULL AND coalesce(i.status,'active') NOT IN ('revoked','inactive') GROUP BY role
     UNION ALL
     SELECT 'e', role, display_role, coalesce(is_company_admin,false), count(*)::int FROM external_users e
       WHERE ${contains('e')} AND e.custom_dashboard_config IS NULL AND coalesce(e.status,'active') NOT IN ('revoked','inactive') GROUP BY 2,3,4
     UNION ALL
     SELECT 'a', NULL, NULL, false, count(*)::int FROM attorneys a
       WHERE ${contains('a')} AND a.custom_dashboard_config IS NULL AND coalesce(a.status,'active') NOT IN ('revoked','inactive')`, [clientId]);
  const internal = rows.filter(r => r.k === 'i');
  const external = rows.filter(r => r.k === 'e');
  const attorneys = rows.find(r => r.k === 'a');
  return (c: any): number => {
    switch (c.userRole) {
      case 'medical_practice': return 1;
      case 'attorney': return attorneys?.n ?? 0;
      case 'company_admin': return external.filter(r => r.ca).reduce((a, r) => a + r.n, 0);
      case 'internal_user': return internal.filter(r => !c.subRole || r.role === c.subRole).reduce((a, r) => a + r.n, 0);
      case 'external_user': return external.filter(r => !r.ca && (!c.subRole || (c.subRole === 'other' ? r.display_role === c.customSubRole : r.role === c.subRole))).reduce((a, r) => a + r.n, 0);
      default: return 0;
    }
  };
}

async function holders(clientId: string): Promise<DashHolder[]> {
  const [rows, cos] = await Promise.all([q(
    `SELECT id, name, email, 'Internal user' AS kind, false AS not_used FROM internal_users i WHERE i.client_id = $1 AND i.custom_dashboard_config IS NOT NULL
     UNION ALL SELECT id, name, email, CASE WHEN coalesce(is_company_admin,false) THEN 'Company admin' ELSE 'External user' END, coalesce(is_company_admin,false) FROM external_users e WHERE ${contains('e')} AND e.custom_dashboard_config IS NOT NULL
     UNION ALL SELECT id, name, email, 'Attorney', false FROM attorneys a WHERE ${contains('a')} AND a.custom_dashboard_config IS NOT NULL`, [clientId]),
    q(
    `SELECT c.id, c.company_name AS name, c.admin_email AS email, (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id) AS users
     FROM external_companies c WHERE coalesce(c.clients, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('clientId', $1::text))
       AND c.custom_dashboard_config IS NOT NULL AND coalesce(c.custom_dashboard_config->>'templateId','') = ''`, [clientId])]);
  return [
    ...cos.map(c => ({ id: c.id, name: c.name || c.id, email: c.email || '', kind: 'Company', notUsed: false, usedBy: c.users })),
    ...rows.map(r => ({ id: r.id, name: r.name || r.email, email: r.email || '', kind: r.kind, notUsed: r.not_used, usedBy: 0 })),
  ];
}

function summary(c: any, clientId: string, names: Record<string, string>, usedBy: (c: any) => number): DashSummary {
  const boards: any[] = Array.isArray(c.boards) ? c.boards : [];
  const by = String(c.updatedBy || c.createdBy || '');
  return {
    id: String(c.id), name: c.name || 'Untitled dashboard', description: c.description || '', userRole: c.userRole || 'internal_user',
    subRole: c.subRole || null, customSubRole: c.customSubRole || null,
    boardIds: boards.map(b => String(b.boardId)), widgets: c.widgetsConfig?.widgets?.length ?? 0, active: c.isActive !== false,
    updated: iso(c.updatedAt || c.createdAt) ?? new Date(0).toISOString(), updatedBy: names[by.toLowerCase()] || by || 'system', practiceId: clientId,
    usedBy: c.isActive === false ? 0 : usedBy(c),
    details: boards.map(b => ({
      boardId: String(b.boardId), visible: (b.visibleColumns || []).length, editable: (b.editableColumns || []).length,
      filtered: !!b.filterConfig && b.filterConfig.filterType !== 'none',
    })),
  };
}

const COLS = 'id, name, status, dashboard_configs';

/** List page data for one practice (admin picks with ?client=, medical gets their own). */
export async function loadDashboards(v: Viewer, wanted?: string | null): Promise<LiveDashboards> {
  const practices = await listPractices(v);
  const clientId = (wanted && practices.some(p => p.id === wanted) ? wanted : v.role === 'medical' ? v.clientId : practices[0]?.id) || '';
  if (!clientId) return { clientId: '', practices, boards: [], list: [], forms: {}, holders: [] };
  const [row, boards, usedBy, hs] = await Promise.all([
    requireClient(v, clientId, COLS),
    boardsForClient(clientId),
    audience(clientId),
    v.role === 'admin' ? holders(clientId) : Promise.resolve([]),
  ]);
  const configs: any[] = Array.isArray(row.dashboard_configs) ? row.dashboard_configs : [];
  const names = await editorNames(configs.map(c => String(c.updatedBy || c.createdBy || '')));
  return {
    clientId, practices, boards,
    list: configs.filter(c => c?.id).map(c => summary(c, clientId, names, usedBy)),
    forms: Object.fromEntries(configs.filter(c => c?.id).map(c => [c.id, configToForm(c)])),
    holders: hs,
  };
}

/** Builder page data: boards plus the form data of the dashboard being edited. */
export async function loadDashboardForm(v: Viewer, wanted: string | null | undefined, id?: string) {
  // Skip the practice list round trip when the practice is known and in scope.
  const scope = clientScope(v);
  const clientId = (wanted && (scope === null || scope.includes(wanted)) ? wanted
    : v.role === 'medical' ? v.clientId : (await listPractices(v))[0]?.id) || '';
  if (!clientId) return { clientId: '', boards: [] as LiveBoard[], initial: null, found: !id };
  const [row, boards] = await Promise.all([one(`SELECT ${COLS} FROM clients WHERE id = $1`, [clientId]), boardsForClient(clientId)]);
  if (!row) return { clientId: '', boards: [] as LiveBoard[], initial: null, found: false };
  const configs: any[] = Array.isArray(row.dashboard_configs) ? row.dashboard_configs : [];
  const cfg = id ? configs.find(c => c?.id === id) : null;
  return { clientId, boards, initial: cfg ? configToForm(cfg) : null, found: !id || !!cfg };
}

/** Locks the practice row, lets fn change the array, writes it back. */
async function mutate<T>(clientId: string, fn: (list: any[], boards: LiveBoard[]) => { list: any[]; out: T }, boards: LiveBoard[] = []): Promise<T> {
  return tx(async c => {
    const r = await c.query(`SELECT ${COLS} FROM clients WHERE id = $1 FOR UPDATE`, [clientId]);
    if (!r.rows[0]) throw missing('Practice');
    const list: any[] = Array.isArray(r.rows[0].dashboard_configs) ? r.rows[0].dashboard_configs : [];
    const res = fn(list, boards);
    if (res.list.length > MAX_DASHBOARDS) throw bad(`A practice can have at most ${MAX_DASHBOARDS} dashboards.`);
    await c.query('UPDATE clients SET dashboard_configs = $2, updated_at = now() WHERE id = $1', [clientId, JSON.stringify(res.list)]);
    return res.out;
  });
}

/** Permission + practice checks and the practice's boards, in one round trip. */
async function prep(v: Viewer, clientId: unknown) {
  const [, p, boards] = await Promise.all([requireAdminPerm(v, PERM), requireClient(v, clientId), boardsForClient(String(clientId ?? ''))]);
  return { p, boards };
}

export async function createDashboard(v: Viewer, b: any, meta: Meta) {
  const { p, boards: practiceBoards } = await prep(v, b?.clientId);
  const now = new Date().toISOString();
  const made = await mutate(p.id, (list, boards) => {
    let body: Record<string, any>;
    if (b.duplicateOf !== undefined) {
      const src = list.find(x => x?.id === String(b.duplicateOf));
      if (!src) throw missing('Dashboard');
      const { id: _i, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, ...rest } = src;
      body = { ...rest, name: `${String(src.name || 'Dashboard').slice(0, 110)} (Copy)`, isActive: false };
    } else {
      body = { ...formToConfig(b.form, boards), isActive: b.active === false ? false : true };
    }
    const d: Record<string, any> = { id: shortId('dash'), ...body, createdAt: now, updatedAt: now, createdBy: v.email, updatedBy: v.email };
    return { list: [...list, d], out: d };
  }, practiceBoards);
  await logWrite(v, p.id, 'dashboard_config_created', `Created dashboard "${made.name}" for ${p.name}`,
    { dashboardId: made.id, dashboardName: made.name, userRole: made.userRole, ...(b.duplicateOf ? { duplicatedFrom: String(b.duplicateOf) } : {}) }, meta);
  return { id: made.id, name: made.name };
}

export async function updateDashboard(v: Viewer, id: string, b: any, meta: Meta) {
  const { p, boards: practiceBoards } = await prep(v, b?.clientId);
  const saved = await mutate(p.id, (list, boards) => {
    const i = list.findIndex(x => x?.id === id);
    if (i < 0) throw missing('Dashboard');
    const next = { ...list[i], ...formToConfig(b.form, boards), id, updatedAt: new Date().toISOString(), updatedBy: v.email };
    const out = [...list];
    out[i] = next;
    return { list: out, out: next };
  }, practiceBoards);
  await logWrite(v, p.id, 'dashboard_config_updated', `Updated dashboard "${saved.name}" for ${p.name}`,
    { dashboardId: id, dashboardName: saved.name, userRole: saved.userRole, boards: saved.boards.length, widgets: saved.widgetsConfig?.widgets?.length ?? 0 }, meta);
  return { id, name: saved.name };
}

export async function setDashboardActive(v: Viewer, id: string, b: any, meta: Meta) {
  if (typeof b?.active !== 'boolean') throw bad('Say whether the dashboard is active.');
  const [, p] = await Promise.all([requireAdminPerm(v, PERM), requireClient(v, b.clientId)]);
  const saved = await mutate(p.id, list => {
    const i = list.findIndex(x => x?.id === id);
    if (i < 0) throw missing('Dashboard');
    const out = [...list];
    out[i] = { ...list[i], isActive: b.active, updatedAt: new Date().toISOString(), updatedBy: v.email };
    return { list: out, out: out[i] };
  });
  await logWrite(v, p.id, 'dashboard_config_updated', `${b.active ? 'Activated' : 'Deactivated'} dashboard "${saved.name}" for ${p.name}`,
    { dashboardId: id, dashboardName: saved.name, isActive: b.active }, meta);
  return { id, active: b.active };
}

export async function deleteDashboard(v: Viewer, id: string, clientId: string | null, meta: Meta) {
  const [, p] = await Promise.all([requireAdminPerm(v, PERM), requireClient(v, clientId)]);
  const gone = await mutate(p.id, list => {
    const d = list.find(x => x?.id === id);
    if (!d) throw missing('Dashboard');
    return { list: list.filter(x => x?.id !== id), out: d };
  });
  await logWrite(v, p.id, 'dashboard_config_deleted', `Deleted dashboard "${gone.name}" for ${p.name}`, { dashboardId: id, dashboardName: gone.name, userRole: gone.userRole }, meta);
  return { id };
}
