import { NextRequest } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { isSessionIdle } from '@/lib/session-auth';

export interface MedicalSessionResult {
  valid: boolean;
  error?: string;
  userId?: string;
  email?: string;
  clientId?: string;
  practiceName?: string;
}

/**
 * Verify medical practice session for API routes
 * Supports three authentication methods:
 * 1. practice-session cookie (direct medical practice login)
 * 2. internal-user-session cookie (internal users with isMedicalPracticeAdmin)
 * 3. Authorization Bearer token (Firebase Auth users)
 *
 * IMPORTANT: For internal users, this function fetches fresh isMedicalPracticeAdmin
 * status from the internalUsers collection to ensure role changes take effect immediately
 * without requiring re-login.
 */
export async function verifyMedicalSession(request: NextRequest): Promise<MedicalSessionResult> {
  // First check for practice-session cookie (for direct medical practice login)
  const practiceSessionId = request.cookies.get('practice-session')?.value;

  if (practiceSessionId) {
    try {
      const sessionDoc = await adminDb.collection('practiceSessions').doc(practiceSessionId).get();

      if (sessionDoc.exists) {
        const sessionData = sessionDoc.data();
        const now = new Date();

        if (sessionData?.isActive && sessionData.expiresAt.toDate() > now) {
          // C-7: Check session idle timeout (HIPAA 164.312(a)(2)(iii))
          if (isSessionIdle(sessionData)) {
            await sessionDoc.ref.update({ isActive: false, invalidatedAt: now, invalidationReason: 'idle_timeout' });
            return { valid: false, error: 'Session timed out due to inactivity' };
          }

          // Update last activity
          await sessionDoc.ref.update({ lastActivityAt: now });

          return {
            valid: true,
            userId: sessionData.clientId,
            email: sessionData.email,
            clientId: sessionData.clientId,
            practiceName: sessionData.practiceName
          };
        }
      }
    } catch (error) {
      console.error('Practice session verification error:', error);
    }
  }

  // Check for internal-user-session cookie (for internal users with isMedicalPracticeAdmin)
  const internalSessionId = request.cookies.get('internal-user-session')?.value;

  if (internalSessionId) {
    try {
      const sessionDoc = await adminDb.collection('internalUserSessions').doc(internalSessionId).get();

      if (sessionDoc.exists) {
        const sessionData = sessionDoc.data();
        const now = new Date();

        if (sessionData?.isActive && sessionData.expiresAt.toDate() > now) {
          // C-7: Check session idle timeout (HIPAA 164.312(a)(2)(iii))
          if (isSessionIdle(sessionData)) {
            await sessionDoc.ref.update({ isActive: false, invalidatedAt: now, invalidationReason: 'idle_timeout' });
            return { valid: false, error: 'Session timed out due to inactivity' };
          }

          // IMPORTANT: Fetch fresh isMedicalPracticeAdmin status from internalUsers collection
          // This ensures role changes by admin take effect immediately without re-login
          let isMedicalPracticeAdmin = sessionData.isMedicalPracticeAdmin || false;
          let clientId = sessionData.clientId;

          if (sessionData.internalUserId) {
            try {
              const internalUserDoc = await adminDb.collection('internalUsers').doc(sessionData.internalUserId).get();
              if (internalUserDoc.exists) {
                const internalUserData = internalUserDoc.data();
                isMedicalPracticeAdmin = internalUserData?.isMedicalPracticeAdmin === true;

                // Also get the latest clientId in case it was updated
                if (internalUserData?.clientId) {
                  clientId = internalUserData.clientId;
                }

                // Update the session if the values changed
                if (isMedicalPracticeAdmin !== sessionData.isMedicalPracticeAdmin ||
                    clientId !== sessionData.clientId) {
                  await sessionDoc.ref.update({
                    isMedicalPracticeAdmin: isMedicalPracticeAdmin,
                    clientId: clientId,
                    lastActivityAt: now
                  });
                  console.log('[Auth] Session updated with fresh isMedicalPracticeAdmin:', isMedicalPracticeAdmin);
                }
              }
            } catch (lookupError) {
              console.error('Error fetching internal user data:', lookupError);
              // Continue with session data if lookup fails
            }
          }

          // Now check with the fresh value
          if (isMedicalPracticeAdmin === true) {
            // Update last activity
            await sessionDoc.ref.update({ lastActivityAt: now });

            console.log('[Auth] Internal user session verified:', {
              clientId: clientId,
              isMedicalPracticeAdmin: isMedicalPracticeAdmin
            });

            return {
              valid: true,
              userId: sessionData.email,
              email: sessionData.email,
              clientId: clientId
            };
          }
        }
      }
    } catch (error) {
      console.error('Internal session verification error:', error);
    }
  }

  // Fallback to Authorization header (for Firebase Auth users)
  const authHeader = request.headers.get('authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false, error: 'No token provided' };
  }

  const token = authHeader.substring(7);

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);

    // Check if user has medical practice role OR is an internal user with isMedicalPracticeAdmin
    let clientId = decodedToken.clientId;
    let hasAccess = decodedToken.role === 'admin' ||
                    decodedToken.role === 'practice_admin' ||
                    decodedToken.role === 'medical' ||
                    decodedToken.isMedicalPracticeAdmin === true;

    // If no clientId in token, check if user is an internal user with isMedicalPracticeAdmin
    if (!clientId || !hasAccess) {
      // Look up in internalUsers collection
      const internalUserQuery = await adminDb
        .collection('internalUsers')
        .where('userId', '==', decodedToken.uid)
        .limit(1)
        .get();

      if (!internalUserQuery.empty) {
        const internalUserData = internalUserQuery.docs[0].data();
        if (internalUserData.isMedicalPracticeAdmin === true) {
          hasAccess = true;
          clientId = internalUserData.clientId;
          console.log('[Auth] Internal user with isMedicalPracticeAdmin found:', {
            uid: decodedToken.uid,
            clientId: clientId
          });
        }
      }
    }

    if (!hasAccess) {
      console.log('User role:', decodedToken.role, 'uid:', decodedToken.uid);
      return { valid: false, error: 'Insufficient permissions' };
    }

    return {
      valid: true,
      userId: decodedToken.uid,
      email: decodedToken.email,
      clientId: clientId
    };
  } catch (error) {
    console.error('Token verification failed:', error);
    return { valid: false, error: 'Invalid token' };
  }
}
