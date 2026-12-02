'use client';

/**
 * Small drag-and-drop kit for the builders (no dependency, HTML5 DnD).
 *
 * - dragSource(payload)  -> spread on anything you can pick up (a palette tile, a row's grip).
 * - dropTarget({ key, accept, onDrop }) -> spread on anything that accepts a drop; it reports
 *   whether the pointer is in the first or second half so lists can insert before/after.
 * - useDnd() -> what is being dragged and where it would land, to draw indicators.
 *
 * The payload lives in a module store because dataTransfer data cannot be read during dragover.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

export type DragPayload = { kind: string; id: string; [k: string]: unknown };
export type DropPos = 'before' | 'after' | 'inside';
type DndState = { payload: DragPayload | null; overKey: string | null; pos: DropPos | null };

let state: DndState = { payload: null, overKey: null, pos: null };
const listeners = new Set<() => void>();
const emit = (next: Partial<DndState>) => {
  const merged = { ...state, ...next };
  if (merged.payload === state.payload && merged.overKey === state.overKey && merged.pos === state.pos) return;
  state = merged;
  listeners.forEach(l => l());
};
const IDLE: DndState = { payload: null, overKey: null, pos: null };

export function useDnd() {
  return React.useSyncExternalStore(
    l => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
    () => IDLE,
  );
}

export function dragSource(payload: DragPayload, opts?: { effect?: 'move' | 'copy' }) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent<HTMLElement>) => {
      e.stopPropagation();
      e.dataTransfer.effectAllowed = opts?.effect === 'copy' ? 'copy' : 'move';
      try { e.dataTransfer.setData('text/plain', `${payload.kind}:${payload.id}`); } catch { /* Firefox needs data to start */ }
      emit({ payload, overKey: null, pos: null });
    },
    onDragEnd: () => emit(IDLE),
  };
}

export function dropTarget({
  key, accept, onDrop, mode = 'list', axis = 'y',
}: {
  key: string;
  accept: string[];
  onDrop: (payload: DragPayload, pos: DropPos) => void;
  /** 'list' = before/after halves, 'inside' = whole element is one target (e.g. a page or an empty list). */
  mode?: 'list' | 'inside';
  axis?: 'x' | 'y';
}) {
  const posFor = (e: React.DragEvent<HTMLElement>): DropPos => {
    if (mode === 'inside') return 'inside';
    const r = e.currentTarget.getBoundingClientRect();
    return axis === 'y' ? (e.clientY < r.top + r.height / 2 ? 'before' : 'after') : (e.clientX < r.left + r.width / 2 ? 'before' : 'after');
  };
  return {
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      const p = state.payload;
      if (!p || !accept.includes(p.kind)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = e.dataTransfer.effectAllowed === 'copy' ? 'copy' : 'move';
      emit({ overKey: key, pos: posFor(e) });
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (state.overKey === key && !e.currentTarget.contains(e.relatedTarget as Node | null)) emit({ overKey: null, pos: null });
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      const p = state.payload;
      if (!p || !accept.includes(p.kind)) return;
      e.preventDefault();
      e.stopPropagation();
      const pos = posFor(e);
      emit(IDLE);
      onDrop(p, pos);
    },
  };
}

/** Insert `item` into `list` before/after the element with `targetId` (or at the end). Removes it first if present. */
export function placeInList<T extends { id: string }>(list: T[], item: T, targetId: string | null, pos: DropPos): T[] {
  const rest = list.filter(x => x.id !== item.id);
  if (!targetId || pos === 'inside') return [...rest, item];
  const i = rest.findIndex(x => x.id === targetId);
  if (i < 0) return [...rest, item];
  rest.splice(pos === 'before' ? i : i + 1, 0, item);
  return rest;
}

/** Same as placeInList for plain string lists (column keys, field keys). */
export function placeKey(list: string[], key: string, targetKey: string | null, pos: DropPos): string[] {
  const rest = list.filter(x => x !== key);
  if (!targetKey || pos === 'inside') return [...rest, key];
  const i = rest.indexOf(targetKey);
  if (i < 0) return [...rest, key];
  rest.splice(pos === 'before' ? i : i + 1, 0, key);
  return rest;
}

/** Teal insertion line drawn at the top or bottom edge of a list row. Parent must be `relative`. */
export function DropLine({ show, pos, axis = 'y' }: { show: boolean; pos: DropPos | null; axis?: 'x' | 'y' }) {
  if (!show || !pos || pos === 'inside') return null;
  const edge = axis === 'y'
    ? pos === 'before' ? '-top-[3px] inset-x-1 h-[3px]' : '-bottom-[3px] inset-x-1 h-[3px]'
    : pos === 'before' ? '-left-[3px] inset-y-1 w-[3px]' : '-right-[3px] inset-y-1 w-[3px]';
  return (
    <span aria-hidden className={cn('pointer-events-none absolute z-10 rounded-full bg-secondary-500', edge)}>
      <span className={cn('absolute h-2 w-2 rounded-full border-2 border-secondary-500 bg-white', axis === 'y' ? '-left-1 -top-[2.5px]' : '-top-1 -left-[2.5px]')} />
    </span>
  );
}

/** Dashed landing area shown while something droppable is being dragged. */
export function DropZone({ active, over, children, className, ...props }: React.HTMLAttributes<HTMLDivElement> & { active: boolean; over: boolean }) {
  return (
    <div
      {...props}
      className={cn(
        'rounded-lg border-2 border-dashed text-center text-sm transition-colors',
        over ? 'border-secondary-500 bg-secondary-50 text-secondary-800' : active ? 'border-secondary-300 bg-secondary-50/40 text-secondary-700' : 'border-slate-200 text-muted-foreground',
        className,
      )}
    >
      {children}
    </div>
  );
}
