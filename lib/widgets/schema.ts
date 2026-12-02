// Save-time validation for `widgetsConfig`. Used by every API route that writes it and by the
// import validator (lib/dashboard-config-io.ts), so it must stay browser-safe: zod + types only.
//
// Strict where it matters for security (ids, slugs, column ids, enums, caps); lenient on
// cosmetics (size/icon/color/order fall back instead of failing) so legacy data keeps saving.
// Unknown keys are stripped (the admin UI's `expanded` flag, stale fields).
import { z } from 'zod';
import type { WidgetsConfig } from '../types/dashboard';

export const FILTER_OPERATORS = [
  'equals', 'not_equals', 'contains', 'not_contains', 'is_empty', 'is_not_empty',
  'is_checked', 'is_unchecked',
  'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future', 'is_before', 'is_after',
  'greater_than', 'less_than', 'updated_within_days', 'not_updated_within_days',
] as const;
export const WIDGET_TYPES = ['count', 'list', 'pie_chart', 'line_chart'] as const;
export const WIDGET_AGGREGATIONS = ['count', 'sum', 'avg', 'min', 'max'] as const;
export const WIDGET_SIZES = ['small', 'medium', 'large'] as const;

// Monday column ids: 'status', 'numeric_mkt375jm', 'date_1__1', 'subitem__text'; plus our
// '__updated_at__' sentinel. Never quotes, braces or spaces — these reach a GraphQL string.
export const COLUMN_ID_RE = /^[A-Za-z0-9_]{1,64}$/;
export const BOARD_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
export const WIDGET_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const ColumnId = z.string().regex(COLUMN_ID_RE, 'invalid column id');

export const WidgetFilterRuleSchema = z.object({
  columnId: ColumnId,
  operator: z.enum(FILTER_OPERATORS),
  value: z.string().max(500).default(''),
  columnTitle: z.string().max(200).optional(),
}).strip();

export const FieldFormatConfigSchema = z.object({
  type: z.enum(['auto', 'text', 'number', 'currency', 'date', 'phone']).optional(),
  dateStyle: z.string().max(40).optional(),
  includeTime: z.boolean().optional(),
  timeFormat: z.enum(['12h', '24h']).optional(),
  decimals: z.number().int().min(0).max(10).optional(),
  thousandsSeparator: z.boolean().optional(),
  currencySymbol: z.string().max(5).optional(),
  prefix: z.string().max(40).optional(),
  suffix: z.string().max(40).optional(),
  placeholder: z.string().max(40).optional(),
}).strip();

export const WidgetColumnConfigSchema = z.object({
  label: z.string().max(120).optional(),
  format: FieldFormatConfigSchema.optional(),
}).strip();

export const WidgetLayoutSchema = z.object({
  x: z.number().int().min(0).max(48),
  y: z.number().int().min(0).max(10000),
  w: z.number().int().min(1).max(48),
  h: z.number().int().min(1).max(200),
}).strip();

export const DashboardWidgetSchema = z.object({
  id: z.string().regex(WIDGET_ID_RE, 'invalid widget id'),
  title: z.string().max(120).default(''),
  type: z.enum(WIDGET_TYPES),
  boardSlug: z.string().regex(BOARD_SLUG_RE, 'invalid board slug'),
  sourceColumnId: z.union([ColumnId, z.literal('')]).default(''),
  displayColumns: z.array(ColumnId).max(50).optional(),
  columnConfigs: z.record(ColumnId, WidgetColumnConfigSchema).optional(),
  filterRule: WidgetFilterRuleSchema.optional(),
  filterRules: z.array(WidgetFilterRuleSchema).max(20).optional(),
  filterLogic: z.enum(['and', 'or']).optional(),
  maxItems: z.number().int().min(0).max(1000).optional(),
  editable: z.boolean().optional(),
  editableColumns: z.array(ColumnId).max(50).optional(),
  fileColumns: z.array(ColumnId).max(50).optional(),
  patientLinkColumnId: z.union([ColumnId, z.literal('')]).optional(),
  aggregation: z.enum(WIDGET_AGGREGATIONS).optional(),
  aggregateColumnId: z.union([ColumnId, z.literal('')]).optional(),
  valueFormat: FieldFormatConfigSchema.optional(),
  valueMode: z.enum(['count', 'sum']).optional(),
  drillthrough: z.boolean().optional(),
  size: z.enum(WIDGET_SIZES).catch('small'),
  placement: z.number().int().min(1).max(5).optional(),
  icon: z.string().max(40).catch('hash'),
  color: z.string().max(40).catch('blue'),
  order: z.number().int().min(0).max(10000).catch(0),
  layout: WidgetLayoutSchema.optional(),
}).strip().superRefine((w, ctx) => {
  const agg = w.aggregation || 'count';
  if (agg !== 'count' && w.type !== 'count') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['aggregation'], message: 'aggregation only applies to metric (count) widgets' });
  }
  if (agg !== 'count' && !w.aggregateColumnId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['aggregateColumnId'], message: 'aggregateColumnId is required for sum/avg/min/max' });
  }
  if (w.type === 'pie_chart' && w.valueMode === 'sum' && !w.aggregateColumnId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['aggregateColumnId'], message: 'aggregateColumnId is required when a pie chart sums a column' });
  }
});

export const WidgetsConfigSchema = z.object({
  enabled: z.boolean().default(false),
  widgets: z.array(DashboardWidgetSchema).max(100).default([]),
}).strip().superRefine((cfg, ctx) => {
  const seen = new Set<string>();
  cfg.widgets.forEach((w, i) => {
    if (seen.has(w.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['widgets', i, 'id'], message: `duplicate widget id ${w.id}` });
    seen.add(w.id);
  });
});

export type ValidatedWidgetsConfig = z.output<typeof WidgetsConfigSchema>;

export type WidgetsConfigValidation =
  | { ok: true; config: WidgetsConfig | null }
  | { ok: false; errors: string[] };

// null/undefined in -> null out (routes store `widgetsConfig || null`).
export function validateWidgetsConfig(input: unknown): WidgetsConfigValidation {
  if (input == null) return { ok: true, config: null };
  const r = WidgetsConfigSchema.safeParse(input);
  if (r.success) return { ok: true, config: r.data as unknown as WidgetsConfig };
  return {
    ok: false,
    errors: r.error.issues.slice(0, 20).map(i => `${i.path.join('.') || 'widgetsConfig'}: ${i.message}`),
  };
}

// A per-user / company `customDashboardConfig` carries its own `widgetsConfig`. Validate that
// nested config and return the object with the normalized (stripped) widgets in place. Objects
// without a `widgetsConfig` key pass through untouched.
export function validateCustomDashboardWidgets<T>(customConfig: T): { ok: true; config: T } | { ok: false; errors: string[] } {
  if (!customConfig || typeof customConfig !== 'object') return { ok: true, config: customConfig };
  const widgets = (customConfig as any).widgetsConfig;
  if (widgets === undefined) return { ok: true, config: customConfig };
  const r = validateWidgetsConfig(widgets);
  if (r.ok === false) return r;
  return { ok: true, config: { ...(customConfig as any), widgetsConfig: r.config } as T };
}
