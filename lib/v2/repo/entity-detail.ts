// Admin detail page for one entity: an external company (external_companies), or one internal user,
// external user or attorney, with its activity from the matching log table.
// Shapes match PreviewCompany / CompanyMember in app/ui-preview/_mock/admin.ts. No hashes or tokens are returned.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';
import type { CompanyMember, CompanyStatus, PreviewCompany } from '@/app/ui-preview/_mock/admin';
import { companyStatusLabel, companyTypeLabel, makeTempPassword } from './clients';
import type { CompanyDetailData, LiveLog, PracticeOption, UserDetailData } from './clients-types';

type Meta = { ip: string; ua: string };
type Row = Record<string, any>;
export type UserType = 'external' | 'internal' | 'attorney';

const asArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const pretty = (s: string) => (s || '').replace(/[_-]+/g, ' ').replace(/^\w/, m => m.toUpperCase());
const hex = (n: number) => crypto.randomBytes(n).toString('hex');

/** Per user type: its table, session table, log table and the log/session column that holds the user id. */
const T: Record<UserType, { table: string; sessions: string; log: string; key: string; label: string }> = {
  internal: { table: 'internal_users', sessions: 'internal_user_sessions', log: 'internal_user_logs', key: 'internal_user_id', label: 'Internal user' },
  external: { table: 'external_users', sessions: 'external_user_sessions', log: 'external_user_logs', key: 'external_user_id', label: 'External user' },
  attorney: { table: 'attorneys', sessions: 'attorney_sessions', log: 'attorney_logs', key: 'attorney_id', label: 'Attorney' },
};

const MEMBER_STATUS: Record<string, CompanyMember['status']> = { active: 'Active', pending: 'Pending', expired: 'Expired', revoked: 'Revoked' };
const USER_STATUS: Record<string, string> = { active: 'Active', pending: 'Invited', revoked: 'Disabled', expired: 'Password expired' };
/** A locked account shows as Locked whatever its access status (revoked stays Revoked: that is the stronger block). */
const memberStatus = (u: Row): CompanyMember['status'] => (u.locked_at && u.status !== 'revoked' ? 'Locked' : MEMBER_STATUS[u.status] ?? 'Pending');
const userStatus = (u: Row): string => (u.locked_at && u.status !== 'revoked' ? 'Locked' : USER_STATUS[u.status] ?? pretty(u.status || ''));

function logRow(l: Row, category: string, names: Map<string, string>, practice = ''): LiveLog {
  const by = String(l.performed_by || l.email || 'system');
  return {
    id: String(l.id), at: iso(l.timestamp)!, user: names.get(by.toLowerCase()) || by, email: by, role: category, practice,
    action: l.description || pretty(l.action), category, ip: l.ip_address || l.metadata?.ipAddress || '—',
    result: /fail|error|denied/i.test(String(l.status || '')) ? 'Denied' : 'OK',
  };
}

async function practiceOptions(): Promise<PracticeOption[]> {
  const rows = await q(`SELECT id, coalesce(name, practice_name, email) AS name, status FROM clients ORDER BY 2`);
  return rows.map(r => ({ id: r.id, name: r.name, status: r.status === 'active' ? 'Active' : pretty(r.status || 'pending') }));
}

/* ============================== company ============================== */

async function companyRow(id: string): Promise<Row | null> {
  if (!id || id.length > 128) return null;
  return one('SELECT * FROM external_companies WHERE id = $1 OR company_id = $1 ORDER BY (id = $1) DESC LIMIT 1', [id]);
}

function dashboardOf(u: Row, co: Row | null, attorney: boolean): string {
  if (u.custom_dashboard_config?.enabled) return 'Custom';
  if (attorney && co?.custom_dashboard_config?.templateId === 'lawFirm') return 'Law Firm Template';
  if (u.is_company_admin) return 'Company overview';
  return 'Not assigned';
}

export async function getCompanyDetail(id: string): Promise<CompanyDetailData | null> {
  const co = await companyRow(id);
  if (!co) return null;
  // One parallel batch (each round trip to the database is slow from a dev machine).
  const [ext, att, admins, coLogs, extLogs, attLogs, practices] = await Promise.all([
    q('SELECT * FROM external_users WHERE company_id = $1 ORDER BY is_company_admin DESC NULLS LAST, name', [co.company_id]),
    q('SELECT * FROM attorneys WHERE law_firm_id = $1 ORDER BY name', [co.company_id]),
    q('SELECT email, display_name FROM admins'),
    q(`SELECT * FROM external_company_logs WHERE company_id = $1 OR company_id = $2 ORDER BY "timestamp" DESC LIMIT 150`, [co.company_id, co.id]),
    q(`SELECT * FROM external_user_logs WHERE company_id = $1 ORDER BY "timestamp" DESC LIMIT 150`, [co.company_id]),
    q(`SELECT l.* FROM attorney_logs l JOIN attorneys a ON a.id = l.attorney_id WHERE a.law_firm_id = $1 ORDER BY l."timestamp" DESC LIMIT 150`, [co.company_id]),
    practiceOptions(),
  ]);
  const members: CompanyMember[] = [
    ...ext.map((u): CompanyMember => ({
      id: u.id, name: u.name || u.email, email: u.email, role: u.is_company_admin ? 'Company admin' : (u.custom_role_label || u.display_role || pretty(u.role || '')),
      status: memberStatus(u), dashboard: dashboardOf(u, co, false), lastLogin: iso(u.last_access_at ?? u.last_portal_access_at),
      logins: u.login_count ?? 0, docs: u.documents_accessed ?? 0, mfa: !!u.mfa_enabled, isAdmin: !!u.is_company_admin, memberType: 'external',
    })),
    ...att.map((u): CompanyMember => ({
      id: u.id, name: u.name || u.email, email: u.email, role: 'Attorney', status: memberStatus(u), dashboard: dashboardOf(u, co, true),
      lastLogin: iso(u.last_access_at ?? u.last_portal_access_at), logins: u.login_count ?? 0, docs: u.documents_accessed ?? 0, mfa: !!u.mfa_enabled,
      isAdmin: false, memberType: 'attorney',
    })),
  ];
  const names = new Map<string, string>(members.map(m => [m.email.toLowerCase(), m.name]));
  for (const a of admins) names.set(String(a.email).toLowerCase(), a.display_name || a.email);
  const logs = [
    ...coLogs.map(l => logRow(l, 'Company', names)),
    ...extLogs.map(l => logRow(l, 'User', names)),
    ...attLogs.map(l => logRow(l, 'Attorney', names)),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200);
  const admin = ext.find(u => u.is_company_admin);
  const invitedBy = co.invited_by ? (names.get(String(co.invited_by).toLowerCase()) || co.invited_by) : 'system';
  const company: PreviewCompany = {
    id: co.id, name: co.company_name || co.company_domain || co.id, type: companyTypeLabel(co.company_type), domain: co.company_domain || '',
    status: companyStatusLabel(co.status) as CompanyStatus, adminName: co.admin_name || admin?.name || '', adminEmail: co.admin_email || admin?.email || '',
    adminPhone: co.admin_phone || '', practices: asArr(co.clients).map(c => String(c?.clientId)).filter(Boolean),
    created: iso(co.created_at) ?? new Date(0).toISOString(), activated: iso(co.activated_at), lastActivity: iso(co.last_activity_at), invitedBy,
  };
  return { company, members, logs, practices };
}

/* ============================== single user ============================== */

async function userRow(type: UserType, id: string): Promise<Row | null> {
  if (!id || id.length > 128) return null;
  return one(`SELECT * FROM ${T[type].table} WHERE id = $1`, [id]);
}

export async function getUserDetail(type: UserType, id: string): Promise<UserDetailData | null> {
  const u = await userRow(type, id);
  if (!u) return null;
  const companyId = type === 'attorney' ? u.law_firm_id : u.company_id;
  const [co, logs, admins, practice] = await Promise.all([
    companyId ? one('SELECT * FROM external_companies WHERE company_id = $1 LIMIT 1', [companyId]) : Promise.resolve(null),
    q(`SELECT * FROM ${T[type].log} WHERE ${T[type].key} = $1 ORDER BY "timestamp" DESC LIMIT 200`, [u.id]),
    q('SELECT email, display_name FROM admins'),
    !u.client_name && u.client_id ? one('SELECT name FROM clients WHERE id = $1', [u.client_id]) : Promise.resolve(null),
  ]);
  const names = new Map<string, string>([[String(u.email).toLowerCase(), u.name || u.email]]);
  for (const a of admins) names.set(String(a.email).toLowerCase(), a.display_name || a.email);
  const practiceName = u.client_name || practice?.name || '—';
  const out: UserDetailData = {
    user: {
      id: u.id, name: u.name || u.email, email: u.email,
      subRole: type === 'attorney' ? 'Attorney' : (u.is_company_admin ? 'Company admin' : (u.custom_role_label || u.display_role || pretty(u.role || ''))),
      status: userStatus(u), practice: practiceName,
      company: (type === 'attorney' ? u.law_firm_name : u.company_name) || co?.company_name || undefined,
      dashboard: dashboardOf(u, co, type === 'attorney'), mfa: !!u.mfa_enabled,
      lastSignIn: iso(u.last_portal_access_at ?? u.last_access_at), lastExtension: iso(u.last_extension_access_at),
      created: iso(u.created_at), isCompanyAdmin: !!u.is_company_admin,
    },
    logs: logs.map(l => logRow(l, T[type].label, names, practiceName)),
  };
  // Lock details (migration 0006) ride along on the user object; see LockedUser in entity-detail.tsx.
  Object.assign(out.user, { lockedAt: iso(u.locked_at), lockedBy: u.locked_by ?? null, lockReason: u.lock_reason ?? null });
  return out;
}

/* ============================== writes ============================== */

async function entityLog(type: UserType, u: Row, action: string, description: string, v: Viewer, metadata: Record<string, unknown>, meta: Meta) {
  const t = T[type];
  const cols: Record<string, unknown> = {
    id: crypto.randomUUID(), log_id: `LOG-${Date.now()}-${hex(3)}`, [t.key]: u.id, action, description, performed_by: v.email,
    user_id: u.user_id ?? null, client_id: u.client_id ?? null, ip_address: meta.ip, user_agent: meta.ua,
    metadata: JSON.stringify({ ...metadata, source: 'new-ui' }),
  };
  if (type === 'external') cols.company_id = u.company_id ?? null;
  const keys = Object.keys(cols);
  await q(`INSERT INTO ${t.log} (${keys.join(', ')}, "timestamp") VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, now())`, keys.map(k => cols[k]));
}

const endSessions = async (type: UserType, id: string, reason: string) =>
  (await q(`UPDATE ${T[type].sessions} SET is_active = false, invalidated_at = now(), invalidation_reason = $2 WHERE ${T[type].key} = $1 AND is_active RETURNING id`, [id, reason])).length;

const USER_ACTIONS = ['revoke', 'restore', 'mfa-on', 'mfa-off', 'reset', 'resend', 'delete'] as const;
type UserAction = typeof USER_ACTIONS[number];

export async function userAction(v: Viewer, type: UserType, id: string, b: any, meta: Meta) {
  const action = b?.action as UserAction;
  if (!USER_ACTIONS.includes(action)) throw bad('Unknown action.');
  const u = await userRow(type, id);
  if (!u) throw missing('User');
  const t = T[type];
  const who = `${u.name || u.email} (${u.email})`;
  const protectedAdmin = type === 'external' && u.is_company_admin;

  switch (action) {
    case 'revoke': {
      if (protectedAdmin) throw forbidden('This is the company admin. Make someone else the company admin first.');
      if (u.status === 'revoked') throw bad('Access is already revoked.');
      await q(`UPDATE ${t.table} SET status = 'revoked', revoked_at = now(), revoked_by = $2, updated_at = now() WHERE id = $1`, [u.id, v.email]);
      const ended = await endSessions(type, u.id, 'access_revoked');
      await entityLog(type, u, 'access_revoked_by_admin', `Access revoked by ${v.email}`, v, { sessionsInvalidated: ended }, meta);
      await audit(v, 'REVOKE_USER_ACCESS', `Revoked access for ${who}`, { targetUserId: u.id, targetUserType: type, targetEmail: u.email, sessionsInvalidated: ended }, meta);
      return { status: 'revoked', sessionsEnded: ended };
    }
    case 'restore': {
      if (u.status !== 'revoked') throw bad('Access is not revoked.');
      const next = u.password_hash ? 'active' : 'pending';
      await q(`UPDATE ${t.table} SET status = $3, restored_at = now(), restored_by = $2, updated_at = now() WHERE id = $1`, [u.id, v.email, next]);
      await entityLog(type, u, 'access_restored_by_admin', `Access restored by ${v.email}`, v, { status: next }, meta);
      await audit(v, 'RESTORE_USER_ACCESS', `Restored access for ${who}`, { targetUserId: u.id, targetUserType: type, targetEmail: u.email }, meta);
      return { status: next };
    }
    case 'mfa-on':
    case 'mfa-off': {
      const on = action === 'mfa-on';
      const phone = on ? String(b?.phone ?? '').replace(/[^\d+]/g, '') : null;
      const e164 = phone ? (phone.startsWith('+') ? phone : `+${phone}`) : null;
      if (on && !/^\+\d{10,15}$/.test(e164 || '')) throw bad('Enter the phone number with the country code, for example +14045550134.');
      await q(`UPDATE ${t.table} SET mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4, updated_at = now() WHERE id = $1`, [u.id, on, e164, v.email]);
      await entityLog(type, u, on ? 'mfa_enabled_by_admin' : 'mfa_disabled_by_admin', `Two-step verification turned ${on ? 'on' : 'off'} by ${v.email}`, v, {}, meta);
      await audit(v, on ? 'USER_MFA_ENABLED' : 'USER_MFA_DISABLED', `${on ? 'Enabled' : 'Disabled'} 2FA for ${who}`, { targetUserId: u.id, targetUserType: type, targetEmail: u.email }, meta);
      return { mfa: on };
    }
    case 'reset':
    case 'resend': {
      if (action === 'reset' && u.mfa_enabled) throw bad('2FA is on for this user. Password reset is blocked until temporary-password sign-in also asks for the 2FA code.');
      if (action === 'resend' && !['pending', 'expired'].includes(u.status)) throw bad('The invitation is not pending.');
      if (u.status === 'revoked') throw bad('Restore access first.');
      const password = makeTempPassword();
      const hash = await bcrypt.hash(password, 12);
      if (action === 'reset') {
        // The old password stops working: only the temporary one is accepted until they change it.
        const adminCols = type === 'internal' ? '' : ', password_reset_by_admin_at = now(), password_reset_by_admin = $3';
        await q(`UPDATE ${t.table} SET password_hash = NULL, temporary_password = $2, must_change_password = true,
                   password_expires_at = now() + interval '72 hours', updated_at = now()${adminCols} WHERE id = $1`,
          type === 'internal' ? [u.id, hash] : [u.id, hash, v.email]);
      } else {
        await q(`UPDATE ${t.table} SET status = 'pending', temporary_password = $2, must_change_password = true, invitation_token = $3,
                   token_expires_at = now() + interval '72 hours', password_expires_at = now() + interval '72 hours',
                   invitation_resent_at = now(), invitation_resent_by = $4, updated_at = now() WHERE id = $1`, [u.id, hash, hex(32), v.email]);
      }
      const ended = await endSessions(type, u.id, action === 'reset' ? 'password_reset_by_admin' : 'invitation_resent');
      await entityLog(type, u, action === 'reset' ? 'password_reset_by_admin' : 'invitation_resent', action === 'reset' ? `Password reset by ${v.email}` : `Invitation resent by ${v.email}`, v, { sessionsInvalidated: ended }, meta);
      await audit(v, action === 'reset' ? 'RESET_USER_PASSWORD' : 'RESEND_INVITATION', `${action === 'reset' ? 'Reset password for' : 'Resent invitation to'} ${who}`,
        { targetUserId: u.id, targetUserType: type, targetEmail: u.email, sessionsInvalidated: ended }, meta);
      // Returned once so the admin can share it (no email is sent from the preview).
      return { email: u.email, password };
    }
    case 'delete': {
      if (protectedAdmin) throw forbidden('This is the company admin. Make someone else the company admin first.');
      const ended = await tx(async c => {
        const r = await c.query(`UPDATE ${t.sessions} SET is_active = false, invalidated_at = now(), invalidation_reason = 'user_deleted' WHERE ${t.key} = $1 AND is_active`, [u.id]);
        await c.query(`DELETE FROM ${t.table} WHERE id = $1`, [u.id]);
        return r.rowCount ?? 0;
      });
      await entityLog(type, u, 'user_deleted_by_admin', `Account deleted by ${v.email}`, v, { email: u.email, sessionsInvalidated: ended }, meta);
      await audit(v, 'DELETE_USER', `Deleted ${who}`, { targetUserId: u.id, targetUserType: type, targetEmail: u.email, sessionsInvalidated: ended }, meta);
      return { deleted: true };
    }
  }
}

/** Link or unlink a practice for a company (external_companies.clients). */
export async function companyPractice(v: Viewer, id: string, b: any, meta: Meta) {
  const co = await companyRow(id);
  if (!co) throw missing('Company');
  const op = b?.action;
  if (op !== 'link' && op !== 'unlink') throw bad('Unknown action.');
  const clientId = typeof b?.clientId === 'string' ? b.clientId : '';
  const practice = clientId ? await one('SELECT id, name, status FROM clients WHERE id = $1', [clientId]) : null;
  if (!practice) throw missing('Practice');
  const list: Row[] = asArr(co.clients).filter(c => c?.clientId);
  const has = list.some(c => c.clientId === clientId);
  let next: Row[];
  if (op === 'link') {
    if (has) throw bad('This practice is already linked.');
    if (practice.status !== 'active') throw bad('Only active practices can be linked.');
    next = [...list, { clientId, clientName: practice.name, assignedAt: new Date().toISOString() }];
  } else {
    if (!has) throw bad('This practice is not linked.');
    next = list.filter(c => c.clientId !== clientId);
    if (!next.length) throw bad('A company must stay linked to at least one practice.');
  }
  const sc = co.submit_case_config;
  const submit = sc && op === 'unlink'
    ? { ...sc, allowedClientIds: asArr(sc.allowedClientIds).filter((x: string) => x !== clientId), defaultClientId: sc.defaultClientId === clientId ? next[0].clientId : sc.defaultClientId }
    : sc;
  const primary = next.some(c => c.clientId === co.client_id) ? co.client_id : next[0].clientId;
  await q(`UPDATE external_companies SET clients = $2, client_id = $3, submit_case_config = $4, updated_at = now() WHERE id = $1`,
    [co.id, JSON.stringify(next), primary, submit ? JSON.stringify(submit) : null]);
  await q(`INSERT INTO external_company_logs (id, log_id, company_id, company_name, action, description, performed_by, client_id, ip_address, user_agent, metadata, "timestamp")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())`,
    [crypto.randomUUID(), `LOG-${Date.now()}-${hex(3)}`, co.company_id, co.company_name, op === 'link' ? 'client_added' : 'client_removed',
      `${practice.name} ${op === 'link' ? 'linked' : 'unlinked'} by ${v.email}`, v.email, clientId, meta.ip, meta.ua, JSON.stringify({ source: 'new-ui', clientName: practice.name })]);
  await audit(v, op === 'link' ? 'COMPANY_CLIENT_ADDED' : 'COMPANY_CLIENT_REMOVED', `${op === 'link' ? 'Linked' : 'Unlinked'} ${practice.name} ${op === 'link' ? 'to' : 'from'} ${co.company_name}`,
    { companyId: co.company_id, targetClientId: clientId, targetClientName: practice.name }, meta);
  return { practices: next.map(c => c.clientId) };
}
