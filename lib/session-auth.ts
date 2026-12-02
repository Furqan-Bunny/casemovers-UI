/**
 * Centralized Session Authentication Helpers (VULN-26)
 *
 * Provides consistent session verification for all session types used
 * across API routes. Routes should import these helpers instead of
 * duplicating session-check logic inline.
 *
 * For Bearer-token auth (Chrome extension routes), see auth-middleware.ts.
 */

import { adminDb } from './firebase-admin';
import { NextRequest } from 'next/server';
import { adminRecordHasPerm, type AdminPermKey } from './admin-permissions';

// 15-minute inactivity timeout (HIPAA 164.312(a)(2)(iii))
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15-minute inactivity timeout (HIPAA 164.312(a)(2)(iii))

export function isSessionIdle(data: any): boolean {
  const lastActivity = data.lastActivityAt?.toDate?.() ?? data.lastActivityAt;
  if (!lastActivity) return false; // No lastActivityAt = first request, not idle
  return (Date.now() - lastActivity.getTime()) > INACTIVITY_TIMEOUT_MS;
}

export interface SessionResult {
  valid: boolean;
  error?: string;
  userId?: string;
  email?: string;
  role?: string;
  clientId?: string;
  sessionId?: string;
  [key: string]: any;
}

/**
 * Verify a super-admin session from the `admin-session` cookie.
 * Updates lastActivityAt on success.
 */
export async function verifyAdminSession(request: NextRequest): Promise<SessionResult> {
  const sessionId = request.cookies.get('admin-session')?.value;
  if (!sessionId) return { valid: false, error: 'No session found' };

  const sessionDoc = await adminDb.collection('adminSessions').doc(sessionId).get();
  if (!sessionDoc.exists) return { valid: false, error: 'Invalid session' };

  const data = sessionDoc.data()!;
  if (!data.isActive) return { valid: false, error: 'Session inactive' };
  if (data.expiresAt.toDate() < new Date()) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'expired' });
    return { valid: false, error: 'Session expired' };
  }
  if (isSessionIdle(data)) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'idle_timeout' });
    return { valid: false, error: 'Session timed out due to inactivity' };
  }

  await sessionDoc.ref.update({ lastActivityAt: new Date() });
  return { valid: true, email: data.adminEmail, role: 'super_admin', sessionId };
}

/**
 * True when the admin behind a verified admin session currently holds `key`.
 * Reads `admins/{email}` so a permission removed since sign-in applies at once
 * (middleware only sees the signed cookie). Fails closed on a missing record or
 * a lookup error.
 */
export async function adminSessionHasPerm(session: SessionResult, key: AdminPermKey): Promise<boolean> {
  if (!session.valid || !session.email) return false;
  try {
    const doc = await adminDb.collection('admins').doc(session.email).get();
    return adminRecordHasPerm(doc.exists ? doc.data() : null, key);
  } catch {
    return false;
  }
}

/**
 * Verify an internal-user session from the `internal-user-session` cookie.
 * Updates lastActivityAt on success.
 */
export async function verifyInternalSession(request: NextRequest): Promise<SessionResult> {
  const sessionId = request.cookies.get('internal-user-session')?.value;
  if (!sessionId) return { valid: false, error: 'No session found' };

  const sessionDoc = await adminDb.collection('internalUserSessions').doc(sessionId).get();
  if (!sessionDoc.exists) return { valid: false, error: 'Invalid session' };

  const data = sessionDoc.data()!;
  if (!data.isActive) return { valid: false, error: 'Session inactive' };
  if (data.expiresAt.toDate() < new Date()) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'expired' });
    return { valid: false, error: 'Session expired' };
  }
  if (isSessionIdle(data)) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'idle_timeout' });
    return { valid: false, error: 'Session timed out due to inactivity' };
  }

  await sessionDoc.ref.update({ lastActivityAt: new Date() });
  return {
    valid: true,
    sessionType: 'internal',
    userId: data.internalUserId || data.userId,
    email: data.email,
    role: data.role,
    clientId: data.clientId,
    sessionId,
    // A promoted practice admin acts as the practice (board routes treat them as 'medical_practice').
    isMedicalPracticeAdmin: data.isMedicalPracticeAdmin === true,
    isImpersonation: data.isImpersonation === true,
    readOnly: data.readOnly === true,
  };
}

/**
 * Verify an external-user or attorney session.
 * Checks `external-user-session` and `attorney-session` cookies,
 * then looks in both `externalUserSessions` and `attorneySessions` collections.
 * Updates lastActivityAt on success.
 */
export async function verifyExternalSession(request: NextRequest): Promise<SessionResult> {
  const sessionId = request.cookies.get('external-user-session')?.value || request.cookies.get('attorney-session')?.value;
  if (!sessionId) return { valid: false, error: 'No session found' };

  // Check both collections
  let sessionType: 'external' | 'attorney' = 'external';
  let sessionDoc = await adminDb.collection('externalUserSessions').doc(sessionId).get();
  if (!sessionDoc.exists) {
    sessionDoc = await adminDb.collection('attorneySessions').doc(sessionId).get();
    sessionType = 'attorney';
  }
  if (!sessionDoc.exists) return { valid: false, error: 'Invalid session' };

  const data = sessionDoc.data()!;
  if (!data.isActive) return { valid: false, error: 'Session inactive' };
  if (data.expiresAt.toDate() < new Date()) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'expired' });
    return { valid: false, error: 'Session expired' };
  }
  if (isSessionIdle(data)) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'idle_timeout' });
    return { valid: false, error: 'Session timed out due to inactivity' };
  }

  await sessionDoc.ref.update({ lastActivityAt: new Date() });
  return {
    valid: true,
    sessionType,
    userId: data.userId || data.externalUserId,
    email: data.email,
    role: data.role,
    clientId: data.clientId,
    sessionId,
    // Fields the stakeholder board routes need to pick the right dashboard config / tenant.
    // Read from the session document only (never from the request).
    externalUserId: data.externalUserId,
    attorneyId: data.attorneyId,
    displayRole: data.displayRole,
    companyId: data.companyId,
    availableClients: Array.isArray(data.availableClients) ? data.availableClients : undefined,
    isImpersonation: data.isImpersonation === true,
    readOnly: data.readOnly === true,
  };
}

/**
 * Verify a medical-practice session from the `practice-session` cookie.
 * Updates lastActivityAt on success.
 */
export async function verifyPracticeSession(request: NextRequest): Promise<SessionResult> {
  const sessionId = request.cookies.get('practice-session')?.value;
  if (!sessionId) return { valid: false, error: 'No session found' };

  const sessionDoc = await adminDb.collection('practiceSessions').doc(sessionId).get();
  if (!sessionDoc.exists) return { valid: false, error: 'Invalid session' };

  const data = sessionDoc.data()!;
  if (!data.isActive) return { valid: false, error: 'Session inactive' };
  if (data.expiresAt.toDate() < new Date()) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'expired' });
    return { valid: false, error: 'Session expired' };
  }
  if (isSessionIdle(data)) {
    await sessionDoc.ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'idle_timeout' });
    return { valid: false, error: 'Session timed out due to inactivity' };
  }

  await sessionDoc.ref.update({ lastActivityAt: new Date() });
  return { valid: true, sessionType: 'practice', userId: data.userId, email: data.email, role: 'medical_practice', clientId: data.clientId, sessionId, isImpersonation: data.isImpersonation === true, readOnly: data.readOnly === true };
}

/**
 * Verify any valid session across all session types.
 * Useful for shared endpoints that accept multiple user roles.
 * Tries each session type in order: admin, practice, internal, external.
 */
export async function verifyAnySession(request: NextRequest): Promise<SessionResult> {
  let result = await verifyAdminSession(request);
  if (result.valid) return result;

  result = await verifyPracticeSession(request);
  if (result.valid) return result;

  result = await verifyInternalSession(request);
  if (result.valid) return result;

  result = await verifyExternalSession(request);
  if (result.valid) return result;

  return { valid: false, error: 'No valid session found' };
}
