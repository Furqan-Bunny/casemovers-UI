import crypto from 'crypto';
import { adminDb } from '@/lib/firebase-admin';

const COLLECTION = 'mfaPreAuthTokens';
const TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Generate a pre-auth token after successful password verification.
 * Stored in Firestore with a 5-minute TTL. Must be presented to MFA endpoints
 * to prove the caller already passed the password check.
 *
 * `mustChangePassword` is decided by the login route (temp password, admin flag,
 * 90-day expiry) and stored server-side so complete-login can enforce the forced
 * reset without trusting anything from the client.
 */
export async function generateMfaPreAuthToken(
  email: string,
  userType: string,
  options: { mustChangePassword?: boolean } = {}
): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();

  await adminDb.collection(COLLECTION).doc(token).set({
    token,
    email: email.toLowerCase(),
    userType,
    mustChangePassword: options.mustChangePassword === true,
    createdAt: now,
    expiresAt: new Date(now.getTime() + TTL_MS),
    used: false,
  });

  return token;
}

/**
 * Verify a pre-auth token matches the expected email/userType, is not expired,
 * and has not already been consumed.
 */
export async function verifyMfaPreAuthToken(
  token: string | undefined,
  email: string,
  userType: string
): Promise<{ valid: true; mustChangePassword: boolean } | { valid: false; error: string }> {
  if (!token) {
    return { valid: false, error: 'Password verification required' };
  }

  const docRef = adminDb.collection(COLLECTION).doc(token);
  const doc = await docRef.get();

  if (!doc.exists) {
    return { valid: false, error: 'Invalid or expired pre-auth token' };
  }

  const data = doc.data()!;

  if (data.used) {
    return { valid: false, error: 'Pre-auth token already used' };
  }

  const expiresAt = data.expiresAt?.toDate ? data.expiresAt.toDate() : new Date(data.expiresAt);
  if (expiresAt < new Date()) {
    // Clean up expired token
    await docRef.delete();
    return { valid: false, error: 'Pre-auth token expired' };
  }

  if (data.email !== email.toLowerCase()) {
    return { valid: false, error: 'Pre-auth token does not match this account' };
  }

  if (data.userType !== userType) {
    return { valid: false, error: 'Pre-auth token does not match this user type' };
  }

  return { valid: true, mustChangePassword: data.mustChangePassword === true };
}

/**
 * Mark a pre-auth token as used (one-time consumption after successful MFA login).
 */
export async function markMfaPreAuthTokenUsed(token: string): Promise<void> {
  const docRef = adminDb.collection(COLLECTION).doc(token);
  await docRef.update({ used: true });
}
