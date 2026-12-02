'use client';

import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import { getRelationName } from '@/components/dashboard/relation-edit-select';

interface BoardItem {
  id: string;
  name: string;
  column_values: {
    id: string;
    text: string;
    value: string;
    type: string;
    display_value?: string;
  }[];
  _clientId?: string;
}

interface BoardData {
  id: string;
  columns: { id: string; title: string; type: string }[];
  items: BoardItem[];
  [key: string]: any;
}

interface ActiveCell {
  itemId: string;
  columnId: string;
  originalValue: string;
}

interface MirrorSourceInfo {
  sourceType: string;
  options: string[];
}

interface UseInlineEditProps {
  board: BoardData | null;
  setBoard: (updater: (prev: any) => any) => void;
  boardSlug: string;
  fetchBoardData: (forceRefresh?: boolean) => Promise<void>;
  clientId?: string | null;
}

export function useInlineEdit({ board, setBoard, boardSlug, fetchBoardData, clientId }: UseInlineEditProps) {
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [mirrorCache, setMirrorCache] = useState<Record<string, MirrorSourceInfo>>({});
  const [loadingMirror, setLoadingMirror] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track which cell is saving (separate from activeCell so spinner persists)
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);

  // Use refs to avoid stale closures in async saveEdit
  const activeCellRef = useRef<ActiveCell | null>(null);
  const boardRef = useRef(board);
  const boardSlugRef = useRef(boardSlug);
  boardRef.current = board;
  boardSlugRef.current = boardSlug;

  const startEdit = useCallback((itemId: string, columnId: string, currentValue: string) => {
    if (isSaving) return;
    const cell = { itemId, columnId, originalValue: currentValue };
    activeCellRef.current = cell;
    setActiveCell(cell);

    // Lazy-resolve mirror column info if needed
    if (board && !mirrorCache[columnId]) {
      const col = board.columns.find(c => c.id === columnId) as any;
      if (col?.type === 'mirror' && col?.settings_str) {
        resolveMirrorColumn(columnId, col.settings_str);
      }
    }
  }, [isSaving, board, mirrorCache]);

  const cancelEdit = useCallback(() => {
    activeCellRef.current = null;
    setActiveCell(null);
  }, []);

  const saveEdit = useCallback(async (newValue: string) => {
    // Read from refs to avoid stale closures
    const cell = activeCellRef.current;
    const currentBoard = boardRef.current;
    const slug = boardSlugRef.current;

    if (!cell || !currentBoard) return;
    const { itemId, columnId, originalValue } = cell;

    if (newValue === originalValue) {
      activeCellRef.current = null;
      setActiveCell(null);
      return;
    }

    setSavingCellKey(`${itemId}:${columnId}`);
    setIsSaving(true);
    // Close editor immediately — spinner takes over
    activeCellRef.current = null;
    setActiveCell(null);

    try {
      // Find the item to get clientId for multi-client boards
      const item = currentBoard.items.find((i: any) => i.id === itemId);
      const bodyPayload: any = {
        boardSlug: slug,
        columnValues: { [columnId]: newValue },
      };
      if (item?._clientId) {
        bodyPayload.clientId = item._clientId;
      }

      const response = await fetch(`/api/stakeholder/items/${itemId}`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(bodyPayload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update');
      }

      toast.success('Changes saved successfully!');

      // Optimistic update
      setBoard((prev: any) => {
        if (!prev) return prev;
        const updatedItems = prev.items.map((i: any) => {
          if (i.id !== itemId) return i;
          const updatedCols = i.column_values.map((cv: any) => {
            if (cv.id === columnId) {
              // For relation fields newValue is an item id — show the contact name instead.
              const display = getRelationName(newValue) ?? newValue;
              return { ...cv, text: display, display_value: display };
            }
            return cv;
          });
          return { ...i, column_values: updatedCols };
        });
        return { ...prev, items: updatedItems };
      });

      // Delayed silent refresh for mirror column propagation (no loading screen)
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => {
        try {
          const params = new URLSearchParams({ forceRefresh: 'true' });
          if (clientId) params.set('clientId', clientId);
          const url = `/api/stakeholder/boards/${boardSlugRef.current}/stream?${params.toString()}`;
          const es = new EventSource(url);
          es.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              if (data.type === 'complete' || data.type === 'partial') {
                setBoard((prev: any) => prev ? { ...prev, items: data.data.items, totalItems: data.data.items.length } : prev);
                if (data.type === 'complete') es.close();
              } else if (data.type === 'error') {
                es.close();
              }
            } catch {}
          };
          es.onerror = () => es.close();
        } catch {}
      }, 4000);
    } catch (err: any) {
      toast.error(err.message || 'Failed to save');
    } finally {
      setIsSaving(false);
      setSavingCellKey(null);
    }
  }, [setBoard, fetchBoardData]);

  const resolveMirrorColumn = async (columnId: string, settingsStr: string) => {
    setLoadingMirror(true);
    try {
      const settings = JSON.parse(settingsStr);
      let sourceBoardId = '', sourceColumnId = '';
      if (settings.displayed_linked_columns) {
        const entries = Object.entries(settings.displayed_linked_columns);
        if (entries.length > 0) {
          sourceBoardId = String(entries[0][0]);
          const colArr = entries[0][1] as string[];
          sourceColumnId = Array.isArray(colArr) && colArr.length > 0 ? colArr[0] : '';
        }
      }

      if (sourceBoardId && sourceColumnId) {
        const response = await fetch('/api/stakeholder/mirror-columns/resolve', {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            mirrorColumns: [{ columnId, sourceBoardId, sourceColumnId }]
          })
        });

        if (response.ok) {
          const data = await response.json();
          if (data.columns?.[columnId]) {
            setMirrorCache(prev => ({ ...prev, [columnId]: data.columns[columnId] }));
          }
        }
      }
    } catch (e) {
      console.error('Failed to resolve mirror column:', e);
    } finally {
      setLoadingMirror(false);
    }
  };

  const isEditing = useCallback((itemId: string, columnId: string) => {
    return activeCell?.itemId === itemId && activeCell?.columnId === columnId;
  }, [activeCell]);

  const isCellSaving = useCallback((itemId: string, columnId: string) => {
    return savingCellKey === `${itemId}:${columnId}`;
  }, [savingCellKey]);

  return {
    activeCell,
    startEdit,
    cancelEdit,
    saveEdit,
    isEditing,
    isCellSaving,
    isSaving,
    mirrorCache,
    loadingMirror,
  };
}
