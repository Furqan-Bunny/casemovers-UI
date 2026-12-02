/**
 * Export access — pure rules (no database, no framework) for WHICH rows and WHICH Monday
 * account an export may read. They mirror what the board table (stream route) enforces, so an
 * export can never return a row or a client the user's table would not show.
 *
 * Kept free of `@/` imports so it can be unit-tested with plain `node --test`.
 */

/**
 * Row filters the board table still applies on top of a cascade (stream route, steps 2b / 2c).
 * `match_user_email` and `match_item_via_relation` give way to the cascade there: the table
 * follows the cascade instead of them.
 */
const FILTERS_KEPT_UNDER_CASCADE: ReadonlySet<string> = new Set(['match_column_value', 'match_conditions']);

export type RowCheckPlan =
  /** No cascade: the board's own row filter decides (verifyPatientAccess). */
  | { kind: 'row-filter' }
  /**
   * Cascade: a row must link to a parent row the user may see. The cascade is a boundary here,
   * not an extra way in — `alsoRowFilter` says whether the board's own filter must pass too.
   */
  | { kind: 'cascade'; alsoRowFilter: boolean };

/**
 * How an export authorizes each row of this board. Only `cascadeFilterConfig` restricts rows on
 * the board table; the custom-config `cascadingFilters` array is not applied there, so it keeps
 * its old grant-only meaning here.
 */
export function exportRowCheckPlan(boardConfig: any): RowCheckPlan {
  if (!boardConfig?.cascadeFilterConfig) return { kind: 'row-filter' };
  const ownType = String(boardConfig?.filterConfig?.filterType || '');
  return { kind: 'cascade', alsoRowFilter: FILTERS_KEPT_UNDER_CASCADE.has(ownType) };
}

/**
 * Clients this user is linked to, from server-side records only: the session's client, the
 * clients on the session (multi-client attorneys and company admins), and the clients the
 * user's company is linked to. A board config naming any other client is not honoured.
 */
export function linkedClientIds(
  identity: { clientId: string; availableClients?: Array<{ clientId?: unknown }> },
  company?: { clientId?: unknown; clients?: unknown } | null,
): Set<string> {
  const ids = new Set<string>();
  const add = (id: unknown) => {
    if ((typeof id === 'string' || typeof id === 'number') && String(id)) ids.add(String(id));
  };
  add(identity.clientId);
  for (const c of identity.availableClients || []) add(c?.clientId);
  if (company) {
    add(company.clientId);
    if (Array.isArray(company.clients)) for (const c of company.clients) add((c as any)?.clientId);
  }
  return ids;
}
