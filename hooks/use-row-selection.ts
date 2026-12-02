'use client';

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { pageSelectionState, visibleSelection, withSelection } from '@/lib/row-selection';
import type { PageSelectionState } from '@/lib/row-selection';

/**
 * Row selection for the board tables, in two steps because the board pages return early
 * (loading / error) before they derive their filtered rows:
 *
 *   const rowSelectionState = useRowSelection();            // with the other hooks, top of the component
 *   ...early returns...
 *   const selection = resolveRowSelection(rowSelectionState, sortedItems.map((it) => String(it.id)));
 *
 * `selection` only ever exposes ids that are in the current view, so filters are honoured
 * automatically by anything that consumes it (export dialog, file download, counters).
 */
export interface RowSelectionState {
  stored: Set<string>;
  setStored: Dispatch<SetStateAction<Set<string>>>;
}

export function useRowSelection(): RowSelectionState {
  const [stored, setStored] = useState<Set<string>>(() => new Set());
  return { stored, setStored };
}

export interface RowSelection {
  /** Selected row ids that are in the current (filtered + sorted) view. */
  ids: Set<string>;
  count: number;
  /** Rows in the current view, across all pages. */
  viewCount: number;
  isSelected(id: string): boolean;
  toggle(id: string, on: boolean): void;
  setMany(ids: readonly string[], on: boolean): void;
  selectAllInView(): void;
  clear(): void;
  pageState(pageIds: readonly string[]): PageSelectionState;
}

/** Plain function (not a hook): safe to call after a component's early returns. */
export function resolveRowSelection(state: RowSelectionState, viewIds: readonly string[]): RowSelection {
  const ids = visibleSelection(state.stored, viewIds);
  const { setStored } = state;
  const view = Array.from(viewIds);
  return {
    ids,
    count: ids.size,
    viewCount: view.length,
    isSelected: (id) => ids.has(id),
    toggle: (id, on) => setStored((prev) => withSelection(prev, view, [id], on)),
    setMany: (list, on) => setStored((prev) => withSelection(prev, view, list, on)),
    selectAllInView: () => setStored(new Set(view)),
    clear: () => setStored(new Set()),
    pageState: (pageIds) => pageSelectionState(ids, pageIds),
  };
}
