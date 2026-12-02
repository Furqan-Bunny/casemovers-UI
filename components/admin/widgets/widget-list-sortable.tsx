'use client';

// Widget list grouped by position slot, reorderable by drag-and-drop (grip handle) or the
// ↑/↓ buttons each card renders. Every move rewrites `order` sequentially (resequenceOrder), and
// dropping into another slot group updates `placement`. Slot dashboards (Provider, Internal,
// Medical, Attorney) render the slots; grid dashboards (Company Admin, Non-Provider) ignore
// slots and show every widget in one grid, in `order`.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { resequenceOrder } from '@/lib/widgets/normalize';
import { useHtml5Sortable, type DropPosition } from './use-html5-sortable';
import { WIDGET_PLACEMENT_OPTIONS, type AdminWidget } from './widget-shared';

export type DragHandleProps = ReturnType<ReturnType<typeof useHtml5Sortable>['handleProps']>;

export function WidgetListSortable({
  widgets,
  onReorder,
  renderCard,
}: {
  widgets: AdminWidget[];
  onReorder: (next: AdminWidget[]) => void;
  renderCard: (widget: AdminWidget, handle: DragHandleProps, index: number) => ReactNode;
}) {
  const [announcement, setAnnouncement] = useState('');

  const slotOf = (w: AdminWidget) => (Number.isInteger(w.placement) && (w.placement as number) >= 1 ? (w.placement as number) : 1);

  // Keep the array sorted by slot, then order, so array order == displayed order.
  const sorted = useMemo(
    () => [...widgets].sort((a, b) => (slotOf(a) - slotOf(b)) || ((a.order ?? 0) - (b.order ?? 0))),
    [widgets],
  );

  const announce = (w: AdminWidget, slot: number, index: number) => {
    const label = WIDGET_PLACEMENT_OPTIONS.find(o => o.value === slot)?.short || `slot ${slot}`;
    setAnnouncement(`Moved ${w.title || 'widget'} to position ${index + 1} in ${label}.`);
  };

  const onMove = useCallback((draggedId: string, targetId: string, position: DropPosition) => {
    const dragged = sorted.find(w => w.id === draggedId);
    const target = sorted.find(w => w.id === targetId);
    if (!dragged || !target) return;
    const without = sorted.filter(w => w.id !== draggedId);
    const t = without.findIndex(w => w.id === targetId);
    const moved = { ...dragged, placement: slotOf(target) };
    const at = position === 'before' ? t : t + 1;
    without.splice(at, 0, moved);
    onReorder(resequenceOrder(without));
    announce(moved, slotOf(target), without.filter(w => slotOf(w) === slotOf(target)).findIndex(w => w.id === draggedId));
  }, [sorted, onReorder]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMoveToZone = useCallback((draggedId: string, zoneId: string) => {
    const slot = Number(zoneId.replace('slot-', ''));
    const dragged = sorted.find(w => w.id === draggedId);
    if (!dragged || !Number.isInteger(slot)) return;
    const without = sorted.filter(w => w.id !== draggedId);
    const moved = { ...dragged, placement: slot };
    // Append after the last widget whose slot is <= the target slot.
    let at = 0;
    for (let i = 0; i < without.length; i++) if (slotOf(without[i]) <= slot) at = i + 1;
    without.splice(at, 0, moved);
    onReorder(resequenceOrder(without));
    announce(moved, slot, without.filter(w => slotOf(w) === slot).findIndex(w => w.id === draggedId));
  }, [sorted, onReorder]); // eslint-disable-line react-hooks/exhaustive-deps

  const sortable = useHtml5Sortable(onMove, onMoveToZone);
  const dragging = !!sortable.state.draggingId;

  // Only show slots that have widgets, plus every slot as a drop target while dragging.
  const slots = WIDGET_PLACEMENT_OPTIONS.filter(o => dragging || sorted.some(w => slotOf(w) === o.value));
  let runningIndex = 0;

  return (
    <div className="space-y-3">
      <div className="sr-only" aria-live="polite">{announcement}</div>
      {slots.map(slot => {
        const inSlot = sorted.filter(w => slotOf(w) === slot.value);
        const zoneActive = sortable.state.overZone === `slot-${slot.value}`;
        return (
          <div key={slot.value} className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Slot {slot.value}</span>
              <span className="text-[10px] text-gray-400">{slot.short}</span>
              <span className="text-[10px] text-gray-300">· {inSlot.length}</span>
              <div className="flex-1 border-t border-gray-100" />
            </div>
            {inSlot.map(widget => {
              const index = runningIndex++;
              const isOver = sortable.state.overId === widget.id;
              const isDragging = sortable.state.draggingId === widget.id;
              return (
                <div
                  key={widget.id}
                  {...sortable.itemProps(widget.id)}
                  className={`rounded-lg ${isDragging ? 'opacity-50' : ''} ${isOver && sortable.state.overPosition === 'before' ? 'border-t-2 border-t-indigo-500' : ''} ${isOver && sortable.state.overPosition === 'after' ? 'border-b-2 border-b-indigo-500' : ''}`}
                >
                  {renderCard(widget, sortable.handleProps(widget.id), index)}
                </div>
              );
            })}
            {dragging && (
              <div
                {...sortable.zoneProps(`slot-${slot.value}`)}
                className={`border-2 border-dashed rounded-lg px-3 py-2 text-center text-[11px] transition-colors ${zoneActive ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-gray-200 text-gray-400'}`}
              >
                Drop here to move to Slot {slot.value}{inSlot.length > 0 ? ' (end)' : ''}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
