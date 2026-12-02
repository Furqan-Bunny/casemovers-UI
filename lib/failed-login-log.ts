/**
 * Failed Login Attempt Logging (H-10)
 * HIPAA 164.312(b) — Audit Controls
 *
 * Logs failed login attempts for all user types.
 * Fire-and-forget: does not block the response.
 */

import { adminDb } from './firebase-admin';

export function logFailedLogin(
  email: string,
  ip: string,
  reason: string,
  userType: 'admin' | 'practice' | 'internal_user' | 'external_user' | 'attorney' | 'extension'
): void {
  adminDb.collection('failedLoginLogs').add({
    email: email?.toLowerCase()?.trim() || 'unknown',
    ipAddress: ip || 'unknown',
    reason,
    userType,
    timestamp: new Date(),
  }).catch((err) => {
    console.error('[audit] Failed to write login failure log:', err);
  });
}
