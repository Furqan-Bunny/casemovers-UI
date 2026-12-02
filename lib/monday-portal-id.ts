import { adminDb } from '@/lib/firebase-admin';
import { decryptApiKey } from '@/lib/decrypt-api-key';

/**
 * Clear the CaseMoversPortalID column on a Monday Contact/Company Directory item.
 *
 * Called when a portal user or company is PERMANENTLY deleted, so the portal ID that was
 * generated on invite is removed from the practice's directory board. The Monday row itself
 * is kept — only the portal-id column value is emptied.
 *
 * The invite flow stores `mondayItemId` + `mondayBoardId` on the record but NOT the
 * portal-id column id, so we re-resolve that column here by title (same match the
 * contact-directory route uses).
 *
 * Best-effort: never throws. Returns true if the column was cleared, false otherwise
 * (missing config, no portal-id column, or a Monday error). Deletion must not fail on this.
 */
export async function clearMondayPortalId(
  clientId: string,
  mondayBoardId: string | null | undefined,
  mondayItemId: string | null | undefined
): Promise<boolean> {
  if (!clientId || !mondayBoardId || !mondayItemId) return false;

  try {
    const clientDoc = await adminDb.collection('clients').doc(clientId).get();
    if (!clientDoc.exists) return false;

    const mondayConfig = clientDoc.data()?.mondayConfig;
    if (!mondayConfig?.apiKey) return false;

    const apiKey = decryptApiKey(mondayConfig.apiKey);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: apiKey,
      'API-Version': '2024-01',
    };

    // Resolve the portal-id column on the board by title (mirrors the directory route).
    const colsQuery = `query { boards(ids: [${mondayBoardId}]) { columns { id title } } }`;
    const colsRes = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: colsQuery }),
    });
    const colsData = await colsRes.json();
    if (colsData.errors) {
      console.error('[clearMondayPortalId] failed to read board columns:', colsData.errors);
      return false;
    }

    const columns = colsData.data?.boards?.[0]?.columns || [];
    const portalIdColumn = columns.find((col: any) => {
      const normalized = String(col.title || '').toLowerCase().replace(/[_\-\s]/g, '');
      const raw = String(col.title || '').toLowerCase();
      return (
        normalized.includes('casemoversportalid') ||
        normalized.includes('portalid') ||
        normalized.includes('caseportal') ||
        raw === 'portal id' ||
        raw === 'casemover id'
      );
    });

    if (!portalIdColumn) {
      console.warn(`[clearMondayPortalId] no portal-id column found on board ${mondayBoardId}`);
      return false;
    }

    // Empty the column value (keeps the row, removes only the portal id).
    const mutation = `mutation {
      change_simple_column_value(
        board_id: ${mondayBoardId},
        item_id: ${mondayItemId},
        column_id: "${portalIdColumn.id}",
        value: ""
      ) { id }
    }`;

    const res = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: mutation }),
    });
    const data = await res.json();
    if (data.errors) {
      console.error('[clearMondayPortalId] failed to clear column:', data.errors);
      return false;
    }

    return true;
  } catch (err) {
    console.error('[clearMondayPortalId] error:', err);
    return false;
  }
}
