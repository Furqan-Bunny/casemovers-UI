// Advanced filter rules for DataTable: a list of (column, operator, value) rules
// joined by AND or OR. Evaluated client-side against each row's display value.

export type FilterOperator =
  | 'contains'
  | 'not_contains'
  | 'equals'
  | 'not_equals'
  | 'starts_with'
  | 'ends_with'
  | 'is_empty'
  | 'is_not_empty'
  | 'gt'
  | 'lt'
  | 'before'
  | 'after';

export interface FilterRule {
  id: string;
  columnId: string;
  operator: FilterOperator;
  value: string;
}

export interface AdvancedFilterState {
  join: 'and' | 'or';
  rules: FilterRule[];
}

export const OPERATOR_LABELS: Record<FilterOperator, string> = {
  contains: 'contains',
  not_contains: 'does not contain',
  equals: 'is',
  not_equals: 'is not',
  starts_with: 'starts with',
  ends_with: 'ends with',
  is_empty: 'is empty',
  is_not_empty: 'is not empty',
  gt: 'greater than',
  lt: 'less than',
  before: 'before',
  after: 'after',
};

export type ColumnKind = 'text' | 'number' | 'date';

export function operatorsFor(kind: ColumnKind): FilterOperator[] {
  if (kind === 'number') return ['equals', 'not_equals', 'gt', 'lt', 'is_empty', 'is_not_empty'];
  if (kind === 'date') return ['before', 'after', 'equals', 'is_empty', 'is_not_empty'];
  return ['contains', 'not_contains', 'equals', 'not_equals', 'starts_with', 'ends_with', 'is_empty', 'is_not_empty'];
}

export const needsValue = (op: FilterOperator) => op !== 'is_empty' && op !== 'is_not_empty';

function toText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(toText).join(', ');
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    const o = v as any;
    if (typeof o.toDate === 'function') return o.toDate().toISOString();
    if (typeof o._seconds === 'number') return new Date(o._seconds * 1000).toISOString();
    if (typeof o.seconds === 'number') return new Date(o.seconds * 1000).toISOString();
    return o.label ?? o.name ?? o.text ?? JSON.stringify(o);
  }
  return String(v);
}

function toTime(v: unknown): number | null {
  const t = toText(v);
  if (!t) return null;
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : ms;
}

export function matchRule(cellValue: unknown, rule: FilterRule): boolean {
  const raw = toText(cellValue);
  const text = raw.toLowerCase().trim();
  const val = (rule.value || '').toLowerCase().trim();
  switch (rule.operator) {
    case 'is_empty':
      return text === '';
    case 'is_not_empty':
      return text !== '';
    case 'contains':
      return text.includes(val);
    case 'not_contains':
      return !text.includes(val);
    case 'equals':
      if (toTime(cellValue) !== null && /^\d{4}-\d{2}-\d{2}$/.test(rule.value)) {
        return raw.slice(0, 10) === rule.value;
      }
      return text === val;
    case 'not_equals':
      return text !== val;
    case 'starts_with':
      return text.startsWith(val);
    case 'ends_with':
      return text.endsWith(val);
    case 'gt':
    case 'lt': {
      const a = parseFloat(raw.replace(/[^0-9.\-]/g, ''));
      const b = parseFloat(rule.value);
      if (Number.isNaN(a) || Number.isNaN(b)) return false;
      return rule.operator === 'gt' ? a > b : a < b;
    }
    case 'before':
    case 'after': {
      const a = toTime(cellValue);
      const b = toTime(rule.value);
      if (a === null || b === null) return false;
      return rule.operator === 'before' ? a < b : a > b;
    }
    default:
      return true;
  }
}

export function rowMatches(
  getValue: (columnId: string) => unknown,
  state: AdvancedFilterState | undefined
): boolean {
  const active = (state?.rules || []).filter(r => r.columnId && (!needsValue(r.operator) || r.value !== ''));
  if (!active.length) return true;
  const results = active.map(r => matchRule(getValue(r.columnId), r));
  return state!.join === 'or' ? results.some(Boolean) : results.every(Boolean);
}

export { toText as cellText };
