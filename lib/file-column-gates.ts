/**
 * File-column visibility gates.
 *
 * A gate hides a file column's files — for BOTH display and download — unless a sibling
 * status column on the SAME item equals one of the configured required values. Example:
 * hide the "Bill" file until "Bill Approved" = "Approved". The appointment row still shows;
 * only the files on the gated column are withheld.
 *
 * Configured per board in the user's dashboard config as
 *   BoardConfig.fileColumnGates = { [fileColumnId]: { gateColumnId, requiredValues } }.
 *
 * This module is used in two places:
 *  - Display routes (board / stream / patient / widgets): blank gated file columns so the
 *    user never sees the file link (see applyFileColumnGatesToItems / gateBoardItems).
 *  - The file download routes: hard-block the asset with 403 (see isFileColumnGatedForItem).
 */
import { matchColumnValue } from './monday-query-helpers';

export interface FileColumnGate {
  gateColumnId: string;
  requiredValues: string[];
}

/** Marker attached to a gated (withheld) file column value so the client can render a
 *  "Pending approval" placeholder instead of an empty cell. */
export const GATED_MARKER = '_gated';

/** Sentinel assetId used for the injected "Pending approval" placeholder file. Non-numeric
 *  so the download routes' numeric-id validation rejects it outright. */
export const GATED_PLACEHOLDER_ASSET_ID = '__gated__';

// Read + validate the gates off a board config. Only fully-configured gates (a gate column
// plus at least one required value) are returned.
export function getFileColumnGates(boardConfig: any): Record<string, FileColumnGate> {
  const raw = boardConfig?.fileColumnGates;
  const out: Record<string, FileColumnGate> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [fileColId, gate] of Object.entries<any>(raw)) {
    if (gate && gate.gateColumnId && Array.isArray(gate.requiredValues) && gate.requiredValues.length > 0) {
      out[String(fileColId)] = { gateColumnId: String(gate.gateColumnId), requiredValues: gate.requiredValues.map(String) };
    }
  }
  return out;
}

export function boardHasFileColumnGates(boardConfig: any): boolean {
  return Object.keys(getFileColumnGates(boardConfig)).length > 0;
}

// The distinct status column ids referenced by a board's gates (columns we must have a
// value for in order to evaluate the gates).
export function getGateColumnIds(boardConfig: any): string[] {
  const gates = getFileColumnGates(boardConfig);
  return Array.from(new Set(Object.values(gates).map((g) => g.gateColumnId)));
}

// Does a given file column value pass the gate on this item? `gateCv` is the item's
// column value for the gate column. Missing value => does NOT pass (withheld until approved).
function gatePasses(gate: FileColumnGate, gateCv: any): boolean {
  if (!gateCv) return false;
  return gate.requiredValues.some((v) => matchColumnValue(gateCv, v));
}

/**
 * Blank any gated file columns on the given items IN PLACE. Requires each item's
 * `column_values` to already contain the gate columns (use fetchGateColumnValues first if
 * they may be missing). A withheld file column has its `value`/`text` cleared and a
 * `_gated` marker set so the client can show "Pending approval".
 */
export function applyFileColumnGatesToItems(items: any[], boardConfig: any): void {
  const gates = getFileColumnGates(boardConfig);
  const fileColIds = Object.keys(gates);
  if (fileColIds.length === 0 || !Array.isArray(items)) return;

  for (const item of items) {
    const cvs: any[] = item?.column_values || [];
    for (const fileColId of fileColIds) {
      const gate = gates[fileColId];
      const gateCv = cvs.find((c) => String(c.id) === String(gate.gateColumnId));
      if (gatePasses(gate, gateCv)) continue;
      const fileCv = cvs.find((c) => String(c.id) === String(fileColId));
      if (fileCv) {
        fileCv.value = null;
        fileCv.text = '';
        (fileCv as any)[GATED_MARKER] = true;
      }
    }
  }
}

// Fetch just the gate columns' values for a set of item ids, returning
// { [itemId]: column_values[] }. Batches item ids in groups of 100 with an explicit
// `limit: 100` (root items(ids:[...]) silently caps at 25 without it).
export async function fetchGateColumnValues(
  apiKey: string,
  itemIds: string[],
  gateColumnIds: string[]
): Promise<Record<string, any[]>> {
  const result: Record<string, any[]> = {};
  if (!itemIds.length || !gateColumnIds.length) return result;

  const idsFragment = gateColumnIds.map((id) => `"${id}"`).join(', ');
  const cvFragment = `column_values(ids: [${idsFragment}]) { id type text value ... on StatusValue { label } ... on DropdownValue { values { id label } } ... on MirrorValue { display_value } ... on BoardRelationValue { display_value linked_item_ids } }`;

  for (let i = 0; i < itemIds.length; i += 100) {
    const batch = itemIds.slice(i, i + 100);
    const query = `query { items(ids: [${batch.join(',')}], limit: 100) { id ${cvFragment} } }`;
    try {
      const res = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: apiKey, 'API-Version': '2024-01' },
        body: JSON.stringify({ query }),
      });
      const json = await res.json();
      for (const it of json?.data?.items || []) {
        result[String(it.id)] = it.column_values || [];
      }
    } catch {
      // On failure, leave those items without gate values → gate fails closed (files withheld).
    }
  }
  return result;
}

/**
 * One-call display enforcement for a route. Returns a NEW items array (does not mutate the
 * input items or their column_values — important because callers may pass cached objects):
 *  1. Ensures gate columns are present (supplementally fetching them if a fetch path
 *     dropped them), so the gate can be evaluated.
 *  2. Blanks gated file columns (adds a `_gated` marker for the client placeholder).
 *  3. Strips any gate columns that were fetched only for gating (not in the user's visible
 *     columns) so they don't leak to the client.
 * No-op (returns the same array) when the board has no gates. Fails closed: an item with no
 * resolvable gate value has its gated file columns withheld.
 */
export async function gateBoardItems(
  items: any[],
  boardConfig: any,
  apiKey: string
): Promise<any[]> {
  const gates = getFileColumnGates(boardConfig);
  const fileColIds = Object.keys(gates);
  if (fileColIds.length === 0 || !Array.isArray(items) || items.length === 0) return items;

  const gateColumnIds = getGateColumnIds(boardConfig);

  // Supplementally fetch gate columns for items missing at least one gate value.
  const missingIds = items
    .filter((it) => {
      const cvs: any[] = it?.column_values || [];
      return gateColumnIds.some((gc) => !cvs.some((c) => String(c.id) === String(gc)));
    })
    .map((it) => String(it.id));

  let fetched: Record<string, any[]> = {};
  if (missingIds.length > 0) {
    fetched = await fetchGateColumnValues(apiKey, missingIds, gateColumnIds);
  }

  const visible = new Set((boardConfig?.visibleColumns || []).map((c: string) => String(c)));
  const stripIds = new Set(gateColumnIds.filter((gc) => !visible.has(String(gc))));

  return items.map((item) => {
    const baseCvs: any[] = item?.column_values || [];
    const extra = fetched[String(item.id)] || [];
    const existingIds = new Set(baseCvs.map((c) => String(c.id)));
    const mergedCvs = [...baseCvs, ...extra.filter((c: any) => !existingIds.has(String(c.id)))];

    // Which file columns are withheld on this item?
    const blankFileCols = new Set<string>();
    for (const fileColId of fileColIds) {
      const gate = gates[fileColId];
      const gateCv = mergedCvs.find((c) => String(c.id) === String(gate.gateColumnId));
      if (!gatePasses(gate, gateCv)) blankFileCols.add(String(fileColId));
    }

    const outCvs = mergedCvs
      .filter((c) => !stripIds.has(String(c.id)))
      .map((c) => {
        if (!blankFileCols.has(String(c.id))) return c;
        // Withhold the real files. If the column HAD files, show a single "Pending approval"
        // placeholder (so the viewer knows a bill exists but isn't released yet); if it was
        // empty, keep it empty ("-"). The real assets are never included, and the download
        // routes block them independently.
        let hadFiles = false;
        if (c.value && c.value !== 'null') {
          try {
            hadFiles = (JSON.parse(c.value)?.files || []).length > 0;
          } catch {
            hadFiles = false;
          }
        }
        if (hadFiles) {
          return {
            ...c,
            value: JSON.stringify({ files: [{ assetId: GATED_PLACEHOLDER_ASSET_ID, name: 'Pending approval', gatedPlaceholder: true }] }),
            text: '',
            [GATED_MARKER]: true,
          };
        }
        return { ...c, value: null, text: '', [GATED_MARKER]: true };
      });

    return { ...item, column_values: outCvs };
  });
}

/**
 * Download-side check: is `fileColumnId` gated (withheld) for this item, given the item's
 * column values? Returns true when the file must be BLOCKED. Used by the file routes.
 * When the file column has no gate, returns false (allowed).
 */
export function isFileColumnGatedForItem(
  boardConfig: any,
  fileColumnId: string,
  itemColumnValues: any[]
): boolean {
  const gates = getFileColumnGates(boardConfig);
  const gate = gates[String(fileColumnId)];
  if (!gate) return false;
  const gateCv = (itemColumnValues || []).find((c) => String(c.id) === String(gate.gateColumnId));
  return !gatePasses(gate, gateCv);
}

/**
 * Download-side hard block. Given the gates that apply to an item's board, decide whether a
 * specific asset must be withheld: it is blocked when the asset lives in a GATED file column
 * whose gate is not satisfied on this item. Assets in non-gated columns (or in gated columns
 * whose gate passes) are allowed. Fetches the item's gated-file-column + gate-column values
 * in a single Monday query. Fails closed on fetch error (blocks) only for gated columns.
 *
 * Returns true => BLOCK the download (respond 403).
 */
export async function isAssetDownloadGated(
  apiKey: string,
  itemId: string,
  assetId: string,
  gates: Record<string, FileColumnGate>
): Promise<boolean> {
  const fileColIds = Object.keys(gates);
  if (fileColIds.length === 0) return false;

  const gateColIds = Array.from(new Set(Object.values(gates).map((g) => g.gateColumnId)));
  const wantedColIds = Array.from(new Set([...fileColIds, ...gateColIds]));
  const idsFragment = wantedColIds.map((id) => `"${id}"`).join(', ');
  const query = `query { items(ids: [${itemId}], limit: 1) { column_values(ids: [${idsFragment}]) { id type text value ... on StatusValue { label } ... on DropdownValue { values { id label } } ... on MirrorValue { display_value } ... on BoardRelationValue { display_value linked_item_ids } } } }`;

  let cvs: any[] = [];
  try {
    const res = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: apiKey, 'API-Version': '2024-01' },
      body: JSON.stringify({ query }),
    });
    const json = await res.json();
    cvs = json?.data?.items?.[0]?.column_values || [];
  } catch {
    cvs = [];
  }

  // Find which gated file column (if any) holds this asset.
  for (const fileColId of fileColIds) {
    const fileCv = cvs.find((c) => String(c.id) === String(fileColId));
    let assetInThisCol = false;
    if (fileCv?.value && fileCv.value !== 'null') {
      try {
        const files = JSON.parse(fileCv.value)?.files || [];
        assetInThisCol = files.some((f: any) => String(f.assetId) === String(assetId));
      } catch {
        assetInThisCol = false;
      }
    }
    if (!assetInThisCol) continue;

    // The asset lives in this gated column — the gate must pass to allow it.
    const gate = gates[fileColId];
    const gateCv = cvs.find((c) => String(c.id) === String(gate.gateColumnId));
    return !gatePasses(gate, gateCv); // block when the gate is not satisfied
  }

  // Asset not found in any gated file column (e.g. we couldn't read the column, or it's an
  // ungated column) — do not block here; the route's own ownership check governs.
  return false;
}

/**
 * Given the set of the user's effective dashboards and a board id, find the file columns
 * that are gated on that board and, for each, the gate column + required values. Used by
 * the download routes (which resolve the board config, not a single boardConfig object).
 * Returns a merged map across all matching board configs.
 */
export function collectFileColumnGatesForBoard(userDashboards: any[], boardId: string): Record<string, FileColumnGate> {
  const merged: Record<string, FileColumnGate> = {};
  const bid = String(boardId);
  for (const dashboard of userDashboards || []) {
    for (const board of dashboard?.boards || []) {
      if (String(board.boardId) === bid) {
        Object.assign(merged, getFileColumnGates(board));
      }
    }
    if (String((dashboard as any)?.boardId) === bid) {
      Object.assign(merged, getFileColumnGates(dashboard));
    }
  }
  return merged;
}
