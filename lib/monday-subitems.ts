// Subitem column support.
//
// Monday subitems live in a separate auto-created "Subitems of <board>" board, so the
// parent board's `columns` never include subitem fields. These helpers (a) discover the
// subitem board's columns and (b) fold each parent item's subitem values up onto the
// parent as SYNTHETIC column_values whose id is `subitem__<originalColumnId>`.
//
// With that convention the rest of the app treats subitem columns exactly like normal
// parent columns — visible-column selection, the board display filter, and table
// rendering all work unchanged because they key off column ids in `column_values`.

export const SUBITEM_PREFIX = 'subitem__';

export function isSubitemColumnId(id: string): boolean {
  return typeof id === 'string' && id.startsWith(SUBITEM_PREFIX);
}

export function stripSubitemPrefix(id: string): string {
  return id.startsWith(SUBITEM_PREFIX) ? id.slice(SUBITEM_PREFIX.length) : id;
}

// The subitem columns the user's dashboards show (or filter on) for a parent board, as
// raw subitem column ids. What a user may read on that board's subitems.
export function allowedSubitemColumns(userDashboards: any[], parentBoardId: string): Set<string> {
  const allowed = new Set<string>();
  const collect = (board: any) => {
    if (String(board?.boardId) !== String(parentBoardId)) return;
    for (const c of board.visibleColumns || []) {
      if (isSubitemColumnId(c)) allowed.add(stripSubitemPrefix(c));
    }
    for (const r of board.displayFilter?.rules || []) {
      if (r?.columnId && isSubitemColumnId(r.columnId)) allowed.add(stripSubitemPrefix(r.columnId));
    }
  };
  for (const dashboard of userDashboards || []) {
    collect(dashboard);
    for (const board of dashboard.boards || []) collect(board);
  }
  return allowed;
}

async function mondayQuery(apiKey: string, query: string, attempts = 3): Promise<any | null> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
        body: JSON.stringify({ query }),
      });
      // 429 (rate limit) / 5xx — retry. Other non-OK — give up.
      if (res.status === 429 || res.status >= 500) continue;
      if (!res.ok) return null;
      const data = await res.json();
      // Monday can return a complexity/rate error in the body even with 200 — retry those.
      if (data.errors) {
        const msg = JSON.stringify(data.errors);
        if (/complexity|rate|limit|timeout/i.test(msg) && i < attempts - 1) continue;
        return null;
      }
      return data;
    } catch {
      // network blip — retry
    }
  }
  return null;
}

export interface SubitemColumn {
  id: string;        // prefixed: subitem__<originalId>
  originalId: string;
  title: string;     // prefixed display: "↳ <name>"
  type: string;
  settings?: any;
}

function toSubitemColumns(cols: any[]): SubitemColumn[] {
  return cols
    // Skip the subitem's own "name" and structural columns that aren't useful here.
    .filter((c: any) => c.type !== 'subtasks')
    .map((c: any) => ({
      id: `${SUBITEM_PREFIX}${c.id}`,
      originalId: c.id,
      title: `↳ ${c.title}`,
      type: c.type,
      settings: c.settings_str ? safeParse(c.settings_str) : {},
    }));
}

// Discover the subitem board's columns for a parent board. Returns [] when the board
// has no subitems.
export async function fetchSubitemColumns(apiKey: string, parentBoardId: string): Promise<SubitemColumn[]> {
  // The parent's subitems column names its subitems board in settings_str.boardIds, so
  // this works whether or not any items have subitems yet.
  const viaSettings = await mondayQuery(apiKey, `query {
    boards(ids: [${parentBoardId}]) { columns(types: [subtasks]) { id settings_str } }
  }`);
  const subtasksCol = viaSettings?.data?.boards?.[0]?.columns?.[0];
  const subBoardId = subtasksCol?.settings_str ? safeParse(subtasksCol.settings_str)?.boardIds?.[0] : null;
  if (subBoardId) {
    const data = await mondayQuery(apiKey, `query { boards(ids: [${subBoardId}]) { columns { id title type settings_str } } }`);
    const cols = data?.data?.boards?.[0]?.columns;
    if (Array.isArray(cols) && cols.length > 0) return toSubitemColumns(cols);
  }

  // Fallback: read it off the first items that have subitems.
  const query = `query {
    boards(ids: [${parentBoardId}]) {
      items_page(limit: 50) {
        items { subitems { board { id columns { id title type settings_str } } } }
      }
    }
  }`;
  const data = await mondayQuery(apiKey, query);
  const items = data?.data?.boards?.[0]?.items_page?.items || [];
  for (const item of items) {
    const sub = item?.subitems?.[0];
    const cols = sub?.board?.columns;
    if (Array.isArray(cols) && cols.length > 0) return toSubitemColumns(cols);
  }
  return [];
}

function safeParse(s: string): any {
  try { return JSON.parse(s); } catch { return {}; }
}

// Attach synthetic `subitem__<colId>` column_values to each parent item by joining the
// matching column's text across that item's subitems. `neededOriginalColIds` are the
// RAW subitem column ids (prefix already stripped). Non-fatal: on any error the items
// are returned unchanged.
export async function attachSubitemColumnValues(
  apiKey: string,
  items: any[],
  neededOriginalColIds: string[],
  cache?: Record<string, Record<string, string>>
): Promise<any[]> {
  if (!Array.isArray(items) || items.length === 0 || neededOriginalColIds.length === 0) return items;

  const itemIds = items.map(i => i.id).filter(Boolean);
  if (itemIds.length === 0) return items;

  // Map itemId -> { originalColId -> joined text }. When a persistent `cache` is passed
  // (e.g. across progressive partials), reuse it and only fetch items not already resolved.
  const valuesByItem: Record<string, Record<string, string>> = cache || {};
  const idsToFetch = itemIds.filter(id => !(String(id) in valuesByItem));

  // Monday's items(ids:) with nested subitems can silently DROP items when the batch is
  // large, so keep batches small to ensure every parent item is returned.
  const colIdsJson = JSON.stringify(neededOriginalColIds);
  const BATCH = 25;
  for (let i = 0; i < idsToFetch.length; i += BATCH) {
    const batch = idsToFetch.slice(i, i + BATCH);
    const query = `query {
      items(ids: [${batch.join(',')}]) {
        id
        subitems {
          column_values(ids: ${colIdsJson}) { id text value type }
        }
      }
    }`;
    const data = await mondayQuery(apiKey, query);
    const resItems = data?.data?.items || [];
    if (resItems.length < batch.length) {
      console.warn(`[subitems] batch returned ${resItems.length}/${batch.length} items (some dropped by Monday)`);
    }
    for (const it of resItems) {
      const perCol: Record<string, string[]> = {};
      for (const sub of it.subitems || []) {
        for (const cv of sub.column_values || []) {
          let txt = '';
          if (cv.type === 'file') {
            // File columns: the source of truth is the files array, NOT text — Monday can
            // keep a stale file URL in `text` after a file is removed (which would make an
            // empty bill look non-empty). Only count actual files.
            if (cv.value && cv.value !== 'null') {
              try {
                const parsed = JSON.parse(cv.value);
                if (Array.isArray(parsed?.files) && parsed.files.length > 0) {
                  txt = parsed.files.map((f: any) => f.name).filter(Boolean).join(', ') || 'file';
                }
              } catch { /* not a file value */ }
            }
          } else {
            txt = (cv.text || '').trim();
          }
          if (!txt) continue;
          (perCol[cv.id] = perCol[cv.id] || []).push(txt);
        }
      }
      const joined: Record<string, string> = {};
      for (const colId of neededOriginalColIds) {
        joined[colId] = (perCol[colId] || []).join(', ');
      }
      valuesByItem[String(it.id)] = joined;
    }
  }

  // Fold the joined values onto each parent item as synthetic column_values.
  return items.map(item => {
    const joined = valuesByItem[String(item.id)];
    if (!joined) return item;
    const synthetic = neededOriginalColIds.map(colId => ({
      id: `${SUBITEM_PREFIX}${colId}`,
      text: joined[colId] || '',
      value: null,
      type: 'text',
    }));
    return { ...item, column_values: [...(item.column_values || []), ...synthetic] };
  });
}
