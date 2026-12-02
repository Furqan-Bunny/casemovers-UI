/**
 * Shared access-control helpers for stakeholder file routes (upload / delete).
 *
 * Mirrors the resolution + board/row checks used by the file-download route
 * (app/api/stakeholder/files/[assetId]/route.ts), plus a check for which file
 * columns an admin has allowed the user to add/delete files on (BoardConfig.fileColumns).
 *
 * Files are sent to / removed from Monday.com only — nothing is stored in our DB.
 */
import { NextRequest } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { verifyPatientAccess, getAuthorizedBoardIds } from '@/lib/row-level-access';
import { resolveEffectiveUserDashboards } from '@/lib/resolve-user-dashboards';
import { sanitizeNumericId } from '@/lib/sanitize-id';
import { getUserCompanyLinkedClientIds } from '@/lib/company-client-access';

export interface StakeholderSession {
  valid: boolean;
  error?: string;
  clientId?: string;
  userRole?: string;
  email?: string;
  userId?: string;
  availableClients?: any[];
}

// Verify session based on stakeholder type (attorney / practice / external user).
export async function verifyStakeholderSession(request: NextRequest): Promise<StakeholderSession> {
  // 1. Attorney session
  let sessionId = request.cookies.get('attorney-session')?.value;
  if (sessionId) {
    try {
      const sessionDoc = await adminDb.collection('attorneySessions').doc(sessionId).get();
      if (!sessionDoc.exists) return { valid: false, error: 'Invalid attorney session' };
      const sessionData = sessionDoc.data()!;
      const now = new Date();
      if (!sessionData.isActive || sessionData.expiresAt.toDate() <= now) {
        return { valid: false, error: 'Session expired' };
      }
      return { valid: true, clientId: sessionData.clientId, userRole: 'attorney', email: sessionData.email, userId: sessionData.attorneyId, availableClients: sessionData.availableClients || [] };
    } catch {
      return { valid: false, error: 'Attorney session verification failed' };
    }
  }

  // 2. Medical practice session
  sessionId = request.cookies.get('practice-session')?.value;
  if (sessionId) {
    try {
      const sessionDoc = await adminDb.collection('practiceSessions').doc(sessionId).get();
      if (!sessionDoc.exists) return { valid: false, error: 'Invalid practice session' };
      const sessionData = sessionDoc.data()!;
      const now = new Date();
      if (!sessionData.isActive || sessionData.expiresAt.toDate() <= now) {
        return { valid: false, error: 'Session expired' };
      }
      return { valid: true, clientId: sessionData.clientId, userRole: 'medical_practice', email: sessionData.email, userId: sessionData.userId };
    } catch {
      return { valid: false, error: 'Practice session verification failed' };
    }
  }

  // 3. External user session (provider / non-provider / company_admin)
  sessionId = request.cookies.get('external-user-session')?.value;
  if (sessionId) {
    try {
      const sessionDoc = await adminDb.collection('externalUserSessions').doc(sessionId).get();
      if (sessionDoc.exists) {
        const sessionData = sessionDoc.data()!;
        const now = new Date();
        if (sessionData.isActive && sessionData.expiresAt.toDate() > now) {
          return { valid: true, clientId: sessionData.clientId, userRole: sessionData.role, email: sessionData.email, userId: sessionData.externalUserId, availableClients: sessionData.role === 'company_admin' ? (sessionData.availableClients || []) : undefined };
        }
      }
    } catch {
      // fall through
    }
  }

  // 4. Internal user session
  sessionId = request.cookies.get('internal-user-session')?.value;
  if (sessionId) {
    try {
      const sessionDoc = await adminDb.collection('internalUserSessions').doc(sessionId).get();
      if (sessionDoc.exists) {
        const sessionData = sessionDoc.data()!;
        const now = new Date();
        if (sessionData.isActive && sessionData.expiresAt.toDate() > now) {
          return {
            valid: true,
            clientId: sessionData.clientId,
            userRole: sessionData.isMedicalPracticeAdmin === true ? 'medical_practice' : 'internal_user',
            email: sessionData.email,
            userId: sessionData.internalUserId || sessionData.userId,
          };
        }
      }
    } catch {
      // fall through
    }
  }

  return { valid: false, error: 'No valid session found' };
}

// Collect the file columns an admin has allowed for the given board across the user's
// dashboards — from BOARD configs AND from dashboard WIDGETS whose source board is this
// one (widgets reference their board by slug).
export function getAllowedFileColumns(userDashboards: any[], boardId: string): Set<string> {
  const allowed = new Set<string>();
  const bid = String(boardId);
  const slugsForBoard = new Set<string>();
  for (const dashboard of userDashboards) {
    for (const board of dashboard.boards || []) {
      if (String(board.boardId) === bid) {
        for (const c of board.fileColumns || []) allowed.add(String(c));
        if (board.boardSlug) slugsForBoard.add(String(board.boardSlug));
      }
    }
    if (String(dashboard.boardId) === bid) {
      for (const c of (dashboard as any).fileColumns || []) allowed.add(String(c));
      if ((dashboard as any).boardSlug) slugsForBoard.add(String((dashboard as any).boardSlug));
    }
  }
  // File columns the admin allowed on dashboard widgets sourced from this board.
  for (const dashboard of userDashboards) {
    const widgets = (dashboard as any).widgetsConfig?.widgets || [];
    for (const w of widgets) {
      if (w?.boardSlug && slugsForBoard.has(String(w.boardSlug))) {
        for (const c of w.fileColumns || []) allowed.add(String(c));
      }
    }
  }
  return allowed;
}

export type ItemAccessResult =
  | {
      ok: true;
      session: StakeholderSession;
      apiKey: string;
      clientId: string;
      itemBoardId: string;
      userDashboards: any[];
      itemAssets: { id: string }[];
    }
  | { ok: false; status: number; error: string };

/**
 * Resolve and authorize a stakeholder's access to a Monday item.
 * Verifies session, resolves the owning client (multi-client fallback), and runs
 * board-level + row-level access checks. Returns the decrypted apiKey + context.
 */
export async function resolveStakeholderItemAccess(
  request: NextRequest,
  itemId: string
): Promise<ItemAccessResult> {
  const session = await verifyStakeholderSession(request);
  if (!session.valid) {
    return { ok: false, status: 401, error: session.error || 'Unauthorized' };
  }

  if (!itemId || !sanitizeNumericId(itemId)) {
    return { ok: false, status: 400, error: 'itemId parameter is required' };
  }

  const { clientId, userRole, userId } = session;
  if (!clientId) {
    return { ok: false, status: 403, error: 'No client association found' };
  }

  // Multi-client users (company_admin, attorney) may own the item under a different client.
  const clientIdsToTry = [clientId];
  const availableClients: any[] = session.availableClients || [];
  for (const ac of availableClients) {
    const acId = ac.clientId || ac.id || ac;
    if (acId && acId !== clientId && !clientIdsToTry.includes(acId)) {
      clientIdsToTry.push(acId);
    }
  }

  // Company-inherited providers/non-providers don't carry availableClients, but they
  // inherit access to their external company's linked clients — add those so files on a
  // company board owned by another client (e.g. OneTree Health) resolve correctly.
  if (userRole === 'provider' || userRole === 'non_provider' || userRole === 'non-provider') {
    const companyClientIds = await getUserCompanyLinkedClientIds(userId, (session as any).companyId);
    for (const cid of companyClientIds) {
      if (cid && !clientIdsToTry.includes(cid)) clientIdsToTry.push(cid);
    }
  }

  let resolvedApiKey = '';
  let resolvedClientId = '';
  let resolvedUserDashboards: any[] = [];
  let resolvedItemData: any = null;

  for (const tryClientId of clientIdsToTry) {
    const cDoc = await adminDb.collection('clients').doc(tryClientId).get();
    if (!cDoc.exists) continue;
    const cData = cDoc.data();
    const encKey = cData?.mondayConfig?.apiKey;
    if (!encKey) continue;

    const tryApiKey = decryptApiKey(encKey);
    try {
      const mergedQuery = `query { items(ids: [${itemId}]) { board { id } assets { id } } }`;
      const mergedRes = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': tryApiKey },
        body: JSON.stringify({ query: mergedQuery }),
      });
      const mergedData = await mergedRes.json();
      const itemData = mergedData?.data?.items?.[0];
      if (itemData) {
        // EFFECTIVE dashboards (role-based + per-user/company custom config),
        // same resolution the board view uses.
        resolvedUserDashboards = await resolveEffectiveUserDashboards(cData, {
          userRole: userRole || '',
          userId: userId || '',
          clientId: tryClientId,
        });
        resolvedApiKey = tryApiKey;
        resolvedClientId = tryClientId;
        resolvedItemData = itemData;
        break;
      }
    } catch {
      continue;
    }
  }

  if (!resolvedItemData) {
    return { ok: false, status: 403, error: 'Access denied' };
  }

  const itemBoardId = String(resolvedItemData.board?.id || '');

  try {
    // Board-level check
    const authorizedBoardIds = getAuthorizedBoardIds(resolvedUserDashboards);
    if (itemBoardId && authorizedBoardIds.size > 0 && !authorizedBoardIds.has(itemBoardId)) {
      return { ok: false, status: 403, error: 'Access denied' };
    }

    // Row-level check
    if (itemBoardId) {
      const hasRowAccess = await verifyPatientAccess({
        apiKey: resolvedApiKey,
        patientId: itemId,
        patientBoardId: itemBoardId,
        userDashboards: resolvedUserDashboards,
        session: { userRole: userRole || '', userId: userId || '', email: session.email },
      });
      if (!hasRowAccess) {
        return { ok: false, status: 403, error: 'Access denied' };
      }
    }
  } catch {
    return { ok: false, status: 403, error: 'Access denied' };
  }

  return {
    ok: true,
    session,
    apiKey: resolvedApiKey,
    clientId: resolvedClientId,
    itemBoardId,
    userDashboards: resolvedUserDashboards,
    itemAssets: resolvedItemData.assets || [],
  };
}
