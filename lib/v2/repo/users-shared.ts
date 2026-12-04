// Shared helpers for the portal-user and company repos (internal_users, external_users, attorneys, external_companies).
// Server only. Same id formats and log rows as the portal.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { q } from '../db';
import { bad, type Viewer } from '../guard';

export type UKind = 'internal' | 'external' | 'attorney';
export type Meta = { ip: string; ua: string };

// Table and column names below are constants; they never come from input.
export const USER_TABLE: Record<UKind, string> = { internal: 'internal_users', external: 'external_users', attorney: 'attorneys' };
export const SESSION_TABLE: Record<UKind, string> = { internal: 'internal_user_sessions', external: 'external_user_sessions', attorney: 'attorney_sessions' };
export const SESSION_KEY: Record<UKind, string> = { internal: 'internal_user_id', external: 'external_user_id', attorney: 'attorney_id' };
export const BIZ_PREFIX: Record<UKind, string> = { internal: 'INT', external: 'EXT', attorney: 'ATT' };
export const BIZ_COL: Record<UKind, string> = { internal: 'internal_user_id', external: 'external_user_id', attorney: 'attorney_id' };

export function parseKind(v: unknown): UKind {
  if (v === 'internal' || v === 'external' || v === 'attorney') return v;
  throw bad('Unknown user type.');
}

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export function alnum(n: number): string {
  const bytes = crypto.randomBytes(n * 2);
  let out = '';
  for (let i = 0; out.length < n && i < bytes.length; i++) if (bytes[i] < 248) out += ALNUM[bytes[i] % 62];
  return out.length === n ? out : alnum(n);
}
export const docId = () => alnum(20);       // Firestore-style auto id
export const authUid = () => alnum(28);     // Firebase Auth-style uid
export const hex = (bytes: number) => crypto.randomBytes(bytes).toString('hex');
export const bizId = (prefix: string) => `${prefix}-${Date.now()}-${hex(4)}`;
export const logId = () => `LOG-${Date.now()}-${hex(3)}`;
export const portalId = () => `CMP-${hex(6).toUpperCase()}`;

/** 14+ characters with upper, lower, digit and symbol. Shown to the inviter once; only the bcrypt hash is stored. */
export function makeTempPassword(): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const pick = (s: string) => s[crypto.randomInt(s.length)];
  const chars = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function str(v: unknown, field: string, { max = 200, required = false } = {}): string {
  if (v === undefined || v === null) {
    if (required) throw bad(`${field} is required.`);
    return '';
  }
  if (typeof v !== 'string') throw bad(`${field} must be text.`);
  const s = v.trim();
  if (required && !s) throw bad(`${field} is required.`);
  if (s.length > max) throw bad(`${field} is too long.`);
  return s;
}
export function email(v: unknown, field = 'Email'): string {
  const e = str(v, field, { max: 254, required: true }).toLowerCase();
  if (!EMAIL_RE.test(e)) throw bad(`Enter a valid ${field.toLowerCase()}.`);
  return e;
}
export function phone(v: unknown, { required = false } = {}): string {
  const p = str(v, 'Phone', { max: 32, required });
  if (p && p.replace(/\D/g, '').length < 10) throw bad('Enter a phone number with at least 10 digits, including the country code.');
  if (p && !/^[+\d\s().-]+$/.test(p)) throw bad('The phone number has invalid characters.');
  return p;
}
export function idList(v: unknown, field: string, max = 50): string[] {
  if (!Array.isArray(v)) throw bad(`${field} must be a list.`);
  if (v.length > max) throw bad(`Too many ${field.toLowerCase()}.`);
  return Array.from(new Set(v.map(x => {
    if (typeof x !== 'string' || !x || x.length > 100) throw bad(`${field} has an invalid id.`);
    return x;
  })));
}

/** True when the email already belongs to any portal account (admins, practices, users, attorneys). */
export async function emailTaken(e: string): Promise<boolean> {
  const r = await q(`SELECT 1 FROM admins WHERE lower(email) = $1
    UNION ALL SELECT 1 FROM clients WHERE lower(email) = $1
    UNION ALL SELECT 1 FROM internal_users WHERE lower(email) = $1
    UNION ALL SELECT 1 FROM external_users WHERE lower(email) = $1
    UNION ALL SELECT 1 FROM attorneys WHERE lower(email) = $1 LIMIT 1`, [e]);
  return r.length > 0;
}

/** Ends every active session of a portal user. Returns how many were ended. */
export async function endUserSessions(kind: UKind, id: string, reason: string): Promise<number> {
  const rows = await q(`UPDATE ${SESSION_TABLE[kind]} SET is_active = false, invalidated_at = now(), invalidation_reason = $2
     WHERE ${SESSION_KEY[kind]} = $1 AND is_active RETURNING id`, [id, reason]);
  return rows.length;
}

export interface PracticeRef { clientId: string; clientName: string; assignedAt?: string }
export function practicesOf(row: Record<string, any>): string[] {
  const list = Array.isArray(row.clients) ? (row.clients as PracticeRef[]).map(c => c?.clientId).filter(Boolean) : [];
  if (row.client_id && !list.includes(row.client_id)) list.unshift(row.client_id);
  return Array.from(new Set(list));
}

/** Writes the per-entity log row the portal writes (internal_user_logs / external_user_logs / attorney_logs). */
export async function userLog(kind: UKind, row: Record<string, any>, action: string, description: string, v: Viewer, meta: Meta | undefined, metadata: Record<string, unknown> = {}) {
  const md = JSON.stringify({ ...metadata, source: 'new-ui', performedByRole: v.role });
  const base = [crypto.randomUUID(), logId(), row.id, action, description, v.email, v.id, row.user_id ?? null, row.client_id ?? null, meta?.ip ?? null, meta?.ua ?? null, md];
  if (kind === 'internal') {
    await q(`INSERT INTO internal_user_logs (id, log_id, internal_user_id, action, description, performed_by, performed_by_user_id, user_id, client_id, ip_address, user_agent, metadata, status, "timestamp")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'success',now())`, base);
  } else if (kind === 'external') {
    await q(`INSERT INTO external_user_logs (id, log_id, external_user_id, action, description, performed_by, performed_by_user_id, user_id, client_id, ip_address, user_agent, metadata, company_id, user_email, user_role, status, "timestamp")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'success',now())`, [...base, row.company_id ?? null, row.email ?? null, row.role ?? null]);
  } else {
    await q(`INSERT INTO attorney_logs (id, log_id, attorney_id, action, description, performed_by, performed_by_user_id, user_id, client_id, ip_address, user_agent, metadata, email, status, "timestamp")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'success',now())`, [...base, row.email ?? null]);
  }
}

/** external_company_logs row (company_id = business id, like the portal's create/update rows). */
export async function companyLog(co: Record<string, any>, action: string, description: string, v: Viewer, meta: Meta | undefined,
  extra: { affectedUserId?: string | null; affectedUserEmail?: string | null; usersDeleted?: number; usersRevoked?: number; clientId?: string | null } = {}, metadata: Record<string, unknown> = {}) {
  await q(`INSERT INTO external_company_logs (id, log_id, company_id, company_name, action, description, performed_by, performed_by_user_id, client_id,
             affected_user_id, affected_user_email, users_deleted, users_revoked, status, ip_address, user_agent, metadata, "timestamp")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'success',$14,$15,$16,now())`,
    [crypto.randomUUID(), logId(), co.company_id ?? co.id, co.company_name ?? null, action, description, v.email, v.id, extra.clientId ?? co.client_id ?? null,
      extra.affectedUserId ?? null, extra.affectedUserEmail ?? null, extra.usersDeleted ?? null, extra.usersRevoked ?? null, meta?.ip ?? null, meta?.ua ?? null,
      JSON.stringify({ ...metadata, companyName: co.company_name, source: 'new-ui', performedByRole: v.role })]);
}

/** company_admin_logs row, written when a company admin changes or deletes one of their users. */
export async function companyAdminLog(v: Viewer, action: string, description: string, targetUserId: string, metadata: Record<string, unknown> = {}) {
  await q(`INSERT INTO company_admin_logs (id, log_id, company_id, client_id, action, description, performed_by, target_user_id, metadata, "timestamp")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
    [crypto.randomUUID(), logId(), v.companyId, v.clientId, action, description, v.email, targetUserId, JSON.stringify({ ...metadata, source: 'new-ui' })]);
}

export const isCompanyAdmin = (v: Viewer) => v.role === 'company-admin' && v.kind === 'external' && !!v.companyId;
export const isPractice = (v: Viewer) => v.kind === 'practice' && !!v.clientId;
export const isAdmin = (v: Viewer) => v.kind === 'admin';

/** Names of practices by id. */
export async function practiceNames(): Promise<Map<string, string>> {
  const rows = await q<{ id: string; name: string }>('SELECT id, name FROM clients');
  return new Map(rows.map(r => [r.id, r.name]));
}

export const practiceRefs = (ids: string[], names: Map<string, string>, keep: PracticeRef[] = []): PracticeRef[] =>
  ids.map(id => keep.find(k => k.clientId === id) ?? { clientId: id, clientName: names.get(id) ?? id, assignedAt: new Date().toISOString() });
