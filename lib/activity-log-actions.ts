/**
 * Activity Log action-filter helpers.
 *
 * The Activity Logs "Action" filter dropdown is built from the distinct action
 * values present in the log collections. Raw, that list is noisy: it contains
 * internal/system/error events that aren't real user activity, plus case-variant
 * duplicates (LOGIN vs login). These helpers produce a clean, de-duplicated list
 * of the meaningful actions for the dropdown.
 *
 * NOTE: log filtering compares actions case-insensitively, so collapsing variants
 * to a single representative here does not drop any matching rows.
 */

// Internal / system / error actions — not meaningful user activity, hidden from
// the Action filter dropdown (they still appear as rows for audit completeness).
const HIDDEN_ACTIONS = new Set<string>([
  'extension_sso_check',       // logged only on SSO server error
  'monday_columns_fetched',    // background Monday.com metadata fetch
  'monday_boards_fetched',     // background Monday.com metadata fetch
  'monday_api_key_updated',    // low-level config plumbing
]);

export function isHiddenLogAction(action: string | undefined | null): boolean {
  if (!action) return true;
  return HIDDEN_ACTIONS.has(String(action).toLowerCase());
}

/**
 * Build the cleaned, de-duplicated list of action values for the filter dropdown:
 *  - drops internal/system/error actions
 *  - collapses case-variant duplicates (keeps first-seen representative)
 *  - sorts alphabetically by display label
 */
export function buildActionFilterList(actions: Iterable<string | undefined | null>): string[] {
  const seen = new Map<string, string>(); // lowercase key -> representative value
  for (const raw of actions) {
    if (!raw) continue;
    if (isHiddenLogAction(raw)) continue;
    const key = String(raw).toLowerCase();
    if (!seen.has(key)) seen.set(key, raw);
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.toLowerCase().localeCompare(b.toLowerCase())
  );
}
