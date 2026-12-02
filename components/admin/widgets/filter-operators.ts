// Filter-rule operator catalogue for the widget editor: labels, grouping, which operators make
// sense for a column kind, and what kind of value input each operator needs.
import { isAggregatableColumnType, isDateLikeColumnType } from '@/lib/monday-column-kinds';
import type { WidgetFilterOperator } from '@/lib/types/dashboard';

export const OPERATOR_LABELS: Record<WidgetFilterOperator, string> = {
  equals: 'Equals',
  not_equals: 'Not Equals',
  contains: 'Contains',
  not_contains: 'Not Contains',
  is_empty: 'Is Empty',
  is_not_empty: 'Is Not Empty',
  is_checked: 'Is Checked',
  is_unchecked: 'Is Not Checked',
  is_today: 'Is Today',
  is_this_week: 'Is This Week',
  is_this_month: 'Is This Month',
  is_past: 'Is In The Past',
  is_future: 'Is In The Future',
  is_before: 'Is Before',
  is_after: 'Is After',
  greater_than: 'Greater Than',
  less_than: 'Less Than',
  updated_within_days: 'Updated within last N days',
  not_updated_within_days: 'Not updated in last N days',
};

export interface OperatorGroup { label: string; operators: WidgetFilterOperator[] }

const TEXT_OPS: WidgetFilterOperator[] = ['equals', 'not_equals', 'contains', 'not_contains'];
const DATE_OPS: WidgetFilterOperator[] = ['is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future', 'is_before', 'is_after'];
const UPDATED_OPS: WidgetFilterOperator[] = ['updated_within_days', 'not_updated_within_days'];
const NUMBER_OPS: WidgetFilterOperator[] = ['greater_than', 'less_than'];
const CHECKBOX_OPS: WidgetFilterOperator[] = ['is_checked', 'is_unchecked'];
const EMPTY_OPS: WidgetFilterOperator[] = ['is_empty', 'is_not_empty'];

/** Synthetic column id for "Last Updated (Monday)" — item.updated_at, not a real column. */
export const UPDATED_AT_COLUMN_ID = '__updated_at__';

export const ALL_OPERATOR_GROUPS: OperatorGroup[] = [
  { label: 'Text', operators: TEXT_OPS },
  { label: 'Date', operators: [...DATE_OPS, ...UPDATED_OPS] },
  { label: 'Number', operators: NUMBER_OPS },
  { label: 'Checkbox', operators: CHECKBOX_OPS },
  { label: 'Status', operators: EMPTY_OPS },
];

/**
 * Operators offered for a column. Unknown column (nothing selected / type unknown) -> everything.
 * A saved operator that the column kind would not offer stays selectable under "Current (legacy)"
 * so existing configurations never silently change.
 */
export function operatorGroupsForColumn(columnId: string, columnType: string | undefined, current?: WidgetFilterOperator): OperatorGroup[] {
  let groups: OperatorGroup[];
  if (columnId === UPDATED_AT_COLUMN_ID) {
    groups = [{ label: 'Date', operators: [...UPDATED_OPS, ...DATE_OPS] }];
  } else if (!columnId || columnType === undefined) {
    groups = ALL_OPERATOR_GROUPS;
  } else {
    groups = [{ label: 'Text', operators: TEXT_OPS }];
    if (isDateLikeColumnType(columnType)) groups.push({ label: 'Date', operators: [...DATE_OPS, ...UPDATED_OPS] });
    if (isAggregatableColumnType(columnType) || columnType === 'formula') groups.push({ label: 'Number', operators: NUMBER_OPS });
    if (columnType === 'checkbox') groups.push({ label: 'Checkbox', operators: CHECKBOX_OPS });
    groups.push({ label: 'Status', operators: EMPTY_OPS });
  }
  if (current && !groups.some(g => g.operators.includes(current))) {
    groups = [...groups, { label: 'Current (legacy)', operators: [current] }];
  }
  return groups;
}

export type ValueInputKind = 'date' | 'days' | 'number' | 'text' | 'none';

export function valueInputKind(operator: WidgetFilterOperator | string): ValueInputKind {
  if (operator === 'is_before' || operator === 'is_after') return 'date';
  if (operator === 'updated_within_days' || operator === 'not_updated_within_days') return 'days';
  if (operator === 'greater_than' || operator === 'less_than') return 'number';
  if ((EMPTY_OPS as string[]).includes(operator) || (CHECKBOX_OPS as string[]).includes(operator) || (DATE_OPS as string[]).includes(operator)) return 'none';
  return 'text';
}

export const isValidOperator = (op: unknown): op is WidgetFilterOperator =>
  typeof op === 'string' && Object.prototype.hasOwnProperty.call(OPERATOR_LABELS, op);
