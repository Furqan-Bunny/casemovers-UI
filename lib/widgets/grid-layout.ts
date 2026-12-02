// Free-grid layout model shared by the stakeholder grid renderer, the admin Layout tab and the
// layout API route. Pure: type-only imports so node:test can load it.
//
// Precedence when rendering: per-user/company override -> admin `widget.layout` -> flow by
// `size`/`type` in `order`. Flow placement starts BELOW every pinned item so a widget without a
// saved rectangle never overlaps one that has.
import type { DashboardWidget, WidgetLayout, WidgetSize, WidgetType } from '@/lib/types/dashboard';

export const GRID_COLS = 12;
export const ROW_HEIGHT = 40;                       // px per grid row on dashboards
export const GRID_MARGIN: [number, number] = [16, 16];
export const GRID_BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 } as const;
export const GRID_COLS_BY_BREAKPOINT = { lg: 12, md: 12, sm: 6, xs: 1, xxs: 1 } as const;
export const METRIC_HEIGHT = 3;                     // rows for a metric card
export const PANEL_HEIGHT = 7;                      // rows for lists / charts
export const MAX_LAYOUT_KEYS = 100;
export const MAX_LAYOUT_KEY_LENGTH = 128;
export const MAX_H = 100;
export const MAX_Y = 1000;

export interface GridItem { i: string; x: number; y: number; w: number; h: number; minW?: number; minH?: number }
export type LayoutMap = Record<string, WidgetLayout>;

type LayoutWidget = Pick<DashboardWidget, 'id' | 'size' | 'type' | 'order'> & { layout?: Partial<WidgetLayout> | null };

export function sizeToWidth(size: WidgetSize | string | undefined): number {
  switch (size) {
    case 'large': return GRID_COLS;
    case 'medium': return 6;
    default: return 3;
  }
}

export function widthToSize(w: number): WidgetSize {
  if (w >= 10) return 'large';
  if (w >= 5) return 'medium';
  return 'small';
}

export function typeToHeight(type: WidgetType | string | undefined): number {
  return type === 'count' ? METRIC_HEIGHT : PANEL_HEIGHT;
}

export function minSizeForType(type: WidgetType | string | undefined): { minW: number; minH: number } {
  return type === 'count' ? { minW: 2, minH: 2 } : { minW: 3, minH: 4 };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Round and clamp a rectangle into the 12-column grid. Null when any side is not a finite number. */
export function normalizeRect(r: { x: unknown; y: unknown; w: unknown; h: unknown } | null | undefined): WidgetLayout | null {
  if (!r || !isNum(r.x) || !isNum(r.y) || !isNum(r.w) || !isNum(r.h)) return null;
  const w = clamp(Math.round(r.w), 1, GRID_COLS);
  const h = clamp(Math.round(r.h), 1, MAX_H);
  const x = clamp(Math.round(r.x), 0, GRID_COLS - w);
  const y = clamp(Math.round(r.y), 0, MAX_Y);
  return { x, y, w, h };
}

const KEY_RE = /^[A-Za-z0-9_-]+$/;

/**
 * Validate a layout map from a request. `{}` is valid (it clears an override). Entries with a
 * malformed key or non-numeric sides are dropped; too many keys or a non-object is an error.
 */
export function sanitizeLayoutMap(
  raw: unknown,
  opts: { maxKeys?: number; allowedIds?: Iterable<string> | null } = {},
): { ok: true; layout: LayoutMap } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Invalid layout payload' };
  const entries = Object.entries(raw as Record<string, unknown>);
  const maxKeys = opts.maxKeys ?? MAX_LAYOUT_KEYS;
  if (entries.length > maxKeys) return { ok: false, error: `Layout has too many entries (max ${maxKeys})` };
  const allowed = opts.allowedIds ? new Set(opts.allowedIds) : null;
  const layout: LayoutMap = {};
  for (const [id, v] of entries) {
    if (id.length > MAX_LAYOUT_KEY_LENGTH || !KEY_RE.test(id)) continue;
    if (allowed && !allowed.has(id)) continue;
    const rect = normalizeRect(v as any);
    if (rect) layout[id] = rect;
  }
  return { ok: true, layout };
}

const byOrder = <T extends { order?: number }>(widgets: T[]): T[] =>
  widgets.map((w, i) => ({ w, i })).sort((a, b) => ((a.w.order ?? 0) - (b.w.order ?? 0)) || (a.i - b.i)).map(x => x.w);

/** A widget's own saved rectangle, with w/h filled from size/type when the admin saved only x/y. */
function pinnedRect(widget: LayoutWidget, override?: LayoutMap | null): WidgetLayout | null {
  const saved = override?.[widget.id] ?? widget.layout;
  if (!saved) return null;
  return normalizeRect({
    x: saved.x,
    y: saved.y,
    w: isNum(saved.w) ? saved.w : sizeToWidth(widget.size),
    h: isNum(saved.h) ? saved.h : typeToHeight(widget.type),
  });
}

/** Build the react-grid-layout items: override -> admin layout -> flow (below all pinned items). */
export function buildGridLayout(widgets: LayoutWidget[], override?: LayoutMap | null): GridItem[] {
  const sorted = byOrder(widgets);
  const items: GridItem[] = [];
  const flow: LayoutWidget[] = [];
  let bottom = 0;
  for (const wdg of sorted) {
    const rect = pinnedRect(wdg, override);
    if (rect) {
      items.push({ i: wdg.id, ...rect, ...minSizeForType(wdg.type) });
      bottom = Math.max(bottom, rect.y + rect.h);
    } else {
      flow.push(wdg);
    }
  }
  let x = 0;
  let y = bottom;
  let rowH = 0;
  for (const wdg of flow) {
    const w = sizeToWidth(wdg.size);
    const h = typeToHeight(wdg.type);
    if (x + w > GRID_COLS) { x = 0; y += rowH; rowH = 0; }
    items.push({ i: wdg.id, x, y, w, h, ...minSizeForType(wdg.type) });
    x += w;
    rowH = Math.max(rowH, h);
  }
  return items;
}

export function layoutItemsToMap(items: Pick<GridItem, 'i' | 'x' | 'y' | 'w' | 'h'>[]): LayoutMap {
  const map: LayoutMap = {};
  for (const it of items) {
    const rect = normalizeRect(it);
    if (rect) map[it.i] = rect;
  }
  return map;
}

/** Reading order of a layout: top-to-bottom, then left-to-right; widgets without a rectangle keep their relative order after the placed ones. */
export function deriveOrderFromLayout<T extends { id: string; order: number }>(widgets: T[], layout: LayoutMap | GridItem[]): T[] {
  const map: LayoutMap = Array.isArray(layout) ? layoutItemsToMap(layout) : layout;
  const indexed = widgets.map((w, i) => ({ w, i, r: map[w.id] }));
  indexed.sort((a, b) => {
    if (a.r && b.r) return (a.r.y - b.r.y) || (a.r.x - b.r.x) || (a.i - b.i);
    if (a.r) return -1;
    if (b.r) return 1;
    return ((a.w.order ?? 0) - (b.w.order ?? 0)) || (a.i - b.i);
  });
  return indexed.map((x, idx) => (x.w.order === idx ? x.w : { ...x.w, order: idx }));
}

/** Commit an edited grid: write each widget's rectangle, keep `size` in step with `w`, re-derive `order`. */
export function applyGridLayoutToWidgets<T extends DashboardWidget>(widgets: T[], items: Pick<GridItem, 'i' | 'x' | 'y' | 'w' | 'h'>[]): T[] {
  const map = layoutItemsToMap(items);
  const next = widgets.map(w => {
    const rect = map[w.id];
    if (!rect) return w;
    const size = widthToSize(rect.w);
    const same = w.layout && w.layout.x === rect.x && w.layout.y === rect.y && w.layout.w === rect.w && w.layout.h === rect.h && w.size === size;
    return same ? w : { ...w, layout: rect, size };
  });
  return deriveOrderFromLayout(next, map);
}

export const hasAnyLayout = (widgets: Pick<DashboardWidget, 'layout'>[]): boolean => widgets.some(w => !!w.layout);

/** After a list reorder: keep each widget's w/h, re-flow x/y in `order`. Every widget gets a rectangle. */
export function reflowGridLayout<T extends DashboardWidget>(widgets: T[]): T[] {
  const sorted = byOrder(widgets);
  let x = 0;
  let y = 0;
  let rowH = 0;
  const placed = new Map<string, WidgetLayout>();
  for (const w of sorted) {
    const width = clamp(w.layout?.w ?? sizeToWidth(w.size), 1, GRID_COLS);
    const height = clamp(w.layout?.h ?? typeToHeight(w.type), 1, MAX_H);
    if (x + width > GRID_COLS) { x = 0; y += rowH; rowH = 0; }
    placed.set(w.id, { x, y, w: width, h: height });
    x += width;
    rowH = Math.max(rowH, height);
  }
  return widgets.map(w => {
    const rect = placed.get(w.id)!;
    const same = w.layout && w.layout.x === rect.x && w.layout.y === rect.y && w.layout.w === rect.w && w.layout.h === rect.h;
    return same ? w : { ...w, layout: rect };
  });
}

/** Rectangle for a widget added to a dashboard that already has admin layouts: full row below everything. */
export function appendLayoutForNewWidget<T extends DashboardWidget>(widget: T, existing: Pick<DashboardWidget, 'layout'>[]): T {
  let bottom = 0;
  for (const w of existing) if (w.layout) bottom = Math.max(bottom, w.layout.y + w.layout.h);
  return { ...widget, layout: { x: 0, y: bottom, w: sizeToWidth(widget.size), h: typeToHeight(widget.type) } };
}

/** Strip every widget's rectangle (admin "Reset layout"). */
export function clearLayouts<T extends DashboardWidget>(widgets: T[]): T[] {
  return widgets.map(w => {
    if (!w.layout) return w;
    const { layout: _dropped, ...rest } = w;
    return rest as T;
  });
}
