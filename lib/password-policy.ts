import bcrypt from 'bcryptjs';
import * as crypto from 'crypto';

export const PASSWORD_EXPIRY_DAYS = 90;
export const PASSWORD_HISTORY_LIMIT = 5;

/**
 * Check if a new password matches any of the last N stored password hashes.
 * Returns true if the password was previously used (should be rejected).
 * Supports both bcrypt and legacy SHA-256 hashes in the history.
 */
export async function checkPasswordHistory(
  newPassword: string,
  passwordHistory: string[]
): Promise<boolean> {
  for (const oldHash of passwordHistory) {
    if (oldHash.startsWith('$2')) {
      if (await bcrypt.compare(newPassword, oldHash)) {
        return true;
      }
    } else {
      // Legacy SHA-256 hash
      const sha256Hash = crypto
        .createHash('sha256')
        .update(newPassword)
        .digest('hex');
      if (sha256Hash === oldHash) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Update the password history array by pushing the current hash
 * and keeping only the last PASSWORD_HISTORY_LIMIT entries.
 */
export function updatePasswordHistory(
  currentHash: string,
  passwordHistory: string[]
): string[] {
  const updated = [...passwordHistory, currentHash];
  if (updated.length > PASSWORD_HISTORY_LIMIT) {
    return updated.slice(updated.length - PASSWORD_HISTORY_LIMIT);
  }
  return updated;
}

/**
 * Check if a password has expired (older than PASSWORD_EXPIRY_DAYS days).
 * Returns true if expired. Returns false for null/undefined (no date tracked yet).
 * Handles both native Date objects and Firestore Timestamp objects.
 */
export function isPasswordExpired(
  passwordChangedAt: Date | { toDate: () => Date } | null | undefined
): boolean {
  if (!passwordChangedAt) {
    return false;
  }

  const changedAt =
    passwordChangedAt instanceof Date
      ? passwordChangedAt
      : passwordChangedAt.toDate();

  const now = new Date();
  const diffMs = now.getTime() - changedAt.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  return diffDays > PASSWORD_EXPIRY_DAYS;
}
