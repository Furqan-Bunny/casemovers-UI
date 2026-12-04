// Admin accounts (table admins). Shapes match PreviewAdmin in app/ui-preview/_mock/admin.ts.
import crypto from 'node:crypto';
import { one, q, tx } from '../db';
import { audit, bad, forbidden, iso, missing, type Viewer } from '../guard';

export interface AdminRow {
  id: string; name: string; email: string; role: 'Admin' | 'Auditor'; primary: boolean; active: boolean; mfa: boolean;
  fullAccess: boolean; permissions: string[]; lastLogin: string | null; logins: number; createdBy: string; created: string;
}

const hash = (pw: string) => crypto.scryptSync(pw, 'casemovers-admin-salt-v1', 64).toString('hex');
const strong = (pw: string) => pw.length >= 8 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);

function toUi(r: Record<string, any>, allPerms: string[]): AdminRow {
  const perms: string[] = r.permissions ?? [];
  const full = perms.includes('all');
  return {
    id: r.id, name: r.display_name || r.email, email: r.email,
    role: r.role === 'auditor' ? 'Auditor' : 'Admin', primary: r.role === 'super_admin', active: r.is_active !== false, mfa: !!r.mfa_enabled,
    fullAccess: full, permissions: full ? allPerms : perms, lastLogin: iso(r.last_login_at), logins: r.login_count ?? 0,
    createdBy: r.created_by || 'system', created: iso(r.created_at) ?? new Date(0).toISOString(),
  };
}

export async function listAdmins(allPerms: string[]): Promise<AdminRow[]> {
  const rows = await q('SELECT * FROM admins ORDER BY (role = \'super_admin\') DESC, created_at');
  return rows.map(r => toUi(r, allPerms));
}

async function requirePrimary(v: Viewer) {
  const me = await one<{ role: string }>('SELECT role FROM admins WHERE id = $1', [v.id]);
  if (me?.role !== 'super_admin') throw forbidden('Only the primary admin can manage admins.');
}

async function target(id: string) {
  const a = await one<Record<string, any>>('SELECT * FROM admins WHERE id = $1', [id]);
  if (!a) throw missing('Admin');
  if (a.role === 'super_admin') throw forbidden('The primary admin is protected.');
  return a;
}

const endSessions = (email: string, reason: string) =>
  q(`UPDATE admin_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = $2 WHERE admin_email = $1 AND is_active RETURNING id`, [email, reason]);

export async function createAdmin(v: Viewer, b: any, meta: { ip: string; ua: string }) {
  await requirePrimary(v);
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address.');
  if (!strong(String(b.password || ''))) throw bad('The password does not meet the rules.');
  const perms: string[] = b.fullAccess ? ['all'] : (Array.isArray(b.permissions) ? b.permissions.map(String) : []);
  if (!perms.length) throw bad('Give the admin access to at least one page.');
  if (await one('SELECT 1 FROM admins WHERE id = $1', [email])) throw bad('An admin with this email already exists.');
  await q(`INSERT INTO admins (id, email, display_name, role, password_hash, is_active, permissions, created_by, created_at, updated_at, login_count, mfa_enabled, extra)
           VALUES ($1,$1,$2,$3,$4,true,$5,$6,now(),now(),0,false,$7)`,
    [email, String(b.name || '').trim() || email.split('@')[0], b.role === 'Auditor' ? 'auditor' : 'admin', hash(b.password), perms, v.email,
      JSON.stringify({ requireMfaAtFirstLogin: !!b.forceMfa })]);
  await audit(v, 'CREATE_ADMIN', `Created admin ${email}`, { targetEmail: email, role: b.role, permissions: perms }, meta);
  return { email };
}

export async function updateAdmin(v: Viewer, id: string, b: any, meta: { ip: string; ua: string }) {
  await requirePrimary(v);
  const a = await target(id);
  let ended = 0;
  if (typeof b.active === 'boolean' && b.active !== (a.is_active !== false)) {
    await q('UPDATE admins SET is_active = $2, updated_at = now() WHERE id = $1', [id, b.active]);
    if (!b.active) ended = (await endSessions(a.email, 'admin_disabled')).length;
    await audit(v, b.active ? 'ENABLE_ADMIN' : 'DISABLE_ADMIN', `${b.active ? 'Enabled' : 'Disabled'} admin ${a.email}`, { targetEmail: a.email, sessionsInvalidated: ended }, meta);
  }
  if (b.fullAccess !== undefined || b.permissions !== undefined) {
    const perms: string[] = b.fullAccess ? ['all'] : (Array.isArray(b.permissions) ? b.permissions.map(String) : []);
    if (!perms.length) throw bad('Give the admin access to at least one page.');
    await q('UPDATE admins SET permissions = $2, updated_at = now() WHERE id = $1', [id, perms]);
    await audit(v, 'UPDATE_ADMIN_PERMISSIONS', `Changed page access for ${a.email}`, { targetEmail: a.email, permissions: perms }, meta);
  }
  if (typeof b.password === 'string') {
    if (!strong(b.password)) throw bad('The password does not meet the rules.');
    await q('UPDATE admins SET password_hash = $2, updated_at = now() WHERE id = $1', [id, hash(b.password)]);
    ended = (await endSessions(a.email, 'admin_password_reset')).length;
    await audit(v, 'RESET_ADMIN_PASSWORD', `Reset password for ${a.email}`, { targetEmail: a.email, sessionsInvalidated: ended }, meta);
  }
  return { sessionsEnded: ended };
}

export async function deleteAdmin(v: Viewer, id: string, meta: { ip: string; ua: string }) {
  await requirePrimary(v);
  const a = await target(id);
  const ended = await tx(async c => {
    const r = await c.query(`UPDATE admin_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = 'admin_deleted' WHERE admin_email = $1 AND is_active`, [a.email]);
    await c.query('DELETE FROM admins WHERE id = $1', [id]);
    return r.rowCount ?? 0;
  });
  await audit(v, 'DELETE_ADMIN', `Deleted admin ${a.email}`, { targetEmail: a.email, sessionsInvalidated: ended }, meta);
  return { sessionsEnded: ended };
}
