import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from './firebase-admin';

// Stakeholder session cookies that a read-only preview may have set, paired with
// the collection holding the session doc.
const PREVIEW_SESSION_COOKIES: { cookie: string; collection: string }[] = [
  { cookie: 'external-user-session', collection: 'externalUserSessions' },
  { cookie: 'attorney-session', collection: 'attorneySessions' },
  { cookie: 'internal-user-session', collection: 'internalUserSessions' },
  { cookie: 'practice-session', collection: 'practiceSessions' },
];

/**
 * Tears down an admin read-only preview: deactivates any impersonation session
 * doc referenced by the browser's stakeholder cookies and clears all preview
 * cookies (session + signature + preview-mode + preview-user) on `response`.
 *
 * Only sessions flagged `isImpersonation === true` are deactivated, so a real
 * user session sharing the same browser is never invalidated. Safe to call when
 * no preview is active — it just clears the (absent) markers as a no-op.
 *
 * Used by both the explicit "Exit Preview" endpoint and admin logout, so that
 * ending the admin session can never leave an orphaned preview that keeps
 * auto-authenticating as the previewed user.
 */
export async function clearPreviewSession(request: NextRequest, response: NextResponse): Promise<boolean> {
  let cleared = false;

  for (const { cookie, collection } of PREVIEW_SESSION_COOKIES) {
    const sessionId = request.cookies.get(cookie)?.value;
    if (!sessionId) continue;
    try {
      const ref = adminDb.collection(collection).doc(sessionId);
      const snap = await ref.get();
      if (snap.exists && snap.data()?.isImpersonation === true) {
        await ref.update({ isActive: false, invalidatedAt: new Date(), invalidationReason: 'impersonation_end' });
        await adminDb.collection('adminActivityLogs').add({
          adminEmail: snap.data()?.impersonatedBy || 'unknown',
          action: 'IMPERSONATE_END',
          timestamp: new Date(),
          status: 'SUCCESS',
          details: { previewSessionId: sessionId, collection },
        });
        response.cookies.set({ name: cookie, value: '', httpOnly: true, secure: true, sameSite: 'strict', maxAge: 0, path: '/' });
        response.cookies.set({ name: `${cookie}-sig`, value: '', httpOnly: true, secure: true, sameSite: 'strict', maxAge: 0, path: '/' });
        cleared = true;
      }
    } catch {
      // Best-effort — still clear the markers below.
    }
  }

  // Always clear the preview markers regardless of whether a session doc was found.
  response.cookies.set({ name: 'preview-mode', value: '', httpOnly: true, secure: true, sameSite: 'strict', maxAge: 0, path: '/' });
  response.cookies.set({ name: 'preview-user', value: '', secure: true, sameSite: 'strict', maxAge: 0, path: '/' });

  return cleared;
}
