// Shared constants and editor-only types for the dashboard widget editor. Used by the admin
// dashboard modal and the per-user settings pages so the four former copies stay in sync.
import type { LucideIcon } from 'lucide-react';
import {
  User, FileText, Briefcase, Building2, DollarSign, Heart, Activity, Shield, Clock, Hash, Layers, MapPin,
} from 'lucide-react';
import type { DashboardWidget, WidgetAggregation, WidgetSize, WidgetType } from '@/lib/types/dashboard';

/** Editor shape: `expanded` is UI state only and is stripped by serializeWidgetsConfig on save. */
export type AdminWidget = DashboardWidget & { expanded?: boolean };
export interface AdminWidgetsConfig { enabled: boolean; widgets: AdminWidget[] }
/** Functional update so hosts never close over a stale form state. */
export type WidgetsConfigUpdater = (prev: AdminWidgetsConfig) => AdminWidgetsConfig;

export interface BoardColumnLike {
  id: string;
  name: string;
  type: string;
  settings?: Record<string, any> | null;
}

export interface BoardWithColumns {
  boardId: string;
  boardName: string;
  boardSlug: string;
  columns: BoardColumnLike[];
  /** Columns visible on the board page. Widget columns outside this set are hidden once the
   *  server allowlist is enforced, so the editor flags them. */
  visibleColumns?: string[];
}

export const EMPTY_WIDGETS_CONFIG: AdminWidgetsConfig = { enabled: false, widgets: [] };

export const WIDGET_TYPE_OPTIONS: { value: WidgetType; label: string; description: string }[] = [
  { value: 'count', label: 'Metric Card', description: 'Count, sum, average, min or max' },
  { value: 'list', label: 'Items List', description: 'List of recent items' },
  { value: 'pie_chart', label: 'Pie Chart', description: 'Value distribution' },
  { value: 'line_chart', label: 'Line Chart', description: 'Trend over time' },
];
export const widgetTypeLabel = (type: string): string => WIDGET_TYPE_OPTIONS.find(t => t.value === type)?.label || type;

export const WIDGET_SIZE_OPTIONS: { value: WidgetSize; label: string }[] = [
  { value: 'small', label: 'Small (1 col)' },
  { value: 'medium', label: 'Medium (2 col)' },
  { value: 'large', label: 'Large (Full width)' },
];

export const WIDGET_PLACEMENT_OPTIONS: { value: number; label: string; short: string }[] = [
  { value: 1, label: 'Slot 1 - After Welcome Header', short: 'After welcome header' },
  { value: 2, label: 'Slot 2 - After Info Section', short: 'After info section' },
  { value: 3, label: 'Slot 3 - After Stats/Metrics', short: 'After stats / metrics' },
  { value: 4, label: 'Slot 4 - After Main Content', short: 'After main content' },
  { value: 5, label: 'Slot 5 - Bottom of Page', short: 'Bottom of page' },
];

export const AGGREGATION_OPTIONS: { value: WidgetAggregation; label: string; description: string }[] = [
  { value: 'count', label: 'Count', description: 'Number of matching items' },
  { value: 'sum', label: 'Sum', description: 'Total of a numeric column' },
  { value: 'avg', label: 'Average', description: 'Mean of a numeric column' },
  { value: 'min', label: 'Minimum', description: 'Smallest value in a numeric column' },
  { value: 'max', label: 'Maximum', description: 'Largest value in a numeric column' },
];

export const WIDGET_ICON_OPTIONS: { value: string; label: string; icon: LucideIcon }[] = [
  { value: 'user', label: 'Person', icon: User },
  { value: 'file-text', label: 'Document', icon: FileText },
  { value: 'briefcase', label: 'Briefcase', icon: Briefcase },
  { value: 'building2', label: 'Building', icon: Building2 },
  { value: 'dollar-sign', label: 'Dollar', icon: DollarSign },
  { value: 'heart', label: 'Heart', icon: Heart },
  { value: 'activity', label: 'Activity', icon: Activity },
  { value: 'shield', label: 'Shield', icon: Shield },
  { value: 'clock', label: 'Clock', icon: Clock },
  { value: 'hash', label: 'Hash', icon: Hash },
  { value: 'layers', label: 'Layers', icon: Layers },
  { value: 'mail', label: 'Mail', icon: MapPin },
];

export const WIDGET_COLOR_OPTIONS: { value: string; bg: string; text: string; label: string }[] = [
  { value: 'blue', bg: 'bg-blue-100', text: 'text-blue-600', label: 'Blue' },
  { value: 'purple', bg: 'bg-purple-100', text: 'text-purple-600', label: 'Purple' },
  { value: 'amber', bg: 'bg-amber-100', text: 'text-amber-600', label: 'Amber' },
  { value: 'teal', bg: 'bg-teal-100', text: 'text-teal-600', label: 'Teal' },
  { value: 'green', bg: 'bg-green-100', text: 'text-green-600', label: 'Green' },
  { value: 'red', bg: 'bg-red-100', text: 'text-red-600', label: 'Red' },
  { value: 'orange', bg: 'bg-orange-100', text: 'text-orange-600', label: 'Orange' },
  { value: 'indigo', bg: 'bg-indigo-100', text: 'text-indigo-600', label: 'Indigo' },
];

export const getWidgetIcon = (name: string | undefined): LucideIcon =>
  WIDGET_ICON_OPTIONS.find(o => o.value === name)?.icon || Hash;
export const getWidgetColor = (name: string | undefined) =>
  WIDGET_COLOR_OPTIONS.find(o => o.value === name) || WIDGET_COLOR_OPTIONS[0];

export const columnsForBoard = (boards: BoardWithColumns[], boardSlug: string | undefined): BoardColumnLike[] =>
  boards.find(b => b.boardSlug === boardSlug)?.columns || [];

export interface MirrorTarget {
  columnId: string;
  type?: string;
  name?: string;
  boardName?: string;
}

/**
 * For a mirror column, resolve the column it mirrors from the boards loaded in the editor.
 * Monday keeps either `displayed_linked_columns: { [boardId]: [columnId] }` (current) or
 * `displayed_column: { [columnId]: true }` (legacy) in the mirror column's settings. Returns
 * null when the settings carry no target, and a target without `type` when the linked board
 * is not loaded.
 */
export function describeMirrorTarget(column: BoardColumnLike, boards: BoardWithColumns[]): MirrorTarget | null {
  const s = column.settings;
  if (!s || typeof s !== 'object') return null;
  const candidates: { boardId?: string; columnId: string }[] = [];
  const linked = (s as any).displayed_linked_columns;
  if (linked && typeof linked === 'object') {
    for (const [boardId, cols] of Object.entries(linked)) {
      if (Array.isArray(cols)) for (const c of cols) if (typeof c === 'string') candidates.push({ boardId, columnId: c });
    }
  }
  const displayed = (s as any).displayed_column;
  if (displayed && typeof displayed === 'object') {
    for (const c of Object.keys(displayed)) candidates.push({ columnId: c });
  }
  if (candidates.length === 0) return null;
  for (const cand of candidates) {
    const pool = cand.boardId ? boards.filter(b => String(b.boardId) === String(cand.boardId)) : boards;
    for (const b of pool) {
      const col = b.columns.find(c => c.id === cand.columnId);
      if (col) return { columnId: cand.columnId, type: col.type, name: col.name, boardName: b.boardName };
    }
  }
  return { columnId: candidates[0].columnId };
}
