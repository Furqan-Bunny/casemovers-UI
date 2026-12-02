'use client';

import { Checkbox } from '@/components/ui/checkbox';
import type { RowSelection } from '@/hooks/use-row-selection';

/**
 * Checkbox column for the board tables. All three pieces take the `RowSelection` that
 * `resolveRowSelection` returns, so the pages hold no selection logic of their own.
 *
 * The cells stop click propagation because the board rows navigate to the patient page on
 * click.
 */

const CELL_CLASS = 'w-10 px-4 py-3 align-middle';
const pluralRows = (n: number) => (n === 1 ? 'row' : 'rows');

/** Header checkbox: selects or clears every row on the current page. */
export function RowSelectHeaderCell({ selection, pageIds }: { selection: RowSelection; pageIds: readonly string[] }) {
  const state = selection.pageState(pageIds);
  return (
    <th scope="col" className={CELL_CLASS} onClick={(e) => e.stopPropagation()}>
      <Checkbox
        checked={state === 'all' ? true : state === 'some' ? 'indeterminate' : false}
        disabled={pageIds.length === 0}
        onCheckedChange={(value) => selection.setMany(pageIds, value === true)}
        aria-label={state === 'all' ? 'Deselect all rows on this page' : 'Select all rows on this page'}
      />
    </th>
  );
}

/** Per-row checkbox. */
export function RowSelectCell({ selection, id }: { selection: RowSelection; id: string }) {
  const checked = selection.isSelected(id);
  return (
    <td className={CELL_CLASS} onClick={(e) => e.stopPropagation()}>
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => selection.toggle(id, value === true)}
        aria-label={checked ? 'Deselect row' : 'Select row'}
      />
    </td>
  );
}

/**
 * "N of M rows selected · Select all M in view · Clear selection". Renders nothing while
 * nothing is selected, so it can sit permanently in the stats strip.
 */
export function RowSelectionSummary({ selection }: { selection: RowSelection }) {
  if (selection.count === 0) return null;
  const allInView = selection.count >= selection.viewCount;
  const linkClass = 'text-[#2B8C82] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm';
  return (
    <div className="flex items-center gap-3 text-sm text-gray-700" role="status" aria-live="polite">
      <span className="font-medium">
        {selection.count} of {selection.viewCount} {pluralRows(selection.viewCount)} selected
      </span>
      {!allInView && (
        <button type="button" className={linkClass} onClick={selection.selectAllInView}>
          Select all {selection.viewCount} in view
        </button>
      )}
      <button type="button" className={linkClass} onClick={selection.clear}>
        Clear selection
      </button>
    </div>
  );
}
