// Shared helpers for the setup builders (dashboards, law firm template, reports, intake forms,
// submit case). Server only.
import crypto from 'node:crypto';
import { one, q } from '../db';
import { audit, bad, clientScope, forbidden, missing, type Viewer } from '../guard';

export type Meta = { ip: string; ua: string };

export interface PracticeOpt { id: string; name: string; status: string | null }

/** Board in the shape the dashboard builder (MondayBoard / BuilderBoard) expects (from boards + board_columns). */
export type { LiveBoard, LiveColumn } from './columns';

/* ---------------- input checks ---------------- */

export const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);

export function str(x: unknown, max: number, field: string, opts: { required?: boolean } = {}): string {
  if (x === undefined || x === null) x = '';
  if (typeof x !== 'string') throw bad(`${field} must be text.`);
  const s = x.trim();
  if (opts.required && !s) throw bad(`${field} is required.`);
  if (s.length > max) throw bad(`${field} is too long (max ${max} characters).`);
  return s;
}

export function strList(x: unknown, maxItems: number, maxLen: number, field: string): string[] {
  if (x === undefined || x === null) return [];
  if (!Array.isArray(x)) throw bad(`${field} must be a list.`);
  if (x.length > maxItems) throw bad(`${field} has too many entries (max ${maxItems}).`);
  return x.map(v => {
    if (typeof v !== 'string' || v.length > maxLen) throw bad(`${field} contains an invalid entry.`);
    return v;
  });
}

export function capJson(x: unknown, maxBytes: number, field: string) {
  const n = Buffer.byteLength(JSON.stringify(x ?? null));
  if (n > maxBytes) throw bad(`${field} is too large (${Math.round(n / 1024)} KB, max ${Math.round(maxBytes / 1024)} KB).`);
}

export const shortId = (prefix: string) => `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

/* ---------------- scope ---------------- */

/** Practices the viewer may configure (admin: all, medical: own). */
export async function listPractices(v: Viewer): Promise<PracticeOpt[]> {
  const scope = clientScope(v);
  const rows = scope === null
    ? await q(`SELECT id, coalesce(name, practice_name, id) AS name, status FROM clients ORDER BY name`)
    : await q(`SELECT id, coalesce(name, practice_name, id) AS name, status FROM clients WHERE id = ANY($1) ORDER BY name`, [scope]);
  return rows.map(r => ({ id: r.id, name: r.name, status: r.status ?? null }));
}

/** The practice row, after checking the viewer may reach it. Unknown ids are rejected. */
export async function requireClient(v: Viewer, clientId: unknown, cols = 'id, name, status'): Promise<Record<string, any>> {
  if (typeof clientId !== 'string' || !clientId || clientId.length > 100) throw bad('Choose a practice.');
  const scope = clientScope(v);
  if (scope !== null && !scope.includes(clientId)) throw forbidden('You can only change your own practice.');
  const row = await one(`SELECT ${cols} FROM clients WHERE id = $1`, [clientId]);
  if (!row) throw missing('Practice');
  return row;
}

/** Writes by admins need the page permission and a non-auditor role. */
export async function requireAdminPerm(v: Viewer, perm: string) {
  if (v.kind !== 'admin') return;
  const a = await one<{ role: string; permissions: string[] | null; is_active: boolean | null }>('SELECT role, permissions, is_active FROM admins WHERE id = $1', [v.id]);
  if (!a || a.is_active === false) throw forbidden();
  if (a.role === 'auditor') throw forbidden('Auditors have read-only access.');
  const perms = a.permissions ?? [];
  if (a.role !== 'super_admin' && !perms.includes('all') && !perms.includes(perm)) throw forbidden('You do not have access to this page.');
}

/** Display names for editor emails (admins, practices) so lists show people, not addresses. */
export async function editorNames(emails: string[]): Promise<Record<string, string>> {
  const list = Array.from(new Set(emails.filter(Boolean).map(e => e.toLowerCase())));
  if (!list.length) return {};
  const rows = await q(
    `SELECT lower(email) AS e, coalesce(display_name, email) AS n FROM admins WHERE lower(email) = ANY($1)
     UNION ALL SELECT lower(email), coalesce(name, email) FROM clients WHERE lower(email) = ANY($1)`, [list]);
  return Object.fromEntries(rows.map(r => [r.e, r.n]));
}

/**
 * Audit trail for a setup write: the viewer's own log table (audit()), plus a row in the
 * practice's medical_practice_logs when someone other than the practice made the change.
 */
export async function logWrite(v: Viewer, clientId: string | null, action: string, description: string, metadata: Record<string, unknown>, meta: Meta) {
  await audit(v, action, description, { ...metadata, ...(clientId ? { clientId } : {}) }, meta);
  if (clientId && v.kind !== 'practice') {
    await q(`INSERT INTO medical_practice_logs (id, log_id, client_id, action, description, performed_by, ip_address, user_agent, metadata, "timestamp")
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
      [crypto.randomUUID(), `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`, clientId, action, description, v.email, meta.ip, meta.ua,
        JSON.stringify({ ...metadata, performedByType: v.kind, source: 'new-ui', ipAddress: meta.ip, userAgent: meta.ua })]);
  }
}
