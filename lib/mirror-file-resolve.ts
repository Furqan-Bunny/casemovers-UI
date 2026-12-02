/**
 * Helpers for resolving Monday.com MIRROR columns that mirror a FILE column on a
 * linked board, so the portal can serve those files as real downloads instead of
 * dumping the protected Monday URL.
 *
 * A mirror column (e.g. "Appt Note") doesn't hold files itself — it displays a file
 * column ("Notes") from a linked item on another board (e.g. Appointments-WF), reached
 * via a board_relation column on the current board. To download the file we must:
 *   1. Parse the mirror's settings → relation column + source board + source column.
 *   2. Read the current item's relation column → the linked (source) item id(s).
 *   3. Read the source item's file column → the file assets.
 * The asset lives on the source item/board, so downloads are authorized via the PARENT
 * item the user can already see (see the files/[assetId] route mirror branch).
 *
 * A mirror can also show ANOTHER mirror. Transportation's "Appt Notes" rolls up the
 * subitems' "Appt Notes", which itself mirrors the Notes file column on Appointments-WF.
 * The source column of the first hop is then a mirror, not a file, so the chain is
 * followed one hop further (up to MAX_MIRROR_HOPS) until it lands on the file column.
 */

const MONDAY_HEADERS = (apiKey: string) => ({
  'Content-Type': 'application/json',
  'Authorization': apiKey,
  'API-Version': '2024-01',
});

// Run async tasks with a bounded concurrency. Used to fire the batched Monday
// queries in parallel (instead of one-after-another) while staying under Monday's
// rate limits — the main speed win for file-heavy list widgets.
async function runWithConcurrency<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  if (items.length === 0) return;
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const cur = idx++;
      await fn(items[cur]);
    }
  });
  await Promise.all(workers);
}
const MIRROR_FETCH_CONCURRENCY = 6;
const BATCH = 100;
// Parent mirror → subitem mirror → file column is two hops. Three leaves headroom
// without letting a misconfigured loop of mirrors run away.
const MAX_MIRROR_HOPS = 3;

async function mondayQuery(apiKey: string, query: string, label: string): Promise<any | null> {
  try {
    const res = await fetch('https://api.monday.com/v2', { method: 'POST', headers: MONDAY_HEADERS(apiKey), body: JSON.stringify({ query }) });
    if (!res.ok) {
      console.warn(`[mirror-file] ${label}: Monday returned ${res.status}`);
      return null;
    }
    const d = await res.json();
    if (d?.errors) {
      console.warn(`[mirror-file] ${label}: ${JSON.stringify(d.errors).slice(0, 300)}`);
      return null;
    }
    return d;
  } catch (e: any) {
    console.warn(`[mirror-file] ${label}: ${e?.message || e}`);
    return null;
  }
}

export interface MirrorFileMeta {
  relationColumnId: string;
  sourceBoardId: string;
  sourceColumnId: string;
}

/** Every (relation, source board, source column) a mirror's settings_str displays. */
function parseMirrorSettingsAll(settingsStr?: string | null): MirrorFileMeta[] {
  if (!settingsStr) return [];
  try {
    const s = JSON.parse(settingsStr);
    const relationColumnId = s.relation_column && typeof s.relation_column === 'object'
      ? Object.keys(s.relation_column)[0] || null
      : null;
    if (!relationColumnId) return [];
    const out: MirrorFileMeta[] = [];
    if (s.displayed_linked_columns && typeof s.displayed_linked_columns === 'object') {
      for (const [boardId, cols] of Object.entries(s.displayed_linked_columns)) {
        if (!Array.isArray(cols)) continue;
        for (const colId of cols as string[]) {
          if (colId) out.push({ relationColumnId, sourceBoardId: String(boardId), sourceColumnId: String(colId) });
        }
      }
    }
    return out;
  } catch {
    // unparseable settings — treat as not a resolvable mirror
    return [];
  }
}

/** Parse a mirror column's settings_str into its relation column + source board/column. */
export function parseMirrorSettings(settingsStr?: string | null): MirrorFileMeta | null {
  return parseMirrorSettingsAll(settingsStr)[0] || null;
}

/** Parse a Monday file column's raw `value` JSON into a list of { assetId, name }. */
export function parseFilesFromValue(value?: string | null): { assetId: string; name: string }[] {
  if (!value || value === 'null') return [];
  try {
    const parsed = JSON.parse(value);
    const files = parsed?.files;
    if (Array.isArray(files)) {
      return files
        .filter((f: any) => f && f.assetId != null)
        .map((f: any) => ({ assetId: String(f.assetId), name: f.name || 'file' }));
    }
  } catch {
    // not a file value
  }
  return [];
}

const isSubitemRelationId = (id: string) => /^subtasks|^subitems/.test(id);

/**
 * Column metadata ({ type, settings_str }) for the given columns of the given boards,
 * one query per board. Keyed `${boardId}:${colId}`.
 */
async function fetchColumnMeta(
  apiKey: string,
  wanted: Map<string, Set<string>>,
  cache: Map<string, { type: string; settings_str?: string } | null>
): Promise<void> {
  const tasks: { boardId: string; colIds: string[] }[] = [];
  for (const [boardId, cols] of Array.from(wanted.entries())) {
    const missing = Array.from(cols).filter((c) => !cache.has(`${boardId}:${c}`));
    if (missing.length > 0) tasks.push({ boardId, colIds: missing });
  }
  await runWithConcurrency(tasks, MIRROR_FETCH_CONCURRENCY, async ({ boardId, colIds }) => {
    const colFrag = colIds.map((c) => `"${c}"`).join(', ');
    const d = await mondayQuery(apiKey, `query { boards(ids: [${boardId}]) { columns(ids: [${colFrag}]) { id type settings_str } } }`, `column meta board ${boardId}`);
    const found = new Map<string, any>();
    for (const col of (d?.data?.boards?.[0]?.columns || [])) found.set(String(col.id), col);
    for (const c of colIds) {
      const col = found.get(c);
      cache.set(`${boardId}:${c}`, col ? { type: col.type, settings_str: col.settings_str } : null);
    }
  });
}

/**
 * Follow each mirror to the FILE column it ultimately shows. Returns, per mirror id, the
 * hops from the current board to that file column (one hop for a plain file mirror, two
 * for a mirror of a mirror), or nothing when the mirror doesn't end on a file column.
 * Decided from column metadata alone, so it doesn't depend on which rows are loaded.
 */
async function resolveFileChains(
  apiKey: string,
  roots: { id: string; settings_str?: string | null }[]
): Promise<Map<string, MirrorFileMeta[]>> {
  const metaCache = new Map<string, { type: string; settings_str?: string } | null>();
  // Each candidate is a partial chain; expand until it hits a file column.
  let frontier: { rootId: string; hops: MirrorFileMeta[] }[] = [];
  for (const r of roots) {
    for (const hop of parseMirrorSettingsAll(r.settings_str)) frontier.push({ rootId: r.id, hops: [hop] });
  }
  const chains = new Map<string, MirrorFileMeta[]>();

  for (let depth = 0; depth < MAX_MIRROR_HOPS && frontier.length > 0; depth++) {
    const wanted = new Map<string, Set<string>>();
    for (const f of frontier) {
      const last = f.hops[f.hops.length - 1];
      if (!wanted.has(last.sourceBoardId)) wanted.set(last.sourceBoardId, new Set());
      wanted.get(last.sourceBoardId)!.add(last.sourceColumnId);
    }
    await fetchColumnMeta(apiKey, wanted, metaCache);

    const next: typeof frontier = [];
    for (const f of frontier) {
      if (chains.has(f.rootId)) continue;
      const last = f.hops[f.hops.length - 1];
      const meta = metaCache.get(`${last.sourceBoardId}:${last.sourceColumnId}`);
      if (!meta) continue;
      if (meta.type === 'file') {
        chains.set(f.rootId, f.hops);
      } else if (meta.type === 'mirror') {
        for (const hop of parseMirrorSettingsAll(meta.settings_str)) next.push({ rootId: f.rootId, hops: [...f.hops, hop] });
      }
    }
    frontier = next;
  }
  return chains;
}

/**
 * For the given item ids, read the item ids each one links to through `relationColumnId`
 * (a board_relation column, or the subitems when it's the subtasks column).
 */
type LinkCache = Map<string, string[]>; // `${relationColumnId}:${itemId}` -> linked ids

async function fetchLinks(apiKey: string, itemIds: string[], relationColumnId: string, cache?: LinkCache): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const ids: string[] = [];
  for (const id of Array.from(new Set(itemIds))) {
    const hit = cache?.get(`${relationColumnId}:${id}`);
    if (hit) out.set(id, hit);
    else ids.push(id);
  }
  if (ids.length === 0) return out;
  const subitems = isSubitemRelationId(relationColumnId);
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH) batches.push(ids.slice(i, i + BATCH));
  await runWithConcurrency(batches, MIRROR_FETCH_CONCURRENCY, async (batch) => {
    // limit: 100 is REQUIRED — Monday's root items(ids:...) query defaults to only 25 rows,
    // so without it a 100-id batch silently returns just the first 25 (dropping the rest and
    // making their mirror files vanish). 100 = max page size + our batch size.
    // A subtasks column is NOT a BoardRelationValue, so subitem links come from `subitems { id }`.
    const frag = subitems
      ? 'subitems { id }'
      : `column_values(ids: ["${relationColumnId}"]) { id ... on BoardRelationValue { linked_item_ids } }`;
    const d = await mondayQuery(apiKey, `query { items(ids: [${batch.join(',')}], limit: 100) { id ${frag} } }`, `links via ${relationColumnId}`);
    for (const it of (d?.data?.items || [])) {
      let linked: string[];
      if (subitems) {
        linked = Array.isArray(it.subitems) ? it.subitems.map((s: any) => String(s.id)) : [];
      } else {
        const cv = (it.column_values || [])[0];
        linked = Array.isArray(cv?.linked_item_ids) ? cv.linked_item_ids.map(String) : [];
      }
      out.set(String(it.id), linked);
      cache?.set(`${relationColumnId}:${it.id}`, linked);
    }
  });
  return out;
}

/** The files in `columnId` for each of the given items. */
async function fetchFiles(apiKey: string, itemIds: string[], columnId: string): Promise<Map<string, { assetId: string; name: string }[]>> {
  const out = new Map<string, { assetId: string; name: string }[]>();
  const ids = Array.from(new Set(itemIds));
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH) batches.push(ids.slice(i, i + BATCH));
  await runWithConcurrency(batches, MIRROR_FETCH_CONCURRENCY, async (batch) => {
    // limit: 100 — same reason as fetchLinks: items(ids:...) defaults to 25 without it.
    const d = await mondayQuery(apiKey, `query { items(ids: [${batch.join(',')}], limit: 100) { id column_values(ids: ["${columnId}"]) { id type value } } }`, `files in ${columnId}`);
    for (const it of (d?.data?.items || [])) {
      const cv = (it.column_values || [])[0];
      if (cv?.type === 'file') out.set(String(it.id), parseFilesFromValue(cv.value));
    }
  });
  return out;
}

/**
 * Walk a chain from the starting items to the items that own the files.
 * Returns startItemId -> owner item ids (deduplicated, order kept).
 */
async function walkChain(apiKey: string, startIds: string[], hops: MirrorFileMeta[], cache?: LinkCache): Promise<Map<string, string[]>> {
  // reach: startItemId -> current-level item ids
  let reach = new Map<string, string[]>(startIds.map((id) => [String(id), [String(id)]]));
  for (const hop of hops) {
    const level = Array.from(new Set(Array.from(reach.values()).flat()));
    const links = await fetchLinks(apiKey, level, hop.relationColumnId, cache);
    const nextReach = new Map<string, string[]>();
    for (const [start, ids] of Array.from(reach.entries())) {
      const seen = new Set<string>();
      for (const id of ids) for (const l of (links.get(id) || [])) seen.add(l);
      nextReach.set(start, Array.from(seen));
    }
    reach = nextReach;
  }
  return reach;
}

export interface MirrorFileEntry {
  assetId: string;
  name: string;
  /** The linked (source) item that actually owns the asset. */
  mirrorItemId: string;
  /** The mirror column on the CURRENT item, used to authorize access on download. */
  mirrorColumnId: string;
}

/**
 * For the given board items + columns, resolve every displayed mirror column that
 * mirrors a FILE column (directly, or through another mirror) into a downloadable file
 * list. Mutates each item in place:
 *   - item._mirrorFiles[mirrorColId] = MirrorFileEntry[]
 * and marks each confirmed file-mirror column meta with `_isFileMirror = true` so
 * callers can render it like a native file column.
 *
 * All linked boards share the same Monday account (mirrors require a same-account
 * relation), so a single apiKey resolves both the current and source boards.
 */
export async function enrichMirrorFileColumns(params: {
  apiKey: string;
  items: any[];
  columns: any[];
  mirrorColumnIds: string[];
}): Promise<void> {
  const { apiKey, items, columns, mirrorColumnIds } = params;
  if (!items?.length || !mirrorColumnIds?.length) return;

  const roots: { id: string; settings_str?: string | null }[] = [];
  for (const colId of mirrorColumnIds) {
    const col = columns.find((c: any) => c.id === colId);
    if (col?.type === 'mirror') roots.push({ id: colId, settings_str: col.settings_str });
  }
  if (roots.length === 0) return;

  const chains = await resolveFileChains(apiKey, roots);
  const allItemIds = items.map((it: any) => String(it.id));
  // Several mirrors usually share one relation (Demo Sheet and Imaging both ride the
  // Patient link); read each relation once.
  const linkCache: LinkCache = new Map();

  for (const [mirrorId, hops] of Array.from(chains.entries())) {
    // The column is a file mirror whether or not these rows link to anything.
    const colMeta = columns.find((c: any) => c.id === mirrorId);
    if (colMeta) colMeta._isFileMirror = true;

    const owners = await walkChain(apiKey, allItemIds, hops, linkCache);
    const ownerIds = Array.from(new Set(Array.from(owners.values()).flat()));
    if (ownerIds.length === 0) continue;
    const fileColumn = hops[hops.length - 1].sourceColumnId;
    const files = await fetchFiles(apiKey, ownerIds, fileColumn);

    for (const item of items) {
      const entries: MirrorFileEntry[] = [];
      const seenAssets = new Set<string>();
      for (const ownerId of (owners.get(String(item.id)) || [])) {
        for (const f of (files.get(ownerId) || [])) {
          // Two subitems linking the same appointment would list its note twice.
          if (seenAssets.has(f.assetId)) continue;
          seenAssets.add(f.assetId);
          entries.push({ assetId: f.assetId, name: f.name, mirrorItemId: ownerId, mirrorColumnId: mirrorId });
        }
      }
      if (entries.length > 0) {
        if (!item._mirrorFiles) item._mirrorFiles = {};
        item._mirrorFiles[mirrorId] = entries;
      }
    }
  }
}

export interface MirrorAssetRequest {
  key: string;            // caller's identifier for this entry
  parentItemId: string;
  parentBoardId: string;
  mirrorColumnId: string;
  mirrorItemId: string;
  assetId: string;
}

/**
 * Batched authorization for mirrored files. For each request, verify that `mirrorColumnId`
 * on the PARENT item (which the caller has already authorized) legitimately reaches
 * `mirrorItemId` — through one hop, or several for a mirror of a mirror — and that
 * `assetId` is in the file column that mirror ultimately shows on that item.
 * Returns the Set of `key`s that are authorized. Assumes all entries share one Monday
 * account/apiKey (true for mirrors — they require a same-account relation).
 */
export async function verifyMirrorAssetsBatch(
  apiKey: string,
  requests: MirrorAssetRequest[]
): Promise<Set<string>> {
  const allowed = new Set<string>();
  if (requests.length === 0) return allowed;

  // 1. The parent mirror columns' settings, per parent board.
  const wanted = new Map<string, Set<string>>();
  for (const r of requests) {
    if (!wanted.has(r.parentBoardId)) wanted.set(r.parentBoardId, new Set());
    wanted.get(r.parentBoardId)!.add(r.mirrorColumnId);
  }
  const rootMeta = new Map<string, { type: string; settings_str?: string } | null>();
  await fetchColumnMeta(apiKey, wanted, rootMeta);

  // 2. Each (board, mirror column) → its chain to a file column.
  const chainByBoardCol = new Map<string, MirrorFileMeta[]>();
  for (const [boardId, cols] of Array.from(wanted.entries())) {
    const roots = Array.from(cols)
      .map((c) => ({ c, meta: rootMeta.get(`${boardId}:${c}`) }))
      .filter((x) => x.meta?.type === 'mirror')
      .map((x) => ({ id: x.c, settings_str: x.meta!.settings_str }));
    const chains = await resolveFileChains(apiKey, roots);
    for (const [colId, hops] of Array.from(chains.entries())) chainByBoardCol.set(`${boardId}:${colId}`, hops);
  }

  // 3. Walk each chain from its parents, then read the owners' files. Grouped by chain so
  // items of one board are never queried with another board's column ids.
  const groups = new Map<string, { hops: MirrorFileMeta[]; requests: MirrorAssetRequest[] }>();
  for (const r of requests) {
    const key = `${r.parentBoardId}:${r.mirrorColumnId}`;
    const hops = chainByBoardCol.get(key);
    if (!hops) continue;
    if (!groups.has(key)) groups.set(key, { hops, requests: [] });
    groups.get(key)!.requests.push(r);
  }
  const linkCache: LinkCache = new Map();
  for (const [, g] of Array.from(groups.entries())) {
    const owners = await walkChain(apiKey, g.requests.map((r) => r.parentItemId), g.hops, linkCache);
    const claimed = Array.from(new Set(g.requests.map((r) => String(r.mirrorItemId))));
    const files = await fetchFiles(apiKey, claimed, g.hops[g.hops.length - 1].sourceColumnId);
    for (const r of g.requests) {
      const reached = owners.get(String(r.parentItemId)) || [];
      if (!reached.includes(String(r.mirrorItemId))) continue;
      const assets = files.get(String(r.mirrorItemId)) || [];
      if (!assets.some((f) => String(f.assetId) === String(r.assetId))) continue;
      allowed.add(r.key);
    }
  }
  return allowed;
}

/**
 * Authorize a single mirrored file for download. Given the PARENT item the user is
 * already authorized for, verify that `mirrorColumnId` on it legitimately links to
 * `mirrorItemId`, and that `assetId` belongs to the file column the mirror shows on that
 * source item. Returns ok on success. The caller then fetches/streams the asset.
 */
export async function verifyMirrorAssetAccess(params: {
  apiKey: string;
  parentItemId: string;
  parentBoardId: string;
  mirrorColumnId: string;
  mirrorItemId: string;
  assetId: string;
}): Promise<boolean> {
  const { apiKey, ...rest } = params;
  const allowed = await verifyMirrorAssetsBatch(apiKey, [{ key: 'one', ...rest }]);
  return allowed.has('one');
}
