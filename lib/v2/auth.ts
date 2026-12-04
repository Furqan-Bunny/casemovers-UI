// Sign-in and sessions for the new UI against the AWS database.
// Same rules as the portal: admins use scrypt, everyone else bcrypt; 24h sessions with a
// 15-minute idle timeout; failed attempts are logged and lock the email for 15 minutes after 5.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { one, q } from './db';

export type Kind = 'admin' | 'practice' | 'internal' | 'external' | 'attorney';
export type ViewerRole = 'admin' | 'medical' | 'internal' | 'provider' | 'non-provider' | 'attorney' | 'company-admin';

export interface Viewer {
  kind: Kind;
  id: string;               // row id in the user's table
  name: string;
  email: string;
  role: ViewerRole;         // which /ui-preview/<role> area they get
  clientId: string | null;  // practice (clients.id)
  companyId: string | null; // EXTCO business id
  sessionId: string;
  /** Admin "live preview" of this user: can look, cannot change anything. */
  readOnly?: boolean;
  impersonatedBy?: string | null;
}

export const COOKIE = 'cm2-session';
// Session and lockout rules come from system_settings 'admin_security_policy' (admin Settings page).
// They are read inside the same SQL statements, so applying the policy adds no round trip.
const POLICY = `(SELECT value FROM system_settings WHERE key = 'admin_security_policy')`;
const polInt = (field: string, def: number) => `coalesce((${POLICY}->>'${field}')::int, ${def})`;

const SESSION_TABLE: Record<Kind, string> = {
  admin: 'admin_sessions', practice: 'practice_sessions', internal: 'internal_user_sessions',
  external: 'external_user_sessions', attorney: 'attorney_sessions',
};
const USER_TYPE: Record<Kind, string> = { admin: 'admin', practice: 'practice', internal: 'internal_user', external: 'external_user', attorney: 'attorney' };

interface Candidate { kind: Kind; row: Record<string, any> }

async function findByEmail(email: string): Promise<Candidate | null> {
  const e = email.trim().toLowerCase();
  const tries: [Kind, string][] = [
    ['admin', 'SELECT * FROM admins WHERE lower(email) = $1 LIMIT 1'],
    ['practice', 'SELECT * FROM clients WHERE lower(email) = $1 LIMIT 1'],
    ['internal', 'SELECT * FROM internal_users WHERE lower(email) = $1 LIMIT 1'],
    ['attorney', 'SELECT * FROM attorneys WHERE lower(email) = $1 LIMIT 1'],
    ['external', 'SELECT * FROM external_users WHERE lower(email) = $1 LIMIT 1'],
  ];
  for (const [kind, sql] of tries) {
    const row = await one(sql, [e]);
    if (row) return { kind, row };
  }
  return null;
}

function passwordMatches(kind: Kind, row: Record<string, any>, password: string): boolean {
  if (kind === 'admin') {
    if (!row.password_hash) return false;
    const got = crypto.scryptSync(password, 'casemovers-admin-salt-v1', 64);
    const want = Buffer.from(String(row.password_hash), 'hex');
    return want.length === got.length && crypto.timingSafeEqual(got, want);
  }
  const hashes = [row.password_hash, row.temporary_password].filter(Boolean) as string[];
  return hashes.some(h => h.startsWith('$2') && bcrypt.compareSync(password, h));
}

function blockedReason(kind: Kind, row: Record<string, any>): string | null {
  if (row.locked_at) return 'Your account is locked. Contact your administrator.';
  if (kind === 'admin') return row.is_active === false ? 'This admin account is disabled.' : null;
  if (row.status === 'revoked' || row.status === 'inactive') return 'Your access has been turned off. Contact your administrator.';
  if (row.status === 'pending' || row.status === 'invited') return 'Finish setting up your account from the invitation email first.';
  return null;
}

/** Staff of a practice lose access while that practice is deactivated. */
async function practiceBlocked(kind: Kind, row: Record<string, any>): Promise<string | null> {
  if (kind !== 'internal' || !row.client_id) return null;
  const c = await one<{ status: string }>('SELECT status FROM clients WHERE id = $1', [row.client_id]);
  return c && c.status === 'inactive' ? 'Your practice account is deactivated. Contact your administrator.' : null;
}

function roleFor(kind: Kind, row: Record<string, any>): ViewerRole {
  if (kind === 'admin') return 'admin';
  if (kind === 'practice') return 'medical';
  if (kind === 'internal') return 'internal';
  if (kind === 'attorney') return 'attorney';
  if (row.is_company_admin || row.role === 'company_admin') return 'company-admin';
  return row.role === 'provider' ? 'provider' : 'non-provider';
}

const nameOf = (kind: Kind, row: Record<string, any>) =>
  kind === 'admin' ? row.display_name || row.email : row.name || row.practice_name || row.email;

export type LoginResult =
  | { ok: true; viewer: Viewer }
  | { ok: false; error: string; status: number; mustChange?: boolean; token?: string; name?: string };

const USER_TABLE: Record<Kind, string> = { admin: 'admins', practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' };
const isPending = (kind: Kind, row: Record<string, any>) => kind !== 'admin' && (row.status === 'pending' || row.status === 'invited');
const tempMatches = (row: Record<string, any>, password: string) =>
  typeof row.temporary_password === 'string' && row.temporary_password.startsWith('$2') && bcrypt.compareSync(password, row.temporary_password);

export async function login(email: string, password: string, meta: { ip: string; ua: string }): Promise<LoginResult> {
  const e = email.trim().toLowerCase();
  const recent = await one<{ n: number; max: number; mins: number }>(
    `SELECT count(*)::int AS n, ${polInt('lockAfterFailedAttempts', 5)} AS max, ${polInt('lockMinutes', 15)} AS mins
       FROM failed_login_logs WHERE lower(email) = $1 AND "timestamp" > now() - make_interval(mins => ${polInt('lockMinutes', 15)})`, [e]);
  if ((recent?.n ?? 0) >= (recent?.max ?? 5)) return { ok: false, status: 429, error: `Too many sign-in attempts. Please try again in ${recent?.mins ?? 15} minutes.` };

  const found = await findByEmail(e);
  const fail = async (reason: string, userType: string) => {
    await q('INSERT INTO failed_login_logs (id, email, ip_address, reason, user_type, "timestamp") VALUES ($1,$2,$3,$4,$5,now())',
      [crypto.randomUUID(), e, meta.ip, reason, userType]);
  };
  if (!found || !passwordMatches(found.kind, found.row, password)) {
    await fail(found ? 'Invalid credentials' : 'Account not found', found ? USER_TYPE[found.kind] : 'unknown');
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }
  // First sign-in of an invited account: the temporary password is accepted only to set a real one.
  if (isPending(found.kind, found.row) && tempMatches(found.row, password)) {
    const exp = found.row.token_expires_at ?? found.row.password_expires_at;
    if (exp && new Date(exp).getTime() < Date.now()) {
      await fail('Invitation expired', USER_TYPE[found.kind]);
      return { ok: false, status: 403, error: 'Your invitation has expired. Ask your administrator to resend it.' };
    }
    const token = crypto.randomBytes(32).toString('hex');
    await q(`INSERT INTO mfa_pre_auth_tokens (id, token, email, user_type, must_change_password, created_at, expires_at, used, extra)
             VALUES ($1,$1,$2,$3,true,now(),now() + interval '15 minutes',false,$4)`,
      [token, found.row.email, found.kind, JSON.stringify({ purpose: 'first_password', userId: found.row.id, source: 'new-ui' })]);
    return { ok: false, status: 409, error: 'Set a new password to finish signing in.', mustChange: true, token, name: nameOf(found.kind, found.row) };
  }
  const blocked = blockedReason(found.kind, found.row) ?? await practiceBlocked(found.kind, found.row);
  if (blocked) {
    await fail('Account not active', USER_TYPE[found.kind]);
    return { ok: false, status: 403, error: blocked };
  }

  return startSession(found.kind, found.row, meta);
}

/** Creates the session row + cookie and does the login bookkeeping. */
async function startSession(kind: Kind, row: Record<string, any>, meta: { ip: string; ua: string }): Promise<LoginResult> {
  const sessionId = crypto.randomBytes(32).toString('hex');
  const owner: Record<Kind, Record<string, unknown>> = {
    admin: { admin_email: row.email, admin_id: row.id, email: row.email, name: row.display_name, role: row.role },
    practice: { client_id: row.id, user_id: row.primary_user_id, email: row.email, practice_name: row.name },
    internal: { internal_user_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: row.role, client_id: row.client_id, client_name: row.client_name, is_medical_practice_admin: row.is_medical_practice_admin },
    external: { external_user_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: row.role, display_role: row.display_role, client_id: row.client_id, client_name: row.client_name, company_id: row.company_id, company_name: row.company_name, company_domain: row.company_domain, is_company_admin: row.is_company_admin, available_clients: row.clients ? JSON.stringify(row.clients) : null },
    attorney: { attorney_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: 'attorney', client_id: row.client_id, client_name: row.client_name, law_firm_id: row.law_firm_id, law_firm_name: row.law_firm_name, law_firm_domain: row.law_firm_domain, is_attorney: true, available_clients: row.clients ? JSON.stringify(row.clients) : null },
  };
  const cols = { id: sessionId, session_id: sessionId, is_active: true, login_method: 'credentials', mfa_verified: false, ip_address: meta.ip, user_agent: meta.ua, ...owner[kind] };
  const keys = Object.keys(cols);
  await q(
    `INSERT INTO ${SESSION_TABLE[kind]} (${keys.join(', ')}, created_at, expires_at, last_activity_at)
     VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, now(), now() + make_interval(hours => ${polInt('sessionHours', 24)}), now())`,
    keys.map(k => (cols as Record<string, unknown>)[k]));

  // Login bookkeeping + activity log, the same places the portal writes them.
  const lastCol = kind === 'admin' ? 'last_login_at' : 'last_access_at';
  await q(`UPDATE ${USER_TABLE[kind]} SET ${lastCol} = now(), login_count = coalesce(login_count, 0) + 1 WHERE id = $1`, [row.id]);
  await logLogin(kind, row, sessionId, meta, 'login');

  cookies().set({ name: COOKIE, value: `${kind}.${sessionId}`, httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' && process.env.PREVIEW_COOKIE_INSECURE !== '1', path: '/', maxAge: 24 * 3600 });

  return {
    ok: true,
    viewer: { kind, id: row.id, name: nameOf(kind, row), email: row.email, role: roleFor(kind, row), clientId: kind === 'practice' ? row.id : row.client_id ?? null, companyId: row.company_id ?? row.law_firm_id ?? null, sessionId },
  };
}

async function logLogin(kind: Kind, row: Record<string, any>, sessionId: string, meta: { ip: string; ua: string }, action: 'login' | 'logout') {
  const id = crypto.randomUUID();
  const logId = `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  if (kind === 'admin') {
    await q(`INSERT INTO admin_activity_logs (id, admin_email, action, status, ip_address, user_agent, session_id, details, "timestamp") VALUES ($1,$2,$3,'SUCCESS',$4,$5,$6,$7,now())`,
      [id, row.email, action.toUpperCase(), meta.ip, meta.ua, sessionId, JSON.stringify(action === 'login' ? { loginMethod: 'credentials', source: 'new-ui' } : { source: 'new-ui' })]);
    return;
  }
  const table = { practice: 'medical_practice_logs', internal: 'internal_user_logs', external: 'external_user_logs', attorney: 'attorney_logs' }[kind];
  const entity = { practice: 'client_id', internal: 'internal_user_id', external: 'external_user_id', attorney: 'attorney_id' }[kind];
  const cols: Record<string, unknown> = {
    id, log_id: logId, [entity]: row.id, action, description: action === 'login' ? 'Signed in (new UI)' : 'Signed out (new UI)',
    performed_by: row.email, performed_by_user_id: row.user_id ?? row.primary_user_id ?? null, user_id: row.user_id ?? row.primary_user_id ?? null,
    metadata: JSON.stringify({ sessionId: sessionId.slice(0, 8), source: 'new-ui', ipAddress: meta.ip, userAgent: meta.ua }),
  };
  if (kind !== 'practice') cols.client_id = row.client_id ?? null;
  const keys = Object.keys(cols);
  await q(`INSERT INTO ${table} (${keys.join(', ')}, "timestamp") VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, now())`, keys.map(k => cols[k]));
}

/** The signed-in viewer, or null. Enforces expiry and the idle timeout, and refreshes activity. */
const OWNER_COL: Record<Kind, string> = {
  admin: 'coalesce(admin_id, admin_email)', practice: 'client_id', internal: 'internal_user_id', external: 'external_user_id', attorney: 'attorney_id',
};

/**
 * The signed-in viewer, or null. One database round trip: the session is checked (active, not expired,
 * not idle), its activity time refreshed and the user row (plus their practice status) read together.
 * Cached per request, so the layout and the page share it.
 */
export const currentViewer = cache(async (): Promise<Viewer | null> => {
  const raw = cookies().get(COOKIE)?.value;
  if (!raw) return null;
  const [kind, sessionId] = raw.split('.') as [Kind, string];
  if (!(kind in SESSION_TABLE) || !/^[0-9a-f]{64}$/.test(sessionId || '')) return null;
  const row = await one<Record<string, any>>(
    // Read the session without locking it; refresh last_activity_at at most once a minute, so the
    // several requests one page makes (page, notifications, avatar) don't queue on the same row lock.
    `WITH s AS (
       SELECT ${OWNER_COL[kind]} AS uid, coalesce(read_only, false) AS _read_only, impersonated_by AS _impersonated_by
         FROM ${SESSION_TABLE[kind]}
        WHERE id = $1 AND is_active AND expires_at > now() AND last_activity_at > now() - make_interval(mins => ${polInt('idleMinutes', 15)})),
     touch AS (
       UPDATE ${SESSION_TABLE[kind]} SET last_activity_at = now()
        WHERE id = $1 AND last_activity_at < now() - interval '1 minute' AND EXISTS (SELECT 1 FROM s))
     SELECT u.*, s._read_only, s._impersonated_by, ${kind === 'internal' ? '(SELECT c.status FROM clients c WHERE c.id = u.client_id)' : 'NULL'} AS _practice_status
       FROM ${USER_TABLE[kind]} u JOIN s ON u.id = s.uid`, [sessionId]);
  if (!row) {
    // Session missing, ended, expired or idle: close it out (rare path, so a second query is fine).
    await q(`UPDATE ${SESSION_TABLE[kind]} SET is_active = false, invalidated_at = now(),
               invalidation_reason = CASE WHEN expires_at <= now() THEN 'expired' ELSE 'idle_timeout' END
             WHERE id = $1 AND is_active`, [sessionId]);
    return null;
  }
  if (blockedReason(kind, row)) return null;
  if (kind === 'internal' && row._practice_status === 'inactive') return null;
  return {
    kind, id: row.id, name: nameOf(kind, row), email: row.email, role: roleFor(kind, row),
    clientId: kind === 'practice' ? row.id : row.client_id ?? null, companyId: row.company_id ?? row.law_firm_id ?? null, sessionId,
    readOnly: !!row._read_only, impersonatedBy: row._impersonated_by ?? null,
  };
});

export async function logout(meta: { ip: string; ua: string }) {
  const raw = cookies().get(COOKIE)?.value;
  cookies().set({ name: COOKIE, value: '', path: '/', maxAge: 0 });
  if (!raw) return;
  const [kind, sessionId] = raw.split('.') as [Kind, string];
  if (!(kind in SESSION_TABLE) || !/^[0-9a-f]{64}$/.test(sessionId || '')) return;
  const s = await one<Record<string, any>>(`UPDATE ${SESSION_TABLE[kind]} SET is_active = false, logged_out_at = now(), invalidated_at = now(), invalidation_reason = 'logout' WHERE id = $1 AND is_active RETURNING *`, [sessionId]);
  if (!s) return;
  const table = { admin: 'admins', practice: 'clients', internal: 'internal_users', external: 'external_users', attorney: 'attorneys' }[kind];
  const id = { admin: s.admin_id ?? s.admin_email, practice: s.client_id, internal: s.internal_user_id, external: s.external_user_id, attorney: s.attorney_id }[kind];
  const row = await one<Record<string, any>>(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  if (row) await logLogin(kind, row, sessionId, meta, 'logout');
}

/** Same-origin check for state-changing requests (the cookie is SameSite=Strict as well). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try { return new URL(origin).host === host; } catch { return false; }
}

export function requestMeta(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  return { ip, ua: req.headers.get('user-agent') || 'unknown' };
}

/**
 * Finishes an invited user's first sign-in: checks the one-time token and the temporary password again,
 * stores the new password (bcrypt 12), activates the account and starts a normal session.
 */
export async function setFirstPassword(token: string, current: string, password: string, meta: { ip: string; ua: string }): Promise<LoginResult> {
  if (!/^[0-9a-f]{64}$/.test(token)) return { ok: false, status: 400, error: 'This link is not valid. Sign in again.' };
  const t = await one<Record<string, any>>(`SELECT * FROM mfa_pre_auth_tokens WHERE id = $1`, [token]);
  if (!t || t.used || new Date(t.expires_at).getTime() < Date.now() || t.extra?.purpose !== 'first_password') {
    return { ok: false, status: 401, error: 'This step expired. Sign in again with your temporary password.' };
  }
  const kind = t.user_type as Kind;
  if (!(kind in USER_TABLE) || kind === 'admin') return { ok: false, status: 400, error: 'This link is not valid. Sign in again.' };
  const row = await one<Record<string, any>>(`SELECT * FROM ${USER_TABLE[kind]} WHERE id = $1 AND lower(email) = lower($2)`, [t.extra.userId, t.email]);
  if (!row || !isPending(kind, row)) return { ok: false, status: 401, error: 'This step expired. Sign in again.' };
  if (!tempMatches(row, current)) return { ok: false, status: 401, error: 'The temporary password is not right.' };
  const okPw = password.length >= 8 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password) && /[^A-Za-z0-9]/.test(password);
  if (!okPw) return { ok: false, status: 400, error: 'Please meet all password requirements.' };
  if (password === current) return { ok: false, status: 400, error: 'Choose a password different from the temporary one.' };

  const hash = bcrypt.hashSync(password, 12);
  const activeStatus = kind === 'practice' ? 'active' : 'active';
  await q(`UPDATE mfa_pre_auth_tokens SET used = true WHERE id = $1`, [token]);
  if (kind === 'practice') {
    await q(`UPDATE clients SET password_hash = $2, temporary_password = NULL, invitation_token = NULL, token_expires_at = NULL, must_change_password = false,
               status = $3, password_changed_at = now(), last_password_change = now(), first_login_at = coalesce(first_login_at, now()),
               password_history = array_append(coalesce(password_history, '{}'), $2), updated_at = now() WHERE id = $1`, [row.id, hash, activeStatus]);
  } else {
    await q(`UPDATE ${USER_TABLE[kind]} SET password_hash = $2, temporary_password = NULL, invitation_token = NULL, token_expires_at = NULL, must_change_password = false,
               status = $3, password_changed_at = now(), first_login_at = coalesce(first_login_at, now()),
               password_history = array_append(coalesce(password_history, '{}'), $2), updated_at = now() WHERE id = $1`, [row.id, hash, activeStatus]);
  }
  const fresh = await one<Record<string, any>>(`SELECT * FROM ${USER_TABLE[kind]} WHERE id = $1`, [row.id]);
  const blocked = blockedReason(kind, fresh!) ?? await practiceBlocked(kind, fresh!);
  if (blocked) return { ok: false, status: 403, error: blocked };
  return startSession(kind, fresh!, meta);
}
