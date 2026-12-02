'use client';

/*
 * Canvas mode for dashboard widgets (Bubble-style): drag a widget type from the palette onto the
 * 12-column grid, move and resize widgets in place, and edit the selected widget in the side panel.
 * Uses the same grid units as the Company Admin / Non-Provider dashboards (lib/widgets/grid-layout),
 * so what you arrange here is what those dashboards show. Widget bodies are placeholders built from
 * the config (WidgetMock) — no data is fetched. Loaded with next/dynamic (react-grid-layout + CSS).
 */
import * as React from 'react';
import GridLayout, { WidthProvider, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { BarChart3, Copy, Hash, LineChart, List, MousePointerClick, PieChart, RotateCcw, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { WidgetType } from '@/lib/types/dashboard';
import { resequenceOrder } from '@/lib/widgets/normalize';
import {
  GRID_COLS, GRID_MARGIN, ROW_HEIGHT, applyGridLayoutToWidgets, buildGridLayout, hasAnyLayout, minSizeForType, sizeToWidth, typeToHeight,
} from '@/lib/widgets/grid-layout';
import { WidgetMock, type PreviewBoard } from '@/components/admin/dashboard-live-preview';
import { WidgetCard } from './widget-card';
import { useWidgetsEditor } from './use-widgets-editor';
import {
  WIDGET_COLOR_OPTIONS, WIDGET_TYPE_OPTIONS, type AdminWidget, type AdminWidgetsConfig, type BoardWithColumns, type WidgetsConfigUpdater,
} from './widget-shared';

const Grid = WidthProvider(GridLayout);
const DROP_ID = '__dropping__';

const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  count: Hash, list: List, pie_chart: PieChart, line_chart: LineChart,
};
const TYPE_DEFAULTS: Record<string, { size: AdminWidget['size']; icon: string; title: string }> = {
  count: { size: 'small', icon: 'hash', title: 'New metric' },
  list: { size: 'medium', icon: 'layers', title: 'New list' },
  pie_chart: { size: 'medium', icon: 'activity', title: 'New pie chart' },
  line_chart: { size: 'medium', icon: 'activity', title: 'New trend' },
};

export function WidgetCanvas({
  value,
  onChange,
  boards,
  allBoards,
  colLabel,
}: {
  value: AdminWidgetsConfig;
  onChange: (updater: WidgetsConfigUpdater) => void;
  boards: BoardWithColumns[];
  allBoards?: BoardWithColumns[];
  /** Display name for a column (honours the builder's renames). */
  colLabel?: (boardId: string, columnId: string) => string;
}) {
  const editor = useWidgetsEditor(onChange, boards);
  const widgets = value.widgets;
  const [selected, setSelected] = React.useState<string | null>(widgets[0]?.id ?? null);
  const [dragType, setDragType] = React.useState<WidgetType | null>(null);
  const layout = React.useMemo(() => buildGridLayout(widgets, null), [widgets]);
  const pinned = hasAnyLayout(widgets);
  const sel = widgets.find(w => w.id === selected) || null;

  const previewBoards = React.useMemo(() => new Map<string, PreviewBoard>(
    boards.map(b => [b.boardSlug, { id: b.boardId, name: b.boardName, boardSlug: b.boardSlug, columns: b.columns.map(c => ({ id: c.id, name: c.name, type: c.type })) }]),
  ), [boards]);
  const colName = (b: PreviewBoard, c: string) => colLabel?.(b.id, c) || b.columns.find(x => x.id === c)?.name || c;

  // Commit every rectangle on drag/resize stop (never on mount: buildGridLayout already compacts).
  const commit = (current: Layout[]) => editor.applyLayout(current.filter(l => l.i !== DROP_ID).map(l => ({ i: l.i, x: l.x, y: l.y, w: l.w, h: l.h })));

  const createWidget = (type: WidgetType, rect: { x: number; y: number; w: number; h: number } | null, all: Layout[] | null) => {
    const d = TYPE_DEFAULTS[type] || TYPE_DEFAULTS.count;
    const id = `widget-${Date.now()}`;
    onChange(prev => {
      const w: AdminWidget = {
        id, title: d.title, type, boardSlug: boards[0]?.boardSlug || '', sourceColumnId: '', filterRules: [], filterLogic: 'and',
        size: d.size, placement: 1, icon: d.icon, color: WIDGET_COLOR_OPTIONS[prev.widgets.length % WIDGET_COLOR_OPTIONS.length].value,
        order: prev.widgets.length, expanded: true,
      };
      let next = resequenceOrder([...prev.widgets, w]);
      // Pin the whole canvas so the new widget stays exactly where it was dropped.
      const items = (all || layout).map(l => (l.i === DROP_ID ? { ...l, i: id } : l)).filter(l => l.i !== DROP_ID);
      if (!all) {
        const bottom = items.reduce((m, l) => Math.max(m, l.y + l.h), 0);
        items.push({ i: id, x: 0, y: bottom, w: sizeToWidth(d.size), h: typeToHeight(type) } as Layout);
      } else if (rect && !items.some(l => l.i === id)) {
        items.push({ i: id, ...rect } as Layout);
      }
      next = applyGridLayoutToWidgets(next, items.map(l => ({ i: l.i, x: l.x, y: l.y, w: l.w, h: l.h })));
      return { ...prev, enabled: true, widgets: next };
    });
    setSelected(id);
  };

  const duplicate = (w: AdminWidget) => {
    const id = `widget-${Date.now()}`;
    onChange(prev => {
      const bottom = prev.widgets.reduce((m, x) => Math.max(m, (x.layout?.y ?? 0) + (x.layout?.h ?? 0)), 0);
      const copy: AdminWidget = { ...w, id, title: `${w.title || 'Widget'} (copy)`, order: prev.widgets.length, layout: { x: w.layout?.x ?? 0, y: bottom, w: w.layout?.w ?? sizeToWidth(w.size), h: w.layout?.h ?? typeToHeight(w.type) } };
      return { ...prev, widgets: resequenceOrder([...prev.widgets, copy]) };
    });
    setSelected(id);
  };

  const dropping = dragType ? { i: DROP_ID, w: sizeToWidth(TYPE_DEFAULTS[dragType]?.size), h: typeToHeight(dragType) } : undefined;

  return (
    <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)_400px] lg:grid-cols-[200px_minmax(0,1fr)]">
      {/* Palette */}
      <aside className="space-y-3 lg:sticky lg:top-[8.5rem] lg:self-start">
        <div className="rounded-xl border bg-card shadow-surface">
          <div className="border-b px-4 py-3">
            <p className="text-sm font-semibold">Widgets</p>
            <p className="text-[11px] text-muted-foreground">Drag onto the canvas, or click to add at the bottom.</p>
          </div>
          <div className="space-y-1.5 p-2">
            {WIDGET_TYPE_OPTIONS.map(t => {
              const Icon = TYPE_ICON[t.value] || BarChart3;
              return (
                <button
                  key={t.value}
                  type="button"
                  draggable
                  // react-grid-layout needs this attribute on external draggables.
                  // eslint-disable-next-line react/no-unknown-property
                  unselectable="on"
                  disabled={boards.length === 0}
                  onDragStart={e => { e.dataTransfer.setData('text/plain', ''); setDragType(t.value); }}
                  onDragEnd={() => setDragType(null)}
                  onClick={() => createWidget(t.value, null, null)}
                  className="flex w-full cursor-grab items-start gap-2.5 rounded-lg border bg-background px-3 py-2.5 text-left shadow-xs transition-colors hover:border-secondary-300 hover:bg-secondary-50 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-secondary-50 text-secondary-700"><Icon className="h-4 w-4" /></span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{t.label}</span>
                    <span className="block text-[11px] text-muted-foreground">{t.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3 text-[11px] text-muted-foreground shadow-surface">
          <p>Move a widget by dragging it. Resize from its bottom-right corner. The layout is used by grid dashboards (Company Admin, Non-Provider); slot dashboards follow the widget order.</p>
          <Button type="button" variant="ghost" size="sm" className="mt-2 h-7 w-full text-xs" onClick={editor.resetLayout} disabled={!pinned}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset to automatic layout
          </Button>
        </div>
      </aside>

      {/* Canvas */}
      <section className="min-w-0">
        <div className="overflow-hidden rounded-xl border bg-slate-100/80 shadow-surface">
          <div className="flex items-center justify-between border-b bg-card px-4 py-2.5">
            <div>
              <p className="text-sm font-semibold">Welcome back, Jordan</p>
              <p className="text-[11px] text-muted-foreground">This is the home page your users will see</p>
            </div>
            <Badge variant="neutral" className="tabular">{widgets.length} widgets</Badge>
          </div>
          <div
            className={cn('relative min-h-[520px] p-2 transition-colors', dragType && 'bg-secondary-50/60')}
            style={{ backgroundImage: 'radial-gradient(circle, rgb(148 163 184 / .35) 1px, transparent 1px)', backgroundSize: '24px 24px' }}
          >
            {!value.enabled && widgets.length > 0 && (
              <p className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Widgets are turned off for this dashboard. Adding one turns them on.</p>
            )}
            {widgets.length === 0 && !dragType && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center text-sm text-muted-foreground">
                <MousePointerClick className="mb-2 h-6 w-6" />
                {boards.length === 0 ? 'Select boards on the form first, then build the home page here.' : 'Drag a widget from the left to start.'}
              </div>
            )}
            <Grid
              className="layout"
              layout={layout.map(l => ({ ...l, ...minSizeForType(widgets.find(w => w.id === l.i)?.type) }))}
              cols={GRID_COLS}
              rowHeight={ROW_HEIGHT}
              margin={GRID_MARGIN}
              compactType="vertical"
              isDraggable
              isResizable
              isDroppable={boards.length > 0}
              droppingItem={dropping}
              draggableCancel=".no-drag"
              onDragStart={(_l, item) => setSelected(item.i)}
              onDragStop={commit}
              onResizeStop={commit}
              onDrop={(all, item) => {
                if (!dragType || !item) return;
                createWidget(dragType, { x: item.x, y: item.y, w: item.w, h: item.h }, all);
                setDragType(null);
              }}
              style={{ minHeight: 500 }}
            >
              {widgets.map(w => (
                <div key={w.id} onMouseDown={() => setSelected(w.id)} className={cn('group cursor-move rounded-lg', selected === w.id && 'ring-2 ring-secondary-500 ring-offset-2 ring-offset-slate-100')}>
                  <WidgetMock w={w} board={previewBoards.get(w.boardSlug)} colName={colName} />
                  <div className="no-drag absolute right-1.5 top-1.5 hidden gap-0.5 rounded-md border bg-card p-0.5 shadow-raised group-hover:flex">
                    <button type="button" className="rounded p-1 text-muted-foreground hover:bg-muted" title="Duplicate" aria-label="Duplicate widget" onClick={() => duplicate(w)}><Copy className="h-3.5 w-3.5" /></button>
                    <button type="button" className="rounded p-1 text-muted-foreground hover:bg-rose-50 hover:text-rose-700" title="Delete" aria-label="Delete widget" onClick={() => { editor.removeWidget(w.id); if (selected === w.id) setSelected(null); }}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
            </Grid>
          </div>
        </div>
      </section>

      {/* Properties */}
      <aside className="lg:col-span-2 xl:col-span-1 xl:sticky xl:top-[8.5rem] xl:max-h-[calc(100vh-10rem)] xl:self-start xl:overflow-y-auto">
        {sel ? (
          <WidgetCard
            key={sel.id}
            widget={{ ...sel, expanded: true }}
            index={widgets.indexOf(sel)}
            total={widgets.length}
            boards={boards}
            allBoards={allBoards}
            onUpdate={fields => editor.updateWidget(sel.id, fields)}
            onChangeBoard={slug => editor.changeBoard(sel.id, slug)}
            onChangeType={type => editor.changeType(sel.id, type)}
            onRemove={() => { editor.removeWidget(sel.id); setSelected(null); }}
            onMove={dir => editor.moveWidget(sel.id, dir)}
          />
        ) : (
          <div className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
            Select a widget on the canvas to edit its title, board, columns and filters.
          </div>
        )}
      </aside>
    </div>
  );
}

export default WidgetCanvas;
