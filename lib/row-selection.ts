/**
 * Pure helpers behind the board tables' row selection (checkbox column).
 *
 * No React and no `@/` runtime imports, so `node --test` loads this file directly
 * (tests/row-selection.test.ts). The React side is hooks/use-row-selection.ts.
 *
 * The stored selection may still hold ids that the user's current filters hide. Everything a
 * page acts on (export, file download, the "N selected" counter) goes through
 * `visibleSelection`, so a row the user cannot see can never be exported or downloaded,
 * however it got into the set. Every write also re-restricts the set to the current view.
 */

export type PageSelectionState = 'none' | 'some' | 'all';

/** `stored` restricted to the ids in `viewIds` (the filtered + sorted rows, all pages). */
export function visibleSelection(stored: ReadonlySet<string>, viewIds: readonly string[]): Set<string> {
  const out = new Set<string>();
  if (stored.size === 0) return out;
  for (const id of viewIds) {
    if (stored.has(id)) out.add(id);
  }
  return out;
}

/** Whether none, some or all of `pageIds` are selected; drives the header checkbox. */
export function pageSelectionState(selected: ReadonlySet<string>, pageIds: readonly string[]): PageSelectionState {
  if (pageIds.length === 0) return 'none';
  let hits = 0;
  for (const id of pageIds) {
    if (selected.has(id)) hits++;
  }
  if (hits === 0) return 'none';
  return hits === pageIds.length ? 'all' : 'some';
}

/**
 * A new set: `stored` restricted to `viewIds`, then with `ids` added (`on`) or removed.
 * Restricting first means a filter change followed by any click drops stale hidden rows.
 */
export function withSelection(
  stored: ReadonlySet<string>,
  viewIds: readonly string[],
  ids: readonly string[],
  on: boolean,
): Set<string> {
  const next = visibleSelection(stored, viewIds);
  const inView = new Set(viewIds);
  for (const id of ids) {
    if (on) {
      if (inView.has(id)) next.add(id);
    } else {
      next.delete(id);
    }
  }
  return next;
}
