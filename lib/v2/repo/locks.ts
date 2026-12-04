// Account lock / unlock (locked_at, locked_by, lock_reason on every account table, migration 0006).
// A lock is a temporary block that keeps the account and its settings: sign-in is refused (lib/v2/auth.ts)
// and every open session of the account is ended at once.
// Access: admins lock any portal account (another admin only when they are the primary admin, never themselves);
// a practice locks its own internal staff only.
import crypto from 'node:crypto';
import { one, q } from '../db';
import { audit, bad, forbidden, missing, type Viewer } from '../guard';
import type { Kind } from '../auth';
import { practiceLog } from './clients';
import { userLog, type Meta } from './users-shared';

type Row = Record<string, any>;

// Table and column names are constants; they never come from input.
const ACCOUNT: Record<Kind, { table: string; sessions: string; owner: string; label: string }> = {
  admin: { table: 'admins', sessions: 'admin_sessions', owner: 'admin_id', label: 'Admin' },
  practice: { table: 'clients', sessions: 'practice_sessions', owner: 'client_id', label: 'Practice' },
  internal: { table: 'internal_users', sessions: 'internal_user_sessions', owner: 'internal_user_id', label: 'Internal user' },
  external: { table: 'external_users', sessions: 'external_user_sessions', owner: 'external_user_id', label: 'External user' },
  attorney: { table: 'attorneys', sessions: 'attorney_sessions', owner: 'attorney_id', label: 'Attorney' },
};

export function parseAccountKind(v: unknown): Kind {
  if (typeof v === 'string' && v in ACCOUNT) return v as Kind;
  throw bad('Unknown account type.');
}

export interface LockInfo { locked: boolean; lockedAt: string | null; lockedBy: string | null; lockReason: string | null }
export const lockInfo = (r: Row): LockInfo => ({
  locked: !!r.locked_at, lockedAt: r.locked_at ? new Date(r.locked_at).toISOString() : null, lockedBy: r.locked_by ?? null, lockReason: r.lock_reason ?? null,
});

/** Ends every active session of an account. Returns how many were ended. */
export async function endAccountSessions(kind: Kind, row: Row, reason: string): Promise<number> {
  const a = ACCOUNT[kind];
  const rows = kind === 'admin'
    ? await q(`UPDATE admin_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = $3
                WHERE (admin_id = $1 OR lower(admin_email) = lower($2)) AND is_active RETURNING id`, [row.id, row.email, reason])
    : await q(`UPDATE ${a.sessions} SET is_active = false, invalidated_at = now(), invalidation_reason = $2
                WHERE ${a.owner} = $1 AND is_active RETURNING id`, [row.id, reason]);
  return rows.length;
}

async function canLock(v: Viewer, kind: Kind, row: Row) {
  if (v.kind === 'admin') {
    if (kind !== 'admin') return;
    if (row.id === v.id || String(row.email).toLowerCase() === v.email.toLowerCase()) throw forbidden('You cannot lock your own account.');
    const me = await one<{ role: string }>('SELECT role FROM admins WHERE id = $1', [v.id]);
    if (me?.role !== 'super_admin') throw forbidden('Only the primary admin can lock another admin.');
    if (row.role === 'super_admin') throw forbidden('The primary admin cannot be locked.');
    return;
  }
  // A practice manages its own staff only.
  if (v.kind === 'practice' && v.clientId && kind === 'internal' && row.client_id === v.clientId) return;
  throw forbidden();
}

/** Lock (lock = true) or unlock an account. Not found and out of scope look the same. */
export async function setLock(v: Viewer, kind: Kind, id: string, lock: boolean, reasonRaw: unknown, meta: Meta) {
  if (typeof id !== 'string' || !id || id.length > 128) throw missing('Account');
  const a = ACCOUNT[kind];
  const row = await one<Row>(`SELECT * FROM ${a.table} WHERE id = $1`, [id]);
  if (!row) throw missing('Account');
  if (v.kind === 'practice' && !(kind === 'internal' && row.client_id === v.clientId)) throw missing('Account');
  await canLock(v, kind, row);
  if (reasonRaw !== undefined && reasonRaw !== null && typeof reasonRaw !== 'string') throw bad('The reason must be text.');
  const reason = typeof reasonRaw === 'string' ? reasonRaw.trim().slice(0, 300) : '';
  const name = kind === 'admin' ? row.display_name || row.email : row.name || row.practice_name || row.email;
  const who = `${name} (${row.email})`;

  let ended = 0;
  if (lock) {
    if (row.locked_at) throw bad('This account is already locked.');
    await q(`UPDATE ${a.table} SET locked_at = now(), locked_by = $2, lock_reason = $3, updated_at = now() WHERE id = $1`, [row.id, v.email, reason || null]);
    ended = await endAccountSessions(kind, row, 'account_locked');
  } else {
    if (!row.locked_at) throw bad('This account is not locked.');
    await q(`UPDATE ${a.table} SET locked_at = NULL, locked_by = NULL, lock_reason = NULL, updated_at = now() WHERE id = $1`, [row.id]);
  }

  // Per-account log row, in the same table the portal uses for that account kind.
  const action = lock ? 'account_locked' : 'account_unlocked';
  const desc = lock ? `Account locked by ${v.email}${reason ? `: ${reason}` : ''}` : `Account unlocked by ${v.email}`;
  const md = { sessionsInvalidated: ended, reason: reason || undefined };
  if (kind === 'internal' || kind === 'external' || kind === 'attorney') await userLog(kind, row, action, desc, v, meta, md);
  else if (kind === 'practice') await practiceLog(row.id, action, desc, v.email, md, meta);
  else {
    await q(`INSERT INTO admin_activity_logs (id, admin_email, action, status, ip_address, user_agent, details, "timestamp") VALUES ($1,$2,$3,'SUCCESS',$4,$5,$6,now())`,
      [crypto.randomUUID(), row.email, lock ? 'ACCOUNT_LOCKED' : 'ACCOUNT_UNLOCKED', meta.ip, meta.ua, JSON.stringify({ description: desc, by: v.email, ...md, source: 'new-ui' })]);
  }
  await audit(v, lock ? 'LOCK_ACCOUNT' : 'UNLOCK_ACCOUNT', `${lock ? 'Locked' : 'Unlocked'} ${a.label.toLowerCase()} ${who}`,
    { targetUserId: row.id, targetUserType: kind, targetEmail: row.email, sessionsInvalidated: ended, reason: reason || undefined }, meta);
  return { locked: lock, sessionsEnded: ended };
}
