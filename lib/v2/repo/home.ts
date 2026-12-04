// Home dashboards. AdminHome: platform counts and charts from clients, user tables, login logs, sync and submissions.
// RoleHome: the viewer's practice data from synced_board_items (the Monday board copies) and case_submissions,
// scoped to the practices the viewer may see.
import { one, q } from '../db';
import { audit, bad, iso, type Viewer } from '../guard';
import { queryLogs } from './logs';
import { actorFor, boardIdOf, pairKeys, practiceConfigs, rowFilter, viewerSlugs } from './boards';

const BOARD_SLUG: Record<string, string> = {
  '7100000001': 'patients', '7100000002': 'appointments', '7100000003': 'billing', '7100000004': 'funding-batches', '7100000005': 'records-requests',
};
const CLOSED = ['Settled', 'Discharged', 'Closed', 'On hold'];

/* ================= Admin ================= */

export interface AdminHomeData {
  greeting: string;
  practices: { total: number; onboarding: number; list: { id: string; name: string; city: string; users: number; patients: number; monday: boolean; status: string }[] };
  users: { total: number; newThisMonth: number; spark: number[]; byType: { name: string; value: number }[] };
  dashboards: { active: number; inactive: number };
  signins: { today: number; yesterday: number; spark: number[]; perMonth: { label: string; signins: number; failed: number }[] };
  status: { name: string; ok: boolean; note: string }[];
  recent: { id: string; user: string; action: string; at: string }[];
}

// Successful sign-ins across every log table the portal and this UI write them to.
const LOGINS = `(
  SELECT "timestamp" AS ts FROM admin_activity_logs WHERE action = 'LOGIN' AND coalesce(status, 'SUCCESS') = 'SUCCESS'
  UNION ALL SELECT "timestamp" FROM medical_practice_logs WHERE action = 'login'
  UNION ALL SELECT "timestamp" FROM internal_user_logs WHERE action IN ('login', 'extension_login')
  UNION ALL SELECT "timestamp" FROM external_user_logs WHERE action = 'login'
  UNION ALL SELECT "timestamp" FROM attorney_logs WHERE action = 'login'
)`;

const USERS_CREATED = `(
  SELECT created_at, 'Internal' AS t FROM internal_users
  UNION ALL SELECT created_at, CASE WHEN is_company_admin THEN 'Company admin' ELSE 'External' END FROM external_users
  UNION ALL SELECT created_at, 'Attorney' FROM attorneys
  UNION ALL SELECT created_at, 'Practice admin' FROM clients
)`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ago(d: Date | string | null): string {
  if (!d) return 'never';
  const ms = Date.now() - new Date(d).getTime();
  if (ms < 3_600_000) return `${Math.max(1, Math.round(ms / 60_000))} min ago`;
  if (ms < 86_400_000) return `${Math.round(ms / 3_600_000)} h ago`;
  return `${Math.round(ms / 86_400_000)} days ago`;
}

export async function adminHome(v: Viewer): Promise<AdminHomeData> {
  const [practices, byType, newUsers, userSpark, dash, signinDays, perMonth, failedMonth, sync, reports, subs, failed24, recent] = await Promise.all([
    q(`SELECT c.id, coalesce(c.name, c.practice_name, c.email) AS name, c.address, c.status, (c.monday_config IS NOT NULL) AS monday,
         (SELECT count(*)::int FROM internal_users u WHERE u.client_id = c.id) +
         (SELECT count(*)::int FROM external_users u WHERE u.client_id = c.id) +
         (SELECT count(*)::int FROM attorneys u WHERE u.client_id = c.id) AS users,
         (SELECT count(*)::int FROM synced_board_items s WHERE s.client_id = c.id AND s.board_id = '7100000001') AS patients
       FROM clients c ORDER BY (c.status = 'active') DESC, 2`),
    q<{ t: string; n: number }>(`SELECT t, count(*)::int AS n FROM ${USERS_CREATED} x GROUP BY t`),
    one<{ n: number }>(`SELECT count(*)::int AS n FROM ${USERS_CREATED} x WHERE created_at >= date_trunc('month', now())`),
    // cumulative user count at the end of each of the last 8 months
    q<{ n: number }>(`SELECT (SELECT count(*)::int FROM ${USERS_CREATED} x WHERE created_at < m + interval '1 month') AS n
       FROM generate_series(date_trunc('month', now()) - interval '7 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
    one<{ active: number; inactive: number }>(`SELECT count(*) FILTER (WHERE coalesce((d->>'isActive')::boolean, true))::int AS active,
         count(*) FILTER (WHERE NOT coalesce((d->>'isActive')::boolean, true))::int AS inactive
       FROM clients c, jsonb_array_elements(CASE WHEN jsonb_typeof(c.dashboard_configs) = 'array' THEN c.dashboard_configs ELSE '[]'::jsonb END) d`),
    q<{ d: Date; n: number }>(`SELECT d, (SELECT count(*)::int FROM ${LOGINS} l WHERE l.ts >= d AND l.ts < d + interval '1 day') AS n
       FROM generate_series(date_trunc('day', now()) - interval '6 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`),
    q<{ m: Date; n: number }>(`SELECT m, (SELECT count(*)::int FROM ${LOGINS} l WHERE l.ts >= m AND l.ts < m + interval '1 month') AS n
       FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m ORDER BY m`),
    q<{ m: Date; n: number }>(`SELECT date_trunc('month', "timestamp") AS m, count(*)::int AS n FROM failed_login_logs
       WHERE "timestamp" >= date_trunc('month', now()) - interval '11 months' GROUP BY 1`),
    q(`SELECT s.id, coalesce(c.name, s.id) AS name, s.current_status, s.last_sync_time, s.last_error FROM sync_status s LEFT JOIN clients c ON c.id = s.id ORDER BY s.last_sync_time DESC NULLS LAST`),
    one<{ last: Date | null; failed: number; sent: number }>(`SELECT max(created_at) AS last, count(*) FILTER (WHERE status = 'failed' AND created_at > now() - interval '7 days')::int AS failed,
         count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS sent FROM custom_report_runs`),
    one<{ failed: number; pending: number; total: number }>(`SELECT count(*) FILTER (WHERE status = 'failed')::int AS failed, count(*) FILTER (WHERE status = 'pending')::int AS pending, count(*)::int AS total FROM case_submissions`),
    one<{ n: number }>(`SELECT count(*)::int AS n FROM failed_login_logs WHERE "timestamp" > now() - interval '24 hours'`),
    queryLogs(v, { page: 1, pageSize: 4 }),
  ]);

  const types = ['Internal', 'External', 'Attorney', 'Company admin', 'Practice admin'];
  const failedByMonth = new Map(failedMonth.map(r => [new Date(r.m).toISOString().slice(0, 7), r.n]));
  const days = signinDays.map(d => d.n);
  const notConnected = practices.filter(p => p.status === 'active' && !p.monday);
  const syncErr = sync.filter(s => s.current_status === 'error');
  const first = (v.name || '').split(' ')[0];
  const hour = new Date().getHours();

  return {
    greeting: `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}${first ? `, ${first}` : ''}`,
    practices: {
      total: practices.length,
      onboarding: practices.filter(p => p.status === 'invited' || p.status === 'pending').length,
      list: practices.slice(0, 8).map(p => ({
        id: p.id, name: p.name, city: String(p.address || '').split(',').slice(-2).join(',').trim(), users: p.users, patients: p.patients, monday: !!p.monday,
        status: p.status === 'active' ? 'Active' : p.status === 'invited' ? 'Invited' : p.status === 'inactive' ? 'Inactive' : String(p.status || 'Unknown'),
      })),
    },
    users: {
      total: byType.reduce((s, r) => s + r.n, 0), newThisMonth: newUsers?.n ?? 0, spark: userSpark.map(r => r.n),
      byType: types.map(t => ({ name: t, value: byType.find(r => r.t === t)?.n ?? 0 })),
    },
    dashboards: { active: dash?.active ?? 0, inactive: dash?.inactive ?? 0 },
    signins: {
      today: days[days.length - 1] ?? 0, yesterday: days[days.length - 2] ?? 0, spark: days,
      perMonth: perMonth.map(r => {
        const d = new Date(r.m);
        return { label: MONTHS[d.getUTCMonth()], signins: r.n, failed: failedByMonth.get(d.toISOString().slice(0, 7)) ?? 0 };
      }),
    },
    status: [
      { name: 'Monday.com sync', ok: syncErr.length === 0 && sync.length > 0, note: sync.length ? (syncErr.length ? `${syncErr.length} practice(s) report a sync error` : `Last sync ${ago(sync[0].last_sync_time)}`) : 'No sync has run yet' },
      { name: 'Scheduled reports', ok: (reports?.failed ?? 0) === 0, note: reports?.last ? `${reports.sent} run(s) in 7 days${reports.failed ? `, ${reports.failed} failed` : ''} · last ${ago(reports.last)}` : 'No report runs yet' },
      { name: 'Case submissions', ok: (subs?.failed ?? 0) === 0, note: subs?.total ? `${subs.failed} failed and ${subs.pending} waiting to reach Monday (of ${subs.total})` : 'No submissions yet' },
      { name: 'Failed sign-ins (24 h)', ok: (failed24?.n ?? 0) < 10, note: `${failed24?.n ?? 0} in the last 24 hours` },
      { name: 'Auto-sync', ok: notConnected.length === 0, note: notConnected.length ? `${notConnected.map(p => p.name).slice(0, 2).join(', ')}${notConnected.length > 2 ? ` and ${notConnected.length - 2} more` : ''} not connected` : 'Every active practice is connected' },
    ],
    recent: recent.rows.map(r => ({ id: r.id, user: r.user, action: r.action, at: r.at })),
  };
}

/* ================= Stakeholder roles ================= */

export interface HomeItem { id: string; patient: string; status: string; doi: string | null; date: string | null; board: string }
export interface RoleHomeData {
  firstName: string;
  scopeLabel: string;
  activeCases: HomeItem[];
  newThisMonth: HomeItem[];
  billingOpen: HomeItem[];
  recordsPending: HomeItem[];
  casesByMonth: { label: string; cases: number }[];
  byStatus: { label: string; cases: number }[];
  submissionsByType: { label: string; submissions: number }[];
  recentAppointments: HomeItem[];
  boardCounts: Record<string, number>;
  /** slug -> board name from the synced boards table. */
  boardNames: Record<string, string>;
  submissions: { total: number; failed: number; pending: number };
}

/** case_submissions the viewer may see: the practice's own, a company admin's company, or the person's own. */
function submissionScope(v: Viewer): { where: string; params: unknown[] } {
  if (v.kind === 'practice' || v.kind === 'internal') return { where: 'client_id = $1', params: [v.clientId] };
  if (v.role === 'company-admin' && v.companyId)
    return { where: `submitter_id IN (SELECT id FROM external_users WHERE company_id = $1)`, params: [v.companyId] };
  return { where: 'submitter_id = $1', params: [v.id] };
}

const toItem = (r: Record<string, any>): HomeItem => ({
  id: r.id, patient: r.fields?.patientName || r.item_name || 'Unnamed', status: r.fields?.status || '—',
  doi: r.fields?.dateOfInjury || null, date: r.monday_updated_at || r.monday_created_at || iso(r.last_synced_at), board: r._slug || BOARD_SLUG[r.board_id] || r.board_id,
});

/**
 * Items for the home page: the same boards, practices and row filters (dashboard filterConfig) as the board pages,
 * through the shared helpers in boards.ts, so a count here never includes a row the viewer cannot open.
 */
async function visibleHomeItems(v: Viewer) {
  const a = await actorFor(v);
  const pcs = await practiceConfigs(a);
  const entries = pcs.flatMap(p => p.boards.map(b => ({ p, b, slug: String(b.boardSlug) })));
  const boards = await viewerSlugs(a, pcs);
  const keys = pairKeys(entries);
  const rows = keys.length
    ? await q<Record<string, any>>(`SELECT board_id, client_id, id, item_name, fields, custom_fields, monday_created_at, monday_updated_at, last_synced_at FROM synced_board_items
               WHERE client_id || '|' || board_id = ANY($1::text[])`, [keys])
    : ([] as Record<string, any>[]);
  const byKey = new Map(entries.map(e => [`${e.p.id}|${boardIdOf(e.b, e.slug)}`, { ...e, check: rowFilter(a, e.p, e.b) }]));
  const items: Record<string, any>[] = rows.flatMap(r => {
    const e = byKey.get(`${r.client_id}|${r.board_id}`);
    return e && (!e.check || e.check(r)) ? [{ ...r, _slug: e.slug }] : [];
  });
  return { boards, items, practiceNames: pcs.map(p => p.name).sort() };
}

export async function roleHome(v: Viewer, _fallbackBoards: string[]): Promise<RoleHomeData & { boards: string[] }> {
  const sub = submissionScope(v);
  const [{ boards, items, practiceNames }, subsByType, subTotals, boardRows] = await Promise.all([
    visibleHomeItems(v),
    q<{ t: string; n: number }>(`SELECT coalesce(referral_type, 'Other') AS t, count(*)::int AS n FROM case_submissions WHERE ${sub.where} GROUP BY 1 ORDER BY 2 DESC`, sub.params),
    one<{ total: number; failed: number; pending: number }>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'failed')::int AS failed, count(*) FILTER (WHERE status = 'pending')::int AS pending FROM case_submissions WHERE ${sub.where}`, sub.params),
    q<{ id: string; slug: string; name: string }>(`SELECT id, slug, name FROM boards`),
  ]);
  const names = practiceNames.map(name => ({ name }));
  const of = (slug: string) => items.filter(i => i._slug === slug).map(toItem);
  const patients = of('patients');
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const created = (i: HomeItem, raw = items.find(x => x.id === i.id && x._slug === i.board)) => (raw?.monday_created_at ? new Date(raw.monday_created_at).getTime() : 0);

  const now = new Date();
  const casesByMonth = Array.from({ length: 12 }, (_, k) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + k, 1);
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
    return { label: MONTHS[d.getMonth()], cases: patients.filter(p => { const t = created(p); return t >= d.getTime() && t < next; }).length };
  });
  const statusCounts = new Map<string, number>();
  patients.forEach(p => statusCounts.set(p.status, (statusCounts.get(p.status) ?? 0) + 1));
  const boardCounts: Record<string, number> = {};
  boards.forEach(b => { boardCounts[b] = items.filter(i => i._slug === b).length; });

  return {
    firstName: (v.name || '').replace(/^Dr\.\s*/, '').split(' ')[0],
    scopeLabel: names.map(n => n.name).join(', '),
    activeCases: patients.filter(p => !CLOSED.includes(p.status)),
    newThisMonth: patients.filter(p => created(p) >= monthStart),
    billingOpen: of('billing').filter(b => !CLOSED.includes(b.status)),
    recordsPending: of('records-requests').filter(r => !CLOSED.includes(r.status) && r.status !== 'Received'),
    casesByMonth,
    byStatus: Array.from(statusCounts, ([label, cases]) => ({ label, cases })).sort((a, b) => b.cases - a.cases),
    submissionsByType: subsByType.map(r => ({ label: r.t, submissions: r.n })),
    recentAppointments: of('appointments').sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6),
    boardCounts,
    boardNames: Object.fromEntries(boardRows.map(b => [BOARD_SLUG[b.id] || b.slug, b.name])),
    submissions: { total: subTotals?.total ?? 0, failed: subTotals?.failed ?? 0, pending: subTotals?.pending ?? 0 },
    boards,
  };
}

/* ================= Home layout (per person) ================= */

/** Cards (rows) of each home page that can be reordered or hidden. */
export const HOME_CARDS = {
  admin: ['stats', 'trends', 'practices'],
  role: ['stats', 'trends', 'activity', 'boards'],
} as const;
export interface HomeLayout { order: string[]; hidden: string[] }

const ACCOUNT_TABLE: Record<Viewer['kind'], string> = { admin: 'admins', practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' };
const cardsFor = (v: Viewer): readonly string[] => (v.kind === 'admin' ? HOME_CARDS.admin : HOME_CARDS.role);

/** The viewer's saved home layout (extra.homeLayout on their own account row), or null for the default. */
export async function homeLayout(v: Viewer): Promise<HomeLayout | null> {
  const r = await one<{ l: any }>(`SELECT extra->'homeLayout' AS l FROM ${ACCOUNT_TABLE[v.kind]} WHERE id = $1`, [v.id]);
  const l = r?.l;
  if (!l || !Array.isArray(l.order)) return null;
  const allowed = cardsFor(v);
  const order = (l.order as unknown[]).filter((x): x is string => typeof x === 'string' && allowed.includes(x));
  allowed.forEach(c => { if (!order.includes(c)) order.push(c); });
  const hidden = Array.isArray(l.hidden) ? (l.hidden as unknown[]).filter((x): x is string => typeof x === 'string' && allowed.includes(x)) : [];
  return { order, hidden };
}

/** { order, hidden } saves the layout; { reset: true } goes back to the default. */
export async function saveHomeLayout(v: Viewer, b: any, meta: { ip: string; ua: string }) {
  const table = ACCOUNT_TABLE[v.kind];
  if (b?.reset === true) {
    await q(`UPDATE ${table} SET extra = coalesce(extra, '{}'::jsonb) - 'homeLayout' WHERE id = $1`, [v.id]);
    await audit(v, 'RESET_HOME_LAYOUT', 'Reset their home page layout', {}, meta);
    return { layout: null };
  }
  const allowed = cardsFor(v);
  if (!Array.isArray(b?.order) || !Array.isArray(b?.hidden)) throw bad('Send the card order and the hidden cards.');
  const order = b.order as unknown[];
  if (order.length !== allowed.length || new Set(order).size !== order.length || !order.every(x => typeof x === 'string' && allowed.includes(x))) throw bad('The card order is not valid.');
  const hidden = Array.from(new Set(b.hidden as unknown[]));
  if (!hidden.every(x => typeof x === 'string' && allowed.includes(x))) throw bad('A hidden card is not valid.');
  if (hidden.length >= allowed.length) throw bad('Keep at least one card on your home page.');
  const layout: HomeLayout = { order: order as string[], hidden: hidden as string[] };
  await q(`UPDATE ${table} SET extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('homeLayout', $2::jsonb) WHERE id = $1`, [v.id, JSON.stringify({ ...layout, updatedAt: new Date().toISOString() })]);
  await audit(v, 'UPDATE_HOME_LAYOUT', 'Changed their home page layout', { ...layout }, meta);
  return { layout };
}
