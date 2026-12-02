/**
 * Pre-warm attorney dashboard cache on login.
 * Runs as fire-and-forget after session creation so data is ready
 * when the attorney navigates to the dashboard.
 */
import { adminDb } from '@/lib/firebase-admin';
import { cache, cacheKeys } from '@/lib/cache';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { fetchItemsByColumnValue } from '@/lib/monday-query-helpers';

export async function prewarmAttorneyCases(
  availableClients: { clientId: string; clientName: string }[],
  userEmail: string
): Promise<void> {
  const startTime = Date.now();
  console.log(`[prewarm] Starting pre-warm for attorney with ${availableClients.length} client(s)`);

  const promises = availableClients.map(async (client) => {
    const clientStart = Date.now();
    try {
      // Check if per-user cache already exists (skip if warm)
      // We need boardId first, so get config
      const clientDoc = await adminDb.collection('clients').doc(client.clientId).get();
      if (!clientDoc.exists) {
        console.log(`[prewarm] Client ${client.clientId} not found, skipping`);
        return;
      }

      const clientData = clientDoc.data();
      const encryptedApiKey = clientData?.mondayConfig?.apiKey;
      if (!encryptedApiKey) {
        console.log(`[prewarm] No API key for client ${client.clientId}, skipping`);
        return;
      }

      // Find board config for case-management
      const dashboardConfigs = clientData?.dashboardConfigs || [];
      const userDashboards = dashboardConfigs.filter((config: any) =>
        config.userRole === 'attorney' && config.isActive === true
      );

      let boardConfig: any = null;
      let boardId: string | null = null;

      for (const dashboard of userDashboards) {
        const board = dashboard.boards?.find((b: any) => b.boardSlug === 'case-management');
        if (board) {
          boardConfig = board;
          boardId = board.boardId;
          break;
        }
      }

      if (!boardConfig || !boardId) {
        console.log(`[prewarm] No case-management board for client ${client.clientId}, skipping`);
        return;
      }

      const filterColumnId = boardConfig.filterConfig?.filterColumnId;
      if (boardConfig.filterConfig?.filterType !== 'match_user_email' || !filterColumnId) {
        console.log(`[prewarm] No email filter for client ${client.clientId}, skipping`);
        return;
      }

      // Check if cache is already warm
      const userCacheKey = cacheKeys.userBoard(client.clientId, boardId, userEmail);
      const existingCache = await cache.get(userCacheKey);
      if (existingCache) {
        console.log(`[prewarm] Cache already warm for client ${client.clientId}, skipping`);
        return;
      }

      // Check if attorney mapping exists (2hr TTL)
      const mapKey = cacheKeys.attorneyMap(client.clientId, boardId, userEmail);
      const existingMapping = await cache.get(mapKey);
      if (existingMapping) {
        console.log(`[prewarm] Attorney mapping exists for client ${client.clientId}, skipping`);
        return;
      }

      // Run optimized query
      const apiKey = decryptApiKey(encryptedApiKey);
      const result = await fetchItemsByColumnValue({
        apiKey,
        boardId,
        columnId: filterColumnId,
        columnValue: userEmail
      });

      // Cache per-user result (5 min TTL)
      await cache.set(userCacheKey, {
        id: result.boardInfo.id,
        name: result.boardInfo.name,
        description: result.boardInfo.description,
        state: result.boardInfo.state,
        columns: result.boardInfo.columns,
        items: result.items
      }, 300);

      // Store attorney mapping (2 hour TTL)
      await cache.set(mapKey, {
        patientIds: result.items.map((item: any) => item.id),
        boardColumns: result.boardInfo.columns,
        boardId: result.boardInfo.id,
        boardName: result.boardInfo.name,
        boardDescription: result.boardInfo.description,
        boardState: result.boardInfo.state,
        createdAt: Date.now()
      }, 7200);

      console.log(`[prewarm] Client ${client.clientId}: ${result.items.length} patients cached in ${Date.now() - clientStart}ms`);
    } catch (err: any) {
      console.error(`[prewarm] Failed for client ${client.clientId}:`, err.message);
    }
  });

  await Promise.all(promises);
  console.log(`[prewarm] Complete in ${Date.now() - startTime}ms`);
}
