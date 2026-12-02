/**
 * On-upload status actions.
 *
 * When a portal user uploads a file to a configured file column, the portal automatically
 * sets a status column on the same item to a configured value — replacing the need for a
 * Monday automation. Configured per board in the dashboard config as
 *   BoardConfig.fileUploadStatusActions = { [fileColumnId]: { statusColumnId, statusValue } }.
 *
 * Used by the file upload route to apply the status change right after a successful upload.
 */

export interface FileUploadStatusAction {
  statusColumnId: string;
  statusValue: string;
}

function readActions(boardConfig: any): Record<string, FileUploadStatusAction> {
  const raw = boardConfig?.fileUploadStatusActions;
  const out: Record<string, FileUploadStatusAction> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [fileColId, a] of Object.entries<any>(raw)) {
    if (a && a.statusColumnId && a.statusValue) {
      out[String(fileColId)] = { statusColumnId: String(a.statusColumnId), statusValue: String(a.statusValue) };
    }
  }
  return out;
}

/**
 * Resolve the on-upload status action for a specific file column on a board, across the
 * user's effective dashboards. Returns the FIRST matching action, or null.
 */
export function getUploadStatusAction(
  userDashboards: any[],
  boardId: string,
  fileColumnId: string
): FileUploadStatusAction | null {
  const bid = String(boardId);
  const cid = String(fileColumnId);
  for (const dashboard of userDashboards || []) {
    for (const board of dashboard?.boards || []) {
      if (String(board.boardId) === bid) {
        const action = readActions(board)[cid];
        if (action) return action;
      }
    }
    if (String((dashboard as any)?.boardId) === bid) {
      const action = readActions(dashboard)[cid];
      if (action) return action;
    }
  }
  return null;
}
