'use client';

// Admin "Layout" tab: arrange widgets on the same 12-column grid the Company Admin / Non-Provider
// dashboards use. Loaded lazily (next/dynamic, ssr:false) so react-grid-layout and its CSS only
// ship when the tab is opened. Changes are committed on drag/resize STOP only — never from
// onLayoutChange, which fires on mount after compaction and would write a `layout` to every widget
// just by opening the tab. Cards are placeholders: no data is fetched in the editor.
import { useMemo } from 'react';
import GridLayout, { WidthProvider, type Layout } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Move, RotateCcw } from 'lucide-react';
import { GRID_COLS, GRID_MARGIN, buildGridLayout, hasAnyLayout, type GridItem } from '@/lib/widgets/grid-layout';
import { getWidgetColor, getWidgetIcon, widgetTypeLabel, type AdminWidget, type BoardWithColumns } from './widget-shared';

const Grid = WidthProvider(GridLayout);
// Smaller rows than the dashboard (40px) so a whole layout fits in the modal; grid UNITS are identical.
const EDITOR_ROW_HEIGHT = 28;

export function WidgetLayoutEditor({
  widgets,
  boards,
  onApply,
  onReset,
}: {
  widgets: AdminWidget[];
  boards: BoardWithColumns[];
  onApply: (items: GridItem[]) => void;
  onReset: () => void;
}) {
  const layout = useMemo(() => buildGridLayout(widgets, null), [widgets]);
  const pinned = hasAnyLayout(widgets);
  const commit = (current: Layout[]) => onApply(current.map(l => ({ i: l.i, x: l.x, y: l.y, w: l.w, h: l.h })));

  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] text-gray-500 flex items-start gap-1.5">
          <Move className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          <span>
            Drag to move, drag the bottom-right corner to resize. Width sets the widget size (small / medium / large) and the
            top-to-bottom, left-to-right position sets its order. This layout is the default for grid dashboards
            (Company Admin, Non-Provider); users can still personalise theirs. Slot dashboards use each widget&apos;s Position slot.
          </span>
        </p>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs shrink-0" onClick={onReset} disabled={!pinned} title="Remove the saved arrangement; widgets flow by size and order again">
          <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset layout
        </Button>
      </div>
      {!pinned && (
        <p className="text-[11px] text-amber-600">No layout saved yet — the preview below is the automatic flow. Move or resize a widget to pin a layout.</p>
      )}
      <div className="border rounded-lg bg-gray-50 p-2 overflow-x-hidden">
        <Grid
          className="layout"
          layout={layout}
          cols={GRID_COLS}
          rowHeight={EDITOR_ROW_HEIGHT}
          margin={GRID_MARGIN}
          compactType="vertical"
          isDraggable
          isResizable
          onDragStop={commit}
          onResizeStop={commit}
        >
          {widgets.map(widget => {
            const Icon = getWidgetIcon(widget.icon);
            const color = getWidgetColor(widget.color);
            const board = boards.find(b => b.boardSlug === widget.boardSlug);
            const item = layout.find(l => l.i === widget.id);
            return (
              <div key={widget.id} className="rounded-lg border bg-white shadow-sm overflow-hidden cursor-move select-none flex flex-col">
                <div className={`h-1.5 ${color.bg}`} />
                <div className="p-2 min-w-0 flex-1 flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${color.text}`} />
                    <span className="text-xs font-medium truncate">{widget.title || 'Untitled'}</span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal">{widgetTypeLabel(widget.type)}</Badge>
                    {board && <span className="text-[10px] text-gray-400 truncate">{board.boardName}</span>}
                  </div>
                  {item && <span className="text-[10px] text-gray-300 mt-auto">{item.w} × {item.h}</span>}
                </div>
              </div>
            );
          })}
        </Grid>
      </div>
    </div>
  );
}

export default WidgetLayoutEditor;
