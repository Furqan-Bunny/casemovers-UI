import type { NextResponse } from 'next/server';
import { signSessionId } from '@/lib/session-sign';
import { sanitizeAdminPerms } from '@/lib/admin-permissions';

// The admin's granted page permissions are mirrored into a signed cookie so the
// (DB-less, Edge) middleware can gate /api/admin/* writes without a Firestore
// read on every request. The value is bound to the session id via the HMAC so a
// privileged admin's cookie cannot be replayed onto another session. It is
// refreshed on every verify-session, so permission edits take effect on the
// target admin's next page load.

export const ADMIN_PERMS_COOKIE = 'admin-perms';
export const ADMIN_PERMS_SIG_COOKIE = 'admin-perms-sig';

// Turn a stored permissions array into the compact cookie value.
export function permsCookieValue(permissions: unknown, role?: string): string {
  if (role === 'super_admin') return 'all';
  const perms = sanitizeAdminPerms(permissions);
  if (perms.includes('all')) return 'all';
  return perms.join(',');
}

// Sign the perms value, bound to the session id.
export function signPermsValue(value: string, sessionId: string): string {
  return signSessionId(`${value}.${sessionId}`);
}

// Attach the signed perms cookies to a response (24h, mirrors admin-session).
export function setAdminPermsCookies(
  response: NextResponse,
  sessionId: string,
  permissions: unknown,
  role?: string
): void {
  const value = permsCookieValue(permissions, role);
  const common = { httpOnly: true, secure: true, sameSite: 'strict' as const, maxAge: 60 * 60 * 24, path: '/' };
  response.cookies.set({ name: ADMIN_PERMS_COOKIE, value, ...common });
  response.cookies.set({ name: ADMIN_PERMS_SIG_COOKIE, value: signPermsValue(value, sessionId), ...common });
}
