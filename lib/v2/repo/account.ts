// The signed-in person's own account: profile fields, password, sessions, trusted devices, MFA, notification prefs.
// Every function works on the viewer's own row only (table chosen by viewer.kind, id from the session).
// MFA: this stores mfa_enabled / mfa_phone only. No SMS is sent from the new UI (no Twilio in this preview).
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';
import type { Kind } from '../auth';

type Meta = { ip: string; ua: string };

const USER_TABLE: Record<Kind, string> = { admin: 'admins', practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' };
const SESSION_TABLE: Record<Kind, string> = {
  admin: 'admin_sessions', practice: 'practice_sessions', internal: 'internal_user_sessions', external: 'external_user_sessions', attorney: 'attorney_sessions',
};
/** Session owner condition for the viewer: column = $1. */
const SESSION_OWNER: Record<Kind, string> = {
  admin: '(admin_id = $1 OR lower(admin_email) = lower($2))', practice: 'client_id = $1', internal: 'internal_user_id = $1',
  external: 'external_user_id = $1', attorney: 'attorney_id = $1',
};
const USER_TYPES: Record<Kind, string[]> = {
  admin: ['admin'], practice: ['medical_practice', 'practice'], internal: ['internal', 'internal_user'], external: ['external', 'external_user'], attorney: ['attorney'],
};

const ADMIN_SALT = 'casemovers-admin-salt-v1';
const scrypt = (pw: string) => crypto.scryptSync(pw, ADMIN_SALT, 64).toString('hex');
const strong = (pw: string) => pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);
const tail = (s: string | null | undefined) => (s ? String(s).slice(-6) : '');

async function me(v: Viewer): Promise<Record<string, any>> {
  const row = await one<Record<string, any>>(`SELECT * FROM ${USER_TABLE[v.kind]} WHERE id = $1`, [v.id]);
  if (!row) throw missing('Account');
  return row;
}

export function maskPhone(p: string | null | undefined) {
  if (!p) return '';
  const d = String(p).replace(/\D/g, '');
  return d.length >= 4 ? `•••• ${d.slice(-4)}` : '••••';
}

function device(ua: string | null | undefined, method?: string | null): string {
  if (method === 'extension-sso' || /extension/i.test(ua || '')) return 'CaseMovers extension';
  const u = ua || '';
  const browser = /Edg\//.test(u) ? 'Edge' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : /curl/i.test(u) ? 'curl' : 'Browser';
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X|Macintosh/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

const ago = (d: Date | string | null) => {
  if (!d) return '—';
  const ms = Date.now() - new Date(d).getTime();
  if (ms < 2 * 60_000) return 'Active now';
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min ago`;
  if (ms < 86_400_000) return `${Math.round(ms / 3_600_000)} h ago`;
  return new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

/* ---------------- read ---------------- */

export interface AccountProfile {
  kind: Kind; name: string; email: string; phone: string; location: string; department: string; since: string | null;
  org: string; roleLabel: string; account: string; area: string; bar: string;
  mfaEnabled: boolean; mfaPhone: string; passwordChangedAt: string | null; readOnly: boolean;
  notificationPrefs: Record<string, { email: boolean; app: boolean }> | null;
}
export interface AccountSession { id: string; device: string; location: string; ip: string; lastActive: string; current: boolean; kind: 'Portal' | 'Extension'; started: string | null }
export interface AccountDevice { id: string; device: string; added: string; expires: string; current: boolean; expired: boolean }
export interface PracticeSettings { name: string; phone: string; address: string; tz: string; intakeSms: boolean }
export interface CompanyInfo { name: string; domain: string; type: string; practices: string[] }
export interface AccountData {
  profile: AccountProfile; sessions: AccountSession[]; devices: AccountDevice[];
  practice?: PracticeSettings; company?: CompanyInfo;
}

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrator', medical: 'Practice admin', internal: 'Practice staff', provider: 'Provider', 'non-provider': 'Staff member', attorney: 'Attorney', 'company-admin': 'Company admin',
};

/** Provider / non-provider staff of an external company see their profile read-only (managed by their admin). */
const profileReadOnly = (v: Viewer) => v.role === 'provider' || v.role === 'non-provider';

export async function loadAccount(v: Viewer): Promise<AccountData> {
  const row = await me(v);
  const extra = (row.extra ?? {}) as Record<string, any>;
  const org = v.kind === 'practice' ? row.name || row.practice_name || '' : v.kind === 'attorney' ? row.law_firm_name || row.client_name || '' : v.kind === 'external' ? row.company_name || row.client_name || '' : v.kind === 'internal' ? row.client_name || '' : 'CaseMovers';
  const profile: AccountProfile = {
    kind: v.kind,
    name: v.kind === 'admin' ? row.display_name || row.email : row.name || row.practice_name || row.email,
    email: row.email, phone: row.phone || '',
    location: (v.kind === 'admin' ? row.location : null) || extra.location || (v.kind === 'practice' ? row.address || '' : ''),
    department: (v.kind === 'admin' ? row.department : null) || extra.department || '',
    since: iso(row.created_at), org,
    roleLabel: v.kind === 'admin' ? (row.role === 'super_admin' ? 'Super admin' : row.role === 'auditor' ? 'Auditor' : 'Admin') : row.display_role || ROLE_LABEL[v.role] || v.role,
    account: v.kind === 'practice' ? 'Medical portal' : v.kind === 'attorney' ? 'Attorney portal' : v.kind === 'admin' ? 'Admin portal' : 'Stakeholder portal',
    area: extra.practiceArea || '', bar: extra.barNumber || '',
    mfaEnabled: !!row.mfa_enabled, mfaPhone: maskPhone(row.mfa_phone),
    passwordChangedAt: iso(row.password_changed_at ?? row.last_password_change ?? extra.passwordChangedAt ?? null),
    readOnly: profileReadOnly(v),
    notificationPrefs: extra.notificationPrefs ?? null,
  };
  const [sessions, devices] = await Promise.all([listSessions(v), listDevices(v)]);
  const out: AccountData = { profile, sessions, devices };
  if (v.kind === 'practice') {
    out.practice = { name: row.name || '', phone: row.phone || '', address: row.address || '', tz: extra.timezone || 'America/New_York', intakeSms: row.intake_sms_enabled !== false };
  }
  if (v.role === 'company-admin' && v.companyId) {
    const co = await one<Record<string, any>>(`SELECT company_name, company_domain, company_type, clients FROM external_companies WHERE company_id = $1`, [v.companyId]);
    if (co) out.company = {
      name: co.company_name || '', domain: co.company_domain || '', type: co.company_type === 'law_firm' ? 'Law firm' : co.company_type === 'insurance' ? 'Insurance' : 'Other',
      practices: ((co.clients as any[]) ?? []).map(c => c.clientName).filter(Boolean),
    };
  }
  return out;
}

export async function listSessions(v: Viewer): Promise<AccountSession[]> {
  const rows = await q(
    `SELECT id, created_at, last_activity_at, ip_address, user_agent, login_method FROM ${SESSION_TABLE[v.kind]}
     WHERE ${SESSION_OWNER[v.kind]} AND is_active AND expires_at > now() AND last_activity_at > now() - interval '15 minutes' ORDER BY (id = $${v.kind === 'admin' ? 3 : 2}) DESC, last_activity_at DESC NULLS LAST LIMIT 20`,
    v.kind === 'admin' ? [v.id, v.email, v.sessionId] : [v.id, v.sessionId]);
  return rows.map(r => ({
    id: tail(r.id), device: device(r.user_agent, r.login_method), location: r.login_method === 'extension-sso' ? 'Chrome extension' : 'Portal',
    ip: r.ip_address ? String(r.ip_address).split(',')[0].trim() : '—', lastActive: r.id === v.sessionId ? 'Active now' : ago(r.last_activity_at),
    current: r.id === v.sessionId, kind: r.login_method === 'extension-sso' ? 'Extension' : 'Portal', started: iso(r.created_at),
  }));
}

export async function listDevices(v: Viewer): Promise<AccountDevice[]> {
  const rows = await q(
    `SELECT id, user_agent, created_at, expires_at FROM trusted_devices WHERE lower(email) = lower($1) AND (user_type IS NULL OR user_type = ANY($2::text[]))
     ORDER BY created_at DESC LIMIT 20`, [v.email, USER_TYPES[v.kind]]);
  return rows.map(r => ({
    id: r.id, device: device(r.user_agent), added: iso(r.created_at)?.slice(0, 10) ?? '—', expires: iso(r.expires_at)?.slice(0, 10) ?? '—',
    current: false, expired: !!r.expires_at && new Date(r.expires_at).getTime() < Date.now(),
  }));
}

/* ---------------- profile ---------------- */

const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : undefined);

export async function updateProfile(v: Viewer, b: any, meta: Meta) {
  if (profileReadOnly(v)) throw forbidden('Your profile is managed by your company administrator.');
  const name = str(b?.name, 120);
  const phone = str(b?.phone, 40);
  if (name !== undefined && !name) throw bad('Name is required.');
  if (phone && phone.replace(/\D/g, '').length < 10) throw bad('Enter a full phone number with area code.');
  const extra: Record<string, unknown> = {};
  for (const [k, col] of [['location', 'location'], ['department', 'department'], ['area', 'practiceArea'], ['bar', 'barNumber']] as const) {
    const val = str(b?.[k], 200);
    if (val !== undefined) extra[col] = val;
  }
  const sets: string[] = [];
  const params: unknown[] = [v.id];
  const set = (col: string, val: unknown) => { params.push(val); sets.push(`${col} = $${params.length}`); };
  if (name !== undefined) {
    if (v.kind === 'admin') set('display_name', name);
    else set('name', name);
    if (v.kind === 'practice') set('practice_name', name);
  }
  if (phone !== undefined) set('phone', phone || null);
  if (v.kind === 'admin') {
    if (extra.location !== undefined) { set('location', extra.location || null); delete extra.location; }
    if (extra.department !== undefined) { set('department', extra.department || null); delete extra.department; }
  }
  if (Object.keys(extra).length) { params.push(JSON.stringify(extra)); sets.push(`extra = coalesce(extra, '{}'::jsonb) || $${params.length}::jsonb`); }
  if (!sets.length) throw bad('Nothing to update.');
  sets.push('updated_at = now()');
  await q(`UPDATE ${USER_TABLE[v.kind]} SET ${sets.join(', ')} WHERE id = $1`, params);
  await audit(v, v.kind === 'admin' ? 'PROFILE_UPDATED' : 'profile_updated', 'Updated own profile', { fields: [...(name !== undefined ? ['name'] : []), ...(phone !== undefined ? ['phone'] : []), ...Object.keys(extra)] }, meta);
  return { ok: true };
}

export async function updatePractice(v: Viewer, b: any, meta: Meta) {
  if (v.kind !== 'practice') throw forbidden();
  const name = str(b?.name, 120);
  if (name !== undefined && !name) throw bad('Practice name is required.');
  const phone = str(b?.phone, 40);
  const address = str(b?.address, 500);
  const tz = str(b?.tz, 60);
  if (tz && !['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'Pacific/Honolulu', 'America/Anchorage'].includes(tz)) throw bad('Choose a time zone from the list.');
  const params: unknown[] = [v.id];
  const sets: string[] = [];
  const set = (col: string, val: unknown) => { params.push(val); sets.push(`${col} = $${params.length}`); };
  if (name !== undefined) { set('name', name); set('practice_name', name); }
  if (phone !== undefined) set('phone', phone || null);
  if (address !== undefined) set('address', address || null);
  if (typeof b?.intakeSms === 'boolean') set('intake_sms_enabled', b.intakeSms);
  if (tz) { params.push(JSON.stringify({ timezone: tz })); sets.push(`extra = coalesce(extra, '{}'::jsonb) || $${params.length}::jsonb`); }
  if (!sets.length) throw bad('Nothing to update.');
  sets.push('updated_at = now()');
  await q(`UPDATE clients SET ${sets.join(', ')} WHERE id = $1`, params);
  await audit(v, 'practice_settings_updated', 'Updated practice settings', { name, phone: phone !== undefined, address: address !== undefined, tz, intakeSms: b?.intakeSms }, meta);
  return { ok: true };
}

const NOTIF_KEYS = ['weekly', 'newCase', 'intake', 'records', 'security'];
export async function updateNotificationPrefs(v: Viewer, b: any, meta: Meta) {
  const prefs: Record<string, { email: boolean; app: boolean }> = {};
  for (const k of NOTIF_KEYS) {
    const p = b?.prefs?.[k];
    if (!p) continue;
    prefs[k] = k === 'security' ? { email: true, app: true } : { email: !!p.email, app: !!p.app };
  }
  if (!Object.keys(prefs).length) throw bad('Nothing to update.');
  await q(`UPDATE ${USER_TABLE[v.kind]} SET extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('notificationPrefs', $2::jsonb), updated_at = now() WHERE id = $1`, [v.id, JSON.stringify(prefs)]);
  await audit(v, v.kind === 'admin' ? 'NOTIFICATION_PREFS_UPDATED' : 'notification_prefs_updated', 'Updated notification preferences', { prefs }, meta);
  return { ok: true };
}

/* ---------------- password ---------------- */

function verify(v: Viewer, row: Record<string, any>, pw: string): boolean {
  if (v.kind === 'admin') {
    if (!row.password_hash) return false;
    const got = crypto.scryptSync(pw, ADMIN_SALT, 64);
    const want = Buffer.from(String(row.password_hash), 'hex');
    return want.length === got.length && crypto.timingSafeEqual(got, want);
  }
  const h = row.password_hash as string | null;
  return !!h && h.startsWith('$2') && bcrypt.compareSync(pw, h);
}

const endOthers = (v: Viewer, reason: string) =>
  q(`UPDATE ${SESSION_TABLE[v.kind]} SET is_active = false, invalidated_at = now(), invalidation_reason = $${v.kind === 'admin' ? 4 : 3}
     WHERE ${SESSION_OWNER[v.kind]} AND is_active AND id <> $${v.kind === 'admin' ? 3 : 2} RETURNING id`,
    v.kind === 'admin' ? [v.id, v.email, v.sessionId, reason] : [v.id, v.sessionId, reason]);

export async function changePassword(v: Viewer, b: any, meta: Meta) {
  const current = typeof b?.current === 'string' ? b.current.slice(0, 200) : '';
  const next = typeof b?.next === 'string' ? b.next.slice(0, 200) : '';
  if (!current) throw bad('Enter your current password.');
  if (!strong(next)) throw bad('The new password does not meet every rule.');
  if (next === current) throw bad('The new password must be different from the current one.');
  const row = await me(v);
  if (!verify(v, row, current)) {
    await audit(v, v.kind === 'admin' ? 'PASSWORD_CHANGE_FAILED' : 'password_change_failed', 'Password change failed: wrong current password', {}, meta);
    throw bad('The current password is not correct.');
  }
  const extra = (row.extra ?? {}) as Record<string, any>;
  const history: string[] = (v.kind === 'admin' ? extra.passwordHistory : row.password_history) ?? [];
  const reused = v.kind === 'admin'
    ? history.includes(scrypt(next))
    : history.some(h => typeof h === 'string' && h.startsWith('$2') && bcrypt.compareSync(next, h));
  if (reused) throw bad('You used this password recently. Choose one you have not used in your last 5 passwords.');
  const newHash = v.kind === 'admin' ? scrypt(next) : bcrypt.hashSync(next, 12);
  // Keep the last 5 hashes, newest first, including the one being replaced.
  const newHistory = [row.password_hash, ...history.filter(h => h !== row.password_hash)].filter(Boolean).slice(0, 5);
  const ended = await tx(async c => {
    if (v.kind === 'admin') {
      await c.query(`UPDATE admins SET password_hash = $2, updated_at = now(), extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('passwordHistory', $3::jsonb, 'passwordChangedAt', now()) WHERE id = $1`,
        [v.id, newHash, JSON.stringify(newHistory)]);
    } else {
      await c.query(
        `UPDATE ${USER_TABLE[v.kind]} SET password_hash = $2, password_history = $3::text[], password_changed_at = now(), must_change_password = false,
           temporary_password = NULL, password_expires_at = NULL${v.kind === 'practice' ? ', last_password_change = now()' : ''}, updated_at = now() WHERE id = $1`,
        [v.id, newHash, newHistory]);
    }
    const r = await c.query(
      `UPDATE ${SESSION_TABLE[v.kind]} SET is_active = false, invalidated_at = now(), invalidation_reason = 'password_change'
       WHERE ${SESSION_OWNER[v.kind]} AND is_active AND id <> $${v.kind === 'admin' ? 3 : 2}`,
      v.kind === 'admin' ? [v.id, v.email, v.sessionId] : [v.id, v.sessionId]);
    return r.rowCount ?? 0;
  });
  await audit(v, v.kind === 'admin' ? 'PASSWORD_CHANGED' : 'password_changed', 'Changed own password', { sessionsInvalidated: ended }, meta);
  return { sessionsEnded: ended };
}

/* ---------------- sessions ---------------- */

export async function revokeSession(v: Viewer, handle: string, meta: Meta) {
  if (!/^[0-9a-f]{6}$/.test(handle)) throw bad('Invalid session.');
  if (v.sessionId.endsWith(handle)) throw bad('Use Sign out to end this session.');
  const params = v.kind === 'admin' ? [v.id, v.email, v.sessionId, handle] : [v.id, v.sessionId, handle];
  const n = v.kind === 'admin' ? 4 : 3;
  const match = await q(`SELECT id FROM ${SESSION_TABLE[v.kind]} WHERE ${SESSION_OWNER[v.kind]} AND is_active AND id <> $${n - 1} AND right(id, 6) = $${n}`, params);
  if (!match.length) throw missing('Session');
  if (match.length > 1) throw bad('More than one session matches. Use "Sign out all others".');
  await q(`UPDATE ${SESSION_TABLE[v.kind]} SET is_active = false, invalidated_at = now(), invalidation_reason = 'revoked_by_user' WHERE id = $1`, [match[0].id]);
  await audit(v, v.kind === 'admin' ? 'SESSION_REVOKED' : 'session_revoked', 'Signed out one of own sessions', { session: `…${handle}` }, meta);
  return { ok: true };
}

export async function revokeOtherSessions(v: Viewer, meta: Meta) {
  const ended = (await endOthers(v, 'revoked_by_user')).length;
  await audit(v, v.kind === 'admin' ? 'SESSIONS_REVOKED' : 'sessions_revoked', 'Signed out all other sessions', { sessionsInvalidated: ended }, meta);
  return { sessionsEnded: ended };
}

/* ---------------- trusted devices ---------------- */

export async function removeDevice(v: Viewer, id: string | null, meta: Meta) {
  const rows = id
    ? await q(`DELETE FROM trusted_devices WHERE id = $1 AND lower(email) = lower($2) AND (user_type IS NULL OR user_type = ANY($3::text[])) RETURNING id`, [id, v.email, USER_TYPES[v.kind]])
    : await q(`DELETE FROM trusted_devices WHERE lower(email) = lower($1) AND (user_type IS NULL OR user_type = ANY($2::text[])) RETURNING id`, [v.email, USER_TYPES[v.kind]]);
  if (id && !rows.length) throw missing('Device');
  await audit(v, v.kind === 'admin' ? 'TRUSTED_DEVICE_REMOVED' : 'trusted_device_removed', id ? 'Removed a trusted device' : 'Removed all trusted devices', { count: rows.length }, meta);
  return { removed: rows.length };
}

/* ---------------- MFA ---------------- */

export async function setMfa(v: Viewer, b: any, meta: Meta) {
  if (typeof b?.enabled !== 'boolean') throw bad('Invalid request.');
  let phone: string | null = null;
  if (b.enabled) {
    phone = '+' + String(b.phone ?? '').replace(/\D/g, '');
    if (!/^\+[1-9]\d{10,14}$/.test(phone)) throw bad('Enter a valid mobile number with country code, for example +1 404 555 0134.');
  }
  const cols = v.kind === 'admin' ? 'mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now()' : 'mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4';
  await q(`UPDATE ${USER_TABLE[v.kind]} SET ${cols}, updated_at = now() WHERE id = $1`, v.kind === 'admin' ? [v.id, b.enabled, phone] : [v.id, b.enabled, phone, v.email]);
  await audit(v, v.kind === 'admin' ? (b.enabled ? 'MFA_ENABLED' : 'MFA_DISABLED') : b.enabled ? 'mfa_enabled' : 'mfa_disabled',
    b.enabled ? 'Turned on two-step verification' : 'Turned off two-step verification', { phone: phone ? maskPhone(phone) : null, smsSent: false }, meta);
  return { enabled: b.enabled, phone: maskPhone(phone) };
}
