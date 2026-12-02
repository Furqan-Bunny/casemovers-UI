/**
 * Sanitize user-supplied IDs to prevent GraphQL injection (H-6).
 * Monday.com IDs are always numeric — reject anything else.
 */

export function sanitizeNumericId(value: string | number | undefined | null): number | null {
  if (value === undefined || value === null || value === '') return null;
  const num = typeof value === 'number' ? value : parseInt(String(value), 10);
  if (isNaN(num) || !isFinite(num)) return null;
  return num;
}

export function sanitizeGraphQLString(value: string): string {
  // Escape characters that could break out of a GraphQL string literal
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

// Monday column ids ('status', 'numeric_mkt375jm', 'date_1__1', 'subitem__text') plus the
// portal's '__updated_at__' sentinel. Anything else must never reach a GraphQL string.
export const MONDAY_COLUMN_ID_RE = /^[A-Za-z0-9_]{1,64}$/;

export function isSafeMondayColumnId(id: unknown): id is string {
  return typeof id === 'string' && MONDAY_COLUMN_ID_RE.test(id);
}

// Strict numeric id: canonical digits-only string, or null. Unlike sanitizeNumericId this does
// not accept "123abc" (parseInt would), so it is safe to interpolate directly.
export function strictNumericId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const s = String(value).trim();
  return /^\d{1,20}$/.test(s) ? s : null;
}
