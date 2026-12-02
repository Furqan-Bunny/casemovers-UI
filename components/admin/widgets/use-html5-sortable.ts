'use client';

// Minimal HTML5 drag-and-drop reordering (no dependency). A drag HANDLE starts the drag; every
// item reports drag-over/drop and whether the pointer is in its top or bottom half; optional
// drop ZONES accept an item without a target (e.g. an empty group).
//
// Notes: Firefox requires setData() for a drag to start; dragover must preventDefault() for drop
// to fire; state is only updated when the hover target/position actually changes.
import { useCallback, useRef, useState, type DragEvent } from 'react';

export type DropPosition = 'before' | 'after';

export interface SortableState {
  draggingId: string | null;
  overId: string | null;
  overPosition: DropPosition | null;
  overZone: string | null;
}

const IDLE: SortableState = { draggingId: null, overId: null, overPosition: null, overZone: null };

export function useHtml5Sortable(
  onMove: (draggedId: string, targetId: string, position: DropPosition) => void,
  onMoveToZone?: (draggedId: string, zoneId: string) => void,
) {
  const [state, setState] = useState<SortableState>(IDLE);
  const dragging = useRef<string | null>(null);

  const end = useCallback(() => {
    dragging.current = null;
    setState(IDLE);
  }, []);

  const positionFor = (e: DragEvent<HTMLElement>): DropPosition => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
  };

  const handleProps = useCallback((id: string) => ({
    draggable: true,
    onDragStart: (e: DragEvent<HTMLElement>) => {
      dragging.current = id;
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', id); } catch { /* older browsers */ }
      setState({ ...IDLE, draggingId: id });
    },
    onDragEnd: end,
  }), [end]);

  const itemProps = useCallback((id: string) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragging.current || dragging.current === id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const pos = positionFor(e);
      setState(prev => (prev.overId === id && prev.overPosition === pos && !prev.overZone ? prev : { ...prev, overId: id, overPosition: pos, overZone: null }));
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      const from = dragging.current || e.dataTransfer.getData('text/plain');
      if (from && from !== id) onMove(from, id, positionFor(e));
      end();
    },
  }), [onMove, end]);

  const zoneProps = useCallback((zoneId: string) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragging.current) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setState(prev => (prev.overZone === zoneId ? prev : { ...prev, overId: null, overPosition: null, overZone: zoneId }));
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      e.preventDefault();
      const from = dragging.current || e.dataTransfer.getData('text/plain');
      if (from && onMoveToZone) onMoveToZone(from, zoneId);
      end();
    },
  }), [onMoveToZone, end]);

  return { state, handleProps, itemProps, zoneProps };
}
