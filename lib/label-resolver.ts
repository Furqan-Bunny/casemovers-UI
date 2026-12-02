// Central display-label resolver for board & column renaming.
//
// Renaming is purely cosmetic: all filters, edits, queries and cascades key off the
// real Monday column IDs / board slugs. These helpers ONLY decide what text to show.
//
// Priority: custom (per-user) override → global (per-role/client) override → real Monday name.

interface LabelSource {
  boardLabel?: string;
  columnLabels?: Record<string, string>;
}

/**
 * Resolve the display name for a board.
 * @param mondayName  The real board name from Monday (fallback).
 * @param globalCfg   The per-role/client board config (global override), if any.
 * @param customCfg   The per-user board config (custom override), if any. Wins over global.
 */
export function resolveBoardLabel(
  mondayName: string,
  globalCfg?: LabelSource | null,
  customCfg?: LabelSource | null
): string {
  const custom = customCfg?.boardLabel?.trim();
  if (custom) return custom;
  const global = globalCfg?.boardLabel?.trim();
  if (global) return global;
  return mondayName || '';
}

/**
 * Resolve the display name for a single column.
 * @param columnId    The Monday column ID.
 * @param mondayTitle The real column title from Monday (fallback).
 * @param globalCfg   The per-role/client board config (global override), if any.
 * @param customCfg   The per-user board config (custom override), if any. Wins over global.
 */
export function resolveColumnLabel(
  columnId: string,
  mondayTitle: string,
  globalCfg?: LabelSource | null,
  customCfg?: LabelSource | null
): string {
  const custom = customCfg?.columnLabels?.[columnId]?.trim();
  if (custom) return custom;
  const global = globalCfg?.columnLabels?.[columnId]?.trim();
  if (global) return global;
  return mondayTitle || '';
}

/**
 * Build board/column rename maps for a whole client from its dashboardConfigs.
 * Custom Reports select Monday boards directly (not via a dashboard config), so they
 * resolve admin renames by boardId across all of the client's role-based configs.
 * First-seen label wins when multiple configs rename the same board/column.
 *
 * @returns { boardLabels: { [boardId]: label }, columnLabels: { [boardId]: { [colId]: label } } }
 */
export function buildClientRenameMaps(dashboardConfigs: any[]): {
  boardLabels: Record<string, string>;
  columnLabels: Record<string, Record<string, string>>;
} {
  const boardLabels: Record<string, string> = {};
  const columnLabels: Record<string, Record<string, string>> = {};
  for (const cfg of dashboardConfigs || []) {
    for (const board of cfg?.boards || []) {
      const bid = board?.boardId != null ? String(board.boardId) : '';
      if (!bid) continue;
      if (board.boardLabel && !boardLabels[bid]) {
        boardLabels[bid] = board.boardLabel;
      }
      if (board.columnLabels && Object.keys(board.columnLabels).length > 0) {
        // First-seen wins: existing entries override the newly spread ones
        columnLabels[bid] = { ...board.columnLabels, ...(columnLabels[bid] || {}) };
      }
    }
  }
  return { boardLabels, columnLabels };
}

/**
 * Build a quick { columnId: displayName } map for all columns on a board,
 * applying the override priority. Useful for render layers that have a list of
 * Monday columns and want resolved titles in one pass.
 */
export function buildColumnLabelMap(
  columns: Array<{ id: string; title?: string; name?: string }>,
  globalCfg?: LabelSource | null,
  customCfg?: LabelSource | null
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const col of columns) {
    const mondayTitle = col.title ?? col.name ?? '';
    map[col.id] = resolveColumnLabel(col.id, mondayTitle, globalCfg, customCfg);
  }
  return map;
}
