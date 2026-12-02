/**
 * Helpers to resolve a practice's (client's) Contact/Company Directory boards on
 * Monday.com **deterministically**.
 *
 * Background: a client's Monday API key can see many boards across multiple
 * workspaces, and several of them can share the exact name "Contact Directory" /
 * "Company Directory". Picking the first name match (`boards.find(...)`) is
 * therefore unreliable — it can grab a board from a different practice/workspace.
 *
 * These helpers scope the search to the practice's OWN workspace (derived from the
 * boards configured for that client), so a same-named board from another workspace
 * is never picked by mistake. If the workspace can't be determined, they fall back
 * to the legacy global name search.
 */

const MONDAY_API = 'https://api.monday.com/v2';

export interface DirectoryBoard {
  id: string;
  name: string;
}

async function mondayQuery(apiKey: string, query: string): Promise<any> {
  const res = await fetch(MONDAY_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query }),
  });
  return res.json();
}

/**
 * Derive the practice's Monday.com workspace id from its configured boards.
 * Returns null if it can't be determined (caller should fall back to a global search).
 */
export async function getPracticeWorkspaceId(apiKey: string, mondayConfig: any): Promise<string | null> {
  const ids: string[] = [];

  // New format: selectedBoards: [{ boardId, boardName, workspace }]
  for (const b of (mondayConfig?.selectedBoards || [])) {
    if (b?.boardId) ids.push(String(b.boardId));
  }
  // Legacy format: boards: { purpose: boardId }
  if (ids.length === 0 && mondayConfig?.boards && typeof mondayConfig.boards === 'object') {
    for (const v of Object.values(mondayConfig.boards)) {
      if (v) ids.push(String(v));
    }
  }

  if (ids.length === 0) return null;

  try {
    const data = await mondayQuery(apiKey, `query { boards(ids: [${ids[0]}]) { workspace { id } } }`);
    const wsId = data?.data?.boards?.[0]?.workspace?.id;
    return wsId ? String(wsId) : null;
  } catch {
    return null;
  }
}

function matchBoard(boards: any[], type: 'contact' | 'company'): DirectoryBoard | null {
  const active = (boards || []).filter((b: any) => b?.state === 'active');

  // Exact name match first ("Contact Directory" / "Company Directory")
  let board = active.find((b: any) => b.name.toLowerCase() === `${type} directory`);

  // Then a normalized partial match, excluding subitem/duplicate boards
  if (!board) {
    board = active.find((b: any) => {
      const name = b.name.toLowerCase();
      if (name.includes('subitem') || name.includes('duplicate')) return false;
      const normalized = name.replace(/[_\-\s]/g, '');
      return normalized.includes(`${type}directory`) || normalized.includes(`${type}dir`);
    });
  }

  return board ? { id: String(board.id), name: board.name } : null;
}

/**
 * Resolve the correct directory board for a practice.
 * Prefers boards scoped to the practice's own workspace so that other same-named
 * boards (from other workspaces) are never picked by mistake.
 */
export async function resolveDirectoryBoard(
  apiKey: string,
  type: 'contact' | 'company',
  workspaceId: string | null
): Promise<DirectoryBoard | null> {
  // 1. Scoped to the practice's workspace (deterministic)
  if (workspaceId) {
    try {
      const scoped = await mondayQuery(
        apiKey,
        `query { boards(workspace_ids: [${workspaceId}], limit: 200) { id name state } }`
      );
      const match = matchBoard(scoped?.data?.boards || [], type);
      if (match) return match;
    } catch {
      // fall through to global search
    }
  }

  // 2. Fallback: global search (legacy behaviour)
  try {
    const all = await mondayQuery(apiKey, `query { boards(limit: 200) { id name state } }`);
    return matchBoard(all?.data?.boards || [], type);
  } catch {
    return null;
  }
}
