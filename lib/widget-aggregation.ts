// Numeric parsing and aggregation for dashboard metric widgets.
//
// Design rules:
//   * A cell that is not clearly numeric yields null and is COUNTED AS SKIPPED — it is never
//     treated as 0, so a sum can never be silently wrong because of "N/A" or "$ -" cells.
//   * NaN / Infinity never leave this module.
//   * Only `import type` here: this file is loaded directly by Node unit tests
//     (node --experimental-strip-types), which cannot resolve `@/` aliases.
import type { WidgetAggregation } from './types/dashboard';

export interface ColumnValueLike {
  id?: string;
  type?: string;
  text?: string | null;
  value?: string | null;          // Monday value JSON (string)
  display_value?: string | null;  // mirror / relation / formula display text
}

// Accepts: 1234, -5, +5, 1,234.50, $1,234.50, €12, 45%, .5, 1e3, and accounting negatives "(1,234.50)".
// Rejects: '', '-', 'null', 'abc', '12abc', '1.2.3', '1,2,3' (bad grouping), '12, 15.5' (a list — see parseNumericList).
const NUMERIC_RE = /^[-+]?[$€£¥]?\s*(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?\s*%?$/;

export function parseNumericText(raw: unknown): number | null {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  let s = String(raw).trim();
  if (s === '' || s === '-' || s === 'null' || s === 'NaN' || s === 'undefined') return null;
  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  if (!NUMERIC_RE.test(s)) return null;
  const n = Number(s.replace(/[$€£¥,\s%]/g, ''));
  if (!Number.isFinite(n)) return null; // e.g. "1e400"
  return negative ? -n : n;
}

// Mirror columns show ", "-joined values when several linked items contribute. Sum the parts
// when EVERY part is numeric; otherwise the cell is not numeric (matches the patient-page rule).
export function parseNumericList(raw: unknown): number | null {
  if (raw == null) return null;
  if (typeof raw === 'number') return parseNumericText(raw);
  const parts = String(raw).split(/,\s+/);
  if (parts.length <= 1) return parseNumericText(raw);
  const nums = parts.map(parseNumericText);
  if (nums.some(n => n === null)) return null;
  const sum = (nums as number[]).reduce((a, b) => a + b, 0);
  return Number.isFinite(sum) ? sum : null;
}

function nonEmpty(s: string | null | undefined): s is string {
  return !!s && s !== 'null' && s.trim() !== '';
}

function parseJsonSafe(v: string | null | undefined): any {
  if (!nonEmpty(v)) return undefined;
  try { return JSON.parse(v); } catch { return undefined; }
}

// Turn one Monday column value into a number, using the column type to pick the right field.
export function parseNumericCell(cv: ColumnValueLike | null | undefined, columnType: string | null | undefined): number | null {
  if (!cv) return null;
  switch (columnType) {
    case 'numbers':
    case 'numeric': {
      if (nonEmpty(cv.text)) return parseNumericText(cv.text);
      // Monday stores a numbers value as a JSON string: "\"1234.5\"" — or occasionally a bare number.
      const p = parseJsonSafe(cv.value);
      return typeof p === 'number' ? (Number.isFinite(p) ? p : null) : parseNumericText(p);
    }
    case 'rating': {
      const p = parseJsonSafe(cv.value);
      if (p && p.rating != null) return parseNumericText(p.rating);
      return parseNumericText(cv.text);
    }
    case 'mirror':
      return parseNumericList(nonEmpty(cv.display_value) ? cv.display_value : cv.text);
    case 'formula':
      return parseNumericText(nonEmpty(cv.display_value) ? cv.display_value : cv.text);
    default: {
      if (nonEmpty(cv.text)) return parseNumericText(cv.text);
      if (nonEmpty(cv.display_value)) return parseNumericList(cv.display_value);
      const p = parseJsonSafe(cv.value);
      if (typeof p === 'number') return Number.isFinite(p) ? p : null;
      if (typeof p === 'string') return parseNumericText(p);
      if (p && typeof p.text === 'string') return parseNumericText(p.text);
      return null;
    }
  }
}

export interface AggregationResult {
  value: number | null;
  count: number;         // rows considered
  numericCount: number;  // rows that contributed a number
  skipped: number;       // rows that did not
  aggregation: WidgetAggregation;
  columnId: string | null;
}

// Float noise guard (0.1 + 0.2 -> 0.3) without disturbing very large values.
function tidy(n: number): number {
  if (!Number.isFinite(n)) return n;
  if (Math.abs(n) >= 1e15) return n;
  return Math.round(n * 1e6) / 1e6;
}

export function aggregateItems(
  items: ReadonlyArray<{ column_values?: ColumnValueLike[] }>,
  opts: { aggregation: WidgetAggregation; columnId?: string | null; columnType?: string | null },
): AggregationResult {
  const count = items.length;
  const aggregation: WidgetAggregation = opts.aggregation || 'count';
  if (aggregation === 'count') {
    return { value: count, count, numericCount: count, skipped: 0, aggregation, columnId: null };
  }
  const columnId = opts.columnId || null;
  let numericCount = 0;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  if (columnId) {
    for (const it of items) {
      const cv = it?.column_values?.find(c => c.id === columnId);
      const n = parseNumericCell(cv, opts.columnType);
      if (n === null) continue;
      numericCount++;
      sum += n;
      if (n < min) min = n;
      if (n > max) max = n;
    }
  }
  const skipped = count - numericCount;
  if (numericCount === 0) {
    return { value: null, count, numericCount, skipped, aggregation, columnId };
  }
  const raw = aggregation === 'sum' ? sum
    : aggregation === 'avg' ? sum / numericCount
    : aggregation === 'min' ? min
    : max;
  const value = tidy(raw);
  return { value: Number.isFinite(value) ? value : null, count, numericCount, skipped, aggregation, columnId };
}

// Pie "sum" mode: numeric value of `columnId` summed per group. Non-numeric rows are skipped.
export function sumByGroup(
  items: ReadonlyArray<{ column_values?: ColumnValueLike[] }>,
  groupKeyOf: (item: any) => string,
  columnId: string,
  columnType: string | null | undefined,
): { groups: Record<string, number>; skipped: number; numericCount: number } {
  const groups: Record<string, number> = {};
  let skipped = 0;
  let numericCount = 0;
  for (const it of items) {
    const cv = it?.column_values?.find(c => c.id === columnId);
    const n = parseNumericCell(cv, columnType);
    if (n === null) { skipped++; continue; }
    numericCount++;
    const key = groupKeyOf(it) || 'Empty';
    groups[key] = tidy((groups[key] || 0) + n);
  }
  return { groups, skipped, numericCount };
}
