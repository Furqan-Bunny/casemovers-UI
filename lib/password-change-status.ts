/**
 * What a password change may do to an account's status (worklist F-45).
 *
 * The change-password routes used to write `status: 'active'` on every change, which
 * reactivated revoked accounts, and reset a company's status, activation date and user count
 * whenever its admin changed their password. Pure so the rules are unit-tested
 * (tests/password-change-status.test.ts).
 */

/** Why this account may not change its password, or null when it may. */
export function passwordChangeBlockedReason(status: unknown): string | null {
  const s = String(status || '').toLowerCase();
  // 'inactive' is how an admin deactivates a medical practice (api/admin/clients/status).
  if (s === 'inactive') return 'Your account has been disabled. Please contact the administrator.';
  if (s === 'revoked') return 'Your access has been revoked. Please contact the administrator.';
  if (s === 'expired') return 'Your invitation has expired. Please contact the administrator.';
  return null;
}

/**
 * The status to store after a successful password change: a pending account (first sign-in)
 * becomes active; any other status is left as it is (undefined = don't write the field).
 * A practice whose invitation e-mail was sent is 'invited', which also counts as pending.
 */
export function statusAfterPasswordChange(status: unknown): 'active' | undefined {
  const s = String(status || '').toLowerCase();
  return s === '' || s === 'pending' || s === 'invited' ? 'active' : undefined;
}

/**
 * Company fields to write after its company admin changes their password. Only a company that
 * is still pending is activated; an active or revoked company keeps its status, activation date
 * and active-user count.
 */
export function companyUpdateAfterAdminPasswordChange(
  companyStatus: unknown,
  now: Date
): Record<string, unknown> {
  if (String(companyStatus || '').toLowerCase() === 'pending') {
    return { status: 'active', activatedAt: now, activeUsers: 1, lastActivityAt: now, updatedAt: now };
  }
  return { lastActivityAt: now, updatedAt: now };
}

/**
 * True for an admin "preview as user" session (F-09). Such a session is read-only and must never
 * change the previewed user's password, whatever the browser's preview cookie says.
 */
export function isPreviewSession(
  session: { readOnly?: unknown; isImpersonation?: unknown; [key: string]: unknown }
): boolean {
  return session.readOnly === true || session.isImpersonation === true;
}
