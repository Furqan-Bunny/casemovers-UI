/**
 * Browser-side calls for the admin user actions shared by the user directory, the company
 * page's bulk bar and the per-row ⋮ menu. Every call goes to an /api/admin route that does its
 * own session, permission and CSRF checks; nothing here is trusted by the server.
 */
import { csrfHeaders } from '@/lib/csrf';

export type MemberType = 'external' | 'attorney';
export type DashboardTargetType = 'external' | 'internal' | 'attorney' | 'company';

export interface BulkOutcome {
  userId: string;
  userType: string;
  reason?: string;
}
export interface BulkResults {
  success: BulkOutcome[];
  skipped: BulkOutcome[];
  failed: BulkOutcome[];
}

const emptyResults = (): BulkResults => ({ success: [], skipped: [], failed: [] });

async function sendJson(url: string, method: string, body?: unknown): Promise<any> {
  const res = await fetch(url, {
    method,
    headers: csrfHeaders({ 'Content-Type': 'application/json' }),
    credentials: 'include',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data: any = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

async function chunked(
  url: string,
  targets: Array<{ userId: string; userType: string }>,
  size: number
): Promise<BulkResults> {
  const merged = emptyResults();
  let sent = 0;
  try {
    for (; sent < targets.length; sent += size) {
      const data = await sendJson(url, 'POST', { targets: targets.slice(sent, sent + size) });
      merged.success.push(...(data?.results?.success || []));
      merged.skipped.push(...(data?.results?.skipped || []));
      merged.failed.push(...(data?.results?.failed || []));
    }
  } catch (err: any) {
    // Nothing was changed yet: let the caller show the error so the admin can retry.
    if (sent === 0) throw err;
    // Earlier batches were applied (passwords reset, e-mails sent): keep their results and list
    // the rest as not done, so the admin doesn't redo the whole selection.
    const reason = err?.message || 'Request failed';
    targets.slice(sent).forEach((t) => merged.failed.push({ userId: t.userId, userType: t.userType, reason }));
  }
  return merged;
}

/** Temporary password is emailed to each user; the response never contains it. */
export function resetPasswords(targets: Array<{ userId: string; userType: MemberType }>): Promise<BulkResults> {
  return chunked('/api/admin/users/bulk-reset-password', targets, 25);
}

/** Back to the default (role-based / company) dashboard. */
export function removeCustomDashboards(targets: Array<{ userId: string; userType: DashboardTargetType }>): Promise<BulkResults> {
  return chunked('/api/admin/users/bulk-remove-dashboard', targets, 100);
}

export async function setTwoFactor(
  users: Array<{ userId: string; email: string; userType: MemberType; phone?: string | null; mfaEnabled?: boolean }>,
  action: 'enable' | 'disable'
): Promise<BulkResults> {
  const data = await sendJson('/api/admin/users/bulk-enable-mfa', 'POST', { users, action });
  return {
    success: data?.results?.success || [],
    skipped: data?.results?.skipped || [],
    failed: data?.results?.failed || [],
  };
}

// The admin external-user routes check the stored practice id (clientDocId).
const practiceIdOf = (u: any) => u.clientDocId || u.clientId || '';

export function lockMember(u: any, type: MemberType): Promise<any> {
  const url = type === 'attorney'
    ? `/api/admin/attorneys?id=${encodeURIComponent(u.id)}&action=revoke`
    : `/api/admin/external-users?id=${encodeURIComponent(u.id)}&clientId=${encodeURIComponent(practiceIdOf(u))}&action=revoke`;
  return sendJson(url, 'DELETE');
}

export function unlockMember(u: any, type: MemberType): Promise<any> {
  return type === 'attorney'
    ? sendJson('/api/admin/attorneys/restore', 'POST', { attorneyId: u.id })
    : sendJson('/api/admin/external-users', 'PATCH', { externalUserId: u.id, clientId: practiceIdOf(u), action: 'restore' });
}

export function deleteMember(u: any, type: MemberType): Promise<any> {
  const url = type === 'attorney'
    ? `/api/admin/attorneys?id=${encodeURIComponent(u.id)}&action=delete`
    : `/api/admin/external-users?id=${encodeURIComponent(u.id)}&clientId=${encodeURIComponent(practiceIdOf(u))}&action=delete`;
  return sendJson(url, 'DELETE');
}

export function resendMemberInvite(u: any, type: MemberType): Promise<any> {
  return type === 'attorney'
    ? sendJson('/api/admin/attorneys/invite', 'PATCH', { attorneyId: u.id, action: 'resend' })
    : sendJson('/api/admin/external-users', 'PATCH', { externalUserId: u.id, clientId: practiceIdOf(u), action: 'resend' });
}

/** Same rule as the ⋮ menu: external invites can be resent once expired, attorneys while pending. */
export function canResendInvite(u: any, type: MemberType): boolean {
  const s = String(u?.status || '').toLowerCase();
  return type === 'attorney' ? s === 'pending' : s === 'expired';
}

/** Run a per-user call over many users, a few at a time, collecting outcomes. */
export async function runPerUser<T extends { id: string }>(
  users: T[],
  typeOf: (u: T) => string,
  fn: (u: T) => Promise<any>,
  limit = 3
): Promise<BulkResults> {
  const results = emptyResults();
  let next = 0;
  const worker = async () => {
    while (next < users.length) {
      const u = users[next++];
      try {
        await fn(u);
        results.success.push({ userId: u.id, userType: typeOf(u) });
      } catch (e: any) {
        results.failed.push({ userId: u.id, userType: typeOf(u), reason: e?.message || 'Failed' });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, users.length) }, worker));
  return results;
}
