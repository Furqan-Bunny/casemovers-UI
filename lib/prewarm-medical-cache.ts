/**
 * Pre-warm medical user dashboard cache on login.
 * Runs as fire-and-forget after session creation so data is ready
 * when the medical user navigates to the dashboard.
 *
 * Medical users see patients related to their practice,
 * so we use full board fetch with skipMirrorData for speed.
 */
import { adminDb } from '@/lib/firebase-admin';
import { cache, cacheKeys } from '@/lib/cache';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { fetchAllBoardItems } from '@/lib/monday-query-helpers';

export async function prewarmMedicalCache(
  clientId: string,
  userId: string
): Promise<void> {
  const startTime = Date.now();
  console.log(`[prewarm-medical] Starting pre-warm for medical user ${userId}, client ${clientId}`);

  try {
    // Get client document
    const clientDoc = await adminDb.collection('clients').doc(clientId).get();
    if (!clientDoc.exists) {
      console.log(`[prewarm-medical] Client ${clientId} not found, skipping`);
      return;
    }

    const clientData = clientDoc.data();
    const encryptedApiKey = clientData?.mondayConfig?.apiKey;
    if (!encryptedApiKey) {
      console.log(`[prewarm-medical] No API key for client ${clientId}, skipping`);
      return;
    }

    // Get medical user's custom config or role-based config
    const medicalUserDoc = await adminDb.collection('medicalUsers').doc(userId).get();
    let boardConfig: any = null;
    let boardId: string | null = null;

    if (medicalUserDoc.exists) {
      const userData = medicalUserDoc.data();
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
      // Medical users use 'medical_practice' role configs
      const medicalDashboards = dashboardConfigs.filter((config: any) =>
        config.userRole === 'medical_practice' &&
        config.isActive === true
      );

      for (const dashboard of medicalDashboards) {
        const board = dashboard.boards?.find((b: any) => b.boardSlug === 'case-management');
        if (board) {
          boardConfig = board;
          boardId = board.boardId;
          break;
        }
      }
    }

    if (!boardId) {
      console.log(`[prewarm-medical] No case-management board found for client ${clientId}, skipping`);
      return;
    }

    // Check if full-board cache already exists
    const cacheKey = cacheKeys.board(clientId, boardId);
    const existingCache = await cache.get(cacheKey);
    if (existingCache) {
      console.log(`[prewarm-medical] Cache already warm for board ${boardId}, skipping`);
      return;
    }

    // Fetch full board with skipMirrorData for speed
    console.log(`[prewarm-medical] Fetching board ${boardId} with skipMirrorData...`);
    const apiKey = decryptApiKey(encryptedApiKey);

    const result = await fetchAllBoardItems({
      apiKey,
      boardId,
      skipMirrorData: true,
      onProgress: (fetched, total) => {
        if (fetched % 500 === 0) {
          console.log(`[prewarm-medical] Progress: ${fetched}/${total} items`);
        }
      }
    });

    // Cache full board (10 min TTL)
    const fullBoardData = {
      ...result.boardInfo,
      items: result.items
    };
    await cache.set(cacheKey, fullBoardData, 600);

    // Also set overview cache so dashboard overview requests get a cache hit
    const overviewCacheKey = `overview:${clientId}:${boardId}`;
    await cache.set(overviewCacheKey, fullBoardData, 300);

    console.log(`[prewarm-medical] Complete: ${result.items.length} patients cached in ${Date.now() - startTime}ms`);
  } catch (err: any) {
    console.error(`[prewarm-medical] Failed for client ${clientId}:`, err.message);
  }
}
