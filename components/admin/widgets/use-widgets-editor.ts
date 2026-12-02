'use client';

// Host-agnostic widget editing handlers. The host owns the state (the modal's formData, or a
// settings page's widgetsConfig) and passes a functional `onChange(updater)`, so no handler ever
// closes over a stale copy of the form. Every mutation that changes positions ends with
// resequenceOrder so `order` is always 0..n-1 (the renderers sort by it); when the dashboard has
// an admin grid layout, list reorders also re-flow the grid so both views agree.
import { useCallback, useMemo } from 'react';
import { resequenceOrder } from '@/lib/widgets/normalize';
import {
  appendLayoutForNewWidget, applyGridLayoutToWidgets, clearLayouts, hasAnyLayout, reflowGridLayout, type GridItem,
} from '@/lib/widgets/grid-layout';
import type { WidgetType } from '@/lib/types/dashboard';
import {
  WIDGET_COLOR_OPTIONS, type AdminWidget, type BoardWithColumns, type WidgetsConfigUpdater,
} from './widget-shared';

const withGridInSync = (widgets: AdminWidget[]): AdminWidget[] => {
  const seq = resequenceOrder(widgets);
  return hasAnyLayout(seq) ? reflowGridLayout(seq) : seq;
};

export function useWidgetsEditor(onChange: (updater: WidgetsConfigUpdater) => void, boards: BoardWithColumns[]) {
  const setEnabled = useCallback((enabled: boolean) => onChange(prev => ({ ...prev, enabled })), [onChange]);

  const addWidget = useCallback(() => onChange(prev => {
    const first = boards[0];
    let widget: AdminWidget = {
      id: `widget-${Date.now()}`,
      title: '',
      type: 'count',
      boardSlug: first?.boardSlug || '',
      sourceColumnId: '',
      filterRules: [],
      filterLogic: 'and',
      size: 'small',
      placement: 1,
      icon: 'hash',
      color: WIDGET_COLOR_OPTIONS[prev.widgets.length % WIDGET_COLOR_OPTIONS.length].value,
      order: prev.widgets.length,
      expanded: true,
    };
    // A dashboard with a pinned grid layout gets the new widget on its own row at the bottom.
    if (hasAnyLayout(prev.widgets)) widget = appendLayoutForNewWidget(widget, prev.widgets);
    return { ...prev, widgets: resequenceOrder([...prev.widgets, widget]) };
  }), [onChange, boards]);

  const removeWidget = useCallback((id: string) => onChange(prev => ({
    ...prev, widgets: resequenceOrder(prev.widgets.filter(w => w.id !== id)),
  })), [onChange]);

  const updateWidget = useCallback((id: string, fields: Partial<AdminWidget>) => onChange(prev => ({
    ...prev, widgets: prev.widgets.map(w => (w.id === id ? { ...w, ...fields } : w)),
  })), [onChange]);

  const moveWidget = useCallback((id: string, direction: 'up' | 'down') => onChange(prev => {
    const widgets = [...prev.widgets];
    const index = widgets.findIndex(w => w.id === id);
    const j = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || j < 0 || j >= widgets.length) return prev;
    [widgets[index], widgets[j]] = [widgets[j], widgets[index]];
    // Moving across a slot boundary adopts the neighbour's slot so the move is visible.
    if ((widgets[j].placement || 1) !== (widgets[index].placement || 1)) {
      widgets[j] = { ...widgets[j], placement: widgets[index].placement || 1 };
    }
    return { ...prev, widgets: withGridInSync(widgets) };
  }), [onChange]);

  const reorderWidgets = useCallback((next: AdminWidget[]) => onChange(prev => ({
    ...prev, widgets: withGridInSync(next),
  })), [onChange]);

  // Layout tab: commit a drag/resize (writes layout, syncs size with width, re-derives order).
  const applyLayout = useCallback((items: GridItem[]) => onChange(prev => ({
    ...prev, widgets: applyGridLayoutToWidgets(prev.widgets, items),
  })), [onChange]);

  const resetLayout = useCallback(() => onChange(prev => ({ ...prev, widgets: clearLayouts(prev.widgets) })), [onChange]);

  // Changing the board invalidates every column reference on the widget.
  const changeBoard = useCallback((id: string, boardSlug: string) => onChange(prev => ({
    ...prev,
    widgets: prev.widgets.map(w => (w.id !== id ? w : {
      ...w,
      boardSlug,
      sourceColumnId: '',
      displayColumns: [],
      editableColumns: [],
      fileColumns: [],
      columnConfigs: undefined,
      patientLinkColumnId: '',
      aggregateColumnId: '',
      filterRules: (w.filterRules || []).map(r => ({ ...r, columnId: '', columnTitle: undefined })),
    })),
  })), [onChange]);

  // Changing the type drops settings that only apply to the previous type.
  const changeType = useCallback((id: string, type: WidgetType) => onChange(prev => ({
    ...prev,
    widgets: prev.widgets.map(w => (w.id !== id ? w : {
      ...w,
      type,
      ...(type !== 'count' ? { aggregation: undefined, drillthrough: undefined } : {}),
      ...(type !== 'pie_chart' ? { valueMode: undefined } : {}),
      ...(type !== 'count' && type !== 'pie_chart' ? { aggregateColumnId: '', valueFormat: undefined } : {}),
    })),
  })), [onChange]);

  return useMemo(() => ({
    setEnabled, addWidget, removeWidget, updateWidget, moveWidget, reorderWidgets, applyLayout, resetLayout, changeBoard, changeType,
  }), [setEnabled, addWidget, removeWidget, updateWidget, moveWidget, reorderWidgets, applyLayout, resetLayout, changeBoard, changeType]);
}
