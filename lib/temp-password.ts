import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { adminAuth } from '@/lib/firebase-admin';

// Generate a 12-char temporary password (>=1 upper, lower, digit, special). Mirrors the
// generator duplicated across the invite routes.
export function generateSecurePassword(): string {
  const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lowercase = 'abcdefghijklmnopqrstuvwxyz';
  const digits = '0123456789';
  const special = '!@#$%';
  const charset = lowercase + uppercase + digits + special;

  const required = [
    uppercase.charAt(crypto.randomInt(0, uppercase.length)),
    lowercase.charAt(crypto.randomInt(0, lowercase.length)),
    digits.charAt(crypto.randomInt(0, digits.length)),
    special.charAt(crypto.randomInt(0, special.length)),
  ];
  const remaining = 12 - required.length;
  const rest: string[] = [];
  for (let i = 0; i < remaining; i++) {
    rest.push(charset.charAt(crypto.randomInt(0, charset.length)));
  }
  // Shuffle so the required chars aren't always at the front.
  const all = [...required, ...rest];
  for (let i = all.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.join('');
}

// Reset a portal user's temporary password for a RESEND / reminder invite.
//
// The plaintext temp password is only known at invite time (Firestore stores just the bcrypt
// hash), so a resend cannot re-send the original password — previously it wrongly emailed the
// stored HASH. This generates a FRESH password, updates the user's Firebase Auth account so the
// new password actually works, and returns the plaintext (to email) plus the hash + expiry (to
// store on the user doc). Throws if the Auth update fails so the caller can surface the error.
export async function resetTempPasswordForResend(
  uid: string
): Promise<{ plaintext: string; hash: string; expiresAt: Date }> {
  const plaintext = generateSecurePassword();
  const hash = await bcrypt.hash(plaintext, 12);
  await adminAuth.updateUser(uid, { password: plaintext });
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000); // 72 hours
  return { plaintext, hash, expiresAt };
}

// How long a temporary password from an admin reset stays usable.
export const ADMIN_RESET_TTL_HOURS = 24;

// Issue a temporary password for an ADMIN-initiated reset of a portal user who already has
// a password (external users, company admins, attorneys).
//
// Unlike the resend helper, Firebase Auth does NOT get the temporary password. It gets a long
// random password that is never stored or shown to anyone. The portal sign-in checks the
// Firestore hashes, so the emailed temporary password still works there and forces a password
// change. The Chrome extension's sign-in checks Firebase Auth and asks for neither 2FA nor a
// password change, so the user's old password and the temporary one both stop working there
// until the user picks a new password (the change-password route writes it to Firebase Auth).
// Also revokes the user's Firebase refresh tokens. The caller stores `hash` and emails
// `plaintext`; neither may be logged or returned to the browser.
export async function issueAdminResetPassword(
  uid: string
): Promise<{ plaintext: string; hash: string; expiresAt: Date }> {
  const plaintext = generateSecurePassword();
  const hash = await bcrypt.hash(plaintext, 12);
  // The suffix keeps any upper/lower/digit/symbol password policy satisfied.
  const unusablePassword = `${crypto.randomBytes(32).toString('base64url')}aA1!`;
  await adminAuth.updateUser(uid, { password: unusablePassword });
  await adminAuth.revokeRefreshTokens(uid);
  const expiresAt = new Date(Date.now() + ADMIN_RESET_TTL_HOURS * 60 * 60 * 1000);
  return { plaintext, hash, expiresAt };
}
