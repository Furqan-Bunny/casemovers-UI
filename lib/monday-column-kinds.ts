// Central catalogue of the Monday.com column types the portal reasons about by kind.
// Zero imports on purpose: imported by API routes, client components and Node unit tests.

// Always hold a number (or nothing).
export const STRICT_NUMERIC_COLUMN_TYPES = ['numbers', 'numeric', 'rating'] as const;

// May hold a number depending on what they mirror / compute. Parsed per row; rows whose
// value is not numeric are skipped and reported, never summed as 0.
export const MAYBE_NUMERIC_COLUMN_TYPES = ['mirror', 'formula'] as const;

// Formula results are only exposed through `... on FormulaValue { display_value }` on Monday
// API versions >= 2025-01, while the widgets route pins 2024-01. Until a guarded formula fetch
// ships, formula columns are not offered for aggregation.
export const FORMULA_AGGREGATION_ENABLED = false;

export const WIDGET_AGGREGATABLE_COLUMN_TYPES: ReadonlySet<string> = new Set<string>([
  ...STRICT_NUMERIC_COLUMN_TYPES,
  'mirror',
  ...(FORMULA_AGGREGATION_ENABLED ? ['formula'] : []),
]);

// Existing board-page "Sum Columns" eligibility (comma-joined cell values summed for display).
// Kept separate so that feature's behaviour is unchanged.
export const SUM_COLUMN_ELIGIBLE_TYPES: ReadonlySet<string> = new Set(['numbers', 'numeric', 'mirror', 'formula']);

// Columns whose text is a date (for filter-operator selection in the admin UI).
export const DATE_LIKE_COLUMN_TYPES: ReadonlySet<string> = new Set(['date', 'creation_log', 'last_updated', 'pulse_updated']);

// Column types Monday will not let the API write to (or that the portal never edits).
export const NON_EDITABLE_COLUMN_TYPES: ReadonlySet<string> = new Set([
  'lookup', 'mirror', 'formula', 'auto_number', 'item_id', 'button', 'last_updated', 'creation_log',
  'dependency', 'subtasks', 'name', 'pulse_updated', 'board_relation',
]);

export function isAggregatableColumnType(type: string | null | undefined): boolean {
  return !!type && WIDGET_AGGREGATABLE_COLUMN_TYPES.has(type);
}

export function isStrictNumericColumnType(type: string | null | undefined): boolean {
  return !!type && (STRICT_NUMERIC_COLUMN_TYPES as readonly string[]).includes(type);
}

export function isDateLikeColumnType(type: string | null | undefined): boolean {
  return !!type && DATE_LIKE_COLUMN_TYPES.has(type);
}
