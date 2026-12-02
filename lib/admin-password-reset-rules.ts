/**
 * Who an admin may reset the password for (app/api/admin/users/bulk-reset-password).
 * Pure so the rules can be unit-tested (tests/admin-bulk-users.test.ts).
 */

export interface ResetBlock {
  status: 'skipped' | 'failed';
  reason: string;
}

/** Why a reset must not run for this user record, or null when it may. */
export function adminResetBlock(d: any): ResetBlock | null {
  const status = String(d?.status || '').toLowerCase();
  if (!d?.userId) return { status: 'failed', reason: 'This user has no sign-in account' };
  if (!d?.email) return { status: 'failed', reason: 'This user has no email address' };
  if (status === 'revoked') return { status: 'skipped', reason: 'Access is locked. Unlock the account first.' };
  const onboarded = Boolean(
    d.passwordHash || d.firstLoginAt || d.passwordResetByAdminAt || (d.loginCount && d.loginCount > 0)
  );
  if (status === 'expired' || !onboarded) {
    return { status: 'skipped', reason: 'Has not set a password yet. Use Resend Invite instead.' };
  }
  // Signing in with a temporary password skips the 2FA code today (worklist F-13), so a reset
  // would let anyone who reads this user's email sign in without their second factor.
  // Fail closed until sign-in asks for the code in that case too.
  if (d.mfaEnabled === true) {
    return {
      status: 'skipped',
      reason: '2FA is on. Sign-in with a temporary password does not ask for the 2FA code yet, so reset is blocked for 2FA users.',
    };
  }
  return null;
}
