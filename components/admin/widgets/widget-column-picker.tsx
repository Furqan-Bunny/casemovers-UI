'use client';

// Display-column picker for list widgets: the selected columns first, in display order (drag or
// arrow buttons to reorder), each with a rename field, a display format, and the editable /
// file-upload permissions; below it a searchable list of the board's columns to add from.
//
// Single source of truth per concern: order = `displayColumns`, label/format = `columnConfigs`,
// editability = `editableColumns`, uploads = `fileColumns`. Removing a column clears all four.
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChevronDown, ChevronUp, EyeOff, GripVertical, Search, X } from 'lucide-react';
import { NON_EDITABLE_COLUMN_TYPES } from '@/lib/monday-column-kinds';
import type { FieldFormatConfig, WidgetColumnConfig } from '@/lib/types/dashboard';
import { FieldFormatPopover } from './field-format-popover';
import { useHtml5Sortable, type DropPosition } from './use-html5-sortable';
import type { AdminWidget, BoardColumnLike } from './widget-shared';

const SAMPLE_BY_TYPE: Record<string, string> = {
  numbers: '12345.5', numeric: '12345.5', rating: '4', mirror: '12345.5', formula: '12345.5',
  date: '2026-03-14', creation_log: '2026-03-14T15:04:00Z', last_updated: '2026-03-14T15:04:00Z',
  phone: '6155551234',
};

export function WidgetColumnPicker({
  widget,
  columns,
  visibleColumns,
  onUpdate,
  allowEditable = true,
  emptyHint,
}: {
  widget: AdminWidget;
  columns: BoardColumnLike[];
  /** Board-page visible columns; null/undefined = no board config = nothing to flag. */
  visibleColumns?: string[] | null;
  onUpdate: (fields: Partial<AdminWidget>) => void;
  /** Hide the per-column "Editable" toggle (metric drill-through columns are read-only). */
  allowEditable?: boolean;
  /** Text shown when no column is selected. */
  emptyHint?: string;
}) {
  const [search, setSearch] = useState('');
  const selectedIds = widget.displayColumns || [];
  const editableIds = widget.editableColumns || [];
  const fileIds = widget.fileColumns || [];
  const configs = widget.columnConfigs || {};
  const visible = visibleColumns ? new Set(visibleColumns) : null;
  const byId = useMemo(() => new Map(columns.map(c => [c.id, c])), [columns]);

  const setDisplay = (next: string[]) => onUpdate({ displayColumns: next });

  const remove = (id: string) => {
    const nextConfigs: Record<string, WidgetColumnConfig> = { ...configs };
    delete nextConfigs[id];
    onUpdate({
      displayColumns: selectedIds.filter(x => x !== id),
      editableColumns: editableIds.filter(x => x !== id),
      fileColumns: fileIds.filter(x => x !== id),
      columnConfigs: nextConfigs,
    });
  };
  const add = (id: string) => { if (!selectedIds.includes(id)) setDisplay([...selectedIds, id]); };
  const moveBy = (id: string, dir: -1 | 1) => {
    const i = selectedIds.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[i], next[j]] = [next[j], next[i]];
    setDisplay(next);
  };
  const moveTo = (draggedId: string, targetId: string, position: DropPosition) => {
    if (draggedId === targetId) return;
    const without = selectedIds.filter(x => x !== draggedId);
    const t = without.indexOf(targetId);
    if (t < 0) return;
    without.splice(position === 'before' ? t : t + 1, 0, draggedId);
    setDisplay(without);
  };
  const sortable = useHtml5Sortable(moveTo);

  const patchConfig = (id: string, patch: Partial<WidgetColumnConfig>) => {
    const current = configs[id] || {};
    const next: WidgetColumnConfig = { ...current, ...patch };
    if (next.label !== undefined && !next.label.trim()) delete next.label;
    if (next.format !== undefined && !next.format) delete next.format;
    const all: Record<string, WidgetColumnConfig> = { ...configs };
    if (Object.keys(next).length === 0) delete all[id]; else all[id] = next;
    onUpdate({ columnConfigs: all });
  };
  const setFormat = (id: string, patch: Partial<FieldFormatConfig>) => patchConfig(id, { format: { ...(configs[id]?.format || {}), ...patch } });
  const toggleEditable = (id: string, on: boolean) =>
    onUpdate({ editableColumns: on ? Array.from(new Set([...editableIds, id])) : editableIds.filter(x => x !== id) });
  const toggleFile = (id: string, on: boolean) =>
    onUpdate({ fileColumns: on ? Array.from(new Set([...fileIds, id])) : fileIds.filter(x => x !== id) });

  // Add list: search by name / type / id, grouped like the board-level picker.
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const shown = columns.filter(c => !q || c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
    return [
      { label: 'Item columns', columns: shown.filter(c => !c.id.startsWith('subitem__')) },
      { label: 'Subitem columns', columns: shown.filter(c => c.id.startsWith('subitem__')) },
    ].filter(g => g.columns.length > 0);
  }, [columns, search]);

  const hiddenCount = visible ? selectedIds.filter(id => !visible.has(id)).length : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs">
          Display Columns
          {selectedIds.length > 0 && (
            <Badge variant="secondary" className="ml-2 text-[10px] py-0 px-1.5">{selectedIds.length} selected</Badge>
          )}
        </Label>
        {hiddenCount > 0 && (
          <span className="text-[10px] text-amber-600 inline-flex items-center gap-1" title="These columns are not visible on the board page. They stop rendering in the widget once column visibility is enforced — add them to the board's Visible Columns below.">
            <EyeOff className="h-3 w-3" /> {hiddenCount} hidden on board page
          </span>
        )}
      </div>

      {/* Selected columns in display order */}
      {selectedIds.length === 0 ? (
        <p className="text-[11px] text-gray-400 border border-dashed rounded p-2">
          {emptyHint || 'No columns selected — the list shows each item’s name, date and status. Pick columns below to show a table instead.'}
        </p>
      ) : (
        <div className="border rounded divide-y">
          {selectedIds.map((id, idx) => {
            const col = byId.get(id);
            const cfg = configs[id];
            const isOver = sortable.state.overId === id;
            const isDragging = sortable.state.draggingId === id;
            const canEdit = !!widget.editable && !!col && !NON_EDITABLE_COLUMN_TYPES.has(col.type);
            const isFile = col?.type === 'file';
            const hidden = !!visible && !visible.has(id);
            return (
              <div
                key={id}
                {...sortable.itemProps(id)}
                className={`px-2 py-1.5 bg-white ${isDragging ? 'opacity-50' : ''} ${isOver && sortable.state.overPosition === 'before' ? 'border-t-2 border-t-indigo-500' : ''} ${isOver && sortable.state.overPosition === 'after' ? 'border-b-2 border-b-indigo-500' : ''}`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    {...sortable.handleProps(id)}
                    className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 shrink-0"
                    title="Drag to reorder"
                    aria-label={`Drag to reorder ${col?.name || id}`}
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-[10px] text-gray-400 w-4 text-right shrink-0">{idx + 1}</span>
                  <span className="text-xs font-medium truncate min-w-0 flex-1" title={`${col?.name || id} · ID: ${id}${col ? ` · ${col.type}` : ''}`}>
                    {col ? col.name.replace(/^↳\s*/, '') : <span className="text-red-500">Missing column ({id})</span>}
                    {col && <Badge variant="outline" className="ml-1.5 text-[10px] py-0 px-1 font-normal">{col.type}</Badge>}
                    {hidden && <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1 font-normal text-amber-600 border-amber-300">hidden on board page</Badge>}
                  </span>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={idx === 0} onClick={() => moveBy(id, -1)} title="Move up">
                      <ChevronUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={idx === selectedIds.length - 1} onClick={() => moveBy(id, 1)} title="Move down">
                      <ChevronDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-400 hover:text-red-600" onClick={() => remove(id)} title="Remove column">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                {col && (
                  <div className="flex items-center gap-3 mt-1 pl-[46px]">
                    <Input
                      value={cfg?.label || ''}
                      onChange={(e) => patchConfig(id, { label: e.target.value })}
                      placeholder={`Rename (default: ${col.name.replace(/^↳\s*/, '')})`}
                      className="h-6 text-[11px] flex-1 min-w-0"
                    />
                    <FieldFormatPopover
                      value={cfg?.format}
                      onChange={(patch) => setFormat(id, patch)}
                      onReplace={(next) => patchConfig(id, { format: next })}
                      onClear={() => patchConfig(id, { format: undefined })}
                      sample={SAMPLE_BY_TYPE[col.type] ?? 'Sample text'}
                      title="Display format"
                    />
                    {allowEditable && (
                    <label
                      className={`flex items-center gap-1 text-[11px] whitespace-nowrap ${canEdit ? 'text-gray-600 cursor-pointer' : 'text-gray-300'}`}
                      title={!widget.editable ? 'Turn on "Allow inline editing" first' : (col && NON_EDITABLE_COLUMN_TYPES.has(col.type) ? `${col.type} columns cannot be edited` : 'Users may edit this column')}
                    >
                      <Checkbox
                        checked={editableIds.includes(id)}
                        disabled={!canEdit}
                        onCheckedChange={(c) => toggleEditable(id, c === true)}
                        className="h-3.5 w-3.5"
                      />
                      Editable
                    </label>
                    )}
                    {isFile && (
                      <label className="flex items-center gap-1 text-[11px] whitespace-nowrap text-gray-600 cursor-pointer" title="Users may add and delete files in this column (uploads go straight to Monday.com)">
                        <Checkbox
                          checked={fileIds.includes(id)}
                          onCheckedChange={(c) => toggleFile(id, c === true)}
                          className="h-3.5 w-3.5"
                        />
                        Uploads
                      </label>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add columns */}
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
        <Input
          placeholder="Search columns by name, type or id…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-8 h-8 text-xs"
        />
      </div>
      <div className="border rounded p-2 max-h-[180px] overflow-y-auto space-y-2 bg-gray-50">
        {columns.length === 0 ? (
          <p className="text-xs text-gray-400">No columns available</p>
        ) : groups.length === 0 ? (
          <p className="text-xs text-gray-400">No columns match “{search}”</p>
        ) : groups.map(group => (
          <div key={group.label}>
            {groups.length > 1 && (
              <p className="text-[10px] font-medium uppercase tracking-wide text-gray-500 mb-1">{group.label}</p>
            )}
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {group.columns.map(col => {
                const isSelected = selectedIds.includes(col.id);
                const hidden = !!visible && !visible.has(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex items-center gap-2 text-xs cursor-pointer min-w-0"
                    title={`${col.name} · ID: ${col.id.replace(/^subitem__/, '')} · ${col.type}${hidden ? ' · hidden on board page' : ''}`}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(c) => (c === true ? add(col.id) : remove(col.id))}
                      className="h-3.5 w-3.5"
                    />
                    <span className="truncate">
                      {col.name.replace(/^↳\s*/, '')} <span className="text-gray-400">({col.type})</span>
                      {hidden && <EyeOff className="inline h-3 w-3 ml-1 text-amber-500" />}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
