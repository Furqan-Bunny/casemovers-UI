/**
 * Pre-warm internal user dashboard cache on login.
 * Runs as fire-and-forget after session creation so data is ready
 * when the internal user navigates to the dashboard.
 *
 * Unlike attorneys who see filtered patients, internal users see ALL patients,
 * so we use full board fetch with skipMirrorData for speed.
 */
import { adminDb } from '@/lib/firebase-admin';
import { cache, cacheKeys } from '@/lib/cache';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { fetchAllBoardItems } from '@/lib/monday-query-helpers';

export async function prewarmInternalUserCache(
  clientId: string,
  userId: string
): Promise<void> {
  const startTime = Date.now();
  console.log(`[prewarm-internal] Starting pre-warm for internal user ${userId}, client ${clientId}`);

  try {
    // Get client document
    const clientDoc = await adminDb.collection('clients').doc(clientId).get();
    if (!clientDoc.exists) {
      console.log(`[prewarm-internal] Client ${clientId} not found, skipping`);
      return;
    }

    const clientData = clientDoc.data();
    const encryptedApiKey = clientData?.mondayConfig?.apiKey;
    if (!encryptedApiKey) {
      console.log(`[prewarm-internal] No API key for client ${clientId}, skipping`);
      return;
    }

    // Get user's custom config or role-based config
    const internalUserDoc = await adminDb.collection('internalUsers').doc(userId).get();
    let boardConfig: any = null;
    let boardId: string | null = null;

    if (internalUserDoc.exists) {
      const userData = internalUserDoc.data();
      const customConfig = userData?.customDashboardConfig;

      if (customConfig?.enabled && customConfig?.boards) {
        // User has custom config
        const caseManagementBoard = customConfig.boards.find(
          (b: any) => b.boardSlug === 'case-management' && b.enabled
        );
        if (caseManagementBoard) {
          boardConfig = caseManagementBoard;
          boardId = caseManagementBoard.boardId;
        }
      }
    }

    // Fallback to role-based config if no custom config
    if (!boardId) {
      const dashboardConfigs = clientData?.dashboardConfigs || [];
      // Internal users might use 'internal_user' or 'medical_practice' role configs
      const userDashboards = dashboardConfigs.filter((config: any) =>
        (config.userRole === 'internal_user' || config.userRole === 'medical_practice') &&
        config.isActive === true
      );

      for (const dashboard of userDashboards) {
        const board = dashboard.boards?.find((b: any) => b.boardSlug === 'case-management');
        if (board) {
          boardConfig = board;
          boardId = board.boardId;
          break;
        }
      }
    }

    if (!boardId) {
      console.log(`[prewarm-internal] No case-management board found for client ${clientId}, skipping`);
      return;
    }

    // Check if full-board cache already exists
    const cacheKey = cacheKeys.board(clientId, boardId);
    const existingCache = await cache.get(cacheKey);
    if (existingCache) {
      console.log(`[prewarm-internal] Cache already warm for board ${boardId}, skipping`);
      return;
    }

    // Fetch full board with skipMirrorData for speed
    console.log(`[prewarm-internal] Fetching board ${boardId} with skipMirrorData...`);
    const apiKey = decryptApiKey(encryptedApiKey);

    const result = await fetchAllBoardItems({
      apiKey,
      boardId,
      skipMirrorData: true,
      onProgress: (fetched, total) => {
        if (fetched % 500 === 0) {
          console.log(`[prewarm-internal] Progress: ${fetched}/${total} items`);
        }
      }
    });

    // Cache full board (10 min TTL)
    const fullBoardData = {
      ...result.boardInfo,
      items: result.items
    };
    await cache.set(cacheKey, fullBoardData, 600);

    console.log(`[prewarm-internal] Complete: ${result.items.length} patients cached in ${Date.now() - startTime}ms`);
  } catch (err: any) {
    console.error(`[prewarm-internal] Failed for client ${clientId}:`, err.message);
  }
}
