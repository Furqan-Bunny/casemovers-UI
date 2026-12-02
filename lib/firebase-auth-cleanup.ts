import { adminAuth, adminDb } from './firebase-admin';

/**
 * Firebase Auth account lifecycle helpers.
 *
 * Problem: portal "delete user" removed the Firestore doc but could leave the Firebase
 * Auth account behind (missing/stale userId, or a swallowed delete error). The Auth email
 * is GLOBAL, so the next attempt to create a user with that email failed with
 * "An account with this email already exists" even though the portal user was gone.
 *
 * These helpers make deletion reliable and let creation reclaim an orphaned Auth account.
 */

// Collections whose invite flows create a Firebase Auth account keyed by the user's email.
const AUTH_EMAIL_COLLECTIONS = [
  'externalUsers',
  'internalUsers',
  'attorneys',
  'clients',            // medical practice logins
  'externalCompanies',  // company admin logins
];

/**
 * True if ANY portal record still references this email — meaning its Firebase Auth
 * account is legitimately owned and must NOT be reclaimed. Conservative by design:
 * checks every collection + field an invite flow writes the email to.
 */
export async function isEmailOwnedByPortalRecord(email: string): Promise<boolean> {
  const e = (email || '').toLowerCase().trim();
  if (!e) return false;

  const snaps = await Promise.all([
    ...AUTH_EMAIL_COLLECTIONS.map((c) => adminDb.collection(c).where('email', '==', e).limit(1).get()),
    // admins collection: keyed by email as doc id, and/or an adminEmail/email field.
    adminDb.collection('admins').doc(e).get(),
    adminDb.collection('admins').where('email', '==', e).limit(1).get(),
    adminDb.collection('admins').where('adminEmail', '==', e).limit(1).get(),
  ]);

  return snaps.some((s: any) => s.exists === true || s.empty === false);
}

/**
 * Permanently delete a user's Firebase Auth account. Tries the stored uid first, then
 * falls back to an email lookup so a missing/stale uid can't leave an orphaned Auth
 * account that blocks reusing the email. Safe no-op when nothing matches.
 */
export async function deletePortalAuthAccount(userId?: string | null, email?: string | null): Promise<void> {
  if (userId) {
    try {
      await adminAuth.deleteUser(userId);
      return;
    } catch {
      // fall through to email lookup (uid missing/stale)
    }
  }
  const e = (email || '').toLowerCase().trim();
  if (!e) return;
  try {
    const u = await adminAuth.getUserByEmail(e);
    if (u) await adminAuth.deleteUser(u.uid);
  } catch {
    // auth/user-not-found — nothing to delete
  }
}

/**
 * Before creating a new account, remove an ORPHANED Auth account for this email — one
 * that exists in Firebase Auth but is no longer referenced by any portal record (left
 * behind by an earlier delete). No-op if the email has no Auth account or is still owned
 * by a live portal record (so a genuine duplicate still errors as before).
 */
export async function reclaimOrphanedAuthAccount(email: string): Promise<void> {
  const e = (email || '').toLowerCase().trim();
  if (!e) return;

  let existing: any = null;
  try {
    existing = await adminAuth.getUserByEmail(e);
  } catch (err: any) {
    if (err?.code === 'auth/user-not-found') return; // nothing to reclaim
    throw err;
  }
  if (!existing) return;

  if (await isEmailOwnedByPortalRecord(e)) return; // legitimately in use — leave it
  await adminAuth.deleteUser(existing.uid);
}
