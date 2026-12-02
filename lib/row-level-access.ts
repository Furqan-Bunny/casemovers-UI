/**
 * Shared row-level access control for patient data APIs.
 * Ensures users can only access patients that match their board's filterConfig
 * (same filtering that the board list page applies).
 */
import { adminDb } from '@/lib/firebase-admin';
import { fetchItemsByColumnValues, matchEmail, matchColumnValue } from '@/lib/monday-query-helpers';
import { getExternalUserDocByUid } from '@/lib/external-user-lookup';
import { itemMatchesConditions, matchConditionsHasRules } from '@/lib/utils/filter-rules';

/**
 * Get all possible user identifiers for flexible matching.
 * Collects: email, portalId, caseMoversPortalId, companyId, externalUserId, etc.
 */
export async function getUserIdentifiers(userRole: string, userId: string, email: string): Promise<string[]> {
  const identifiers: string[] = [];

  if (email && email.trim() !== '') {
    identifiers.push(email.toLowerCase().trim());
  }

  if (userRole === 'provider' || userRole === 'non_provider' || userRole === 'non-provider' || userRole === 'company_admin') {
    try {
      const userDoc = await getExternalUserDocByUid(userId);
      if (userDoc?.exists) {
        const userData = userDoc.data();
        if (userData?.externalUserId && userData.externalUserId.trim() !== '') {
          identifiers.push(userData.externalUserId.trim());
        }
        if (userData?.userId && userData.userId !== userId && userData.userId.trim() !== '') {
          identifiers.push(userData.userId.trim());
        }
        if (userData?.portalId && userData.portalId.trim() !== '') {
          identifiers.push(userData.portalId.trim());
        }
        if (userData?.caseMoversPortalId && userData.caseMoversPortalId.trim() !== '') {
          identifiers.push(userData.caseMoversPortalId.trim());
        }
        if (userData?.companyId && userData.companyId.trim() !== '') {
          identifiers.push(userData.companyId.trim());
          try {
            const companiesSnapshot = await adminDb
              .collection('externalCompanies')
              .where('companyId', '==', userData.companyId)
              .limit(1)
              .get();
            if (!companiesSnapshot.empty) {
              const companyData = companiesSnapshot.docs[0].data();
              if (companyData?.caseMoversPortalId && companyData.caseMoversPortalId.trim() !== '') {
                identifiers.push(companyData.caseMoversPortalId.trim());
              }
              identifiers.push(companiesSnapshot.docs[0].id);
            }
          } catch (companyError) {
            console.error('[access-control] Error fetching company identifiers:', companyError);
          }
        }
      }
    } catch (error) {
      console.error('[access-control] Error fetching user identifiers:', error);
    }
  }

  if (userRole === 'attorney') {
    try {
      const attorneyDoc = await adminDb.collection('attorneys').doc(userId).get();
      if (attorneyDoc.exists) {
        const attorneyData = attorneyDoc.data();
        if (attorneyData?.caseMoversPortalId && attorneyData.caseMoversPortalId.trim() !== '') {
          identifiers.push(attorneyData.caseMoversPortalId.trim());
        }
        if (attorneyData?.attorneyId && attorneyData.attorneyId.trim() !== '' && !identifiers.includes(attorneyData.attorneyId.trim())) {
          identifiers.push(attorneyData.attorneyId.trim());
        }
      }
    } catch (error) {
      console.error('[access-control] Error fetching attorney identifiers:', error);
    }
  }

  if (userId && userId.trim() !== '' && !identifiers.includes(userId)) {
    identifiers.push(userId.trim());
  }

  return Array.from(new Set(identifiers));
}

/**
 * Verify a user has row-level access to a specific patient.
 * Checks the board's filterConfig (match_user_email, match_item_via_relation)
 * to ensure the patient belongs to the user — same logic the board list page uses.
 *
 * @returns true if access is allowed, false if denied
 */
type VerifyParams = {
  apiKey: string;
  patientId: string;
  patientBoardId: string;
  userDashboards: any[];
  session: { userRole: string; userId: string; email?: string };
  /** If provided, skips the Monday.com fetch for column values */
  patientColumnValues?: any[];
  /** Internal: recursion depth guard for cascade (parent-board) checks */
  _depth?: number;
  /**
   * Optional per-request memo for the user-level part of a relation filter (identifiers and
   * the match-board lookup), keyed by board id. Lets one request check many items of the
   * same board without repeating those calls for every item; the result is the same.
   */
  _relationMemo?: Map<string, Promise<RelationMatch | null>>;
};

/** The part of a match_item_via_relation check that is the same for every item of a board. */
type RelationMatch = { matchedItemIds: string[]; filterColumnId: string };

export async function verifyPatientAccess(params: VerifyParams): Promise<boolean> {
  // 1) Configured-filter check first. Fast for the patient's own board (it enforces
  //    that board's real filter, typically with column values already supplied) and
  //    NEVER triggers cascade recursion when the board has a working filter.
  if (await checkConfiguredFilter(params)) return true;

  // 2) Cascade fallback (grant-only). Allows the item when it links (via the
  //    cascade's relation column) to a PARENT item the user can access — e.g.
  //    Case Management-OT → "link to Appointments-OT" → a patient the company owns.
  //    Returns false instantly when no cascade is configured.
  return await checkCascadeAccess(params);
}

// Find the board config in userDashboards that matches a given board ID.
function findBoardConfig(userDashboards: any[], patientBoardId: string): any {
  for (const dashboard of userDashboards) {
    for (const board of dashboard.boards || []) {
      if (String(board.boardId) === patientBoardId) return board;
    }
    if (String(dashboard.boardId) === patientBoardId) return dashboard;
  }
  return null;
}

// Run a Monday.com GraphQL query with a small retry, to ride out transient network
// blips (connect timeouts / DNS hiccups) instead of failing access closed on the
// first miss. Returns parsed JSON, or null after all attempts fail.
async function mondayQuery(apiKey: string, query: string, attempts = 3): Promise<any | null> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
        body: JSON.stringify({ query }),
      });
      if (res.ok) return await res.json();
    } catch {
      // transient — retry
    }
  }
  return null;
}

// Fetch a Monday item's column values for access checks. Includes display_value /
// linked_items names so match_column_value works on board_relation & mirror columns
// (e.g. "Appt Location" = "Nashville MRI"), not just on plain text columns.
async function fetchItemColumnValues(apiKey: string, itemId: string): Promise<any[] | null> {
  const query = `query { items(ids: [${itemId}]) { column_values { id text value type ... on MirrorValue { display_value } ... on BoardRelationValue { display_value linked_item_ids linked_items { id name } } } } }`;
  const data = await mondayQuery(apiKey, query);
  if (!data) return null;
  return data.data?.items?.[0]?.column_values || [];
}

export async function checkConfiguredFilter(params: VerifyParams): Promise<boolean> {
  const { apiKey, patientBoardId, userDashboards, session, patientId } = params;

  const matchingBoardConfig = findBoardConfig(userDashboards, patientBoardId);

  // No filter config on board = board-level access is sufficient (original semantics,
  // same as the patient detail page — a board with no row filter is open at board
  // level). Cascade boards WITH a filter still run that filter below, and the cascade
  // fallback in verifyPatientAccess handles linking to an accessible parent.
  if (!matchingBoardConfig?.filterConfig) {
    return true;
  }

  const filterConfig = matchingBoardConfig.filterConfig;
  const userEmail = session.email || '';

  if (!userEmail) {
    return false; // No email = can't verify = deny
  }

  // Fetch patient's column values if not provided
  let columnValues = params.patientColumnValues;
  if (!columnValues) {
    columnValues = (await fetchItemColumnValues(apiKey, patientId)) ?? undefined;
    if (!columnValues) return false; // Fail closed
  }

  // === match_user_email filter ===
  if (filterConfig.filterType === 'match_user_email') {
    const filterColumnId = filterConfig.filterColumnId;
    const cv = columnValues.find((c: any) => c.id === filterColumnId);
    return matchEmail(cv, userEmail.toLowerCase());
  }

  // === match_column_value filter (fixed admin-set value) ===
  if (filterConfig.filterType === 'match_column_value') {
    const filterColumnId = filterConfig.filterColumnId;
    const filterValue = filterConfig.filterValue;
    if (!filterColumnId || !filterValue) return false; // incomplete config = deny
    const cv = columnValues.find((c: any) => c.id === filterColumnId);
    return matchColumnValue(cv, filterValue);
  }

  // === match_conditions filter (grouped AND-of-OR) ===
  if (filterConfig.filterType === 'match_conditions') {
    if (!matchConditionsHasRules(filterConfig as any)) return false; // empty config = deny (fail closed)
    // itemMatchesConditions reads column_values off the item shape, so wrap the fetched values.
    return itemMatchesConditions({ column_values: columnValues }, filterConfig as any);
  }

  // === match_item_via_relation filter ===
  if (filterConfig.filterType === 'match_item_via_relation') {
    const isMirrorColumn = filterConfig.isMirrorColumn === true;
    const matchBoardId = isMirrorColumn ? filterConfig.finalBoardId : filterConfig.linkedBoardId;
    const linkedBoardMatchColumnId = filterConfig.linkedBoardEmailColumnId;

    if (!matchBoardId || !linkedBoardMatchColumnId) {
      return false; // Config incomplete = deny
    }

    try {
      // Steps 1-3 depend only on the user and the board, so a caller checking many items of
      // one board can share them through `_relationMemo`.
      let relationMatch = params._relationMemo?.get(patientBoardId);
      if (!relationMatch) {
        relationMatch = resolveRelationMatch(apiKey, patientBoardId, filterConfig, session, userEmail);
        params._relationMemo?.set(patientBoardId, relationMatch);
      }
      const match = await relationMatch;
      if (!match) return false;

      // Step 4: Check patient's relation column links to matched items
      const relationCv = columnValues.find((c: any) => c.id === match.filterColumnId);
      const linkedItemIds: string[] = relationCv?.linked_item_ids || [];

      // Fallback: parse from value JSON
      let linkedFromValue: string[] = [];
      if (linkedItemIds.length === 0 && relationCv?.value) {
        try {
          const parsed = JSON.parse(relationCv.value);
          if (parsed?.linkedPulseIds) {
            linkedFromValue = parsed.linkedPulseIds.map((lp: any) => String(lp.linkedPulseId));
          }
        } catch { }
      }

      const allLinkedIds = new Set([...linkedItemIds.map(String), ...linkedFromValue]);
      return match.matchedItemIds.some((id: string) => allLinkedIds.has(id));
    } catch (err) {
      console.error('[access-control] Row-level relation check error:', err);
      return false; // Fail closed
    }
  }

  // Unknown filter type = allow (board-level check already passed)
  return true;
}

// Steps 1-3 of a match_item_via_relation check: the match-board items that belong to this
// user, and the relation column on the patient's board that must link to one of them.
// Null when the user matches nothing (deny); a failed lookup throws and the caller denies.
async function resolveRelationMatch(
  apiKey: string,
  patientBoardId: string,
  filterConfig: any,
  session: VerifyParams['session'],
  userEmail: string,
): Promise<RelationMatch | null> {
  const isMirrorColumn = filterConfig.isMirrorColumn === true;
  const relationColumnId = filterConfig.relationColumnId;
  const matchBoardId = isMirrorColumn ? filterConfig.finalBoardId : filterConfig.linkedBoardId;
  const linkedBoardMatchColumnId = filterConfig.linkedBoardEmailColumnId;
  const parentBoardId = isMirrorColumn ? filterConfig.linkedBoardId : null;
  const parentBoardColumnId = filterConfig.parentBoardColumnId;

  // Step 1: Get user identifiers
  const userIdentifiers = await getUserIdentifiers(session.userRole, session.userId, userEmail);

  // Step 2: Query match board to find items matching user's identifiers
  const matchBoardResult = await fetchItemsByColumnValues({
    apiKey,
    boardId: matchBoardId,
    columnId: linkedBoardMatchColumnId,
    columnValues: userIdentifiers,
  });

  let matchedItemIds = matchBoardResult.items.map((item: any) => String(item.id));

  // Step 3 (mirror only): Traverse parent board
  if (isMirrorColumn && matchedItemIds.length > 0 && parentBoardId && parentBoardColumnId) {
    const parentIdInts = matchedItemIds.map((id: string) => parseInt(id, 10));
    const parentQuery = `
      query {
        boards(ids: [${parentBoardId}]) {
          items_page(limit: 500, query_params: {
            rules: [{
              column_id: "${parentBoardColumnId}",
              compare_value: [${parentIdInts.join(',')}]
            }]
          }) {
            items { id }
          }
        }
      }
    `;
    const parentRes = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
      body: JSON.stringify({ query: parentQuery })
    });
    if (parentRes.ok) {
      const parentData = await parentRes.json();
      const parentItems = parentData.data?.boards?.[0]?.items_page?.items || [];
      matchedItemIds = parentItems.map((item: any) => String(item.id));
    }
  }

  if (matchedItemIds.length === 0) {
    return null;
  }

  let mirrorRelationColumnId = filterConfig.mirrorRelationColumnId;

  // Resolve mirrorRelationColumnId from column settings if needed
  if (isMirrorColumn && !mirrorRelationColumnId && relationColumnId) {
    try {
      const colSettingsQuery = `query { boards(ids: [${patientBoardId}]) { columns(ids: ["${relationColumnId}"]) { settings_str } } }`;
      const colSettingsRes = await fetch('https://api.monday.com/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': apiKey, 'API-Version': '2024-01' },
        body: JSON.stringify({ query: colSettingsQuery })
      });
      if (colSettingsRes.ok) {
        const colSettingsData = await colSettingsRes.json();
        const settingsStr = colSettingsData.data?.boards?.[0]?.columns?.[0]?.settings_str;
        if (settingsStr) {
          const settings = JSON.parse(settingsStr);
          if (settings.relation_column && typeof settings.relation_column === 'object') {
            mirrorRelationColumnId = Object.keys(settings.relation_column)[0];
          }
        }
      }
    } catch {
      // Continue with best effort
    }
  }

  const filterColumnId = isMirrorColumn ? (mirrorRelationColumnId || relationColumnId) : relationColumnId;
  return { matchedItemIds, filterColumnId };
}

// Batch-fetch many items' column values in ONE Monday.com query → map by item id.
// Single round-trip (robust on flaky networks) vs. one request per item.
async function fetchItemsColumnValues(apiKey: string, itemIds: string[]): Promise<Record<string, any[]>> {
  const result: Record<string, any[]> = {};
  if (itemIds.length === 0) return result;
  // Monday's items(ids:) defaults to returning only 25 items — pass an explicit
  // limit and chunk so EVERY requested parent is returned (a dropped parent would
  // silently deny access).
  const CHUNK = 100;
  for (let i = 0; i < itemIds.length; i += CHUNK) {
    const chunk = itemIds.slice(i, i + CHUNK).map((id) => String(id));
    const idList = chunk.join(',');
    const query = `query { items(ids: [${idList}], limit: ${chunk.length}) { id column_values { id text value type ... on MirrorValue { display_value } ... on BoardRelationValue { display_value linked_item_ids linked_items { id name } } } } }`;
    const data = await mondayQuery(apiKey, query);
    for (const it of data?.data?.items || []) {
      result[String(it.id)] = it.column_values || [];
    }
  }
  return result;
}

// Additive cascade fallback for verifyPatientAccess. Grants access when the item
// links (via the cascade's relation column) to a PARENT item the user can access
// through that parent board's OWN filter. All parents are looked up in a single
// batched query, and we check the parent's configured filter directly (no further
// cascade), so mutually-cascading boards can't loop and flaky networks don't cause
// dozens of failing per-parent requests.
async function checkCascadeAccess(params: VerifyParams): Promise<boolean> {
  const { apiKey, patientBoardId, userDashboards, session } = params;

  const matchingBoardConfig = findBoardConfig(userDashboards, patientBoardId);

  // Support both formats: role-based `cascadeFilterConfig` (object) and custom
  // config `cascadingFilters` (array) — same as the patient detail endpoint.
  const cascade = matchingBoardConfig?.cascadeFilterConfig ||
    (matchingBoardConfig?.cascadingFilters?.length ? matchingBoardConfig.cascadingFilters[0] : null);
  if (!cascade?.fromBoardSlug || !cascade?.viaColumnId) return false;

  // Resolve this item's linked parent IDs from the cascade's relation column.
  let columnValues = params.patientColumnValues;
  if (!columnValues) {
    columnValues = (await fetchItemColumnValues(apiKey, params.patientId)) ?? undefined;
    if (!columnValues) return false;
  }
  const relationCv = columnValues.find((c: any) => c.id === cascade.viaColumnId);
  const linkedIds: string[] = (relationCv?.linked_item_ids || []).map(String);
  let linkedFromValue: string[] = [];
  if (linkedIds.length === 0 && relationCv?.value) {
    try {
      const parsed = JSON.parse(relationCv.value);
      if (parsed?.linkedPulseIds) {
        linkedFromValue = parsed.linkedPulseIds.map((lp: any) => String(lp.linkedPulseId));
      }
    } catch { }
  }
  const parentIds = Array.from(new Set([...linkedIds, ...linkedFromValue]));
  if (parentIds.length === 0) return false;

  const parentBoardConfig = userDashboards
    .flatMap((d: any) => d.boards || [])
    .find((b: any) => b.boardSlug === cascade.fromBoardSlug);
  if (!parentBoardConfig?.boardId) return false;
  const parentBoardId = String(parentBoardConfig.boardId);

  // One batched fetch for all parents, then check each against the parent board's
  // own filter locally (no per-parent network call, no further cascade recursion).
  const parentColsMap = await fetchItemsColumnValues(apiKey, parentIds);
  for (const parentId of parentIds) {
    const cols = parentColsMap[parentId];
    if (!cols) continue;
    const ok = await checkConfiguredFilter({
      apiKey,
      patientId: parentId,
      patientBoardId: parentBoardId,
      userDashboards,
      session,
      patientColumnValues: cols,
      _depth: (params._depth || 0) + 1,
      _relationMemo: params._relationMemo,
    });
    if (ok) return true;
  }
  return false;
}

/**
 * Batched cascade check for many items of ONE board (the data export): the same decision as
 * checkCascadeAccess per item, but every linked parent is read once, each distinct parent is
 * checked once, and a relation-filtered parent board resolves the user's matches once.
 * Returns the ids of the items that link to at least one parent the user may see.
 */
export async function cascadeAllowedItemIds(params: {
  apiKey: string;
  patientBoardId: string;
  userDashboards: any[];
  session: VerifyParams['session'];
  items: Array<{ id: string | number; column_values?: any[] }>;
}): Promise<Set<string>> {
  const { apiKey, patientBoardId, userDashboards, session, items } = params;
  const allowed = new Set<string>();

  const matchingBoardConfig = findBoardConfig(userDashboards, patientBoardId);
  const cascade = matchingBoardConfig?.cascadeFilterConfig ||
    (matchingBoardConfig?.cascadingFilters?.length ? matchingBoardConfig.cascadingFilters[0] : null);
  if (!cascade?.fromBoardSlug || !cascade?.viaColumnId) return allowed;

  const parentBoardConfig = userDashboards
    .flatMap((d: any) => d.boards || [])
    .find((b: any) => b.boardSlug === cascade.fromBoardSlug);
  if (!parentBoardConfig?.boardId) return allowed;
  const parentBoardId = String(parentBoardConfig.boardId);

  // Each item's linked parent ids, read from the cascade's relation column (typed ids, or
  // the raw value JSON). Only digit ids are kept: they go into a GraphQL query below.
  const parentsByItem = new Map<string, string[]>();
  for (const item of items) {
    const relationCv = (item.column_values || []).find((c: any) => c.id === cascade.viaColumnId);
    let ids: string[] = (relationCv?.linked_item_ids || []).map(String);
    if (ids.length === 0 && relationCv?.value) {
      try {
        const parsed = JSON.parse(relationCv.value);
        if (parsed?.linkedPulseIds) ids = parsed.linkedPulseIds.map((lp: any) => String(lp.linkedPulseId));
      } catch { }
    }
    parentsByItem.set(String(item.id), Array.from(new Set(ids.filter((id) => /^\d+$/.test(id)))));
  }
  const parentIds = Array.from(new Set(Array.from(parentsByItem.values()).flat()));
  if (parentIds.length === 0) return allowed;

  const parentColsMap = await fetchItemsColumnValues(apiKey, parentIds);
  const relationMemo: NonNullable<VerifyParams['_relationMemo']> = new Map();
  const allowedParents = new Set<string>();
  // Parents are checked a few at a time; only a relation-filtered parent board makes network
  // calls, and those are shared through the memo.
  const PARENT_CHECK_CONCURRENCY = 8;
  for (let i = 0; i < parentIds.length; i += PARENT_CHECK_CONCURRENCY) {
    await Promise.all(parentIds.slice(i, i + PARENT_CHECK_CONCURRENCY).map(async (parentId) => {
      const cols = parentColsMap[parentId];
      if (!cols) return; // parent not returned = not accessible
      try {
        const ok = await checkConfiguredFilter({
          apiKey,
          patientId: parentId,
          patientBoardId: parentBoardId,
          userDashboards,
          session,
          patientColumnValues: cols,
          _depth: 1,
          _relationMemo: relationMemo,
        });
        if (ok) allowedParents.add(parentId);
      } catch {
        // any error on a parent = that parent is not accessible
      }
    }));
  }

  for (const [itemId, ids] of Array.from(parentsByItem.entries())) {
    if (ids.some((id) => allowedParents.has(id))) allowed.add(itemId);
  }
  return allowed;
}

/**
 * Build the set of authorized board IDs from user dashboards.
 */
export function getAuthorizedBoardIds(userDashboards: any[]): Set<string> {
  const authorizedBoardIds = new Set<string>();
  for (const dashboard of userDashboards) {
    for (const board of dashboard.boards || []) {
      if (board.boardId) authorizedBoardIds.add(String(board.boardId));
    }
    if (dashboard.boardId) authorizedBoardIds.add(String(dashboard.boardId));
  }
  return authorizedBoardIds;
}
