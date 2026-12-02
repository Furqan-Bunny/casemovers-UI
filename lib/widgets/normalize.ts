// Load/save normalisation for the widgets editor. Pure: type-only imports so node:test can load it.
//
// normalizeWidgetsConfig  — stored config -> editor state (sorted, sequential `order`, defaults,
//                           legacy single `filterRule` folded into `filterRules`).
// serializeWidgetsConfig  — editor state -> stored config (UI-only fields stripped, defaults and
//                           empty values omitted, column lists pruned to the displayed columns).
import type { DashboardWidget, FieldFormatConfig, WidgetFilterRule, WidgetsConfig } from '@/lib/types/dashboard';

export type EditableWidget = DashboardWidget & { expanded?: boolean };
export interface EditableWidgetsConfig { enabled: boolean; widgets: EditableWidget[] }

const WIDGET_TYPES = ['count', 'list', 'pie_chart', 'line_chart'];
const WIDGET_SIZES = ['small', 'medium', 'large'];
const AGGREGATIONS = ['count', 'sum', 'avg', 'min', 'max'];

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const dedupe = (ids: unknown[]): string[] => Array.from(new Set(ids.filter((x): x is string => typeof x === 'string' && x.length > 0)));

/** `order` = array index (only allocates new objects for widgets whose order changes). */
export function resequenceOrder<T extends { order?: number }>(widgets: T[]): T[] {
  return widgets.map((w, i) => (w.order === i ? w : { ...w, order: i }));
}

export function normalizeWidgetsConfig(input: unknown): EditableWidgetsConfig {
  const cfg: any = input && typeof input === 'object' ? input : {};
  const list: any[] = Array.isArray(cfg.widgets) ? cfg.widgets.filter((w: unknown) => w && typeof w === 'object') : [];
  // Stable sort by stored order, falling back to array position.
  const sorted = list
    .map((w, i) => ({ w, i }))
    .sort((a, b) => (num(a.w.order, a.i) - num(b.w.order, b.i)) || (a.i - b.i))
    .map(x => x.w);

  const widgets: EditableWidget[] = sorted.map((w, i) => {
    const out: any = { ...w };
    out.id = str(out.id) || `widget-${Date.now()}-${i}`;
    out.title = str(out.title);
    out.type = WIDGET_TYPES.includes(out.type) ? out.type : 'count';
    out.boardSlug = str(out.boardSlug);
    out.sourceColumnId = str(out.sourceColumnId);
    out.size = WIDGET_SIZES.includes(out.size) ? out.size : 'small';
    out.placement = Number.isInteger(out.placement) && out.placement >= 1 ? out.placement : 1;
    out.icon = str(out.icon) || 'hash';
    out.color = str(out.color) || 'blue';
    out.order = i;
    // Legacy single rule -> rules array.
    const rules: any[] = Array.isArray(out.filterRules) ? out.filterRules.filter((r: any) => r && typeof r === 'object') : [];
    if (rules.length === 0 && out.filterRule && typeof out.filterRule === 'object' && out.filterRule.columnId) rules.push(out.filterRule);
    out.filterRules = rules;
    delete out.filterRule;
    out.filterLogic = out.filterLogic === 'or' ? 'or' : 'and';
    if (Array.isArray(out.displayColumns)) out.displayColumns = dedupe(out.displayColumns);
    if (Array.isArray(out.editableColumns)) out.editableColumns = dedupe(out.editableColumns);
    if (Array.isArray(out.fileColumns)) out.fileColumns = dedupe(out.fileColumns);
    if (out.aggregation !== undefined && !AGGREGATIONS.includes(out.aggregation)) delete out.aggregation;
    if (out.valueMode !== undefined && out.valueMode !== 'count' && out.valueMode !== 'sum') delete out.valueMode;
    out.expanded = false;
    return out as EditableWidget;
  });

  return { enabled: cfg.enabled === true, widgets };
}

const FORMAT_KEYS: (keyof FieldFormatConfig)[] = [
  'type', 'dateStyle', 'includeTime', 'timeFormat', 'decimals', 'thousandsSeparator', 'currencySymbol', 'prefix', 'suffix', 'placeholder',
];

export function isMeaningfulFormat(f: unknown): f is FieldFormatConfig {
  if (!f || typeof f !== 'object') return false;
  const x = f as FieldFormatConfig;
  return !!((x.type && x.type !== 'auto') || x.prefix || x.suffix || x.placeholder);
}

export function cleanFormat(f: FieldFormatConfig): FieldFormatConfig {
  const out: any = {};
  for (const k of FORMAT_KEYS) {
    const v = (f as any)[k];
    if (v === undefined || v === null || v === '') continue;
    out[k] = v;
  }
  return out as FieldFormatConfig;
}

function cleanRule(r: any): WidgetFilterRule {
  const out: WidgetFilterRule = { columnId: r.columnId == null ? '' : String(r.columnId), operator: r.operator, value: r.value == null ? '' : String(r.value) };
  if (typeof r.columnTitle === 'string' && r.columnTitle) out.columnTitle = r.columnTitle;
  return out;
}

function cleanLayout(l: any): DashboardWidget['layout'] | undefined {
  if (!l || typeof l !== 'object') return undefined;
  const vals = ['x', 'y', 'w', 'h'].map(k => l[k]);
  if (!vals.every(v => typeof v === 'number' && Number.isFinite(v))) return undefined;
  const [x, y, w, h] = vals.map(v => Math.round(v));
  if (w < 1 || h < 1 || x < 0 || y < 0) return undefined;
  return { x, y, w, h };
}

export function serializeWidgetsConfig(input: EditableWidgetsConfig | null | undefined): WidgetsConfig {
  if (!input) return { enabled: false, widgets: [] };
  const widgets: DashboardWidget[] = resequenceOrder(input.widgets || []).map((w) => {
    const rest: any = w;
    const display = Array.isArray(rest.displayColumns) && rest.displayColumns.length > 0 ? dedupe(rest.displayColumns) : undefined;
    const inDisplay = (id: string) => !display || display.includes(id);

    const out: any = {
      id: rest.id,
      title: str(rest.title),
      type: rest.type,
      boardSlug: str(rest.boardSlug),
      sourceColumnId: str(rest.sourceColumnId),
      size: WIDGET_SIZES.includes(rest.size) ? rest.size : 'small',
      placement: Number.isInteger(rest.placement) && rest.placement >= 1 ? rest.placement : 1,
      icon: str(rest.icon) || 'hash',
      color: str(rest.color) || 'blue',
      order: rest.order,
    };

    if (display) out.displayColumns = display;

    if (rest.columnConfigs && typeof rest.columnConfigs === 'object') {
      const cc: Record<string, any> = {};
      for (const [id, cfg] of Object.entries<any>(rest.columnConfigs)) {
        if (!cfg || typeof cfg !== 'object' || !inDisplay(id)) continue;
        const entry: any = {};
        if (typeof cfg.label === 'string' && cfg.label.trim()) entry.label = cfg.label.trim();
        if (isMeaningfulFormat(cfg.format)) entry.format = cleanFormat(cfg.format);
        if (Object.keys(entry).length > 0) cc[id] = entry;
      }
      if (Object.keys(cc).length > 0) out.columnConfigs = cc;
    }

    // A rule the admin started but left without a column, or whose column a board change
    // cleared, is kept so the server rejects the save. Dropping it would save the widget
    // without that filter and silently widen what it shows.
    const isStartedRule = (r: any) => !!r && typeof r === 'object' && !!(r.columnId || r.operator);
    const rules: any[] = Array.isArray(rest.filterRules)
      ? rest.filterRules.filter(isStartedRule)
      : (isStartedRule(rest.filterRule) ? [rest.filterRule] : []);
    if (rules.length > 0) {
      out.filterRules = rules.map(cleanRule);
      out.filterLogic = rest.filterLogic === 'or' ? 'or' : 'and';
    }

    if (Number.isInteger(rest.maxItems) && rest.maxItems > 0) out.maxItems = rest.maxItems;
    if (rest.editable) {
      out.editable = true;
      out.editableColumns = dedupe(Array.isArray(rest.editableColumns) ? rest.editableColumns : []).filter(inDisplay);
    }
    const files = dedupe(Array.isArray(rest.fileColumns) ? rest.fileColumns : []).filter(inDisplay);
    if (files.length > 0) out.fileColumns = files;
    if (str(rest.patientLinkColumnId)) out.patientLinkColumnId = rest.patientLinkColumnId;

    // Aggregation only on metric cards; pie sum mode only on pie charts. Both need a column.
    if (rest.type === 'count' && AGGREGATIONS.includes(rest.aggregation) && rest.aggregation !== 'count' && str(rest.aggregateColumnId)) {
      out.aggregation = rest.aggregation;
      out.aggregateColumnId = rest.aggregateColumnId;
    }
    if (rest.type === 'pie_chart' && rest.valueMode === 'sum' && str(rest.aggregateColumnId)) {
      out.valueMode = 'sum';
      out.aggregateColumnId = rest.aggregateColumnId;
    }
    if ((rest.type === 'count' || rest.type === 'pie_chart') && isMeaningfulFormat(rest.valueFormat)) {
      out.valueFormat = cleanFormat(rest.valueFormat);
    }
    // Drill-through is a metric-card feature; its columns ride along in displayColumns above.
    if (rest.type === 'count' && rest.drillthrough === true) out.drillthrough = true;

    const layout = cleanLayout(rest.layout);
    if (layout) out.layout = layout;

    return out as DashboardWidget;
  });

  return { enabled: input.enabled === true, widgets };
}
