// Server-side resolution of the dashboard widgets a user may run.
//
// The browser sends widget IDS only; the definitions (board, columns, filters, aggregation)
// come from the admin-saved configuration resolved here. Unknown ids are never executed.
// Pure (type-only imports) so Node unit tests can load it directly.
import type { DashboardWidget, WidgetsConfig } from '../types/dashboard';

export interface ResolvedWidgetSet {
  byId: Map<string, DashboardWidget>;
  source: 'custom' | 'role' | 'none';
  duplicateIds: string[];
}

// Precedence mirrors app/api/stakeholder/dashboard-config/route.ts and
// lib/resolve-user-dashboards.ts: an ENABLED custom (per-user / company / template) widgets
// config wins outright; otherwise the union of widgets from every sub-role-matched active role
// config whose widgets are enabled (first occurrence of an id wins). A union — not "first
// match" — so the server set is a superset of whatever the client was handed.
export function resolveEffectiveWidgets(input: {
  customConfig: { widgetsConfig?: WidgetsConfig | null } | null | undefined;
  matchedRoleConfigs: ReadonlyArray<{ widgetsConfig?: WidgetsConfig | null } | null | undefined>;
}): ResolvedWidgetSet {
  const byId = new Map<string, DashboardWidget>();
  const duplicateIds: string[] = [];
  const add = (w: any) => {
    if (!w || typeof w.id !== 'string') return;
    if (byId.has(w.id)) { duplicateIds.push(w.id); return; }
    byId.set(w.id, w as DashboardWidget);
  };
  const custom = input.customConfig?.widgetsConfig;
  if (custom?.enabled && Array.isArray(custom.widgets)) {
    custom.widgets.forEach(add);
    return { byId, source: 'custom', duplicateIds };
  }
  for (const cfg of input.matchedRoleConfigs || []) {
    const wc = cfg?.widgetsConfig;
    if (wc?.enabled && Array.isArray(wc.widgets)) wc.widgets.forEach(add);
  }
  return { byId, source: byId.size ? 'role' : 'none', duplicateIds };
}

export const MAX_WIDGET_IDS_PER_REQUEST = 60;
const WIDGET_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

// Requested ids -> server-side definitions. `rejected` means the request itself is malformed.
export function selectRequestedWidgets(
  set: ResolvedWidgetSet,
  requestedIds: unknown,
): { widgets: DashboardWidget[]; unknownIds: string[]; rejected: boolean } {
  if (!Array.isArray(requestedIds)) return { widgets: [], unknownIds: [], rejected: true };
  const ids = Array.from(new Set(
    requestedIds.filter((x): x is string => typeof x === 'string' && WIDGET_ID_RE.test(x)),
  ));
  if (ids.length === 0 || ids.length > MAX_WIDGET_IDS_PER_REQUEST) {
    return { widgets: [], unknownIds: [], rejected: true };
  }
  const widgets: DashboardWidget[] = [];
  const unknownIds: string[] = [];
  for (const id of ids) {
    const w = set.byId.get(id);
    if (w) widgets.push(w); else unknownIds.push(id);
  }
  return { widgets, unknownIds, rejected: false };
}

const RUNNABLE_TYPES = ['count', 'list', 'pie_chart', 'line_chart'];
const AGGREGATIONS = ['count', 'sum', 'avg', 'min', 'max'];

// Lightweight read-time guard. Full validation happens at save time (lib/widgets/schema.ts);
// stored legacy data must not crash the route, just be skipped.
export function isRunnableWidget(w: any): w is DashboardWidget {
  return !!w
    && typeof w.id === 'string'
    && typeof w.boardSlug === 'string' && w.boardSlug.length > 0
    && RUNNABLE_TYPES.includes(w.type)
    && (w.aggregation == null || AGGREGATIONS.includes(w.aggregation))
    && (w.valueMode == null || w.valueMode === 'count' || w.valueMode === 'sum');
}
