// Admin "live preview": a read-only session as another portal user.
//
// 1. startPreview (admin, POST /api/preview-data/preview): creates a session row in the TARGET user's *_sessions
//    table (is_impersonation, read_only, impersonated_by = admin email, 30 minutes) and a one-time token
//    (mfa_pre_auth_tokens, extra.purpose = 'impersonate', 2 minutes, single use; only its SHA-256 is stored).
//    The admin's own cookie is not touched here.
// 2. enterPreview (GET /api/preview-data/preview/enter?t=…, opened in a new tab): uses the token once, checks it
//    is the same admin browser session that asked for it, keeps the admin cookie in an httpOnly side cookie
//    (cm2-admin-return) and sets cm2-session to the preview session.
// 3. exitPreview (POST /api/preview-data/preview/exit): ends the preview session ('impersonation_end') and puts
//    the admin cookie back when that admin session is still valid.
// lib/v2/guard route() rejects every non-GET request from a read-only session, so the preview cannot change data.
import crypto from 'node:crypto';
import { one, q } from '../db';
import { audit, bad, forbidden, missing, type Viewer } from '../guard';
import { COOKIE, type Kind } from '../auth';

type Row = Record<string, any>;
type Meta = { ip: string; ua: string };
export type PreviewKind = Exclude<Kind, 'admin'>;

export const RETURN_COOKIE = 'cm2-admin-return';
export const PREVIEW_MINUTES = 30;

// Table and column names are constants; they never come from input.
const T: Record<PreviewKind, { table: string; sessions: string; owner: string; label: string }> = {
  practice: { table: 'clients', sessions: 'practice_sessions', owner: 'client_id', label: 'practice' },
  internal: { table: 'internal_users', sessions: 'internal_user_sessions', owner: 'internal_user_id', label: 'internal user' },
  external: { table: 'external_users', sessions: 'external_user_sessions', owner: 'external_user_id', label: 'external user' },
  attorney: { table: 'attorneys', sessions: 'attorney_sessions', owner: 'attorney_id', label: 'attorney' },
};
const SESSION_TABLE: Record<Kind, string> = {
  admin: 'admin_sessions', practice: 'practice_sessions', internal: 'internal_user_sessions', external: 'external_user_sessions', attorney: 'attorney_sessions',
};

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const HEX64 = /^[0-9a-f]{64}$/;

export function parsePreviewKind(v: unknown): PreviewKind {
  if (typeof v === 'string' && v in T) return v as PreviewKind;
  throw bad('Unknown account type.');
}

/** The /ui-preview/<role> area the user gets (same rules as lib/v2/auth.ts). */
function roleSegment(kind: PreviewKind, row: Row): string {
  if (kind === 'practice') return 'medical';
  if (kind === 'internal') return 'internal';
  if (kind === 'attorney') return 'attorney';
  if (row.is_company_admin || row.role === 'company_admin') return 'company-admin';
  return row.role === 'provider' ? 'provider' : 'non-provider';
}

/** Session owner columns, the same ones a normal sign-in writes. */
function ownerColumns(kind: PreviewKind, row: Row): Record<string, unknown> {
  switch (kind) {
    case 'practice': return { client_id: row.id, user_id: row.primary_user_id, email: row.email, practice_name: row.name };
    case 'internal': return { internal_user_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: row.role, client_id: row.client_id, client_name: row.client_name, is_medical_practice_admin: row.is_medical_practice_admin };
    case 'external': return { external_user_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: row.role, display_role: row.display_role, client_id: row.client_id, client_name: row.client_name, company_id: row.company_id, company_name: row.company_name, company_domain: row.company_domain, is_company_admin: row.is_company_admin, available_clients: row.clients ? JSON.stringify(row.clients) : null };
    case 'attorney': return { attorney_id: row.id, user_id: row.user_id, email: row.email, name: row.name, role: 'attorney', client_id: row.client_id, client_name: row.client_name, law_firm_id: row.law_firm_id, law_firm_name: row.law_firm_name, law_firm_domain: row.law_firm_domain, is_attorney: true, available_clients: row.clients ? JSON.stringify(row.clients) : null };
  }
}

const nameOf = (row: Row) => row.name || row.practice_name || row.email;

/* ---------------- 1. start (admin) ---------------- */

export async function startPreview(v: Viewer, b: any, meta: Meta) {
  if (v.kind !== 'admin' || v.readOnly) throw forbidden();
  const kind = parsePreviewKind(b?.type);
  const id = typeof b?.id === 'string' ? b.id : '';
  if (!id || id.length > 128) throw missing('User');
  const t = T[kind];
  const row = await one<Row>(
    `SELECT u.*, ${kind === 'internal' ? '(SELECT c.status FROM clients c WHERE c.id = u.client_id)' : 'NULL'} AS _practice_status FROM ${t.table} u WHERE u.id = $1`, [id]);
  if (!row) throw missing('User');
  // Same blocks as sign-in: a preview of an account that cannot sign in would show nothing.
  if (row.locked_at) throw bad('This account is locked. Unlock it to preview it.');
  if (row.status !== 'active') throw bad('Only active accounts can be previewed.');
  if (row._practice_status === 'inactive') throw bad('This user’s practice is deactivated.');

  const sessionId = crypto.randomBytes(32).toString('hex');
  const token = crypto.randomBytes(32).toString('hex');
  const cols: Record<string, unknown> = {
    id: sessionId, session_id: sessionId, is_active: true, login_method: 'impersonation', mfa_verified: false,
    is_impersonation: true, read_only: true, impersonated_by: v.email,
    ip_address: meta.ip, user_agent: meta.ua, extra: JSON.stringify({ source: 'new-ui', adminId: v.id }),
    ...ownerColumns(kind, row),
  };
  const keys = Object.keys(cols);
  const role = roleSegment(kind, row);
  await Promise.all([
    q(`INSERT INTO ${t.sessions} (${keys.join(', ')}, impersonated_at, created_at, expires_at, last_activity_at)
       VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, now(), now(), now() + interval '${PREVIEW_MINUTES} minutes', now())`, keys.map(k => cols[k])),
    q(`INSERT INTO mfa_pre_auth_tokens (id, token, email, user_type, must_change_password, created_at, expires_at, used, extra)
       VALUES ($1, $1, $2, $3, false, now(), now() + interval '2 minutes', false, $4)`,
      [sha(token), row.email, kind, JSON.stringify({ purpose: 'impersonate', sessionId, kind, role, targetId: row.id, adminEmail: v.email, adminSession: sha(v.sessionId), source: 'new-ui' })]),
    audit(v, 'IMPERSONATE_START', `Started a read-only preview as ${t.label} ${nameOf(row)} (${row.email})`,
      { targetUserId: row.id, targetUserType: kind, targetEmail: row.email, previewSession: sessionId.slice(0, 8), expiresInMinutes: PREVIEW_MINUTES }, meta),
  ]);
  return { url: `/api/preview-data/preview/enter?t=${token}`, expiresInMinutes: PREVIEW_MINUTES };
}

/* ---------------- 2. enter (new tab) ---------------- */

export interface EnterResult { ok: boolean; reason?: string; cookie?: string; returnCookie?: string; home?: string }

/** Uses the one-time token. `currentCookie` is this browser's cm2-session value (must be the admin who asked). */
export async function enterPreview(token: string | null, currentCookie: string | undefined): Promise<EnterResult> {
  if (!token || !HEX64.test(token)) return { ok: false, reason: 'invalid' };
  const used = await one<Row>(
    `UPDATE mfa_pre_auth_tokens SET used = true
      WHERE id = $1 AND NOT used AND expires_at > now() AND extra->>'purpose' = 'impersonate' RETURNING extra`, [sha(token)]);
  if (!used) return { ok: false, reason: 'expired' };
  const x = used.extra as Row;
  const kind = x.kind as PreviewKind;
  if (!(kind in T) || !HEX64.test(String(x.sessionId))) return { ok: false, reason: 'invalid' };
  // Only the admin browser session that created the link can use it.
  const [ck, csid] = String(currentCookie || '').split('.');
  if (ck !== 'admin' || !HEX64.test(csid || '') || sha(csid) !== x.adminSession) {
    await q(`UPDATE ${T[kind].sessions} SET is_active = false, invalidated_at = now(), invalidation_reason = 'impersonation_link_misused' WHERE id = $1`, [x.sessionId]);
    return { ok: false, reason: 'wrong-browser' };
  }
  const s = await one(`SELECT 1 FROM ${T[kind].sessions} WHERE id = $1 AND is_active AND is_impersonation AND expires_at > now()`, [x.sessionId]);
  if (!s) return { ok: false, reason: 'expired' };
  return { ok: true, cookie: `${kind}.${x.sessionId}`, returnCookie: String(currentCookie), home: `/ui-preview/${x.role}` };
}

/* ---------------- 3. exit ---------------- */

/** Ends the preview session in `cookie` and returns the admin cookie to restore (or null when it is no longer valid). */
export async function exitPreview(cookie: string | undefined, returnCookie: string | undefined, meta: Meta): Promise<{ ended: boolean; restore: string | null }> {
  const [kind, sid] = String(cookie || '').split('.') as [Kind, string];
  let ended = false;
  let adminEmail: string | null = null;
  if (kind in SESSION_TABLE && kind !== 'admin' && HEX64.test(sid || '')) {
    const s = await one<Row>(
      `UPDATE ${SESSION_TABLE[kind]} SET is_active = false, logged_out_at = coalesce(logged_out_at, now()), invalidated_at = coalesce(invalidated_at, now()),
              invalidation_reason = CASE WHEN is_active THEN 'impersonation_end' ELSE invalidation_reason END
        WHERE id = $1 AND is_impersonation RETURNING impersonated_by, email, ${T[kind as PreviewKind].owner} AS target_id, created_at`, [sid]);
    if (s) {
      ended = true;
      adminEmail = s.impersonated_by;
      const minutes = Math.max(0, Math.round((Date.now() - new Date(s.created_at).getTime()) / 60_000));
      await q(`INSERT INTO admin_activity_logs (id, admin_email, action, status, ip_address, user_agent, details, "timestamp") VALUES ($1,$2,'IMPERSONATE_END','SUCCESS',$3,$4,$5,now())`,
        [crypto.randomUUID(), s.impersonated_by, meta.ip, meta.ua, JSON.stringify({ description: `Ended the read-only preview as ${s.email}`, targetUserId: s.target_id, targetUserType: kind, targetEmail: s.email, minutes, source: 'new-ui' })]);
    }
  }
  if (!ended) return { ended: false, restore: null };
  // Restore the admin cookie only for a live session of the admin who started this preview.
  const [rk, rsid] = String(returnCookie || '').split('.');
  if (rk !== 'admin' || !HEX64.test(rsid || '') || !adminEmail) return { ended, restore: null };
  const ok = await one(`UPDATE admin_sessions SET last_activity_at = now()
      WHERE id = $1 AND is_active AND expires_at > now() AND last_activity_at > now() - interval '15 minutes' AND lower(admin_email) = lower($2) RETURNING id`, [rsid, adminEmail]);
  return { ended, restore: ok ? `admin.${rsid}` : null };
}

/* ---------------- status (banner) ---------------- */

export interface PreviewStatus { preview: boolean; name?: string; email?: string; role?: string; by?: string | null; expiresAt?: string | null; adminSession?: boolean }

/**
 * For the banner: is this a read-only preview, of whom, until when. While previewing, it also keeps the admin's
 * own session from going idle (the admin is active, just in the other identity).
 */
export async function previewStatus(v: Viewer, returnCookie: string | undefined): Promise<PreviewStatus> {
  if (!v.readOnly) return { preview: false };
  const [rk, rsid] = String(returnCookie || '').split('.');
  const [s, admin] = await Promise.all([
    one<{ expires_at: string }>(`SELECT expires_at FROM ${SESSION_TABLE[v.kind]} WHERE id = $1`, [v.sessionId]),
    rk === 'admin' && HEX64.test(rsid || '') && v.impersonatedBy
      ? one(`UPDATE admin_sessions SET last_activity_at = now()
              WHERE id = $1 AND is_active AND expires_at > now() AND last_activity_at > now() - interval '15 minutes' AND lower(admin_email) = lower($2) RETURNING id`, [rsid, v.impersonatedBy])
      : Promise.resolve(null),
  ]);
  return {
    preview: true, name: v.name, email: v.email, role: v.role, by: v.impersonatedBy ?? null,
    expiresAt: s?.expires_at ? new Date(s.expires_at).toISOString() : null, adminSession: !!admin,
  };
}

export { COOKIE };
