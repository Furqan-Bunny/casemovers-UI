// External companies (table external_companies) and their members, for the new UI.
// Shapes match PreviewCompany / CompanyMember in app/ui-preview/_mock/admin.ts.
// Access: admins see every company; a practice sees companies linked to its client id (clients jsonb or client_id).
// A practice can only suspend, activate or delete a company that works with no other practice; "revoke" on a shared
// company removes just that practice's link.
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';
import type { CompanyMember, CompanyStatus, PreviewCompany } from '../../../app/ui-preview/_mock/admin';
import {
  authUid, bizId, docId, DOMAIN_RE, email as emailField, emailTaken, hashPassword, hex, idList, isAdmin, isPractice, makeTempPassword,
  phone as phoneField, portalId, practiceNames, practiceRefs, practicesOf, str, companyLog, userLog, type Meta, type PracticeRef,
} from './users-shared';
import { companyTypeLabel, dashboardSource, dirStatus, humanAction, roleLabel } from './users';

type R = Record<string, any>;

const PRACTICE_SQL = (col = '') => `(${col}client_id = $1 OR ${col}clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))`;
const MEMBER_PRACTICE_SQL = `(client_id = $2 OR clients @> jsonb_build_array(jsonb_build_object('clientId', $2::text)))`;

export type LiveCompanyRow = PreviewCompany & { active: number; total: number; companyId: string; submitCase: boolean; mfa: boolean; shared: boolean };

function previewStatus(row: R): CompanyStatus {
  const s = String(row.status || '').toLowerCase();
  if (s === 'active') return 'Active';
  if (s === 'pending') return 'Pending';
  if (s === 'suspended') return 'Suspended';
  return 'Revoked';
}

function toPreview(row: R, names: Map<string, string>): LiveCompanyRow {
  const ids = practicesOf(row);
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.company_name || row.company_id,
    type: companyTypeLabel(row.company_type),
    domain: row.company_domain || '',
    status: previewStatus(row),
    adminName: row.admin_name || '',
    adminEmail: row.admin_email || '',
    adminPhone: row.admin_phone || '',
    practices: ids,
    created: iso(row.created_at) ?? new Date(0).toISOString(),
    activated: iso(row.activated_at),
    lastActivity: iso(row.last_activity_at),
    invitedBy: row.invited_by || '—',
    active: Number(row.n_active ?? 0),
    total: Number(row.n_total ?? 0),
    submitCase: row.submit_case_page_enabled === true || row.submit_case_config?.enabled === true,
    mfa: !!row.mfa_enabled,
    shared: ids.length > 1,
  } as LiveCompanyRow & { practiceNames?: string[] };
}

/** Member counts. For a practice, only members linked to that practice (plus the company admin) are counted. */
const counts = (scoped: boolean) => `,
  (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id ${scoped ? `AND (u.is_company_admin OR u.client_id = $1 OR u.clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))` : ''}) AS n_total,
  (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id AND u.status = 'active' ${scoped ? `AND (u.is_company_admin OR u.client_id = $1 OR u.clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))` : ''}) AS n_active`;

export async function listCompanies(v: Viewer): Promise<LiveCompanyRow[]> {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  const scoped = isPractice(v);
  const [rows, names] = await Promise.all([
    q<R>(`SELECT c.* ${counts(scoped)} FROM external_companies c ${scoped ? `WHERE ${PRACTICE_SQL('c.')}` : ''} ORDER BY company_name`, scoped ? [v.clientId] : []),
    practiceNames(),
  ]);
  return rows.map(r => toPreview(r, names));
}

export async function loadCompany(v: Viewer, id: string): Promise<R> {
  if (typeof id !== 'string' || !id || id.length > 100) throw missing('Company');
  const co = await one<R>('SELECT * FROM external_companies WHERE id = $1', [id]);
  if (!co) throw missing('Company');
  if (isAdmin(v)) return co;
  if (isPractice(v) && practicesOf(co).includes(v.clientId!)) return co;
  throw missing('Company');
}

function memberStatus(row: R): CompanyMember['status'] {
  return dirStatus(row);
}

export async function companyDetail(v: Viewer, id: string) {
  const co = await loadCompany(v, id).catch(() => null);
  if (!co) return null;
  const scoped = isPractice(v);
  const params = scoped ? [co.company_id, v.clientId] : [co.company_id];
  const [ext, att, names, base] = await Promise.all([
    q<R>(`SELECT * FROM external_users WHERE company_id = $1 ${scoped ? `AND (is_company_admin OR ${MEMBER_PRACTICE_SQL})` : ''} ORDER BY is_company_admin DESC NULLS LAST, name`, params),
    q<R>(`SELECT * FROM attorneys WHERE law_firm_id = $1 ${scoped ? `AND ${MEMBER_PRACTICE_SQL}` : ''} ORDER BY name`, params),
    practiceNames(),
    q<R>(`SELECT c.* ${counts(scoped)} FROM external_companies c WHERE c.id = ${scoped ? '$2' : '$1'}`, scoped ? [v.clientId, co.id] : [co.id]),
  ]);
  const dash = co.custom_dashboard_config?.templateId ? 'Law Firm Template' : co.custom_dashboard_config?.enabled ? co.custom_dashboard_config.customName || 'Custom' : 'Company overview';
  const member = (kind: 'external' | 'attorney', r: R): CompanyMember => ({
    id: r.id, name: r.name || r.email, email: r.email, role: roleLabel(kind, r), status: memberStatus(r),
    dashboard: r.custom_dashboard_config?.enabled ? r.custom_dashboard_config.customName || 'Custom' : kind === 'attorney' ? 'Attorney default' : dash,
    lastLogin: iso(r.last_portal_access_at || r.last_access_at || r.last_access), logins: r.login_count ?? 0, docs: r.documents_accessed ?? 0,
    mfa: !!r.mfa_enabled, isAdmin: kind === 'external' && !!r.is_company_admin, memberType: kind,
  });
  const members = [...ext.map(r => member('external', r)), ...att.map(r => member('attorney', r))];
  const byId = new Map(members.map(m => [m.id, m]));
  const logs = await q<R>(`
    SELECT id, external_user_id AS uid, action, description, ip_address, status, "timestamp", user_email FROM external_user_logs
    WHERE company_id = $1 ${scoped ? 'AND (client_id = $2 OR client_id IS NULL)' : ''}
    ORDER BY "timestamp" DESC LIMIT 200`, params);
  const activity = logs.map(l => {
    const m = byId.get(l.uid);
    const a = String(l.action || '');
    return {
      id: l.id, at: iso(l.timestamp)!, user: m?.name ?? l.user_email ?? 'Former user', email: m?.email ?? l.user_email ?? '', memberId: l.uid,
      action: humanAction(a, l.description), category: /document|patient|phi/.test(a) ? 'PHI access' : /login|logout|password|mfa/.test(a) ? 'Auth' : /export|download/.test(a) ? 'Export' : 'Admin',
      ip: l.ip_address || '—', result: /fail|denied/i.test(String(l.status || '')) ? 'Denied' : 'OK',
    };
  });
  const row = toPreview(base[0] ?? co, names);
  const practiceNamesShown = practicesOf(co).map(p => (scoped && p !== v.clientId ? 'Another practice' : names.get(p) ?? p));
  return { company: { ...row, practiceNames: practiceNamesShown }, members, activity };
}

/* ============================== invite ============================== */

export async function inviteCompany(v: Viewer, b: any, meta: Meta) {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  const names = await practiceNames();
  const name = str(b?.name, 'Company name', { required: true, max: 120 });
  const domain = str(b?.domain, 'Company email domain', { required: true, max: 120 }).toLowerCase();
  if (!DOMAIN_RE.test(domain)) throw bad('Please enter a valid domain (e.g., example.com).');
  const typeIn = str(b?.type, 'Company type', { required: true, max: 60 });
  const type = typeIn === 'Law firm' ? 'law_firm' : typeIn === 'Other' ? str(b?.typeOther, 'Company type', { required: true, max: 60 }) : typeIn;
  const adminName = str(b?.adminName, 'Admin name', { max: 120 });
  const adminEmailRaw = str(b?.adminEmail, 'Admin email', { max: 254 });
  if (isPractice(v) && (!adminName || !adminEmailRaw)) throw bad('Admin name and email are required.');
  if (!!adminName !== !!adminEmailRaw) throw bad('Give both the admin name and email, or leave both empty to add an admin later.');
  const adminEmail = adminEmailRaw ? emailField(adminEmailRaw, 'Admin email') : '';
  const adminPhone = phoneField(b?.adminPhone);
  const practiceIds = isPractice(v) ? [v.clientId!] : idList(b?.practiceIds ?? [], 'Practices', 20);
  if (!practiceIds.length) throw bad('Choose at least one medical practice.');
  for (const id of practiceIds) if (!names.has(id)) throw bad('Choose a valid medical practice.');
  if (await one(`SELECT 1 FROM external_companies WHERE lower(company_domain) = $1 AND status <> 'revoked'`, [domain])) throw bad('A company with this email domain already exists.');
  if (adminEmail && (await emailTaken(adminEmail))) throw bad(`${adminEmail} already has a portal account.`);

  let dashboardCfg: R | null = type === 'law_firm' ? { enabled: true, templateId: 'lawFirm', boards: [] } : null;
  if (b?.dashboard && isAdmin(v)) {
    const src = await dashboardSource(v, b.dashboard.sourceType, b.dashboard.sourceId);
    const independent = b.dashboard.mode === 'independent';
    const { copiedFromName: _a, copiedFromUserId: _b, isIndependent: _c, customName: _d, templateId: _e, companyDocId: _f, ...body } = src.cfg;
    dashboardCfg = { ...body, enabled: true, ...(independent ? { isIndependent: true, customName: str(b.dashboard.name, 'Dashboard name', { max: 120 }) || undefined } : { copiedFromName: src.name, copiedFromUserId: src.id }) };
  }

  const id = docId();
  const companyId = bizId('EXTCO');
  const refs = practiceRefs(practiceIds, names);
  const temp = adminEmail ? makeTempPassword() : null;
  const tempHash = temp ? await hashPassword(temp) : null;
  const adminUid = adminEmail ? authUid() : null;
  const token = adminEmail ? hex(32) : null;
  if (dashboardCfg?.templateId) dashboardCfg.companyDocId = id;
  const now = new Date();
  const exp = new Date(now.getTime() + 72 * 3_600_000);
  const adminUserId = adminEmail ? docId() : null;
  await tx(async c => {
    await c.query(`INSERT INTO external_companies (id, company_id, client_id, clients, company_name, company_domain, company_type, admin_name, admin_email, admin_phone,
        admin_user_id, status, access_level, mfa_enabled, invitation_token, token_expires_at, password_expires_at, temporary_password, must_change_password,
        invited_by, invited_by_user_id, created_at, updated_at, total_users, active_users, case_movers_portal_id, custom_dashboard_config,
        submit_case_config, submit_case_page_enabled, extra)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending','company_wide',false,$12,$13,$13,$14,$15,$16,$17,now(),now(),$18,0,$19,$20,$21,false,$22)`,
      [id, companyId, refs[0].clientId, JSON.stringify(refs), name, domain, type, adminName || null, adminEmail || null, adminPhone || null,
        adminUid, token, adminEmail ? exp : null, tempHash, !!adminEmail, v.email, v.id, adminEmail ? 1 : 0, portalId(),
        dashboardCfg ? JSON.stringify(dashboardCfg) : null,
        JSON.stringify({ enabled: false, allowedClientIds: practiceIds, defaultClientId: practiceIds[0], userSelectable: practiceIds.length > 1 }),
        JSON.stringify({ createdVia: 'new-ui', emailSent: false })]);
    if (adminEmail) {
      await c.query(`INSERT INTO external_users (id, user_id, external_user_id, client_id, client_name, clients, name, email, phone, role, display_role, status,
          company_id, company_name, company_domain, is_company_admin, case_movers_portal_id, temporary_password, password_expires_at, password_history,
          must_change_password, invitation_token, token_expires_at, invited_by, invited_by_user_id, invited_by_admin, invited_by_practice, mfa_enabled,
          login_count, documents_accessed, activity_log, created_at, updated_at, extra)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'company_admin','Company admin','pending',$10,$11,$12,true,$13,$14,$15,'{}',true,$16,$15,$17,$18,$19,$20,false,0,0,'[]',now(),now(),$21)`,
        [adminUserId, adminUid, bizId('EXT'), refs[0].clientId, refs[0].clientName, JSON.stringify(refs), adminName, adminEmail, adminPhone || null,
          companyId, name, domain, portalId(), tempHash, exp, token, v.email, v.id, isAdmin(v), isPractice(v), JSON.stringify({ createdVia: 'new-ui', emailSent: false })]);
    }
  });
  const co = { id, company_id: companyId, company_name: name, client_id: refs[0].clientId };
  await companyLog(co, 'company_created', `Created company ${name}`, v, meta, { affectedUserId: adminUserId, affectedUserEmail: adminEmail || null }, { type, practices: practiceIds });
  if (adminEmail) {
    await companyLog(co, 'invitation_sent', `Invited company admin ${adminEmail}`, v, meta, { affectedUserId: adminUserId, affectedUserEmail: adminEmail });
    await userLog('external', { id: adminUserId, user_id: adminUid, client_id: refs[0].clientId, company_id: companyId, email: adminEmail, role: 'company_admin' },
      'invitation_sent', `Invited as company admin of ${name}`, v, meta);
  }
  await audit(v, 'COMPANY_CREATED', `Created external company ${name}`, { companyId, companyDocId: id, adminEmail: adminEmail || null, practices: practiceIds }, meta);
  return { id, companyId, name, email: adminEmail || null, adminName: adminName || null, tempPassword: temp };
}

/* ============================== actions ============================== */

const SHARED_CO = 'This company also works with other practices. Ask CaseMovers to change it.';

/** Puts every company user on hold (status kept in extra so it can be put back). */
async function holdUsers(co: R, status: 'revoked' | 'inactive', reason: string): Promise<{ users: number; sessions: number }> {
  const flag = status === 'revoked' ? 'revokedWithCompany' : 'suspendedWithCompany';
  const users = await q(`UPDATE external_users SET extra = extra || jsonb_build_object($3::text, true, 'statusBeforeCompany', status),
      status = $2, revoked_at = CASE WHEN $2 = 'revoked' THEN now() ELSE revoked_at END, updated_at = now()
    WHERE company_id = $1 AND status IN ('active', 'pending') RETURNING id`, [co.company_id, status, flag]);
  const s = await q(`UPDATE external_user_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = $2 WHERE company_id = $1 AND is_active RETURNING id`, [co.company_id, reason]);
  const s2 = await q(`UPDATE external_user_sessions s SET is_active = false, invalidated_at = now(), invalidation_reason = $2
    FROM external_users u WHERE u.company_id = $1 AND s.external_user_id = u.id AND s.is_active RETURNING s.id`, [co.company_id, reason]);
  return { users: users.length, sessions: s.length + s2.length };
}

async function releaseUsers(co: R): Promise<number> {
  const rows = await q(`UPDATE external_users SET status = coalesce(extra->>'statusBeforeCompany', 'active'),
      extra = (extra - 'revokedWithCompany' - 'suspendedWithCompany' - 'statusBeforeCompany'), restored_at = now(), updated_at = now()
    WHERE company_id = $1 AND (extra ? 'revokedWithCompany' OR extra ? 'suspendedWithCompany') RETURNING id`, [co.company_id]);
  return rows.length;
}

function soleOwner(v: Viewer, co: R) {
  if (isPractice(v) && practicesOf(co).length > 1) throw forbidden(SHARED_CO);
}

async function unlinkCompany(v: Viewer, co: R, meta: Meta) {
  const keep = (Array.isArray(co.clients) ? (co.clients as PracticeRef[]) : []).filter(c => c.clientId !== v.clientId);
  const ids = practicesOf({ clients: keep });
  const sc = co.submit_case_config && typeof co.submit_case_config === 'object' ? co.submit_case_config : {};
  const allowed = (Array.isArray(sc.allowedClientIds) ? sc.allowedClientIds : []).filter((x: string) => x !== v.clientId);
  await q('UPDATE external_companies SET clients = $2, client_id = $3, submit_case_config = $4, updated_at = now() WHERE id = $1',
    [co.id, JSON.stringify(keep), ids[0] ?? null, JSON.stringify({ ...sc, allowedClientIds: allowed, defaultClientId: sc.defaultClientId === v.clientId ? ids[0] ?? null : sc.defaultClientId })]);
  await companyLog(co, 'client_removed', `Practice ${v.clientId} removed its link to ${co.company_name}`, v, meta, { clientId: v.clientId });
  await audit(v, 'COMPANY_PRACTICE_REMOVED', `Removed ${co.company_name} from this practice`, { companyId: co.company_id }, meta);
  return { unlinked: true };
}

export async function updateCompany(v: Viewer, id: string, b: any, meta: Meta) {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  const co = await loadCompany(v, id);
  const st = String(co.status || '').toLowerCase();
  switch (b?.action) {
    case 'suspend': {
      soleOwner(v, co);
      if (st !== 'active') throw bad('Only active companies can be suspended.');
      await q(`UPDATE external_companies SET status = 'suspended', suspended_at = now(), suspended_by = $2, updated_at = now() WHERE id = $1`, [co.id, v.email]);
      const r = await holdUsers(co, 'inactive', 'company_suspended');
      await companyLog(co, 'company_suspended', `Suspended ${co.company_name}`, v, meta, { usersRevoked: r.users }, { sessionsInvalidated: r.sessions });
      await audit(v, 'COMPANY_SUSPENDED', `Suspended ${co.company_name}`, { companyId: co.company_id, users: r.users, sessionsInvalidated: r.sessions }, meta);
      return { status: 'Suspended', usersOnHold: r.users };
    }
    case 'revoke': {
      if (isPractice(v) && practicesOf(co).length > 1) return unlinkCompany(v, co, meta);
      if (st === 'revoked') throw bad('Access is already revoked.');
      await q(`UPDATE external_companies SET status = 'revoked', revoked_at = now(), revoked_by = $2, updated_at = now() WHERE id = $1`, [co.id, v.email]);
      const r = await holdUsers(co, 'revoked', 'company_revoked');
      await companyLog(co, 'company_revoked', `Revoked ${co.company_name}`, v, meta, { usersRevoked: r.users }, { sessionsInvalidated: r.sessions });
      await audit(v, 'COMPANY_REVOKED', `Revoked ${co.company_name}`, { companyId: co.company_id, usersRevoked: r.users, sessionsInvalidated: r.sessions }, meta);
      return { status: 'Revoked', usersRevoked: r.users };
    }
    case 'activate':
    case 'restore': {
      soleOwner(v, co);
      if (st !== 'suspended' && st !== 'revoked') throw bad('Only suspended or revoked companies can be activated.');
      const next = co.activated_at ? 'active' : 'pending';
      await q(`UPDATE external_companies SET status = $2, suspended_at = NULL, suspended_by = NULL, revoked_at = NULL, revoked_by = NULL, updated_at = now() WHERE id = $1`, [co.id, next]);
      const n = await releaseUsers(co);
      await companyLog(co, 'company_activated', `Activated ${co.company_name}`, v, meta, {}, { usersRestored: n });
      await audit(v, 'COMPANY_ACTIVATED', `Activated ${co.company_name}`, { companyId: co.company_id, usersRestored: n }, meta);
      return { status: next === 'active' ? 'Active' : 'Pending', usersRestored: n };
    }
    case 'resend': {
      if (st !== 'pending') throw bad('Only pending companies have an invitation to re-send.');
      if (!co.admin_email) throw bad('This company has no admin yet. Add one first.');
      const admin = await one<R>('SELECT * FROM external_users WHERE company_id = $1 AND is_company_admin ORDER BY created_at DESC LIMIT 1', [co.company_id]);
      if (admin && dirStatus(admin) !== 'Pending' && dirStatus(admin) !== 'Expired') throw bad('The company admin has already signed in.');
      const temp = makeTempPassword();
      const h = await hashPassword(temp);
      const token = hex(32);
      await q(`UPDATE external_companies SET temporary_password = $2, invitation_token = $3, token_expires_at = now() + interval '72 hours',
                 password_expires_at = now() + interval '72 hours', must_change_password = true, updated_at = now() WHERE id = $1`, [co.id, h, token]);
      if (admin) {
        await q(`UPDATE external_users SET temporary_password = $2, invitation_token = $3, token_expires_at = now() + interval '72 hours', password_expires_at = now() + interval '72 hours',
                   must_change_password = true, status = 'pending', invitation_resent_at = now(), invitation_resent_by = $4, updated_at = now() WHERE id = $1`, [admin.id, h, token, v.email]);
        await userLog('external', admin, 'invitation_resent', `Invitation re-sent to ${admin.email}`, v, meta);
      }
      await companyLog(co, 'invitation_resent', `Invitation re-sent to ${co.admin_email}`, v, meta, { affectedUserId: admin?.id, affectedUserEmail: co.admin_email });
      await audit(v, 'COMPANY_INVITATION_RESENT', `Re-sent invitation for ${co.company_name}`, { companyId: co.company_id }, meta);
      return { name: co.admin_name, email: co.admin_email, tempPassword: temp };
    }
    case 'mfa': {
      soleOwner(v, co);
      if (typeof b.enabled !== 'boolean') throw bad('Say whether two-step sign-in is on or off.');
      if (b.enabled && st !== 'active') throw bad('Two-step sign-in can only be turned on for active companies.');
      const tel = b.enabled ? phoneField(b.phone ?? co.mfa_phone ?? co.admin_phone, { required: true }) : co.mfa_phone ?? null;
      await q('UPDATE external_companies SET mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4, updated_at = now() WHERE id = $1', [co.id, b.enabled, tel, v.email]);
      await q('UPDATE external_users SET mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4, updated_at = now() WHERE company_id = $1 AND is_company_admin', [co.company_id, b.enabled, tel, v.email]);
      await companyLog(co, b.enabled ? 'mfa_enabled' : 'mfa_disabled', `Two-step sign-in ${b.enabled ? 'on' : 'off'} for ${co.company_name}`, v, meta);
      await audit(v, b.enabled ? 'COMPANY_MFA_ENABLED' : 'COMPANY_MFA_DISABLED', `Two-step sign-in ${b.enabled ? 'on' : 'off'} for ${co.company_name}`, { companyId: co.company_id }, meta);
      return { mfa: b.enabled };
    }
    case 'practices': {
      if (!isAdmin(v)) throw forbidden('Only CaseMovers admins can change practice links.');
      const ids = idList(b.practiceIds, 'Practices', 20);
      if (!ids.length) throw bad('Keep at least one practice.');
      const names = await practiceNames();
      for (const p of ids) if (!names.has(p)) throw bad('Choose a valid medical practice.');
      const before = practicesOf(co);
      const refs = practiceRefs(ids, names, Array.isArray(co.clients) ? co.clients : []);
      const sc = co.submit_case_config && typeof co.submit_case_config === 'object' ? co.submit_case_config : {};
      const nextSc = { ...sc, allowedClientIds: ids, defaultClientId: ids.includes(sc.defaultClientId) ? sc.defaultClientId : ids[0], userSelectable: ids.length > 1 };
      await q('UPDATE external_companies SET clients = $2, client_id = $3, submit_case_config = $4, updated_at = now() WHERE id = $1', [co.id, JSON.stringify(refs), ids[0], JSON.stringify(nextSc)]);
      // The admin's own practice list follows the company's.
      await q('UPDATE external_users SET clients = $2, updated_at = now() WHERE company_id = $1 AND is_company_admin', [co.company_id, JSON.stringify(refs)]);
      for (const a of ids.filter(i => !before.includes(i))) await companyLog(co, 'client_added', `Added ${names.get(a)} to ${co.company_name}`, v, meta, { clientId: a });
      for (const r of before.filter(i => !ids.includes(i))) await companyLog(co, 'client_removed', `Removed ${names.get(r) ?? r} from ${co.company_name}`, v, meta, { clientId: r });
      await audit(v, 'COMPANY_PRACTICES_UPDATED', `Changed practices for ${co.company_name}`, { companyId: co.company_id, practiceIds: ids }, meta);
      return { practiceIds: ids };
    }
    case 'submit_case': {
      soleOwner(v, co);
      if (typeof b.enabled !== 'boolean') throw bad('Say whether case submission is on or off.');
      const ids = practicesOf(co);
      const sc = co.submit_case_config && typeof co.submit_case_config === 'object' ? co.submit_case_config : {};
      const next = { allowedClientIds: ids, defaultClientId: ids[0] ?? null, userSelectable: ids.length > 1, ...sc, enabled: b.enabled };
      await q('UPDATE external_companies SET submit_case_page_enabled = $2, submit_case_config = $3, updated_at = now() WHERE id = $1', [co.id, b.enabled, JSON.stringify(next)]);
      await companyLog(co, b.enabled ? 'submit_case_enabled' : 'submit_case_disabled', `Case submission ${b.enabled ? 'turned on' : 'turned off'} for ${co.company_name}`, v, meta);
      await audit(v, 'COMPANY_SUBMIT_CASE_UPDATED', `Case submission ${b.enabled ? 'on' : 'off'} for ${co.company_name}`, { companyId: co.company_id, enabled: b.enabled }, meta);
      return { submitCase: b.enabled };
    }
    case 'set_admin':
      return setCompanyAdmin(v, co, b, meta);
    default:
      throw bad('Unknown action.');
  }
}

/** Makes an existing company member the admin, or invites a new person as admin. The previous admin becomes a regular user. */
async function setCompanyAdmin(v: Viewer, co: R, b: any, meta: Meta) {
  soleOwner(v, co);
  if (String(co.status) === 'revoked') throw bad('Activate the company first.');
  const name = str(b?.name, 'Admin name', { max: 120 });
  const mail = emailField(b?.email, 'Admin email');
  const tel = phoneField(b?.phone);
  const prev = await one<R>('SELECT * FROM external_users WHERE company_id = $1 AND is_company_admin LIMIT 1', [co.company_id]);
  if (prev && prev.email?.toLowerCase() === mail) throw bad(`${mail} is already the company admin.`);
  const existing = await one<R>('SELECT * FROM external_users WHERE company_id = $1 AND lower(email) = $2', [co.company_id, mail]);
  let temp: string | null = null;
  let adminRow: R;
  if (existing) {
    if (dirStatus(existing) === 'Revoked') throw bad('Restore this user\'s access before making them the admin.');
    await q(`UPDATE external_users SET is_company_admin = true, role = 'company_admin', display_role = 'Company admin', custom_role_label = NULL, clients = $2, updated_at = now() WHERE id = $1`,
      [existing.id, JSON.stringify(co.clients ?? [])]);
    adminRow = existing;
  } else {
    if (!name) throw bad('Enter the admin name.');
    if (await emailTaken(mail)) throw bad(`${mail} already has a portal account with another company or practice.`);
    temp = makeTempPassword();
    const h = await hashPassword(temp);
    const refs: PracticeRef[] = Array.isArray(co.clients) ? co.clients : [];
    adminRow = { id: docId(), user_id: authUid(), email: mail, name, client_id: refs[0]?.clientId ?? co.client_id, company_id: co.company_id, role: 'company_admin' };
    await q(`INSERT INTO external_users (id, user_id, external_user_id, client_id, client_name, clients, name, email, phone, role, display_role, status,
        company_id, company_name, company_domain, is_company_admin, case_movers_portal_id, temporary_password, password_expires_at, password_history,
        must_change_password, invitation_token, token_expires_at, invited_by, invited_by_user_id, invited_by_admin, invited_by_practice, mfa_enabled,
        login_count, documents_accessed, activity_log, created_at, updated_at, extra)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'company_admin','Company admin','pending',$10,$11,$12,true,$13,$14,now() + interval '72 hours','{}',true,$15,now() + interval '72 hours',$16,$17,$18,$19,false,0,0,'[]',now(),now(),$20)`,
      [adminRow.id, adminRow.user_id, bizId('EXT'), adminRow.client_id, refs[0]?.clientName ?? null, JSON.stringify(refs), name, mail, tel || null,
        co.company_id, co.company_name, co.company_domain, portalId(), h, hex(32), v.email, v.id, isAdmin(v), isPractice(v), JSON.stringify({ createdVia: 'new-ui', emailSent: false })]);
    await q('UPDATE external_companies SET total_users = coalesce(total_users, 0) + 1 WHERE id = $1', [co.id]);
  }
  if (prev) {
    await q(`UPDATE external_users SET is_company_admin = false, role = 'non-provider', display_role = NULL, updated_at = now() WHERE id = $1`, [prev.id]);
    await userLog('external', prev, 'company_admin_removed', `No longer company admin of ${co.company_name}`, v, meta);
  }
  await q(`UPDATE external_companies SET admin_name = $2, admin_email = $3, admin_phone = coalesce($4, admin_phone), admin_user_id = $5, updated_at = now() WHERE id = $1`,
    [co.id, existing?.name ?? name, mail, tel || existing?.phone || null, adminRow.user_id ?? null]);
  await userLog('external', adminRow, 'company_admin_assigned', `Made company admin of ${co.company_name}`, v, meta, { previousAdmin: prev?.email ?? null });
  await companyLog(co, 'company_admin_assigned', `${mail} is now the admin of ${co.company_name}`, v, meta, { affectedUserId: adminRow.id, affectedUserEmail: mail }, { previousAdmin: prev?.email ?? null });
  await audit(v, 'COMPANY_ADMIN_ASSIGNED', `Set ${mail} as admin of ${co.company_name}`, { companyId: co.company_id, adminEmail: mail, previousAdmin: prev?.email ?? null, newUser: !existing }, meta);
  return { name: existing?.name ?? name, email: mail, tempPassword: temp };
}

export async function deleteCompany(v: Viewer, id: string, meta: Meta) {
  if (!isAdmin(v) && !isPractice(v)) throw forbidden();
  const co = await loadCompany(v, id);
  soleOwner(v, co);
  const r = await tx(async c => {
    const s = await c.query(`UPDATE external_user_sessions s SET is_active = false, invalidated_at = now(), invalidation_reason = 'company_deleted'
      FROM external_users u WHERE u.company_id = $1 AND s.external_user_id = u.id AND s.is_active`, [co.company_id]);
    const u = await c.query('DELETE FROM external_users WHERE company_id = $1', [co.company_id]);
    await c.query('UPDATE attorneys SET law_firm_id = NULL, law_firm_name = NULL, law_firm_domain = NULL, law_firm_type = NULL, updated_at = now() WHERE law_firm_id = $1', [co.company_id]);
    await c.query('DELETE FROM external_companies WHERE id = $1', [co.id]);
    return { users: u.rowCount ?? 0, sessions: s.rowCount ?? 0 };
  });
  const pending = String(co.status) === 'pending';
  await companyLog({ ...co, company_id: co.id }, pending ? 'invitation_cancelled' : 'company_deleted', `${pending ? 'Cancelled invitation for' : 'Deleted'} ${co.company_name}`, v, meta, { usersDeleted: r.users }, { businessId: co.company_id, sessionsInvalidated: r.sessions });
  await audit(v, 'COMPANY_DELETED', `Deleted external company ${co.company_name}`, { companyId: co.company_id, usersDeleted: r.users, sessionsInvalidated: r.sessions }, meta);
  return { usersDeleted: r.users };
}
