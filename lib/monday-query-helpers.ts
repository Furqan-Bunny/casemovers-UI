/**
 * Monday.com Query Helpers
 *
 * Shared library for optimized Monday.com GraphQL queries.
 * Uses items_page_by_column_values for filtered fetching (when supported)
 * with automatic fallback to full fetch + client-side filtering.
 */

// Shared column_values fragment for all Monday.com item queries
const COLUMN_VALUES_FRAGMENT = `
  column_values {
    id
    text
    value
    type
    ... on MirrorValue {
      display_value
    }
    ... on BoardRelationValue {
      display_value
      linked_item_ids
      linked_items {
        id
        name
      }
    }
  }
`;

const BOARD_FIELDS = `
  id
  name
  description
  state
  items_count
  columns {
    id
    title
    type
    description
    settings_str
  }
`;

export interface BoardInfo {
  id: string;
  name: string;
  description: string;
  state: string;
  columns: any[];
}

export interface FetchByColumnValueResult {
  items: any[];
  boardInfo: BoardInfo;
  usedOptimizedQuery: boolean;
}

export interface FetchAllResult {
  items: any[];
  boardInfo: BoardInfo;
  totalItemsCount: number;
}

/**
 * Match email helper - checks if column value contains user email.
 * Case-insensitive, substring matching.
 */
export function matchEmail(columnValue: any, userEmail: string): boolean {
  if (!columnValue) return false;

  let columnEmail = '';

  if (columnValue.display_value) {
    columnEmail = columnValue.display_value.toLowerCase();
  } else if (columnValue.text) {
    columnEmail = columnValue.text.toLowerCase();
  } else if (columnValue.value) {
    try {
      const parsed = JSON.parse(columnValue.value);
      if (typeof parsed === 'string') {
        columnEmail = parsed.toLowerCase();
      } else if (parsed.text) {
        columnEmail = parsed.text.toLowerCase();
      }
    } catch (e) {
      // Ignore parse errors
    }
  }

  if (!columnEmail || columnEmail.trim() === '') return false;
  return columnEmail.includes(userEmail) || userEmail.includes(columnEmail);
}

/**
 * Match a column value against a fixed admin-configured value (match_column_value filter).
 * Handles status / dropdown (label text) and plain text/number columns.
 * Exact, case-insensitive match.
 */
export function matchColumnValue(columnValue: any, target: string): boolean {
  if (!columnValue || target == null) return false;
  const want = String(target).trim().toLowerCase();
  if (want === '') return false;

  // Mirror & board_relation columns expose their value via display_value
  // (a comma-separated list of linked item / mirrored names), not via .text.
  const displayValue = (columnValue.display_value || '').trim().toLowerCase();
  if (displayValue) {
    if (displayValue === want) return true;
    // display_value can be a comma-separated list of linked items
    if (displayValue.split(',').some((part: string) => part.trim() === want)) return true;
  }

  // board_relation also returns the linked items directly
  if (Array.isArray(columnValue.linked_items)) {
    if (columnValue.linked_items.some((li: any) => String(li?.name || '').trim().toLowerCase() === want)) return true;
  }

  // Display text covers status/dropdown labels and most text columns
  const text = (columnValue.text || '').trim().toLowerCase();
  if (text && text === want) return true;

  // Fallback: parse the raw value JSON (status label / dropdown chosen values)
  if (columnValue.value) {
    try {
      const parsed = JSON.parse(columnValue.value);
      if (typeof parsed === 'string' && parsed.trim().toLowerCase() === want) return true;
      if (parsed?.label && String(parsed.label).trim().toLowerCase() === want) return true;
      if (Array.isArray(parsed?.chosenValues)) {
        if (parsed.chosenValues.some((c: any) => String(c?.name || '').trim().toLowerCase() === want)) return true;
      }
    } catch {
      // Ignore parse errors
    }
  }
  return false;
}

/**
 * Extract linked item IDs from a set of items' board_relation column values.
 */
export function extractLinkedItemIds(
  items: any[],
  relationColumnId: string
): string[] {
  const ids = new Set<string>();
  for (const item of items) {
    const col = item.column_values?.find((cv: any) => cv.id === relationColumnId);
    if (col?.linked_item_ids && Array.isArray(col.linked_item_ids)) {
      for (const id of col.linked_item_ids) {
        ids.add(String(id));
      }
    }
  }
  return Array.from(ids);
}

// Column types that items_page_by_column_values supports
const SUPPORTED_FILTER_COLUMN_TYPES = new Set([
  'text', 'email', 'phone', 'status', 'dropdown', 'numbers',
  'numeric', 'date', 'long_text', 'country', 'link', 'color'
]);

/**
 * Fetch items from a Monday.com board filtered by a column value at the API level.
 * Uses items_page_by_column_values (root-level query) for supported column types.
 * Uses next_items_page for cursor-based pagination on subsequent pages.
 *
 * Falls back to fetchAllBoardItems() + client-side filter if:
 * - The filter column is a mirror/lookup/formula type (unsupported)
 * - The API returns an error
 */
export async function fetchItemsByColumnValue(params: {
  apiKey: string;
  boardId: string;
  columnId: string;
  columnValue: string;
  onProgress?: (fetched: number, stage: string) => void;
}): Promise<FetchByColumnValueResult> {
  const { apiKey, boardId, columnId, columnValue, onProgress } = params;

  // Mirror/lookup/formula columns are NOT supported by items_page_by_column_values
  // or query_params. Use lightweight two-phase scan instead:
  // Phase 1: Scan all items fetching ONLY the filter column (very small payload)
  // Phase 2: Fetch full data for only the matched items by ID
  if (columnId.startsWith('lookup_') || columnId.startsWith('mirror_') || columnId.startsWith('formula_')) {
    console.log(`[monday-query] Column ${columnId} is mirror/lookup/formula type - using lightweight scan`);
    try {
      return await lightweightFilterAndFetch(params);
    } catch (err: any) {
      console.warn(`[monday-query] Lightweight scan failed for ${columnId}: ${err.message}, falling back to full fetch`);
      return fallbackFetch(apiKey, boardId, columnId, columnValue, onProgress);
    }
  }

  try {
    let allItems: any[] = [];
    let cursor: string | null = null;
    let boardInfo: BoardInfo | null = null;

    // First query: fetch board metadata + filtered items in one call
    // items_page_by_column_values is a ROOT-LEVEL query in Monday.com API, not a Board field
    const firstQuery = `
      query {
        boards(ids: [${boardId}]) {
          ${BOARD_FIELDS}
        }
        items_page_by_column_values(
          board_id: ${boardId}
          limit: 500
          columns: [{ column_id: "${columnId}", column_values: ["${columnValue}"] }]
        ) {
          cursor
          items {
            id
            name
            created_at
            updated_at
            state
            ${COLUMN_VALUES_FRAGMENT}
          }
        }
      }
    `;

    const firstResponse = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
        'API-Version': '2024-01',
      },
      body: JSON.stringify({ query: firstQuery })
    });

    if (!firstResponse.ok) {
      throw new Error(`Monday.com API error: ${firstResponse.status}`);
    }

    const firstData = await firstResponse.json();

    if (firstData.errors) {
      const errorMsg = firstData.errors[0]?.message || '';
      console.warn(`[monday-query] items_page_by_column_values error for board ${boardId}, column ${columnId}:`, firstData.errors);
      throw new Error(`OPTIMIZED_QUERY_FAILED: ${errorMsg}`);
    }

    console.log(`[monday-query] Query response for board ${boardId}: boards count = ${firstData.data?.boards?.length || 0}`);

    // Extract board info
    const board = firstData.data?.boards?.[0];
    if (!board) {
      console.error(`[monday-query] Board not found. API response:`, JSON.stringify(firstData, null, 2));
      throw new Error(`Board not found (ID: ${boardId}). API returned: ${JSON.stringify(firstData.data?.boards || 'no boards array')}`);
    }

    boardInfo = {
      id: board.id,
      name: board.name,
      description: board.description,
      state: board.state,
      columns: board.columns
    };

    // Check column type - if unsupported, fall back before processing results
    const filterColumn = board.columns.find((c: any) => c.id === columnId);
    if (filterColumn && !SUPPORTED_FILTER_COLUMN_TYPES.has(filterColumn.type)) {
      console.log(`[monday-query] Column ${columnId} type "${filterColumn.type}" not supported by items_page_by_column_values`);
      throw new Error(`UNSUPPORTED_COLUMN_TYPE: ${filterColumn.type}`);
    }

    // Extract items from first page
    const firstPage = firstData.data?.items_page_by_column_values;
    if (!firstPage) {
      throw new Error('items_page_by_column_values returned no data');
    }

    allItems = firstPage.items || [];
    cursor = firstPage.cursor;

    onProgress?.(allItems.length, `Found ${allItems.length} matching items...`);

    // Fetch remaining pages using next_items_page (Monday.com's cursor pagination for root queries)
    while (cursor) {
      const nextQuery = `
        query {
          next_items_page(limit: 500, cursor: "${cursor}") {
            cursor
            items {
              id
              name
              created_at
              updated_at
              state
              ${COLUMN_VALUES_FRAGMENT}
            }
          }
        }
      `;

      const nextResponse = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': apiKey,
          'API-Version': '2024-01',
        },
        body: JSON.stringify({ query: nextQuery })
      });

      if (!nextResponse.ok) {
        throw new Error(`Monday.com API error: ${nextResponse.status}`);
      }

      const nextData = await nextResponse.json();

      if (nextData.errors) {
        throw new Error(nextData.errors[0].message);
      }

      const nextPage = nextData.data?.next_items_page;
      if (!nextPage) break;

      allItems = allItems.concat(nextPage.items || []);
      cursor = nextPage.cursor;

      onProgress?.(allItems.length, `Found ${allItems.length} matching items...`);
    }

    console.log(`[monday-query] Optimized query returned ${allItems.length} items for column ${columnId}="${columnValue}"`);
    return { items: allItems, boardInfo: boardInfo!, usedOptimizedQuery: true };

  } catch (error: any) {
    console.warn(`[monday-query] Optimized query failed (${error.message}), falling back to full fetch`);
    return fallbackFetch(apiKey, boardId, columnId, columnValue, onProgress);
  }
}

/**
 * Lightweight two-phase scan for mirror/lookup columns.
 *
 * Phase 1: Scan ALL items but fetch ONLY the filter column (tiny payload per item).
 *   - 4500 items with 1 column each ≈ 50KB per page vs 2.5MB with all columns
 *   - Same 9 API calls but each responds 10-30x faster
 *
 * Phase 2: Fetch full data for ONLY the matched items by ID.
 *   - ~50 matching items = 1 API call with full column data
 *
 * Total data transfer: ~700KB instead of ~22MB for a full fetch.
 */
async function lightweightFilterAndFetch(params: {
  apiKey: string;
  boardId: string;
  columnId: string;
  columnValue: string;
  onProgress?: (fetched: number, stage: string) => void;
}): Promise<FetchByColumnValueResult> {
  const { apiKey, boardId, columnId, columnValue, onProgress } = params;

  // Step 0: Fetch board metadata (tiny call, includes settings_str for mirror parsing)
  onProgress?.(0, 'Analyzing board structure...');
  const metaQuery = `query { boards(ids: [${boardId}]) { ${BOARD_FIELDS} } }`;
  const metaRes = await fetch('https://api.monday.com/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
    body: JSON.stringify({ query: metaQuery })
  });
  if (!metaRes.ok) throw new Error(`Monday.com API error: ${metaRes.status}`);
  const metaJson = await metaRes.json();
  if (metaJson.errors) throw new Error(metaJson.errors[0].message);
  const board = metaJson.data?.boards?.[0];
  if (!board) throw new Error('Board not found');

  const boardInfo: BoardInfo = {
    id: board.id,
    name: board.name,
    description: board.description,
    state: board.state,
    columns: board.columns
  };

  // ========================================
  // MIRROR BYPASS: Parse mirror settings → query source board → filter by relation
  // Same approach that brought dashboard from 60s to 5s
  // ========================================
  const filterColumn = board.columns.find((c: any) => c.id === columnId);
  if (filterColumn?.settings_str) {
    try {
      const mirrorSettings = JSON.parse(filterColumn.settings_str);
      let relationColumnId: string | null = null;
      let sourceBoardId: string | null = null;
      let sourceColumnId: string | null = null;

      // Parse mirror settings: relation_column is { "col_id": true }, displayed_linked_columns is { "boardId": ["col"] }
      if (mirrorSettings.relation_column && typeof mirrorSettings.relation_column === 'object') {
        relationColumnId = Object.keys(mirrorSettings.relation_column)[0] || null;
      }
      if (mirrorSettings.displayed_linked_columns && typeof mirrorSettings.displayed_linked_columns === 'object') {
        const entries = Object.entries(mirrorSettings.displayed_linked_columns);
        if (entries.length > 0) {
          sourceBoardId = String(entries[0][0]);
          const colArr = entries[0][1] as string[];
          sourceColumnId = Array.isArray(colArr) && colArr.length > 0 ? colArr[0] : null;
        }
      }

      if (sourceBoardId && sourceColumnId && relationColumnId) {
        console.log(`[monday-query] Mirror bypass: source board=${sourceBoardId}, col=${sourceColumnId}, relation=${relationColumnId}`);
        onProgress?.(0, 'Querying source board...');

        // Step 1: Query source board for email match (fast, 1 API call)
        const srcQuery = `
          query {
            items_page_by_column_values(
              board_id: ${sourceBoardId}
              limit: 500
              columns: [{ column_id: "${sourceColumnId}", column_values: ["${columnValue}"] }]
            ) {
              cursor
              items { id }
            }
          }
        `;
        const srcRes = await fetch('https://api.monday.com/v2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
          body: JSON.stringify({ query: srcQuery })
        });
        if (!srcRes.ok) throw new Error(`Source API ${srcRes.status}`);
        const srcJson = await srcRes.json();
        if (srcJson.errors) throw new Error(srcJson.errors[0].message);
        const sourceItemIds = (srcJson.data?.items_page_by_column_values?.items || []).map((i: any) => i.id);
        console.log(`[monday-query] Mirror bypass: ${sourceItemIds.length} source items found`);

        if (sourceItemIds.length === 0) {
          return { items: [], boardInfo, usedOptimizedQuery: true };
        }

        // Step 2: Use query_params to filter by relation column (1 API call)
        onProgress?.(0, 'Filtering by relation...');
        const sourceIdInts = sourceItemIds.map((id: string) => parseInt(id, 10));
        const qpQuery = `
          query {
            boards(ids: [${boardId}]) {
              id
              items_page(limit: 500, query_params: {
                rules: [{
                  column_id: "${relationColumnId}",
                  compare_value: [${sourceIdInts.join(',')}]
                }]
              }) {
                cursor
                items {
                  id
                  name
                  created_at
                  updated_at
                  state
                  ${COLUMN_VALUES_FRAGMENT}
                }
              }
            }
          }
        `;
        const qpRes = await fetch('https://api.monday.com/v2', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
          body: JSON.stringify({ query: qpQuery })
        });
        if (!qpRes.ok) throw new Error(`query_params API ${qpRes.status}`);
        const qpJson = await qpRes.json();
        if (qpJson.errors) throw new Error(qpJson.errors[0].message);

        let allItems = qpJson.data?.boards?.[0]?.items_page?.items || [];
        let qpCursor = qpJson.data?.boards?.[0]?.items_page?.cursor;

        while (qpCursor) {
          const nextQuery = `
            query {
              next_items_page(limit: 500, cursor: "${qpCursor}") {
                cursor
                items { id name created_at updated_at state ${COLUMN_VALUES_FRAGMENT} }
              }
            }
          `;
          const nextRes = await fetch('https://api.monday.com/v2', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
            body: JSON.stringify({ query: nextQuery })
          });
          if (!nextRes.ok) break;
          const nextJson = await nextRes.json();
          if (nextJson.errors) break;
          allItems = allItems.concat(nextJson.data?.next_items_page?.items || []);
          qpCursor = nextJson.data?.next_items_page?.cursor;
        }

        console.log(`[monday-query] Mirror bypass SUCCESS: ${allItems.length} items via query_params`);
        onProgress?.(allItems.length, `Found ${allItems.length} matching patients`);
        return { items: allItems, boardInfo, usedOptimizedQuery: true };
      }
    } catch (bypassErr: any) {
      console.warn(`[monday-query] Mirror bypass failed (${bypassErr.message}), falling back to scan`);
    }
  }

  // ========================================
  // FALLBACK: Slow mirror column scan (only if bypass fails)
  // ========================================
  console.log(`[monday-query] Falling back to mirror column scan for ${columnId}`);
  let scanItems: { id: string; column_values: any[] }[] = [];
  let cursor: string | null = null;

  onProgress?.(0, 'Scanning for your patients...');

  do {
    const cursorClause = cursor ? `, cursor: "${cursor}"` : '';
    const query = `
      query {
        boards(ids: [${boardId}]) {
          id
          items_page(limit: 500${cursorClause}) {
            cursor
            items {
              id
              column_values(ids: ["${columnId}"]) {
                id
                text
                value
                type
                ... on MirrorValue {
                  display_value
                }
              }
            }
          }
        }
      }
    `;

    const response = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
      body: JSON.stringify({ query })
    });

    if (!response.ok) throw new Error(`Monday.com API error: ${response.status}`);
    const data = await response.json();
    if (data.errors) throw new Error(data.errors[0].message);
    const pageBoard = data.data?.boards?.[0];
    if (!pageBoard) throw new Error('Board not found');

    scanItems = scanItems.concat(pageBoard.items_page.items || []);
    cursor = pageBoard.items_page.cursor;

    onProgress?.(scanItems.length, `Scanning... ${scanItems.length} items checked`);
  } while (cursor);

  // Filter to find matching item IDs
  const lowerValue = columnValue.toLowerCase();
  const matchedIds = scanItems
    .filter(item => {
      const cv = item.column_values?.find((c: any) => c.id === columnId);
      return matchEmail(cv, lowerValue);
    })
    .map(item => item.id);

  console.log(`[monday-query] Lightweight scan: ${scanItems.length} scanned, ${matchedIds.length} matched for "${columnValue}"`);

  if (matchedIds.length === 0) {
    return { items: [], boardInfo, usedOptimizedQuery: false };
  }

  // Fetch full data for matched items only
  onProgress?.(0, `Loading ${matchedIds.length} matching patients...`);
  const fullItems = await fetchItemsByIds({
    apiKey,
    itemIds: matchedIds,
    onProgress: (fetched, total) => {
      onProgress?.(fetched, `Loading patient details... ${fetched}/${total}`);
    }
  });

  console.log(`[monday-query] Lightweight scan complete: ${fullItems.length} items with full data`);
  return { items: fullItems, boardInfo, usedOptimizedQuery: true };
}

/**
 * Fallback: fetch all items and filter client-side by column value.
 */
async function fallbackFetch(
  apiKey: string,
  boardId: string,
  columnId: string,
  columnValue: string,
  onProgress?: (fetched: number, stage: string) => void
): Promise<FetchByColumnValueResult> {
  const result = await fetchAllBoardItems({
    apiKey,
    boardId,
    onProgress: (fetched, total, stage) => onProgress?.(fetched, stage)
  });

  // Apply client-side email filter
  const lowerValue = columnValue.toLowerCase();
  const filteredItems = result.items.filter((item: any) => {
    const cv = item.column_values.find((c: any) => c.id === columnId);
    return matchEmail(cv, lowerValue);
  });

  console.log(`[monday-query] Fallback: filtered ${result.items.length} -> ${filteredItems.length} items`);
  return { items: filteredItems, boardInfo: result.boardInfo, usedOptimizedQuery: false };
}

/**
 * Fetch all items from a board using cursor pagination.
 * This is the original behavior, used as fallback and for roles without column-value filtering.
 *
 * @param skipMirrorData - If true, fetch items without MirrorValue display_value (much faster for boards with mirror columns)
 * @param columnIds - If provided, only fetch these specific columns (much faster than fetching all)
 */
export async function fetchAllBoardItems(params: {
  apiKey: string;
  boardId: string;
  skipMirrorData?: boolean;
  columnIds?: string[];
  onProgress?: (fetched: number, total: number, stage: string) => void;
}): Promise<FetchAllResult> {
  const { apiKey, boardId, skipMirrorData = false, columnIds, onProgress } = params;

  // Build column_values fragment based on options
  // If columnIds provided, only fetch those columns (MUCH faster)
  // If skipMirrorData, avoid expensive cross-board lookups
  let columnValuesFragment: string;

  if (columnIds && columnIds.length > 0) {
    // Only fetch specific columns - fastest option
    const idsString = columnIds.map(id => `"${id}"`).join(', ');
    columnValuesFragment = skipMirrorData ? `
      column_values(ids: [${idsString}]) {
        id
        text
        value
        type
        ... on BoardRelationValue {
          display_value
          linked_item_ids
        }
      }
    ` : `
      column_values(ids: [${idsString}]) {
        id
        text
        value
        type
        ... on MirrorValue {
          display_value
        }
        ... on BoardRelationValue {
          display_value
          linked_item_ids
          linked_items {
            id
            name
          }
        }
      }
    `;
  } else if (skipMirrorData) {
    columnValuesFragment = `
      column_values {
        id
        text
        value
        type
        ... on BoardRelationValue {
          display_value
          linked_item_ids
        }
      }
    `;
  } else {
    columnValuesFragment = COLUMN_VALUES_FRAGMENT;
  }

  let allItems: any[] = [];
  let cursor: string | null = null;
  let boardInfo: BoardInfo | null = null;
  let totalItemsCount = 0;

  // First page: fetch board info + items
  const firstQuery = `
    query {
      boards(ids: [${boardId}]) {
        ${BOARD_FIELDS}
        items_page(limit: 500) {
          cursor
          items {
            id
            name
            created_at
            updated_at
            state
            ${columnValuesFragment}
          }
        }
      }
    }
  `;

  const firstResponse = await fetch('https://api.monday.com/v2', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': apiKey,
      'API-Version': '2024-01',
    },
    body: JSON.stringify({ query: firstQuery })
  });

  if (!firstResponse.ok) {
    throw new Error(`Monday.com API error: ${firstResponse.status}`);
  }

  const firstData = await firstResponse.json();
  if (firstData.errors) {
    throw new Error(firstData.errors[0].message);
  }

  const board = firstData.data?.boards?.[0];
  if (!board) {
    throw new Error('Board not found');
  }

  boardInfo = {
    id: board.id,
    name: board.name,
    description: board.description,
    state: board.state,
    columns: board.columns
  };
  totalItemsCount = board.items_count || 0;
  allItems = board.items_page.items || [];
  cursor = board.items_page.cursor;

  onProgress?.(allItems.length, totalItemsCount, `Loading items... ${allItems.length}/${totalItemsCount}`);

  // Subsequent pages: fetch sequentially but with minimal payload
  // Monday.com cursors must be used sequentially (can't parallelize cursor-based pagination)
  while (cursor) {
    const nextQuery = `
      query {
        next_items_page(limit: 500, cursor: "${cursor}") {
          cursor
          items {
            id
            name
            state
            ${columnValuesFragment}
          }
        }
      }
    `;

    const nextResponse = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
        'API-Version': '2024-01',
      },
      body: JSON.stringify({ query: nextQuery })
    });

    if (!nextResponse.ok) {
      throw new Error(`Monday.com API error: ${nextResponse.status}`);
    }

    const nextData = await nextResponse.json();
    if (nextData.errors) {
      throw new Error(nextData.errors[0].message);
    }

    const nextPage = nextData.data?.next_items_page;
    if (!nextPage) break;

    allItems = allItems.concat(nextPage.items || []);
    cursor = nextPage.cursor;

    onProgress?.(allItems.length, totalItemsCount, `Loading items... ${allItems.length}/${totalItemsCount}`);
  }

  if (skipMirrorData) {
    console.log(`[monday-query] Fast fetch (no mirror data): ${allItems.length} items from board ${boardId}`);
  }

  return { items: allItems, boardInfo: boardInfo!, totalItemsCount };
}

/**
 * Fetch specific items by their IDs from Monday.com.
 * Batches into groups of 100 (Monday.com recommendation) and fetches with limited parallelism.
 */
export async function fetchItemsByIds(params: {
  apiKey: string;
  itemIds: string[];
  onProgress?: (fetched: number, total: number) => void;
}): Promise<any[]> {
  const { apiKey, itemIds, onProgress } = params;

  if (itemIds.length === 0) return [];

  // Batch into groups of 100
  const BATCH_SIZE = 100;
  const batches: string[][] = [];
  for (let i = 0; i < itemIds.length; i += BATCH_SIZE) {
    batches.push(itemIds.slice(i, i + BATCH_SIZE));
  }

  const allItems: any[] = [];
  const PARALLEL_LIMIT = 3;

  for (let i = 0; i < batches.length; i += PARALLEL_LIMIT) {
    const batchGroup = batches.slice(i, i + PARALLEL_LIMIT);

    const results = await Promise.all(
      batchGroup.map(async (batch) => {
        // limit: 100 REQUIRED — Monday's root items(ids:...) defaults to 25, silently dropping
        // the rest of a 100-id batch.
        const query = `
          query {
            items(ids: [${batch.join(',')}], limit: 100) {
              id
              name
              created_at
              updated_at
              state
              ${COLUMN_VALUES_FRAGMENT}
            }
          }
        `;

        const response = await fetch('https://api.monday.com/v2', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': apiKey,
            'API-Version': '2024-01',
          },
          body: JSON.stringify({ query })
        });

        if (!response.ok) {
          throw new Error(`Monday.com API error: ${response.status}`);
        }

        const data = await response.json();

        if (data.errors) {
          throw new Error(data.errors[0].message);
        }

        return data.data?.items || [];
      })
    );

    for (const items of results) {
      allItems.push(...items);
    }

    onProgress?.(allItems.length, itemIds.length);
  }

  console.log(`[monday-query] fetchItemsByIds: fetched ${allItems.length} items from ${batches.length} batches`);
  return allItems;
}

/**
 * Lightweight relation scan: scan a board fetching ONLY the board_relation column,
 * find items linked to a specific target item ID, return matched IDs + board metadata.
 *
 * Much faster than fetching all columns for all items:
 * - 5000 items × 1 column ≈ 50KB/page vs 2.5MB/page with all columns
 * - Same number of API calls but 25x less data transferred
 */
export async function lightweightRelationScan(params: {
  apiKey: string;
  boardId: string;
  relationColumnId: string;
  targetItemId: string;
  onProgress?: (scanned: number, stage: string) => void;
}): Promise<{ matchedIds: string[]; boardInfo: BoardInfo }> {
  const { apiKey, boardId, relationColumnId, targetItemId, onProgress } = params;

  let scanItems: { id: string; column_values: any[] }[] = [];
  let cursor: string | null = null;
  let boardInfo: BoardInfo | null = null;
  const targetIdStr = String(targetItemId);

  onProgress?.(0, 'Scanning for linked items...');

  do {
    const cursorClause = cursor ? `, cursor: "${cursor}"` : '';
    const boardFields = !boardInfo ? BOARD_FIELDS : 'id';

    const query = `
      query {
        boards(ids: [${boardId}]) {
          ${boardFields}
          items_page(limit: 500${cursorClause}) {
            cursor
            items {
              id
              column_values(ids: ["${relationColumnId}"]) {
                id
                ... on BoardRelationValue {
                  linked_item_ids
                }
              }
            }
          }
        }
      }
    `;

    const response = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
        'API-Version': '2024-01',
      },
      body: JSON.stringify({ query })
    });

    if (!response.ok) {
      throw new Error(`Monday.com API error: ${response.status}`);
    }

    const data = await response.json();

    if (data.errors) {
      throw new Error(data.errors[0].message);
    }

    const board = data.data?.boards?.[0];
    if (!board) throw new Error('Board not found');

    if (!boardInfo) {
      boardInfo = {
        id: board.id,
        name: board.name,
        description: board.description,
        state: board.state,
        columns: board.columns
      };
    }

    scanItems = scanItems.concat(board.items_page.items || []);
    cursor = board.items_page.cursor;

    onProgress?.(scanItems.length, `Scanning... ${scanItems.length} items checked`);
  } while (cursor);

  // Find items linked to the target
  const matchedIds = scanItems
    .filter(item => {
      const cv = item.column_values?.[0];
      if (!cv?.linked_item_ids || !Array.isArray(cv.linked_item_ids)) return false;
      return cv.linked_item_ids.some((id: any) => String(id) === targetIdStr);
    })
    .map(item => item.id);

  console.log(`[monday-query] lightweightRelationScan: ${scanItems.length} scanned, ${matchedIds.length} linked to item ${targetItemId}`);
  return { matchedIds, boardInfo: boardInfo! };
}

/**
 * Enrich board_relation columns with linked item names.
 *
 * This is an optimized approach:
 * 1. Collect all unique linked_item_ids from all items
 * 2. Fetch those items by ID in a single batch (very fast)
 * 3. Create a name mapping
 * 4. Add display_value to board_relation columns
 *
 * Much faster than fetching display_value for each item in the original query.
 */
export async function enrichBoardRelationNames(params: {
  apiKey: string;
  items: any[];
  columns: any[];
}): Promise<any[]> {
  const { apiKey, items, columns } = params;

  // Find board_relation columns
  const relationColumnIds = columns
    .filter((col: any) => col.type === 'board_relation')
    .map((col: any) => col.id);

  if (relationColumnIds.length === 0) {
    return items; // No board_relation columns, return as-is
  }

  // Collect all unique linked item IDs
  const allLinkedIds = new Set<string>();
  for (const item of items) {
    for (const colId of relationColumnIds) {
      const cv = item.column_values?.find((c: any) => c.id === colId);
      if (cv?.linked_item_ids && Array.isArray(cv.linked_item_ids)) {
        for (const id of cv.linked_item_ids) {
          allLinkedIds.add(String(id));
        }
      }
    }
  }

  if (allLinkedIds.size === 0) {
    return items; // No linked items to resolve
  }

  console.log(`[monday-query] enrichBoardRelationNames: resolving ${allLinkedIds.size} unique linked items`);

  // Fetch linked items by ID (batched, very fast)
  const linkedItemIds = Array.from(allLinkedIds);
  const nameMap = new Map<string, string>();

  // Batch into groups of 100
  const BATCH_SIZE = 100;
  for (let i = 0; i < linkedItemIds.length; i += BATCH_SIZE) {
    const batch = linkedItemIds.slice(i, i + BATCH_SIZE);

    const query = `
      query {
        items(ids: [${batch.join(',')}], limit: 100) {
          id
          name
        }
      }
    `;

    try {
      const response = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': apiKey,
          'API-Version': '2024-01',
        },
        body: JSON.stringify({ query })
      });

      if (response.ok) {
        const data = await response.json();
        const fetchedItems = data.data?.items || [];
        for (const item of fetchedItems) {
          nameMap.set(String(item.id), item.name);
        }
      }
    } catch (error) {
      console.error('[monday-query] Error fetching linked item names:', error);
    }
  }

  console.log(`[monday-query] enrichBoardRelationNames: resolved ${nameMap.size} names`);

  // Enrich items with display_value
  const enrichedItems = items.map(item => ({
    ...item,
    column_values: item.column_values?.map((cv: any) => {
      if (relationColumnIds.includes(cv.id) && cv.linked_item_ids && Array.isArray(cv.linked_item_ids)) {
        const names = cv.linked_item_ids
          .map((id: any) => nameMap.get(String(id)))
          .filter(Boolean);
        return {
          ...cv,
          display_value: names.join(', ') || null
        };
      }
      return cv;
    })
  }));

  return enrichedItems;
}

/**
 * Enrich mirror columns with display values by fetching source data directly.
 *
 * Monday.com's API doesn't always return display_value for MirrorValue columns
 * (especially in items_page queries). This function resolves mirror values by:
 * 1. Parsing mirror column settings to find the source board/column and relation column
 * 2. Collecting linked_item_ids from the relation columns in the fetched items
 * 3. Batch-fetching source items with the needed column values
 * 4. Mapping source column text values back as display_value on the mirror columns
 */
export async function enrichMirrorDisplayValues(params: {
  apiKey: string;
  items: any[];
  columns: any[];
  visibleColumnIds?: string[];
}): Promise<any[]> {
  const { apiKey, items, columns, visibleColumnIds } = params;

  // When a visible-column set is provided, only resolve mirrors that are actually
  // displayed. Resolving hidden mirrors triggers extra source-board fetches whose
  // values get thrown away by the visible-column filter — pure wasted Monday calls.
  const visibleSet = visibleColumnIds && visibleColumnIds.length > 0
    ? new Set(visibleColumnIds)
    : null;

  // Find mirror columns and parse their settings
  const mirrorColumns: {
    id: string;
    relationColumnId: string;
    sourceBoardId: string;
    sourceColumnId: string;
  }[] = [];

  for (const col of columns) {
    if (col.type !== 'mirror' || !col.settings_str) continue;
    if (visibleSet && !visibleSet.has(col.id)) continue;
    try {
      const settings = JSON.parse(col.settings_str);
      let relationColumnId: string | null = null;
      let sourceBoardId: string | null = null;
      let sourceColumnId: string | null = null;

      if (settings.relation_column && typeof settings.relation_column === 'object') {
        relationColumnId = Object.keys(settings.relation_column)[0] || null;
      }
      if (settings.displayed_linked_columns && typeof settings.displayed_linked_columns === 'object') {
        const entries = Object.entries(settings.displayed_linked_columns);
        if (entries.length > 0) {
          sourceBoardId = String(entries[0][0]);
          const colArr = entries[0][1] as string[];
          sourceColumnId = Array.isArray(colArr) && colArr.length > 0 ? colArr[0] : null;
        }
      }

      if (relationColumnId && sourceBoardId && sourceColumnId) {
        mirrorColumns.push({ id: col.id, relationColumnId, sourceBoardId, sourceColumnId });
      }
    } catch (e) {
      // skip unparseable columns
    }
  }

  if (mirrorColumns.length === 0) {
    return items;
  }

  console.log(`[monday-query] enrichMirrorDisplayValues: resolving ${mirrorColumns.length} mirror columns`);

  // Group by source board to minimize API calls
  // sourceBoardId -> { sourceColumnIds: Set, linkedItemIds: Set }
  const sourceQueries = new Map<string, { sourceColumnIds: Set<string>; linkedItemIds: Set<string> }>();

  for (const mc of mirrorColumns) {
    for (const item of items) {
      const relationCv = item.column_values?.find((cv: any) => cv.id === mc.relationColumnId);
      const linkedIds = relationCv?.linked_item_ids;
      if (linkedIds && Array.isArray(linkedIds) && linkedIds.length > 0) {
        if (!sourceQueries.has(mc.sourceBoardId)) {
          sourceQueries.set(mc.sourceBoardId, { sourceColumnIds: new Set(), linkedItemIds: new Set() });
        }
        const sq = sourceQueries.get(mc.sourceBoardId)!;
        sq.sourceColumnIds.add(mc.sourceColumnId);
        for (const lid of linkedIds) {
          sq.linkedItemIds.add(String(lid));
        }
      }
    }
  }

  if (sourceQueries.size === 0) {
    console.log(`[monday-query] enrichMirrorDisplayValues: no linked items found`);
    return items;
  }

  // Fetch source items: sourceItemId -> { columnId -> textValue }
  const sourceValues = new Map<string, Map<string, string>>();

  for (const [sourceBoardId, sq] of Array.from(sourceQueries.entries())) {
    const linkedItemIds = Array.from(sq.linkedItemIds);
    const sourceColumnIds = Array.from(sq.sourceColumnIds);
    const colIdsStr = sourceColumnIds.map(id => `"${id}"`).join(', ');

    console.log(`[monday-query] enrichMirrorDisplayValues: fetching ${linkedItemIds.length} items from board ${sourceBoardId}`);

    const BATCH_SIZE = 100;
    for (let i = 0; i < linkedItemIds.length; i += BATCH_SIZE) {
      const batch = linkedItemIds.slice(i, i + BATCH_SIZE);
      const query = `
        query {
          items(ids: [${batch.join(',')}], limit: 100) {
            id
            column_values(ids: [${colIdsStr}]) {
              id
              text
              value
              type
            }
          }
        }
      `;

      try {
        const response = await fetch('https://api.monday.com/v2', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': apiKey,
            'API-Version': '2024-01',
          },
          body: JSON.stringify({ query })
        });

        if (response.ok) {
          const data = await response.json();
          for (const si of (data.data?.items || [])) {
            const itemId = String(si.id);
            if (!sourceValues.has(itemId)) {
              sourceValues.set(itemId, new Map());
            }
            const colMap = sourceValues.get(itemId)!;
            for (const cv of (si.column_values || [])) {
              // For status columns, parse value JSON to get label
              let displayVal = cv.text || '';
              if (!displayVal && cv.value) {
                try {
                  const parsed = JSON.parse(cv.value);
                  if (parsed?.label) displayVal = parsed.label;
                } catch (e) {}
              }
              if (displayVal) {
                colMap.set(cv.id, displayVal);
              }
            }
          }
        }
      } catch (error) {
        console.error(`[monday-query] enrichMirrorDisplayValues: error fetching source items:`, error);
      }
    }
  }

  console.log(`[monday-query] enrichMirrorDisplayValues: resolved values from ${sourceValues.size} source items`);

  // Map source values back to mirror columns
  const enrichedItems = items.map(item => ({
    ...item,
    column_values: item.column_values?.map((cv: any) => {
      const mc = mirrorColumns.find(m => m.id === cv.id);
      if (!mc) return cv;

      // Already has display_value? Keep it
      if (cv.display_value) return cv;

      // Get linked item IDs from the relation column
      const relationCv = item.column_values?.find((c: any) => c.id === mc.relationColumnId);
      const linkedIds = relationCv?.linked_item_ids;
      if (!linkedIds || !Array.isArray(linkedIds) || linkedIds.length === 0) return cv;

      // Look up source values
      const displayVals: string[] = [];
      for (const lid of linkedIds) {
        const colMap = sourceValues.get(String(lid));
        if (colMap) {
          const val = colMap.get(mc.sourceColumnId);
          if (val) displayVals.push(val);
        }
      }

      if (displayVals.length > 0) {
        return { ...cv, display_value: displayVals.join(', ') };
      }
      return cv;
    })
  }));

  return enrichedItems;
}

/**
 * Fetch items from a Monday.com board filtered by multiple column values.
 * Uses items_page_by_column_values with an array of values (e.g., email, userId, portalId).
 * Returns items matching ANY of the provided values.
 *
 * This is used for flexible user identity matching in match_item_via_relation filters.
 */
export async function fetchItemsByColumnValues(params: {
  apiKey: string;
  boardId: string;
  columnId: string;
  columnValues: string[];
  onProgress?: (fetched: number, stage: string) => void;
}): Promise<FetchByColumnValueResult> {
  const { apiKey, boardId, columnId, columnValues, onProgress } = params;

  // Filter out empty values
  const validValues = columnValues.filter(v => v && v.trim() !== '');

  if (validValues.length === 0) {
    throw new Error('No valid column values provided for matching');
  }

  // If only one value, delegate to single-value function
  if (validValues.length === 1) {
    return fetchItemsByColumnValue({
      apiKey,
      boardId,
      columnId,
      columnValue: validValues[0],
      onProgress
    });
  }

  // Mirror/lookup/formula columns are NOT supported by items_page_by_column_values
  if (columnId.startsWith('lookup_') || columnId.startsWith('mirror_') || columnId.startsWith('formula_')) {
    console.log(`[monday-query] Column ${columnId} is mirror/lookup/formula type - falling back to single value query`);
    // For unsupported columns, try each value sequentially
    for (const value of validValues) {
      try {
        const result = await fetchItemsByColumnValue({
          apiKey,
          boardId,
          columnId,
          columnValue: value,
          onProgress
        });
        if (result.items.length > 0) {
          console.log(`[monday-query] Found ${result.items.length} items matching value "${value}"`);
          return result;
        }
      } catch (err) {
        console.log(`[monday-query] No match for value "${value}", trying next...`);
      }
    }
    throw new Error('No matching items found for any provided value');
  }

  try {
    let allItems: any[] = [];
    let cursor: string | null = null;
    let boardInfo: BoardInfo | null = null;

    // Build the column_values array for the query
    const valuesString = validValues.map(v => `"${v}"`).join(', ');

    // First query: fetch board metadata + filtered items in one call
    const firstQuery = `
      query {
        boards(ids: [${boardId}]) {
          ${BOARD_FIELDS}
        }
        items_page_by_column_values(
          board_id: ${boardId}
          limit: 500
          columns: [{ column_id: "${columnId}", column_values: [${valuesString}] }]
        ) {
          cursor
          items {
            id
            name
            created_at
            updated_at
            state
            ${COLUMN_VALUES_FRAGMENT}
          }
        }
      }
    `;

    console.log(`[monday-query] Querying with ${validValues.length} values: ${validValues.join(', ')}`);

    const firstResponse = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
        'API-Version': '2024-01',
      },
      body: JSON.stringify({ query: firstQuery })
    });

    if (!firstResponse.ok) {
      throw new Error(`Monday.com API error: ${firstResponse.status}`);
    }

    const firstData = await firstResponse.json();

    if (firstData.errors) {
      const errorMsg = firstData.errors[0]?.message || '';
      console.warn(`[monday-query] items_page_by_column_values error for board ${boardId}, column ${columnId}:`, firstData.errors);
      throw new Error(`OPTIMIZED_QUERY_FAILED: ${errorMsg}`);
    }

    // Extract board info
    const board = firstData.data?.boards?.[0];
    if (!board) {
      throw new Error(`Board not found (ID: ${boardId})`);
    }

    boardInfo = {
      id: board.id,
      name: board.name,
      description: board.description,
      state: board.state,
      columns: board.columns
    };

    // Check column type - if unsupported, fall back
    const filterColumn = board.columns.find((c: any) => c.id === columnId);
    if (filterColumn && !SUPPORTED_FILTER_COLUMN_TYPES.has(filterColumn.type)) {
      console.log(`[monday-query] Column ${columnId} type "${filterColumn.type}" not supported by items_page_by_column_values`);
      throw new Error(`UNSUPPORTED_COLUMN_TYPE: ${filterColumn.type}`);
    }

    // Extract items from first page
    const firstPage = firstData.data?.items_page_by_column_values;
    if (!firstPage) {
      throw new Error('items_page_by_column_values returned no data');
    }

    allItems = firstPage.items || [];
    cursor = firstPage.cursor;

    onProgress?.(allItems.length, `Found ${allItems.length} matching items...`);

    // Fetch remaining pages using next_items_page
    while (cursor) {
      const nextQuery = `
        query {
          next_items_page(limit: 500, cursor: "${cursor}") {
            cursor
            items {
              id
              name
              created_at
              updated_at
              state
              ${COLUMN_VALUES_FRAGMENT}
            }
          }
        }
      `;

      const nextResponse = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': apiKey,
          'API-Version': '2024-01',
        },
        body: JSON.stringify({ query: nextQuery })
      });

      if (!nextResponse.ok) {
        throw new Error(`Monday.com API error: ${nextResponse.status}`);
      }

      const nextData = await nextResponse.json();

      if (nextData.errors) {
        throw new Error(nextData.errors[0].message);
      }

      const nextPage = nextData.data?.next_items_page;
      if (!nextPage) break;

      allItems = allItems.concat(nextPage.items || []);
      cursor = nextPage.cursor;

      onProgress?.(allItems.length, `Found ${allItems.length} matching items...`);
    }

    console.log(`[monday-query] Multi-value query returned ${allItems.length} items for column ${columnId} with ${validValues.length} values`);
    return { items: allItems, boardInfo: boardInfo!, usedOptimizedQuery: true };

  } catch (error: any) {
    console.warn(`[monday-query] Multi-value query failed (${error.message}), falling back to sequential single-value queries`);

    // Fallback: try each value individually
    for (const value of validValues) {
      try {
        const result = await fetchItemsByColumnValue({
          apiKey,
          boardId,
          columnId,
          columnValue: value,
          onProgress
        });
        if (result.items.length > 0) {
          console.log(`[monday-query] Fallback found ${result.items.length} items matching value "${value}"`);
          return result;
        }
      } catch (err) {
        console.log(`[monday-query] Fallback: no match for value "${value}", trying next...`);
      }
    }
    throw new Error('No matching items found for any provided value');
  }
}
