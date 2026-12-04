// Portal users (internal_users, external_users, attorneys) for the new UI's Users pages.
// Shapes match DirUser / DirCompany / Invite in app/ui-preview/_mock/users.ts.
// Access: admins see everyone; a practice sees users linked to its client id; a company admin sees its company's users.
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';
import type { DirCompany, DirDashboard, DirStatus, DirUser, Invite, SBoard, SColumn } from '../../../app/ui-preview/_mock/users';
import {
  BIZ_COL, BIZ_PREFIX, USER_TABLE, authUid, bizId, docId, email as emailField, emailTaken, endUserSessions, hashPassword, hex, idList, isAdmin,
  isCompanyAdmin, isPractice, makeTempPassword, parseKind, phone as phoneField, portalId, practiceNames, practiceRefs, practicesOf, str,
  companyAdminLog, companyLog, userLog, type Meta, type PracticeRef, type UKind,
} from './users-shared';
import { syncedBoardList } from './clients';

type R = Record<string, any>;

/* ============================== mapping ============================== */

export function dirStatus(row: R): DirStatus {
  const s = String(row.status || '').toLowerCase();
  if (s === 'active') return 'Active';
  if (s === 'revoked' || s === 'inactive' || s === 'suspended') return 'Revoked';
  if (s === 'expired') return 'Expired';
  if (row.token_expires_at && new Date(row.token_expires_at).getTime() < Date.now()) return 'Expired';
  return 'Pending';
}

export function roleLabel(kind: UKind, row: R): string {
  if (kind === 'attorney') return 'Attorney';
  if (kind === 'external') {
    if (row.is_company_admin || row.role === 'company_admin') return 'Company admin';
    if (row.custom_role_label) return `Other: ${row.custom_role_label}`;
  }
  return row.role === 'provider' ? 'Provider' : 'Non-provider';
}

interface PracticeDash { name: string; userRole: string; subRole: string | null; boards: number }
interface PracticeInfo { id: string; name: string; dash: PracticeDash[] }

async function practiceInfo(): Promise<Map<string, PracticeInfo>> {
  const rows = await q<{ id: string; name: string; dash: PracticeDash[] | null }>(`
    SELECT id, name, (SELECT jsonb_agg(jsonb_build_object('name', d->>'name', 'userRole', d->>'userRole', 'subRole', d->>'subRole',
             'boards', CASE WHEN jsonb_typeof(d->'boards') = 'array' THEN jsonb_array_length(d->'boards') ELSE 0 END))
           FROM jsonb_array_elements(CASE WHEN jsonb_typeof(dashboard_configs) = 'array' THEN dashboard_configs ELSE '[]'::jsonb END) d) AS dash
    FROM clients ORDER BY created_at NULLS LAST, name`);
  return new Map(rows.map(r => [r.id, { id: r.id, name: r.name, dash: r.dash ?? [] }]));
}

const roleKey = (kind: UKind, row: R) =>
  kind === 'attorney' ? 'attorney' : kind === 'internal' ? (row.is_medical_practice_admin ? 'medical_practice' : 'internal_user') : 'external_user';

function roleDash(p: PracticeInfo | undefined, kind: UKind, row: R): PracticeDash | undefined {
  if (!p) return undefined;
  const key = roleKey(kind, row);
  const sub = row.role === 'provider' ? 'provider' : 'non-provider';
  return p.dash.find(d => d.userRole === key && d.subRole === sub) ?? p.dash.find(d => d.userRole === key);
}

const cfgBoards = (cfg: R | null) => (Array.isArray(cfg?.boards) ? cfg!.boards.length : 0);

interface CompanyDash { name: string; boards: number }

/** DirUser plus the account lock (migration 0006). */
export type LiveDirUser = DirUser & { locked?: boolean; lockReason?: string | null; lockedBy?: string | null };

function toDirUser(kind: UKind, row: R, practices: Map<string, PracticeInfo>, coDash: Map<string, CompanyDash>, logins: Map<string, number>): LiveDirUser {
  const ids = practicesOf(row);
  const pnames = ids.map(id => practices.get(id)?.name ?? (Array.isArray(row.clients) ? row.clients.find((c: PracticeRef) => c.clientId === id)?.clientName : null) ?? row.client_name ?? id);
  const cfg: R | null = row.custom_dashboard_config && typeof row.custom_dashboard_config === 'object' ? row.custom_dashboard_config : null;
  const hasCustom = !!cfg?.enabled;
  const status = dirStatus(row);
  const dashboards: DirDashboard[] = [];
  if (hasCustom) {
    dashboards.push({ name: cfg!.customName || (cfg!.copiedFromName && !cfg!.isIndependent ? `Copied from ${cfg!.copiedFromName}` : 'Custom'), source: 'Custom', boards: cfgBoards(cfg), practice: pnames[0] ?? '' });
  } else if (kind === 'external' && row.company_id && coDash.has(row.company_id)) {
    const d = coDash.get(row.company_id)!;
    dashboards.push({ name: d.name, source: 'Company', boards: d.boards, practice: pnames[0] ?? '' });
  } else {
    ids.forEach((pid, i) => {
      const d = roleDash(practices.get(pid), kind, row);
      if (d) dashboards.push({ name: d.name, source: 'Role-based', boards: d.boards, practice: pnames[i] });
    });
  }
  const out: DirUser = {
    id: row.id,
    name: row.name || row.email,
    email: row.email,
    phone: row.mfa_phone || row.phone || '',
    kind,
    role: roleLabel(kind, row),
    practiceIds: ids,
    practices: pnames,
    company: kind === 'external' ? row.company_name || undefined : undefined,
    lawFirm: kind === 'attorney' ? row.law_firm_name || undefined : undefined,
    status,
    mfa: !!row.mfa_enabled,
    dashboards,
    hasCustom,
    customName: hasCustom ? cfg!.customName || undefined : undefined,
    copiedFrom: hasCustom && cfg!.copiedFromName && !cfg!.isIndependent ? cfg!.copiedFromName : undefined,
    independent: hasCustom ? !!cfg!.isIndependent : undefined,
    isPracticeAdmin: kind === 'internal' ? !!row.is_medical_practice_admin : undefined,
    lastPortal: iso(row.last_portal_access_at || row.last_access_at || row.last_access) ?? undefined,
    lastExtension: kind === 'internal' ? iso(row.last_extension_access_at || row.extension_last_seen_at) ?? undefined : undefined,
    created: iso(row.created_at) ?? new Date(0).toISOString(),
    logins30d: logins.get(row.id) ?? 0,
  };
  return Object.assign(out, { locked: !!row.locked_at, lockReason: row.lock_reason ?? null, lockedBy: row.locked_by ?? null });
}

export function companyStatus(row: R): DirStatus {
  const s = String(row.status || '').toLowerCase();
  if (s === 'active') return 'Active';
  if (s === 'pending') return 'Pending';
  return 'Revoked';
}

export const companyTypeLabel = (t: string | null | undefined) =>
  !t ? 'Other' : t === 'law_firm' ? 'Law firm' : t === 'insurance' ? 'Insurance' : t === 'medical_group' ? 'Medical group' : t === 'other' ? 'Other' : t;

function companyDashboard(row: R): DirCompany['dashboard'] {
  const cfg: R | null = row.custom_dashboard_config;
  if (cfg?.templateId) return { name: 'Law Firm Template', source: 'Template' };
  if (cfg?.enabled) return { name: cfg.customName || 'Custom', source: 'Custom' };
  return { name: 'Company overview', source: 'Role-based' };
}

function toDirCompany(row: R, practices: Map<string, PracticeInfo>): DirCompany {
  const ids = practicesOf(row);
  return {
    id: row.id,
    name: row.company_name || row.company_id,
    type: companyTypeLabel(row.company_type),
    domain: row.company_domain || '',
    adminName: row.admin_name || undefined,
    adminEmail: row.admin_email || undefined,
    practiceIds: ids,
    practices: ids.map(id => practices.get(id)?.name ?? id),
    status: companyStatus(row),
    mfa: !!row.mfa_enabled,
    dashboard: companyDashboard(row),
    totalUsers: Number(row.n_total ?? row.total_users ?? 0),
    activeUsers: Number(row.n_active ?? row.active_users ?? 0),
    joined: iso(row.created_at) ?? new Date(0).toISOString(),
    submitCase: row.submit_case_page_enabled === true || row.submit_case_config?.enabled === true,
    shared: ids.length > 1,
  } as DirCompany;
}

/* ============================== scope ============================== */

const PRACTICE_SQL = (col = '') => `(${col}client_id = $1 OR ${col}clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))`;

export function userInScope(v: Viewer, kind: UKind, row: R): boolean {
  if (isAdmin(v)) return true;
  if (isPractice(v)) return practicesOf(row).includes(v.clientId!);
  if (isCompanyAdmin(v)) return kind === 'external' ? row.company_id === v.companyId : kind === 'attorney' ? row.law_firm_id === v.companyId : false;
  return false;
}

export async function loadUser(v: Viewer, kind: UKind, id: string): Promise<R> {
  if (typeof id !== 'string' || !id || id.length > 100) throw missing('User');
  const row = await one<R>(`SELECT * FROM ${USER_TABLE[kind]} WHERE id = $1`, [id]);
  if (!row || !userInScope(v, kind, row)) throw missing('User');
  return row;
}

/* ============================== directory ============================== */

export interface DashboardSourceRow { id: string; type: UKind | 'company'; name: string; email: string; role: string; practice: string; practiceIds: string[]; custom: boolean; dashboard: string }

export interface DirectoryData {
  users: LiveDirUser[];
  companies: DirCompany[];
  invites: Invite[];
  practices: { id: string; name: string }[];
  lawFirms: { id: string; name: string; practiceIds: string[] }[];
  practiceName: string | null;
}

async function loginCounts(): Promise<Map<string, number>> {
  const rows = await q<{ k: string; n: number }>(`
    SELECT internal_user_id AS k, count(*)::int AS n FROM internal_user_logs WHERE action = 'login' AND "timestamp" > now() - interval '30 days' GROUP BY 1
    UNION ALL SELECT external_user_id, count(*)::int FROM external_user_logs WHERE action = 'login' AND "timestamp" > now() - interval '30 days' GROUP BY 1
    UNION ALL SELECT attorney_id, count(*)::int FROM attorney_logs WHERE action = 'login' AND "timestamp" > now() - interval '30 days' GROUP BY 1`);
  return new Map(rows.map(r => [r.k, r.n]));
}

const COMPANY_COUNTS = `,
  (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id) AS n_total,
  (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id AND u.status = 'active') AS n_active`;

export async function listDirectory(v: Viewer): Promise<DirectoryData> {
  const scope = isAdmin(v) ? null : isPractice(v) ? v.clientId! : undefined;
  if (scope === undefined) throw forbidden();
  const p = scope ? [scope] : [];
  const [practices, logins, internal, external, attorneys, companies] = await Promise.all([
    practiceInfo(),
    loginCounts(),
    q<R>(`SELECT * FROM internal_users ${scope ? 'WHERE client_id = $1' : ''} ORDER BY name`, p),
    q<R>(`SELECT * FROM external_users ${scope ? `WHERE ${PRACTICE_SQL()}` : ''} ORDER BY name`, p),
    q<R>(`SELECT * FROM attorneys ${scope ? `WHERE ${PRACTICE_SQL()}` : ''} ORDER BY name`, p),
    q<R>(`SELECT c.* ${COMPANY_COUNTS} FROM external_companies c ${scope ? `WHERE ${PRACTICE_SQL('c.')}` : ''} ORDER BY company_name`, p),
  ]);
  const coDash = new Map<string, CompanyDash>();
  for (const c of companies) {
    const cfg = c.custom_dashboard_config;
    if (cfg?.templateId) coDash.set(c.company_id, { name: 'Law Firm Template', boards: 0 });
    else if (cfg?.enabled) coDash.set(c.company_id, { name: cfg.customName || `${c.company_name} dashboard`, boards: cfgBoards(cfg) });
  }
  const users = [
    ...external.map(r => toDirUser('external', r, practices, coDash, logins)),
    ...attorneys.map(r => toDirUser('attorney', r, practices, coDash, logins)),
    ...internal.map(r => toDirUser('internal', r, practices, coDash, logins)),
  ];
  const dirCompanies = companies.map(c => toDirCompany(c, practices));
  if (scope) {
    // A practice does not learn which other practices a shared user or company works with.
    const mask = (x: { practiceIds: string[]; practices: string[] }) => { x.practices = x.practices.map((n, i) => (x.practiceIds[i] === scope ? n : 'Another practice')); };
    users.forEach(mask);
    dirCompanies.forEach(mask);
    users.forEach(u => u.dashboards.forEach(d => { if (!u.practices.includes(d.practice)) d.practice = 'Another practice'; }));
  }
  const pname = (id?: string) => (id ? practices.get(id)?.name ?? '—' : '—');
  const invites: Invite[] = [
    ...users.filter(u => u.status === 'Pending' || u.status === 'Expired').map(u => ({
      id: `inv:${u.kind}:${u.id}`, name: u.name, email: u.email,
      practice: (scope ? u.practices[u.practiceIds.indexOf(scope)] : u.practices[0]) || '—', practiceId: (scope ?? u.practiceIds[0]) || '',
      type: (u.kind === 'attorney' ? 'Attorney' : u.kind === 'internal' ? 'Internal user' : 'External user') as Invite['type'],
      invited: u.created, status: u.status as 'Pending' | 'Expired',
    })),
    ...dirCompanies.filter(c => c.status === 'Pending').map(c => ({
      id: `inv:company:${c.id}`, name: c.name, email: c.adminEmail || '(admin added later)',
      practice: pname(scope ?? c.practiceIds[0]), practiceId: scope ?? c.practiceIds[0] ?? '', type: 'Company' as const, invited: c.joined, status: 'Pending' as const,
    })),
  ];
  const allPractices = Array.from(practices.values()).map(x => ({ id: x.id, name: x.name }));
  return {
    users,
    companies: dirCompanies,
    invites,
    practices: scope ? allPractices.filter(x => x.id === scope) : allPractices,
    lawFirms: companies.filter(c => c.company_type === 'law_firm' && c.status !== 'revoked').map(c => ({ id: c.id, name: c.company_name, practiceIds: practicesOf(c) })),
    practiceName: scope ? pname(scope) : null,
  };
}

export function dashboardSources(d: { users: DirUser[]; companies: DirCompany[] }, includeCompanies: boolean): DashboardSourceRow[] {
  const users: DashboardSourceRow[] = d.users.map(u => ({
    id: u.id, type: u.kind, name: u.name, email: u.email, role: u.kind === 'attorney' ? 'Attorney' : u.kind === 'internal' ? 'Internal' : 'External',
    practice: u.practices.join(', '), practiceIds: u.practiceIds, custom: u.hasCustom, dashboard: u.dashboards[0]?.name || 'Not assigned',
  }));
  const cos: DashboardSourceRow[] = includeCompanies
    ? d.companies.map(c => ({ id: c.id, type: 'company' as const, name: c.name, email: c.adminEmail || `No admin yet · ${c.domain}`, role: 'Company', practice: c.practices.join(', '), practiceIds: c.practiceIds, custom: c.dashboard.source === 'Custom', dashboard: c.dashboard.name }))
    : [];
  return [...users, ...cos].sort((a, b) => a.name.localeCompare(b.name));
}

/* ============================== company-admin view ============================== */

export interface LiveCompanyMember { id: string; type: UKind; name: string; email: string; role: string; status: DirStatus; lastLogin?: string; you?: boolean }

export async function listCompanyUsers(v: Viewer) {
  if (!isCompanyAdmin(v)) throw forbidden();
  const co = await one<R>('SELECT id, company_id, company_name, company_domain, clients, client_id FROM external_companies WHERE company_id = $1', [v.companyId]);
  if (!co) throw missing('Company');
  const [ext, att] = await Promise.all([
    q<R>('SELECT * FROM external_users WHERE company_id = $1 ORDER BY is_company_admin DESC NULLS LAST, name', [v.companyId]),
    q<R>('SELECT * FROM attorneys WHERE law_firm_id = $1 ORDER BY name', [v.companyId]),
  ]);
  const member = (kind: UKind, r: R): LiveCompanyMember => ({
    id: r.id, type: kind, name: r.name || r.email, email: r.email, role: roleLabel(kind, r), status: dirStatus(r),
    lastLogin: iso(r.last_portal_access_at || r.last_access_at || r.last_access) ?? undefined, you: kind === 'external' && r.id === v.id ? true : undefined,
  });
  return {
    company: { id: co.id, name: co.company_name as string, domain: (co.company_domain as string) || '' },
    members: [...ext.map(r => member('external', r)), ...att.map(r => member('attorney', r))],
  };
}

/* ============================== invite ============================== */

function actor(v: Viewer) {
  return isAdmin(v) ? 'admin' : isPractice(v) ? 'practice' : 'company_admin';
}

function parseRole(kind: UKind, raw: unknown): { role: string; display: string | null; custom: string | null } {
  if (kind === 'attorney') return { role: 'attorney', display: 'Attorney', custom: null };
  const r = str(raw, 'Role', { required: true, max: 80 });
  if (r === 'Provider') return { role: 'provider', display: 'Provider', custom: null };
  if (r === 'Non-provider') return { role: 'non-provider', display: 'Non-provider', custom: null };
  if (kind === 'external' && r.startsWith('Other:')) {
    const c = r.slice(6).trim();
    if (!c) throw bad('Specify the role.');
    if (c.length > 60) throw bad('The custom role is too long.');
    return { role: 'non-provider', display: c, custom: c };
  }
  throw bad('Choose a valid role.');
}

async function loadCompanyByDocId(id: unknown): Promise<R> {
  if (typeof id !== 'string' || !id || id.length > 100) throw bad('Choose a valid company.');
  const co = await one<R>('SELECT * FROM external_companies WHERE id = $1', [id]);
  if (!co) throw bad('That company does not exist.');
  return co;
}

/** Creates a pending portal user and returns the one-time temporary password. */
export async function inviteUser(v: Viewer, b: any, meta: Meta) {
  const names = await practiceNames();
  let kind: UKind;
  let practiceIds: string[];
  let company: R | null = null;
  let lawFirm: R | null = null;
  const roleIn = b?.role;

  if (isCompanyAdmin(v)) {
    company = await one<R>('SELECT * FROM external_companies WHERE company_id = $1', [v.companyId]);
    if (!company || company.status !== 'active') throw forbidden('Your company is not active.');
    kind = roleIn === 'Attorney' ? 'attorney' : 'external';
    if (kind === 'attorney') { lawFirm = company; company = null; }
    practiceIds = practicesOf(lawFirm ?? company!);
  } else {
    kind = parseKind(b?.kind);
    if (isAdmin(v)) {
      practiceIds = kind === 'attorney' ? idList(b?.practiceIds ?? [], 'Practices', 20) : [str(b?.practiceId, 'Medical practice', { required: true, max: 100 })];
      for (const id of practiceIds) if (!names.has(id)) throw bad('Choose a valid medical practice.');
    } else if (isPractice(v)) {
      practiceIds = [v.clientId!];
    } else throw forbidden();
    if (kind === 'external' && b?.companyId) {
      company = await loadCompanyByDocId(b.companyId);
      if (!practicesOf(company).includes(practiceIds[0])) throw bad('That company is not linked to this practice.');
      if (company.status === 'revoked') throw bad('That company has been revoked.');
    }
    if (kind === 'attorney' && b?.lawFirmId) {
      lawFirm = await loadCompanyByDocId(b.lawFirmId);
      if (!isAdmin(v) && !practicesOf(lawFirm).includes(v.clientId!)) throw bad('That law firm is not linked to this practice.');
    }
  }
  if (kind !== 'attorney' && !practiceIds.length) throw bad('Choose a medical practice.');

  const name = str(b?.name, 'Full name', { required: true, max: 120 });
  const mail = emailField(b?.email);
  const tel = phoneField(b?.phone);
  const role = parseRole(kind, roleIn);
  if (await emailTaken(mail)) throw bad(`${mail} already has a portal account.`);

  const temp = makeTempPassword();
  const tempHash = await hashPassword(temp);
  const refs = practiceRefs(practiceIds, names);
  const id = docId();
  const now = new Date();
  const expires = new Date(now.getTime() + 72 * 3_600_000);
  const cols: R = {
    id, user_id: authUid(), [BIZ_COL[kind]]: bizId(BIZ_PREFIX[kind]), name, email: mail, phone: tel || null,
    role: role.role, status: 'pending', temporary_password: tempHash, password_expires_at: expires, must_change_password: true,
    password_history: [], invitation_token: hex(32), token_expires_at: expires, invited_by: v.email, invited_by_user_id: v.id,
    invited_by_admin: isAdmin(v), invited_by_practice: isPractice(v), mfa_enabled: false, login_count: 0, documents_accessed: 0,
    activity_log: JSON.stringify([]), created_at: now, updated_at: now, client_id: refs[0]?.clientId ?? null, client_name: refs[0]?.clientName ?? null,
    extra: JSON.stringify({ createdVia: 'new-ui', emailSent: false }),
  };
  if (kind === 'internal') Object.assign(cols, { display_role: null, is_medical_practice_admin: false, extension_access: false, extension_config_ids: [] });
  if (kind === 'external') Object.assign(cols, {
    display_role: role.display, custom_role_label: role.custom, clients: JSON.stringify(refs), is_company_admin: false, case_movers_portal_id: portalId(),
    company_id: company?.company_id ?? null, company_name: company?.company_name ?? null, company_domain: company?.company_domain ?? null,
  });
  if (kind === 'attorney') Object.assign(cols, {
    clients: JSON.stringify(refs), cases_handled: 0, case_movers_portal_id: portalId(),
    law_firm_id: lawFirm?.company_id ?? null, law_firm_name: lawFirm?.company_name ?? null, law_firm_domain: lawFirm?.company_domain ?? null, law_firm_type: lawFirm?.company_type ?? null,
  });
  const keys = Object.keys(cols);
  await q(`INSERT INTO ${USER_TABLE[kind]} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, keys.map(k => cols[k]));
  const row = { ...cols, id };
  const by = actor(v);
  await userLog(kind, row, kind === 'attorney' ? 'attorney_invited' : `account_created_by_${by}`, `Invited ${name} (${mail})`, v, meta, { role: role.role, practices: practiceIds });
  if (company) await q('UPDATE external_companies SET total_users = coalesce(total_users, 0) + 1, updated_at = now() WHERE id = $1', [company.id]);
  if (company || lawFirm) {
    const co = (company ?? lawFirm)!;
    await companyLog(co, 'user_added', `Added ${mail} to ${co.company_name}`, v, meta, { affectedUserId: id, affectedUserEmail: mail });
  }
  await audit(v, 'USER_INVITED', `Invited ${kind} user ${mail}`, { targetUserId: id, targetUserType: kind, targetEmail: mail, practices: practiceIds }, meta);
  return { id, kind, name, email: mail, tempPassword: temp };
}

/* ============================== single-user actions ============================== */

const SHARED_MSG = 'This person also works with other practices. Ask CaseMovers to change their account.';

function guardCompanyAdminTarget(v: Viewer, row: R) {
  if (!isCompanyAdmin(v)) return;
  if (row.id === v.id) throw forbidden('You cannot change your own account here.');
  if (row.is_company_admin) throw forbidden('Only CaseMovers can change the company admin.');
}

async function unlinkPractice(v: Viewer, kind: UKind, row: R, meta: Meta) {
  const keep = (Array.isArray(row.clients) ? (row.clients as PracticeRef[]) : []).filter(c => c.clientId !== v.clientId);
  const ids = practicesOf({ clients: keep });
  await q(`UPDATE ${USER_TABLE[kind]} SET clients = $2, client_id = $3, client_name = $4, updated_at = now() WHERE id = $1`,
    [row.id, JSON.stringify(keep), ids[0] ?? null, keep[0]?.clientName ?? null]);
  await userLog(kind, row, 'client_removed', `Removed practice ${v.clientId} from ${row.email}`, v, meta, { clientId: v.clientId });
  await audit(v, 'USER_PRACTICE_REMOVED', `Removed ${row.email} from this practice`, { targetUserId: row.id, targetUserType: kind }, meta);
  return { unlinked: true };
}

async function newTempCredentials(kind: UKind, row: R, v: Viewer, mode: 'resend' | 'reset') {
  const temp = makeTempPassword();
  const h = await hashPassword(temp);
  if (mode === 'resend') {
    await q(`UPDATE ${USER_TABLE[kind]} SET temporary_password = $2, invitation_token = $3, token_expires_at = now() + interval '72 hours',
               password_expires_at = now() + interval '72 hours', must_change_password = true, status = 'pending',
               invitation_resent_at = now(), invitation_resent_by = $4, updated_at = now() WHERE id = $1`, [row.id, h, hex(32), v.email]);
  } else {
    const extraCols = kind === 'internal' ? '' : ', password_reset_by_admin_at = now(), password_reset_by_admin = $3';
    await q(`UPDATE ${USER_TABLE[kind]} SET password_hash = NULL, temporary_password = $2, must_change_password = true,
               password_expires_at = now() + interval '72 hours', updated_at = now()${extraCols} WHERE id = $1`, kind === 'internal' ? [row.id, h] : [row.id, h, v.email]);
  }
  return temp;
}

async function doRevoke(v: Viewer, kind: UKind, row: R, meta: Meta) {
  guardCompanyAdminTarget(v, row);
  if (isPractice(v) && practicesOf(row).length > 1) return unlinkPractice(v, kind, row, meta);
  if (row.is_company_admin && !isAdmin(v)) throw forbidden('Only CaseMovers can revoke the company admin.');
  if (dirStatus(row) === 'Revoked') throw bad('Access is already revoked.');
  await q(`UPDATE ${USER_TABLE[kind]} SET status = 'revoked', revoked_at = now(), revoked_by = $2, updated_at = now() WHERE id = $1`, [row.id, v.email]);
  const ended = await endUserSessions(kind, row.id, 'access_revoked');
  await userLog(kind, row, `access_revoked_by_${actor(v)}`, `Access revoked for ${row.email}`, v, meta, { sessionsInvalidated: ended });
  if (isCompanyAdmin(v)) await companyAdminLog(v, 'user_config_updated', `Revoked access for ${row.email}`, row.id, { status: 'revoked' });
  await audit(v, 'USER_ACCESS_REVOKED', `Revoked access for ${row.email}`, { targetUserId: row.id, targetUserType: kind, sessionsInvalidated: ended }, meta);
  return { sessionsEnded: ended };
}

async function doRestore(v: Viewer, kind: UKind, row: R, meta: Meta) {
  guardCompanyAdminTarget(v, row);
  if (dirStatus(row) !== 'Revoked') throw bad('Only revoked users can be restored.');
  // Back to active if they ever signed in; otherwise they still have to accept the invitation.
  const next = row.password_hash || row.first_login_at || row.last_access_at || row.password_changed_at ? 'active' : 'pending';
  await q(`UPDATE ${USER_TABLE[kind]} SET status = $3, restored_at = now(), restored_by = $2, updated_at = now() WHERE id = $1`, [row.id, v.email, next]);
  await userLog(kind, row, `access_restored_by_${actor(v)}`, `Access restored for ${row.email}`, v, meta, { status: next });
  if (isCompanyAdmin(v)) await companyAdminLog(v, 'user_config_updated', `Restored access for ${row.email}`, row.id, { status: next });
  await audit(v, 'USER_ACCESS_RESTORED', `Restored access for ${row.email}`, { targetUserId: row.id, targetUserType: kind }, meta);
  return { status: next };
}

async function doResend(v: Viewer, kind: UKind, row: R, meta: Meta) {
  guardCompanyAdminTarget(v, row);
  const st = dirStatus(row);
  if (st !== 'Pending' && st !== 'Expired') throw bad('Only pending invitations can be re-sent.');
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  const temp = await newTempCredentials(kind, row, v, 'resend');
  await userLog(kind, row, 'invitation_resent', `Invitation re-sent to ${row.email}`, v, meta);
  await audit(v, 'USER_INVITATION_RESENT', `Re-sent invitation to ${row.email}`, { targetUserId: row.id, targetUserType: kind }, meta);
  return { name: row.name, email: row.email, tempPassword: temp };
}

async function doResetPassword(v: Viewer, kind: UKind, row: R, meta: Meta) {
  guardCompanyAdminTarget(v, row);
  if (dirStatus(row) !== 'Active') throw bad('Only active users can get a password reset. Re-send the invitation instead.');
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  const temp = await newTempCredentials(kind, row, v, 'reset');
  const ended = await endUserSessions(kind, row.id, 'password_reset');
  await userLog(kind, row, `password_reset_by_${actor(v)}`, `Password reset for ${row.email}`, v, meta, { sessionsInvalidated: ended });
  await audit(v, 'USER_PASSWORD_RESET', `Reset password for ${row.email}`, { targetUserId: row.id, targetUserType: kind, sessionsInvalidated: ended }, meta);
  return { name: row.name, email: row.email, tempPassword: temp, sessionsEnded: ended };
}

async function doMfa(v: Viewer, kind: UKind, row: R, b: any, meta: Meta) {
  if (isCompanyAdmin(v)) throw forbidden();
  if (typeof b?.enabled !== 'boolean') throw bad('Say whether two-step sign-in is on or off.');
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  if (b.enabled && dirStatus(row) !== 'Active') throw bad('Two-step sign-in can only be turned on for active users.');
  const tel = b.enabled ? phoneField(b.phone ?? row.mfa_phone ?? row.phone, { required: true }) : row.mfa_phone ?? null;
  await q(`UPDATE ${USER_TABLE[kind]} SET mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4, updated_at = now() WHERE id = $1`, [row.id, b.enabled, tel, v.email]);
  await userLog(kind, row, b.enabled ? 'mfa_enabled' : 'mfa_disabled', `Two-step sign-in ${b.enabled ? 'turned on' : 'turned off'} for ${row.email}`, v, meta);
  await audit(v, b.enabled ? 'USER_MFA_ENABLED' : 'USER_MFA_DISABLED', `Two-step sign-in ${b.enabled ? 'on' : 'off'} for ${row.email}`, { targetUserId: row.id, targetUserType: kind }, meta);
  return { mfa: b.enabled };
}

async function doPractices(v: Viewer, kind: UKind, row: R, ids: string[], meta: Meta) {
  if (!isAdmin(v)) throw forbidden('Only CaseMovers admins can change practice links.');
  if (kind === 'internal') throw bad('Internal users belong to one practice.');
  if (!ids.length) throw bad('Keep at least one practice.');
  const names = await practiceNames();
  for (const id of ids) if (!names.has(id)) throw bad('Choose a valid medical practice.');
  const before = practicesOf(row);
  const refs = practiceRefs(ids, names, Array.isArray(row.clients) ? row.clients : []);
  await q(`UPDATE ${USER_TABLE[kind]} SET clients = $2, client_id = $3, client_name = $4, updated_at = now() WHERE id = $1`, [row.id, JSON.stringify(refs), refs[0].clientId, refs[0].clientName]);
  const added = ids.filter(i => !before.includes(i));
  const removed = before.filter(i => !ids.includes(i));
  for (const a of added) await userLog(kind, row, 'client_added', `Added ${names.get(a)} for ${row.email}`, v, meta, { clientId: a });
  for (const r of removed) await userLog(kind, row, 'client_removed', `Removed ${names.get(r) ?? r} for ${row.email}`, v, meta, { clientId: r });
  await audit(v, 'USER_PRACTICES_UPDATED', `Changed practices for ${row.email}`, { targetUserId: row.id, targetUserType: kind, added, removed }, meta);
  return { practiceIds: ids };
}

async function doRole(v: Viewer, kind: UKind, row: R, raw: unknown, meta: Meta) {
  guardCompanyAdminTarget(v, row);
  if (kind === 'attorney') throw bad('Attorneys keep the attorney role.');
  if (row.is_company_admin) throw bad('Change the company admin from the company page.');
  if (raw === 'Attorney') throw bad('To make someone an attorney, add them as an attorney.');
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  const r = parseRole(kind, raw);
  if (kind === 'internal') await q('UPDATE internal_users SET role = $2, updated_at = now() WHERE id = $1', [row.id, r.role]);
  else await q('UPDATE external_users SET role = $2, display_role = $3, custom_role_label = $4, updated_at = now() WHERE id = $1', [row.id, r.role, r.display, r.custom]);
  await userLog(kind, row, 'role_changed', `Role for ${row.email} changed to ${r.display ?? r.role}`, v, meta, { from: row.role, to: r.role, label: r.custom });
  if (isCompanyAdmin(v)) await companyAdminLog(v, 'user_config_updated', `Changed role for ${row.email}`, row.id, { role: r.role, label: r.custom });
  await audit(v, 'USER_ROLE_CHANGED', `Changed role for ${row.email}`, { targetUserId: row.id, targetUserType: kind, role: r.role, label: r.custom }, meta);
  return { role: roleLabel(kind, { ...row, role: r.role, custom_role_label: r.custom }) };
}

async function doMpa(v: Viewer, row: R, b: any, meta: Meta) {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  if (typeof b?.enabled !== 'boolean') throw bad('Say whether practice admin access is on or off.');
  await q('UPDATE internal_users SET is_medical_practice_admin = $2, updated_at = now() WHERE id = $1', [row.id, b.enabled]);
  await userLog('internal', row, b.enabled ? 'practice_admin_enabled' : 'practice_admin_disabled', `Medical practice admin ${b.enabled ? 'enabled' : 'disabled'} for ${row.email}`, v, meta);
  await audit(v, b.enabled ? 'PRACTICE_ADMIN_ENABLED' : 'PRACTICE_ADMIN_DISABLED', `Practice admin ${b.enabled ? 'on' : 'off'} for ${row.email}`, { targetUserId: row.id, targetUserType: 'internal' }, meta);
  return { isPracticeAdmin: b.enabled };
}

async function doExtension(v: Viewer, row: R, b: any, meta: Meta) {
  if (!isAdmin(v)) throw forbidden('Only CaseMovers admins can change extension access.');
  if (typeof b?.access !== 'boolean') throw bad('Say whether extension access is on or off.');
  const ids = idList(b.configIds ?? [], 'Configurations', 30);
  const valid = await q<{ id: string }>('SELECT id FROM extension_configs WHERE client_id = $1 AND id = ANY($2)', [row.client_id, ids]);
  if (valid.length !== ids.length) throw bad('A selected configuration does not belong to this practice.');
  const first = b.defaultId ? str(b.defaultId, 'Selected first', { max: 100 }) : null;
  if (first && !ids.includes(first)) throw bad('The configuration selected first must be one of the selected ones.');
  await q('UPDATE internal_users SET extension_access = $2, extension_config_ids = $3, extension_default_config_id = $4, updated_at = now() WHERE id = $1', [row.id, b.access, ids, first]);
  await userLog('internal', row, 'extension_config_updated', `Chrome extension settings changed for ${row.email}`, v, meta, { access: b.access, configIds: ids, defaultConfigId: first });
  await audit(v, 'USER_EXTENSION_UPDATED', `Changed Chrome extension settings for ${row.email}`, { targetUserId: row.id, access: b.access, configIds: ids, defaultConfigId: first }, meta);
  return { access: b.access, configIds: ids, defaultId: first };
}

async function doRemoveCustom(v: Viewer, kind: UKind, row: R, meta: Meta) {
  if (isCompanyAdmin(v)) throw forbidden();
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  await q(`UPDATE ${USER_TABLE[kind]} SET custom_dashboard_config = NULL, updated_at = now() WHERE id = $1`, [row.id]);
  await userLog(kind, row, 'dashboard_config_removed', `Custom dashboard removed for ${row.email}`, v, meta);
  await audit(v, 'DASHBOARD_REMOVED', `Removed custom dashboard for ${row.email}`, { targetUserId: row.id, targetUserType: kind }, meta);
  return { ok: true };
}

/** Move an external user to internal users (same practice). Mirrors the portal: copy, keep logs, delete the external row. */
async function doMoveInternal(v: Viewer, row: R, meta: Meta) {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  if (row.is_company_admin) throw bad('Company admins cannot be moved. Assign another company admin first.');
  if (practicesOf(row).length > 1 && isPractice(v)) throw forbidden(SHARED_MSG);
  if (!row.client_id) throw bad('This user has no practice to move into.');
  if (isPractice(v) && row.client_id !== v.clientId) throw forbidden('You can move only users of your own practice.');
  const newId = docId();
  const ended = await tx(async c => {
    await c.query(`INSERT INTO internal_users (id, user_id, internal_user_id, client_id, client_name, name, email, phone, role, display_role, status,
        is_medical_practice_admin, password_hash, temporary_password, password_expires_at, password_changed_at, password_history, must_change_password,
        invitation_token, token_expires_at, invited_by, invited_by_user_id, invited_by_admin, invited_by_practice, email_sent_at, mfa_enabled, mfa_phone,
        mfa_updated_at, mfa_updated_by, first_login_at, last_access_at, last_portal_access_at, login_count, documents_accessed, activity_log,
        revoked_at, revoked_by, created_at, updated_at, extension_access, extension_config_ids, migrated_from_external, previous_external_user_id,
        migrated_at, migrated_by, custom_dashboard_config, extra)
      SELECT $2, user_id, $3, client_id, client_name, name, email, phone, CASE WHEN role = 'provider' THEN 'provider' ELSE 'non-provider' END, display_role, status,
        false, password_hash, temporary_password, password_expires_at, password_changed_at, password_history, must_change_password,
        invitation_token, token_expires_at, invited_by, invited_by_user_id, invited_by_admin, invited_by_practice, email_sent_at, mfa_enabled, mfa_phone,
        mfa_updated_at, mfa_updated_by, first_login_at, last_access_at, last_portal_access_at, login_count, documents_accessed, activity_log,
        revoked_at, revoked_by, created_at, now(), false, '{}', true, id, now(), $4, custom_dashboard_config, extra
      FROM external_users WHERE id = $1`, [row.id, newId, bizId('INT'), v.email]);
    await c.query(`INSERT INTO internal_user_logs (id, log_id, internal_user_id, action, description, performed_by, performed_by_user_id, user_id, client_id, status,
        ip_address, user_agent, metadata, details, migrated_from, original_log_id, "timestamp", extra)
      SELECT gen_random_uuid()::text, log_id, $2, action, description, performed_by, performed_by_user_id, user_id, client_id, status,
        ip_address, user_agent, metadata, details, 'externalUserLogs', id, "timestamp", extra
      FROM external_user_logs WHERE external_user_id = $1`, [row.id, newId]);
    const s = await c.query(`UPDATE external_user_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = 'moved_to_internal' WHERE external_user_id = $1 AND is_active`, [row.id]);
    await c.query('DELETE FROM external_users WHERE id = $1', [row.id]);
    return s.rowCount ?? 0;
  });
  if (row.company_id) await q('UPDATE external_companies SET total_users = greatest(coalesce(total_users, 1) - 1, 0), updated_at = now() WHERE company_id = $1', [row.company_id]);
  const moved = { ...row, id: newId };
  await userLog('internal', moved, 'moved_from_external', `Moved ${row.email} from external to internal users`, v, meta, { previousExternalUserId: row.id, sessionsInvalidated: ended });
  await userLog('external', row, 'moved_to_internal', `Moved ${row.email} to internal users`, v, meta, { newInternalUserId: newId });
  await audit(v, 'USER_MOVED_TO_INTERNAL', `Moved ${row.email} to internal users`, { previousExternalUserId: row.id, internalUserId: newId, sessionsInvalidated: ended }, meta);
  return { id: newId, sessionsEnded: ended };
}

export async function updateUser(v: Viewer, kindRaw: unknown, id: string, b: any, meta: Meta) {
  const kind = parseKind(kindRaw);
  const row = await loadUser(v, kind, id);
  switch (b?.action) {
    case 'revoke': return doRevoke(v, kind, row, meta);
    case 'restore': return doRestore(v, kind, row, meta);
    case 'resend': return doResend(v, kind, row, meta);
    case 'reset_password': return doResetPassword(v, kind, row, meta);
    case 'mfa': return doMfa(v, kind, row, b, meta);
    case 'practices': return doPractices(v, kind, row, idList(b.practiceIds, 'Practices', 20), meta);
    case 'role': return doRole(v, kind, row, b.role, meta);
    case 'mpa': if (kind !== 'internal') throw bad('Only internal users can be practice admins.'); return doMpa(v, row, b, meta);
    case 'extension': if (kind !== 'internal') throw bad('Only internal users use the Chrome extension settings.'); return doExtension(v, row, b, meta);
    case 'remove_custom': return doRemoveCustom(v, kind, row, meta);
    case 'move_internal': if (kind !== 'external') throw bad('Only external users can be moved to internal.'); return doMoveInternal(v, row, meta);
    default: throw bad('Unknown action.');
  }
}

export async function deleteUser(v: Viewer, kindRaw: unknown, id: string, meta: Meta) {
  const kind = parseKind(kindRaw);
  const row = await loadUser(v, kind, id);
  guardCompanyAdminTarget(v, row);
  if (isPractice(v) && practicesOf(row).length > 1) return unlinkPractice(v, kind, row, meta);
  if (row.is_company_admin) throw bad('This is the company admin. Assign another company admin first.');
  const ended = await endUserSessions(kind, row.id, 'user_deleted');
  await q(`DELETE FROM ${USER_TABLE[kind]} WHERE id = $1`, [row.id]);
  if (kind === 'external' && row.company_id) await q('UPDATE external_companies SET total_users = greatest(coalesce(total_users, 1) - 1, 0), updated_at = now() WHERE company_id = $1', [row.company_id]);
  const pending = dirStatus(row) === 'Pending' || dirStatus(row) === 'Expired';
  await userLog(kind, row, pending ? 'invitation_cancelled' : 'user_deleted', `${pending ? 'Invitation cancelled' : 'Deleted'} for ${row.email}`, v, meta, { sessionsInvalidated: ended });
  if (isCompanyAdmin(v)) await companyAdminLog(v, 'user_deleted', `Deleted ${row.email}`, row.id);
  if (row.company_id || (kind === 'attorney' && row.law_firm_id)) {
    const co = await one<R>('SELECT * FROM external_companies WHERE company_id = $1', [row.company_id ?? row.law_firm_id]);
    if (co) await companyLog(co, 'user_removed', `Removed ${row.email} from ${co.company_name}`, v, meta, { affectedUserId: row.id, affectedUserEmail: row.email, usersDeleted: 1 });
  }
  await audit(v, pending ? 'USER_INVITATION_CANCELLED' : 'USER_DELETED', `${pending ? 'Cancelled invitation for' : 'Deleted'} ${row.email}`, { targetUserId: row.id, targetUserType: kind, sessionsInvalidated: ended }, meta);
  return { sessionsEnded: ended };
}

/* ============================== bulk ============================== */

export async function bulkUsers(v: Viewer, b: any, meta: Meta) {
  if (!Array.isArray(b?.targets) || !b.targets.length) throw bad('Select at least one user.');
  if (b.targets.length > 200) throw bad('Select at most 200 users at a time.');
  const action = String(b.action || '');
  const names = await practiceNames();
  if ((action === 'practice_add' || action === 'practice_remove') && (typeof b.practiceId !== 'string' || !names.has(b.practiceId))) throw bad('Choose a valid medical practice.');
  const out = { ok: [] as string[], skipped: [] as { name: string; reason: string }[], failed: [] as { name: string; reason: string }[], credentials: [] as { name: string; email: string; tempPassword: string }[] };
  let source: { cfg: R; name: string; id: string; practiceIds: string[] } | null = null;
  if (action === 'assign_dashboard') source = await dashboardSource(v, b.sourceType, b.sourceId);

  for (const t of b.targets) {
    let kind: UKind;
    let row: R;
    try {
      kind = parseKind(t?.type);
      row = await loadUser(v, kind, String(t?.id || ''));
    } catch {
      out.failed.push({ name: String(t?.name || t?.id || 'Unknown'), reason: 'not found' });
      continue;
    }
    const nm = row.name || row.email;
    try {
      switch (action) {
        case 'mfa_on':
        case 'mfa_off': {
          const on = action === 'mfa_on';
          if (dirStatus(row) !== 'Active') { out.skipped.push({ name: nm, reason: 'not active' }); break; }
          if (on && !(row.mfa_phone || row.phone)) { out.skipped.push({ name: nm, reason: 'no phone number' }); break; }
          if (!!row.mfa_enabled === on) { out.skipped.push({ name: nm, reason: on ? 'already on' : 'already off' }); break; }
          await doMfa(v, kind, row, { enabled: on }, meta);
          out.ok.push(nm);
          break;
        }
        case 'revoke':
          if (dirStatus(row) !== 'Active') { out.skipped.push({ name: nm, reason: 'not active' }); break; }
          await doRevoke(v, kind, row, meta);
          out.ok.push(nm);
          break;
        case 'resend': {
          const st = dirStatus(row);
          if (st !== 'Pending' && st !== 'Expired') { out.skipped.push({ name: nm, reason: 'not pending' }); break; }
          const r = await doResend(v, kind, row, meta);
          out.ok.push(nm);
          out.credentials.push({ name: nm, email: row.email, tempPassword: r.tempPassword });
          break;
        }
        case 'practice_add':
        case 'practice_remove': {
          if (kind !== 'attorney') { out.skipped.push({ name: nm, reason: 'only attorneys and companies are linked to practices this way' }); break; }
          const cur = practicesOf(row);
          const add = action === 'practice_add';
          if (add ? cur.includes(b.practiceId) : !cur.includes(b.practiceId)) { out.skipped.push({ name: nm, reason: add ? 'already linked' : 'not linked' }); break; }
          if (!add && cur.length === 1) { out.skipped.push({ name: nm, reason: 'needs at least one practice' }); break; }
          await doPractices(v, kind, row, add ? [...cur, b.practiceId] : cur.filter(x => x !== b.practiceId), meta);
          out.ok.push(nm);
          break;
        }
        case 'assign_dashboard': {
          if (!source!.practiceIds.some(p => practicesOf(row).includes(p))) { out.skipped.push({ name: nm, reason: 'different practice than the source' }); break; }
          if (row.id === source!.id) { out.skipped.push({ name: nm, reason: 'is the source' }); break; }
          await assignDashboard(v, kind, row, source!, b, meta);
          out.ok.push(nm);
          break;
        }
        default:
          throw bad('Unknown bulk action.');
      }
    } catch (e: any) {
      if (e?.status === 400 && e.message === 'Unknown bulk action.') throw e;
      out.failed.push({ name: nm, reason: e?.status && e.status < 500 ? e.message : 'failed' });
    }
  }
  return out;
}

async function practiceRoleConfig(clientId: string | null | undefined, key: string, sub?: string | null): Promise<R | null> {
  if (!clientId) return null;
  const r = await one<{ d: R | null }>(`SELECT (SELECT d FROM jsonb_array_elements(CASE WHEN jsonb_typeof(dashboard_configs) = 'array' THEN dashboard_configs ELSE '[]'::jsonb END) d
      WHERE d->>'userRole' = $2 ORDER BY (d->>'subRole' IS NOT DISTINCT FROM $3) DESC LIMIT 1) AS d FROM clients WHERE id = $1`, [clientId, key, sub ?? null]);
  return r?.d ?? null;
}

export async function dashboardSource(v: Viewer, typeRaw: unknown, id: unknown): Promise<{ cfg: R; name: string; id: string; practiceIds: string[] }> {
  if (typeof id !== 'string' || !id) throw bad('Choose whose dashboard to copy.');
  if (typeRaw === 'company') {
    const co = await one<R>('SELECT * FROM external_companies WHERE id = $1', [id]);
    if (!co || (!isAdmin(v) && !practicesOf(co).includes(v.clientId!))) throw bad('That source is not available.');
    if (co.custom_dashboard_config?.templateId) {
      const t = await one<R>(`SELECT custom_dashboard_config FROM dashboard_templates WHERE id = 'lawFirm'`);
      if (!t?.custom_dashboard_config) throw bad(`${co.company_name} has no dashboard to copy.`);
      return { cfg: t.custom_dashboard_config, name: co.company_name, id: co.id, practiceIds: practicesOf(co) };
    }
    if (!co.custom_dashboard_config?.enabled) throw bad(`${co.company_name} has no custom dashboard to copy.`);
    return { cfg: co.custom_dashboard_config, name: co.company_name, id: co.id, practiceIds: practicesOf(co) };
  }
  const kind = parseKind(typeRaw);
  const row = await loadUser(v, kind, id).catch(() => { throw bad('That source is not available.'); });
  let cfg: R | null = row.custom_dashboard_config?.enabled ? row.custom_dashboard_config : null;
  if (!cfg) {
    const d = await practiceRoleConfig(row.client_id, roleKey(kind, row), row.role === 'provider' ? 'provider' : 'non-provider');
    if (d) cfg = { enabled: true, boards: d.boards ?? [], updatesConfig: d.updatesConfig, timelineConfig: d.timelineConfig, overviewConfig: d.overviewConfig, widgetsConfig: d.widgetsConfig };
  }
  if (!cfg) throw bad(`${row.name} has no dashboard to copy.`);
  return { cfg, name: row.name || row.email, id: row.id, practiceIds: practicesOf(row) };
}

async function assignDashboard(v: Viewer, kind: UKind, row: R, src: { cfg: R; name: string; id: string }, b: any, meta: Meta) {
  if (isCompanyAdmin(v)) throw forbidden();
  if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
  const independent = b.mode === 'independent';
  const customName = independent ? str(b.name, 'Dashboard name', { max: 120 }) : '';
  const { copiedFromName: _a, copiedFromUserId: _b, isIndependent: _c, customName: _d, templateId: _e, companyDocId: _f, ...body } = src.cfg;
  const cfg = { ...body, enabled: true, ...(independent ? { isIndependent: true, customName: customName || undefined } : { copiedFromName: src.name, copiedFromUserId: src.id }) };
  await q(`UPDATE ${USER_TABLE[kind]} SET custom_dashboard_config = $2, updated_at = now() WHERE id = $1`, [row.id, JSON.stringify(cfg)]);
  await userLog(kind, row, 'dashboard_config_updated', `Dashboard copied from ${src.name} for ${row.email}`, v, meta, { mode: independent ? 'independent' : 'linked', sourceUserId: src.id });
  await audit(v, 'DASHBOARD_ASSIGNED', `Assigned ${src.name}'s dashboard to ${row.email}`, { targetUserId: row.id, targetUserType: kind, mode: independent ? 'independent' : 'linked', sourceUserId: src.id }, meta);
}

/* ============================== activity ============================== */

export async function userActivity(v: Viewer, kindRaw: unknown, id: string) {
  const kind = parseKind(kindRaw);
  const row = await loadUser(v, kind, id);
  const table = { internal: 'internal_user_logs', external: 'external_user_logs', attorney: 'attorney_logs' }[kind];
  const col = { internal: 'internal_user_id', external: 'external_user_id', attorney: 'attorney_id' }[kind];
  // A practice sees only log rows for its own practice (or rows with no practice) for users shared with other practices.
  const scoped = isPractice(v);
  const rows = await q<R>(`SELECT id, action, description, "timestamp" FROM ${table} WHERE ${col} = $1 ${scoped ? 'AND (client_id = $2 OR client_id IS NULL)' : ''}
                           ORDER BY "timestamp" DESC LIMIT 12`, scoped ? [row.id, v.clientId] : [row.id]);
  return { activity: rows.map(r => ({ id: r.id, action: humanAction(r.action, r.description), at: iso(r.timestamp) })) };
}

export function humanAction(action: string, description?: string | null) {
  if (description && !/^[a-z_ ]+$/.test(description)) return description;
  const s = String(action || '').replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ============================== settings ============================== */

export type SettingsType = UKind | 'company' | 'template';
export interface RegBoard extends SBoard { boardId: string }

const TYPE_RULES: [RegExp, string][] = [
  [/^name$/, 'name'], [/^status/, 'status'], [/^(date|timeline)/, 'date'], [/^numbers?/, 'numbers'], [/^files?/, 'file'],
  [/^(link|connect|board_relation)/, 'board_relation'], [/^(person|people)/, 'people'], [/^phone/, 'phone'], [/^email/, 'email'],
  [/^(mirror|lookup)/, 'mirror'], [/^formula/, 'formula'], [/^dropdown/, 'dropdown'], [/^subitems?$/, 'subtasks'], [/^(long_text|notes)/, 'long_text'],
  [/^check/, 'checkbox'], [/^item_id/, 'item_id'],
];
const guessType = (id: string) => TYPE_RULES.find(([re]) => re.test(id))?.[1] ?? 'text';
const prettify = (id: string) => {
  const base = id.replace(/^(numbers|text|date|file|link|dropdown|status|mirror|formula)_/, '').replace(/_/g, ' ').replace(/(\D)(\d+)$/, '$1 $2').trim() || id;
  return base.charAt(0).toUpperCase() + base.slice(1);
};

/**
 * Boards (with columns) a dashboard can use for these practices: the practices' selected Monday boards, with
 * column titles, types and status labels from the synced copy (boards + board_columns). Columns that only appear
 * in saved dashboard configs (not in the synced copy) are added with a guessed type so old configs still show.
 */
export async function boardRegistry(clientIds: string[], extra: (R | null | undefined)[] = []): Promise<RegBoard[]> {
  if (!clientIds.length) return [];
  const [rows, synced] = await Promise.all([
    q<{ id: string; name: string; sb: R[] | null; dc: R[] | null }>(
      `SELECT id, name, monday_config->'selectedBoards' AS sb, dashboard_configs AS dc FROM clients WHERE id = ANY($1)`, [clientIds]),
    syncedBoardList(),
  ]);
  const syncedById = new Map(synced.map(b => [b.id, b]));
  const bySlug = new Map<string, RegBoard & { cols: Map<string, SColumn> }>();
  const byId = new Map<string, string>();
  for (const id of clientIds) {
    const r = rows.find(x => x.id === id);
    if (!r) continue;
    for (const sb of Array.isArray(r.sb) ? r.sb : []) {
      if (!sb?.boardId || sb.isActive === false) continue;
      const slug = String(sb.boardSlug || sb.boardId);
      if (bySlug.has(slug)) continue;
      const sbd = syncedById.get(String(sb.boardId));
      const cols = new Map<string, SColumn>(sbd?.columns.length
        ? sbd.columns.map(c => [c.id, { id: c.id, title: c.title, type: c.type, ...(c.labels ? { labels: Object.keys(c.labels) } : {}) }])
        : [['name', { id: 'name', title: 'Name', type: 'name' }]]);
      bySlug.set(slug, { id: slug, boardId: String(sb.boardId), name: String(sbd?.name || sb.boardName || slug), practice: r.name, columns: [], cols });
      byId.set(String(sb.boardId), slug);
    }
  }
  const configs: R[] = [...extra.filter(Boolean) as R[]];
  for (const r of rows) for (const d of Array.isArray(r.dc) ? r.dc : []) configs.push(d);
  for (const cfg of configs) {
    for (const bc of Array.isArray(cfg?.boards) ? cfg.boards : []) {
      const slug = byId.get(String(bc?.boardId)) ?? (bc?.boardSlug && bySlug.has(bc.boardSlug) ? bc.boardSlug : null);
      if (!slug) continue;
      const reg = bySlug.get(slug)!;
      const labels: R = bc.columnLabels && typeof bc.columnLabels === 'object' ? bc.columnLabels : {};
      const ids = ['visibleColumns', 'editableColumns', 'searchableColumns', 'sumColumns', 'fileColumns'].flatMap(k => (Array.isArray(bc[k]) ? bc[k] : []));
      for (const cid of ids) {
        if (typeof cid !== 'string' || !cid || reg.cols.has(cid)) continue;
        const lbl = typeof labels[cid] === 'string' && /[a-z]{3}/i.test(labels[cid]) ? labels[cid] : prettify(cid);
        reg.cols.set(cid, { id: cid, title: lbl.charAt(0).toUpperCase() + lbl.slice(1), type: guessType(cid) });
      }
    }
  }
  return Array.from(bySlug.values()).map(({ cols, ...b }) => ({ ...b, columns: Array.from(cols.values()) }));
}

export interface SettingsSubject {
  id: string; name: string; email: string; kind: 'external' | 'internal' | 'attorney' | 'company' | 'template' | 'companyAdmin';
  role: string; status: string; practices: string[]; company?: string; lawFirm?: string; created?: string; lastLogin?: string; isPracticeAdmin?: boolean;
  dir?: DirUser; co?: DirCompany;
}

export interface SettingsData {
  type: SettingsType;
  subject: SettingsSubject;
  config: R | null;
  roleDefault: { name: string; config: R } | null;
  /** The external user's company: its doc id and, when it has one, the dashboard its users inherit. */
  companyDashboard: { name: string | null; companyId: string } | null;
  boards: RegBoard[];
  extension: null | { access: boolean; selected: string[]; first: string; lastSignIn: string | null; lastCheck: string | null; applied: Record<string, number>; configs: { id: string; name: string; description: string; version: number; active: boolean }[] };
  linked: { id: string; type: UKind; name: string; practice: string }[];
  sources: DashboardSourceRow[];
}

function settingsTypeFrom(raw: unknown): SettingsType {
  if (raw === 'company' || raw === 'template') return raw;
  return parseKind(raw);
}

async function linkedCopies(v: Viewer, sourceId: string, practices: Map<string, PracticeInfo>) {
  const out: SettingsData['linked'] = [];
  for (const kind of ['internal', 'external', 'attorney'] as UKind[]) {
    const rows = await q<R>(`SELECT * FROM ${USER_TABLE[kind]} WHERE custom_dashboard_config->>'copiedFromUserId' = $1
                             AND coalesce((custom_dashboard_config->>'isIndependent')::boolean, false) = false`, [sourceId]);
    for (const r of rows) if (userInScope(v, kind, r) && !(isPractice(v) && practicesOf(r).length > 1)) out.push({ id: r.id, type: kind, name: r.name || r.email, practice: practices.get(r.client_id)?.name ?? '' });
  }
  return out;
}

async function loadCompanyForSettings(v: Viewer, id: string, write: boolean): Promise<R> {
  const co = await one<R>(`SELECT c.* ${COMPANY_COUNTS} FROM external_companies c WHERE id = $1`, [id]);
  if (!co) throw missing('Company');
  if (isAdmin(v)) return co;
  if (isPractice(v) && practicesOf(co).includes(v.clientId!)) {
    if (write && practicesOf(co).length > 1) throw forbidden('This company also works with other practices. Ask CaseMovers to change its dashboard.');
    return co;
  }
  throw missing('Company');
}

export async function getSettings(v: Viewer, typeRaw: unknown, id: string): Promise<SettingsData | null> {
  let type: SettingsType;
  try { type = settingsTypeFrom(typeRaw ?? 'external'); } catch { return null; }
  if (typeof id !== 'string' || !id || id.length > 100) return null;
  const practices = await practiceInfo();
  const dir = await listDirectory(v);
  const sources = dashboardSources(dir, isAdmin(v));

  if (type === 'template') {
    if (!isAdmin(v) || id !== 'lawFirm') return null;
    const t = await one<R>(`SELECT * FROM dashboard_templates WHERE id = 'lawFirm'`);
    const cfg = t?.custom_dashboard_config ?? null;
    const clientIds = t?.client_id ? [t.client_id] : Array.from(practices.keys()).slice(0, 1);
    return {
      type, config: cfg, roleDefault: null, companyDashboard: null, extension: null, linked: [], sources,
      boards: await boardRegistry(clientIds, [cfg]),
      subject: { id, name: t?.name || 'Law Firm Template', email: '', kind: 'template', role: 'Template', status: 'Active', practices: [] },
    };
  }
  if (type === 'company') {
    const co = await loadCompanyForSettings(v, id, false).catch(() => null);
    if (!co) return null;
    const dc = toDirCompany(co, practices);
    const cfg = co.custom_dashboard_config?.enabled ? co.custom_dashboard_config : null;
    return {
      type, config: cfg, roleDefault: null, companyDashboard: null, extension: null, linked: await linkedCopies(v, co.id, practices), sources,
      boards: await boardRegistry(practicesOf(co), [cfg]),
      subject: { id: co.id, name: dc.name, email: dc.adminEmail || `No admin yet · ${dc.domain}`, kind: 'company', role: 'Company', status: dc.status, practices: dc.practices, created: dc.joined, co: dc },
    };
  }
  const kind = type;
  const row = await loadUser(v, kind, id).catch(() => null);
  if (!row) return null;
  if (isCompanyAdmin(v)) return null;
  const du = dir.users.find(u => u.id === row.id && u.kind === kind) ?? toDirUser(kind, row, practices, new Map(), new Map());
  const cfg = row.custom_dashboard_config && typeof row.custom_dashboard_config === 'object' ? row.custom_dashboard_config : null;
  const rd = await practiceRoleConfig(row.client_id, roleKey(kind, row), row.role === 'provider' ? 'provider' : 'non-provider');
  let companyDashboard: SettingsData['companyDashboard'] = null;
  if (kind === 'external' && row.company_id) {
    const co = await one<R>('SELECT id, company_name, custom_dashboard_config FROM external_companies WHERE company_id = $1', [row.company_id]);
    if (co?.custom_dashboard_config?.templateId) companyDashboard = { name: 'Law Firm Template', companyId: co.id };
    else if (co?.custom_dashboard_config?.enabled) companyDashboard = { name: co.custom_dashboard_config.customName || `${co.company_name} dashboard`, companyId: co.id };
    else if (co) companyDashboard = { name: null, companyId: co.id };
  }
  let extension: SettingsData['extension'] = null;
  if (kind === 'internal' && isAdmin(v)) {
    const cfgs = await q<R>('SELECT id, name, description, version, is_active FROM extension_configs WHERE client_id = $1 ORDER BY created_at', [row.client_id]);
    extension = {
      access: !!row.extension_access, selected: row.extension_config_ids ?? [], first: row.extension_default_config_id ?? '',
      lastSignIn: iso(row.last_extension_access_at), lastCheck: iso(row.extension_last_seen_at), applied: row.extension_last_applied_versions ?? {},
      configs: cfgs.map(c => ({ id: c.id, name: c.name, description: c.description || '', version: c.version ?? 1, active: c.is_active !== false })),
    };
  }
  const isCoAdmin = kind === 'external' && (row.is_company_admin || row.role === 'company_admin');
  return {
    type, config: cfg, companyDashboard, extension, sources,
    roleDefault: rd ? { name: rd.name || 'Role default', config: { enabled: true, boards: rd.boards ?? [], updatesConfig: rd.updatesConfig, timelineConfig: rd.timelineConfig, overviewConfig: rd.overviewConfig, widgetsConfig: rd.widgetsConfig } } : null,
    linked: await linkedCopies(v, row.id, practices),
    boards: await boardRegistry(practicesOf(row), [cfg, rd]),
    subject: {
      id: row.id, name: du.name, email: du.email, kind: isCoAdmin ? 'companyAdmin' : kind, role: du.role, status: du.status, practices: du.practices,
      company: du.company, lawFirm: du.lawFirm, created: du.created, lastLogin: du.lastPortal, isPracticeAdmin: du.isPracticeAdmin, dir: du,
    },
  };
}

/** Returns another subject's dashboard config (for "copy from"), scoped to the viewer. */
export async function getSourceConfig(v: Viewer, typeRaw: unknown, id: string) {
  if (isCompanyAdmin(v)) throw forbidden();
  const src = await dashboardSource(v, typeRaw, id);
  return { name: src.name, id: src.id, config: src.cfg, boards: await boardRegistry(src.practiceIds, [src.cfg]) };
}

const CFG_KEYS = ['enabled', 'customName', 'copiedFromName', 'copiedFromUserId', 'isIndependent', 'boards', 'updatesConfig', 'timelineConfig', 'overviewConfig', 'widgetsConfig', 'templateId', 'companyDocId'];
const COL_ARRAYS = ['visibleColumns', 'editableColumns', 'searchableColumns', 'sumColumns', 'fileColumns'];

function cleanConfig(c: unknown, allowed: Set<string> | null): R | null {
  if (c === null) return null;
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad('Invalid dashboard settings.');
  if (JSON.stringify(c).length > 400_000) throw bad('The dashboard settings are too large.');
  const src = c as R;
  const out: R = {};
  for (const k of CFG_KEYS) if (src[k] !== undefined) out[k] = src[k];
  if (typeof out.enabled !== 'boolean') throw bad('Invalid dashboard settings.');
  for (const k of ['customName', 'copiedFromName', 'copiedFromUserId'] as const) {
    if (out[k] !== undefined && (typeof out[k] !== 'string' || out[k].length > 200)) throw bad('Invalid dashboard name.');
  }
  if (out.isIndependent !== undefined && typeof out.isIndependent !== 'boolean') throw bad('Invalid dashboard settings.');
  if (out.templateId !== undefined && out.templateId !== 'lawFirm') throw bad('Unknown template.');
  if (out.companyDocId !== undefined && (typeof out.companyDocId !== 'string' || out.companyDocId.length > 100)) throw bad('Invalid dashboard settings.');
  for (const k of ['updatesConfig', 'timelineConfig', 'overviewConfig', 'widgetsConfig']) {
    if (out[k] !== undefined && (out[k] === null || typeof out[k] !== 'object' || Array.isArray(out[k]))) throw bad(`Invalid ${k}.`);
  }
  const boards = out.boards ?? [];
  if (!Array.isArray(boards) || boards.length > 60) throw bad('Invalid boards list.');
  for (const bd of boards) {
    if (!bd || typeof bd !== 'object' || typeof bd.boardId !== 'string' || !bd.boardId || bd.boardId.length > 60) throw bad('Invalid board.');
    if (allowed && !allowed.has(bd.boardId)) throw bad(`Board "${String(bd.boardName || bd.boardId).slice(0, 60)}" is not on this practice.`);
    for (const k of COL_ARRAYS) {
      if (bd[k] !== undefined && (!Array.isArray(bd[k]) || bd[k].length > 300 || bd[k].some((x: unknown) => typeof x !== 'string' || x.length > 100))) throw bad('Invalid board columns.');
    }
  }
  out.boards = boards;
  return out;
}

export async function saveSettings(v: Viewer, typeRaw: unknown, id: string, b: any, meta: Meta) {
  if (isCompanyAdmin(v)) throw forbidden();
  const type = settingsTypeFrom(typeRaw);
  let table: string;
  let row: R;
  let clientIds: string[];
  if (type === 'template') {
    if (!isAdmin(v) || id !== 'lawFirm') throw forbidden();
    row = (await one<R>(`SELECT * FROM dashboard_templates WHERE id = 'lawFirm'`)) ?? { id: 'lawFirm' };
    table = 'dashboard_templates';
    clientIds = row.client_id ? [row.client_id] : [];
  } else if (type === 'company') {
    row = await loadCompanyForSettings(v, id, true);
    table = 'external_companies';
    clientIds = practicesOf(row);
  } else {
    row = await loadUser(v, type, id);
    if (isPractice(v) && practicesOf(row).length > 1) throw forbidden(SHARED_MSG);
    table = USER_TABLE[type];
    clientIds = practicesOf(row);
  }
  const reg = await boardRegistry(clientIds);
  const allowed = reg.length ? new Set(reg.map(r => r.boardId)) : null;
  let cfg = cleanConfig(b?.config ?? null, allowed);
  if (cfg && !cfg.enabled && !cfg.templateId) cfg = null;
  if (cfg?.templateId) {
    if (type !== 'company') throw bad('Only companies can use the Law Firm Template.');
    cfg = { enabled: true, templateId: 'lawFirm', companyDocId: row.id, boards: [] };
  }
  if (type === 'template') {
    if (!cfg) throw bad('The template needs at least a dashboard.');
    await q(`INSERT INTO dashboard_templates (id, name, custom_dashboard_config, created_at, updated_at, updated_by) VALUES ('lawFirm', 'Law Firm Template', $1, now(), now(), $2)
             ON CONFLICT (id) DO UPDATE SET custom_dashboard_config = $1, updated_at = now(), updated_by = $2`, [JSON.stringify(cfg), v.email]);
  } else {
    await q(`UPDATE ${table} SET custom_dashboard_config = $2, updated_at = now() WHERE id = $1`, [row.id, cfg ? JSON.stringify(cfg) : null]);
  }
  const label = type === 'template' ? 'Law Firm Template' : type === 'company' ? row.company_name : row.email;
  if (type === 'company') await companyLog(row, 'dashboard_config_updated', `Dashboard settings saved for ${row.company_name}`, v, meta, {}, { mode: cfg?.templateId ? 'template' : cfg ? 'custom' : 'default' });
  else if (type !== 'template') await userLog(type, row, 'dashboard_config_updated', `Dashboard settings saved for ${row.email}`, v, meta, { mode: cfg ? 'custom' : 'default', boards: cfg?.boards?.length ?? 0 });

  let synced = 0;
  if (b?.syncLinked === true && cfg && !cfg.templateId && type !== 'template') {
    const { copiedFromName: _a, copiedFromUserId: _b, isIndependent: _c, customName: _d, ...body } = cfg;
    for (const kind of ['internal', 'external', 'attorney'] as UKind[]) {
      const rows = await q<R>(`SELECT * FROM ${USER_TABLE[kind]} WHERE custom_dashboard_config->>'copiedFromUserId' = $1
                               AND coalesce((custom_dashboard_config->>'isIndependent')::boolean, false) = false`, [row.id]);
      for (const r of rows) {
        if (!userInScope(v, kind, r) || (isPractice(v) && practicesOf(r).length > 1)) continue;
        const next = { ...body, enabled: true, copiedFromName: r.custom_dashboard_config.copiedFromName, copiedFromUserId: row.id, customName: r.custom_dashboard_config.customName };
        await q(`UPDATE ${USER_TABLE[kind]} SET custom_dashboard_config = $2, updated_at = now() WHERE id = $1`, [r.id, JSON.stringify(next)]);
        await userLog(kind, r, 'dashboard_config_synced', `Dashboard synced from ${label}`, v, meta, { sourceUserId: row.id });
        synced++;
      }
    }
  }
  await audit(v, 'DASHBOARD_CONFIG_UPDATED', `Saved dashboard settings for ${label}`, { targetId: row.id, targetType: type, mode: cfg?.templateId ? 'template' : cfg ? 'custom' : 'default', synced }, meta);
  return { synced };
}
