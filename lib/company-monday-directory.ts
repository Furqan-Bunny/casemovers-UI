/**
 * Keeps an external company's item in each linked practice's Monday.com "Company Directory"
 * stamped with the company's CaseMoversPortalID.
 *
 * Case/contact visibility for a company is matched through that portal ID (see
 * lib/row-level-access.ts), so every practice the company is linked to needs its own
 * directory item carrying the ID — otherwise that practice's boards show the company nothing.
 *
 * Safety: an item that already carries ANOTHER company's portal ID is never overwritten
 * while that company still exists — two companies would otherwise share each other's cases.
 * A portal ID that belongs to no company any more (company deleted) is treated as stale.
 *
 * All Monday calls are best-effort: failures are reported in the result, never thrown.
 */
import { adminDb } from '@/lib/firebase-admin';
import { decryptApiKey } from '@/lib/decrypt-api-key';
import { getPracticeWorkspaceId, resolveDirectoryBoard } from '@/lib/monday-directory-boards';

const MONDAY_API = 'https://api.monday.com/v2';
const PAGE_LIMIT = 500;
const MAX_PAGES = 20;

export type DirectorySyncResult = {
  clientId: string;
  clientName: string;
  status: 'synced' | 'conflict' | 'skipped';
  mondayItemId?: string;
  boardId?: string;
  created?: boolean;
  // status === 'conflict': the company whose portal ID is already on the item
  conflictCompanyName?: string;
  // status === 'skipped': why nothing was written
  reason?: string;
};

async function mondayRequest(apiKey: string, query: string, variables?: Record<string, any>): Promise<any> {
  const res = await fetch(MONDAY_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: apiKey, 'API-Version': '2024-01' },
    body: JSON.stringify(variables ? { query, variables } : { query }),
  });
  return res.json();
}

async function getClientApiKey(clientId: string): Promise<{ apiKey: string; mondayConfig: any } | null> {
  const clientDoc = await adminDb.collection('clients').doc(clientId).get();
  if (!clientDoc.exists) return null;
  const mondayConfig = clientDoc.data()?.mondayConfig;
  if (!mondayConfig?.apiKey) return null;
  try {
    return { apiKey: decryptApiKey(mondayConfig.apiKey), mondayConfig };
  } catch {
    return null;
  }
}

function isPortalIdColumn(title: string): boolean {
  const t = String(title || '').toLowerCase().replace(/[_\-\s]/g, '');
  return t.includes('casemoversportalid') || t.includes('portalid') || t.includes('caseportal');
}

// Name of the company that currently owns `portalId`, or null when no company has it
// (stale ID left behind by a deleted company).
async function portalIdOwner(portalId: string): Promise<string | null> {
  const snap = await adminDb.collection('externalCompanies')
    .where('caseMoversPortalId', '==', portalId)
    .limit(1)
    .get();
  if (snap.empty) return null;
  return snap.docs[0].data()?.companyName || portalId;
}

// Decide whether `ourPortalId` may be written over the item's current value.
async function checkWritable(currentValue: string, ourPortalId: string): Promise<{ ok: boolean; owner?: string }> {
  const current = (currentValue || '').trim();
  if (!current || current === ourPortalId) return { ok: true };
  const owner = await portalIdOwner(current);
  return owner ? { ok: false, owner } : { ok: true };
}

async function writePortalId(apiKey: string, boardId: string, itemId: string, columnId: string, portalId: string): Promise<boolean> {
  const data = await mondayRequest(
    apiKey,
    `mutation ($board: ID!, $item: ID!, $column: String!, $value: String!) {
      change_simple_column_value(board_id: $board, item_id: $item, column_id: $column, value: $value) { id }
    }`,
    { board: String(boardId), item: String(itemId), column: columnId, value: portalId }
  );
  if (data?.errors) {
    console.error('[company-directory] write portal id error:', data.errors);
    return false;
  }
  return true;
}

/**
 * Stamp the portal ID onto a directory item the admin explicitly picked
 * (create-company form). Verifies the item is on the given board and isn't
 * already owned by another company.
 */
export async function stampSelectedDirectoryItem(params: {
  clientId: string;
  clientName: string;
  mondayItemId: string;
  mondayBoardId: string;
  portalIdColumnId: string;
  caseMoversPortalId: string;
}): Promise<DirectorySyncResult> {
  const { clientId, clientName, mondayItemId, mondayBoardId, portalIdColumnId, caseMoversPortalId } = params;
  const base = { clientId, clientName };
  try {
    const creds = await getClientApiKey(clientId);
    if (!creds) return { ...base, status: 'skipped', reason: 'Monday is not configured for this practice' };

    const data = await mondayRequest(
      creds.apiKey,
      `query ($ids: [ID!], $cols: [String!]) { items(ids: $ids) { id board { id } column_values(ids: $cols) { text } } }`,
      { ids: [String(mondayItemId)], cols: [portalIdColumnId] }
    );
    const item = data?.data?.items?.[0];
    if (data?.errors || !item) return { ...base, status: 'skipped', reason: 'Selected Monday item could not be read' };
    if (String(item.board?.id) !== String(mondayBoardId)) {
      return { ...base, status: 'skipped', reason: 'Selected Monday item is not on that practice\'s Company Directory' };
    }

    const writable = await checkWritable(item.column_values?.[0]?.text || '', caseMoversPortalId);
    if (!writable.ok) {
      return { ...base, status: 'conflict', mondayItemId: String(mondayItemId), boardId: String(mondayBoardId), conflictCompanyName: writable.owner };
    }

    const ok = await writePortalId(creds.apiKey, mondayBoardId, mondayItemId, portalIdColumnId, caseMoversPortalId);
    return ok
      ? { ...base, status: 'synced', mondayItemId: String(mondayItemId), boardId: String(mondayBoardId), created: false }
      : { ...base, status: 'skipped', reason: 'Monday rejected the update' };
  } catch (err) {
    console.error('[company-directory] stampSelectedDirectoryItem failed:', err);
    return { ...base, status: 'skipped', reason: 'Monday request failed' };
  }
}

/**
 * Ensure the company has an item in this practice's Company Directory carrying its portal ID:
 * reuse an item with the same name (case-insensitive), else create one, then write the ID.
 */
export async function ensureCompanyItemInDirectory(params: {
  clientId: string;
  clientName: string;
  companyName: string;
  caseMoversPortalId: string;
}): Promise<DirectorySyncResult> {
  const { clientId, clientName, companyName, caseMoversPortalId } = params;
  const base = { clientId, clientName };
  try {
    if (!companyName || !caseMoversPortalId) return { ...base, status: 'skipped', reason: 'Missing company name or portal ID' };
    const creds = await getClientApiKey(clientId);
    if (!creds) return { ...base, status: 'skipped', reason: 'Monday is not configured for this practice' };
    const { apiKey, mondayConfig } = creds;

    const workspaceId = await getPracticeWorkspaceId(apiKey, mondayConfig);
    const companyBoard = await resolveDirectoryBoard(apiKey, 'company', workspaceId);
    if (!companyBoard) return { ...base, status: 'skipped', reason: 'No Company Directory board found' };

    const colData = await mondayRequest(apiKey, `query ($ids: [ID!]) { boards(ids: $ids) { columns { id title } } }`, { ids: [companyBoard.id] });
    if (colData?.errors) return { ...base, status: 'skipped', reason: 'Company Directory could not be read' };
    const portalIdColumn = (colData?.data?.boards?.[0]?.columns || []).find((c: any) => isPortalIdColumn(c.title));
    // Without a portal-ID column there is nothing to match on, so don't create an item.
    if (!portalIdColumn) return { ...base, status: 'skipped', reason: 'Company Directory has no CaseMoversPortalID column' };

    // Find an item with the same name, paging through the whole board.
    const target = companyName.trim().toLowerCase();
    let match: { id: string; portal: string } | null = null;
    let page = await mondayRequest(
      apiKey,
      `query ($ids: [ID!], $cols: [String!], $limit: Int!) {
        boards(ids: $ids) { items_page(limit: $limit) { cursor items { id name column_values(ids: $cols) { text } } } }
      }`,
      { ids: [companyBoard.id], cols: [portalIdColumn.id], limit: PAGE_LIMIT }
    );
    let itemsPage = page?.data?.boards?.[0]?.items_page;
    for (let i = 0; itemsPage && i < MAX_PAGES; i++) {
      const hit = (itemsPage.items || []).find((it: any) => String(it.name || '').trim().toLowerCase() === target);
      if (hit) {
        match = { id: String(hit.id), portal: hit.column_values?.[0]?.text || '' };
        break;
      }
      if (!itemsPage.cursor) break;
      page = await mondayRequest(
        apiKey,
        `query ($cursor: String!, $cols: [String!], $limit: Int!) {
          next_items_page(cursor: $cursor, limit: $limit) { cursor items { id name column_values(ids: $cols) { text } } }
        }`,
        { cursor: itemsPage.cursor, cols: [portalIdColumn.id], limit: PAGE_LIMIT }
      );
      itemsPage = page?.data?.next_items_page;
    }
    if (page?.errors) return { ...base, status: 'skipped', reason: 'Company Directory could not be read' };

    let itemId: string;
    let created = false;
    if (match) {
      const writable = await checkWritable(match.portal, caseMoversPortalId);
      if (!writable.ok) {
        return { ...base, status: 'conflict', mondayItemId: match.id, boardId: companyBoard.id, conflictCompanyName: writable.owner };
      }
      itemId = match.id;
    } else {
      const createData = await mondayRequest(
        apiKey,
        `mutation ($board: ID!, $name: String!) { create_item(board_id: $board, item_name: $name) { id } }`,
        { board: companyBoard.id, name: companyName.trim() }
      );
      const newId = createData?.data?.create_item?.id;
      if (createData?.errors || !newId) {
        console.error('[company-directory] create_item error:', createData?.errors);
        return { ...base, status: 'skipped', reason: 'Could not create the Monday item' };
      }
      itemId = String(newId);
      created = true;
    }

    const ok = await writePortalId(apiKey, companyBoard.id, itemId, portalIdColumn.id, caseMoversPortalId);
    return ok
      ? { ...base, status: 'synced', mondayItemId: itemId, boardId: companyBoard.id, created }
      : { ...base, status: 'skipped', mondayItemId: itemId, boardId: companyBoard.id, created, reason: 'Monday rejected the update' };
  } catch (err) {
    console.error('[company-directory] ensureCompanyItemInDirectory failed:', err);
    return { ...base, status: 'skipped', reason: 'Monday request failed' };
  }
}

// One-line, admin-facing summary of directory sync results (for toasts / logs).
export function describeDirectorySync(results: DirectorySyncResult[]): string {
  return results.map(r => {
    if (r.status === 'synced') return `${r.clientName}: Monday synced${r.created ? ' (new item created)' : ''}`;
    if (r.status === 'conflict') return `${r.clientName}: NOT synced — Monday item belongs to ${r.conflictCompanyName}`;
    return `${r.clientName}: NOT synced (${r.reason || 'unknown'})`;
  }).join('; ');
}
