'use client';

// One widget in the admin editor: collapsible header (drag grip, icon, title, type, slot, ↑/↓,
// delete) and the configuration body. All mutations go through the handlers passed in.
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from 'lucide-react';
import type { WidgetType } from '@/lib/types/dashboard';
import { WidgetColumnPicker } from './widget-column-picker';
import { WidgetFilterRules } from './widget-filter-rules';
import { WidgetMetricConfig } from './widget-metric-config';
import type { DragHandleProps } from './widget-list-sortable';
import {
  WIDGET_COLOR_OPTIONS, WIDGET_ICON_OPTIONS, WIDGET_PLACEMENT_OPTIONS, WIDGET_SIZE_OPTIONS, WIDGET_TYPE_OPTIONS,
  columnsForBoard, getWidgetColor, getWidgetIcon, widgetTypeLabel,
  type AdminWidget, type BoardWithColumns,
} from './widget-shared';

const NONE = '__none__';

export function WidgetCard({
  widget,
  index,
  total,
  boards,
  allBoards,
  dragHandleProps,
  onUpdate,
  onChangeBoard,
  onChangeType,
  onRemove,
  onMove,
}: {
  widget: AdminWidget;
  index: number;
  total: number;
  boards: BoardWithColumns[];
  allBoards?: BoardWithColumns[];
  dragHandleProps?: DragHandleProps;
  onUpdate: (fields: Partial<AdminWidget>) => void;
  onChangeBoard: (boardSlug: string) => void;
  onChangeType: (type: WidgetType) => void;
  onRemove: () => void;
  onMove: (direction: 'up' | 'down') => void;
}) {
  const board = boards.find(b => b.boardSlug === widget.boardSlug);
  const boardColumns = columnsForBoard(boards, widget.boardSlug);
  const WidgetIcon = getWidgetIcon(widget.icon);
  const widgetColor = getWidgetColor(widget.color);
  const isList = widget.type === 'list';
  const slot = WIDGET_PLACEMENT_OPTIONS.find(o => o.value === (widget.placement || 1));

  return (
    <div className="border rounded-lg overflow-hidden bg-white">
      {/* Header */}
      <div
        className={`flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-50 ${widgetColor.bg}`}
        onClick={() => onUpdate({ expanded: !widget.expanded })}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            {...(dragHandleProps || {})}
            onClick={(e) => e.stopPropagation()}
            className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 shrink-0"
            title="Drag to reorder or move to another slot"
            aria-label={`Drag ${widget.title || 'widget'} to reorder`}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <WidgetIcon className={`h-4 w-4 shrink-0 ${widgetColor.text}`} />
          <span className="text-sm font-medium truncate">{widget.title || `Widget ${index + 1}`}</span>
          <Badge variant="outline" className="text-xs shrink-0">{widgetTypeLabel(widget.type)}</Badge>
          {slot && <Badge variant="secondary" className="text-[10px] py-0 px-1.5 shrink-0" title={slot.label}>Slot {slot.value}</Badge>}
          {widget.type === 'count' && widget.aggregation && widget.aggregation !== 'count' && (
            <Badge variant="secondary" className="text-[10px] py-0 px-1.5 shrink-0">{widget.aggregation}</Badge>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Move up"
            onClick={(e) => { e.stopPropagation(); onMove('up'); }} disabled={index === 0}>
            <ChevronUp className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Move down"
            onClick={(e) => { e.stopPropagation(); onMove('down'); }} disabled={index === total - 1}>
            <ChevronDown className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-500 hover:text-red-700" title="Remove widget"
            onClick={(e) => { e.stopPropagation(); onRemove(); }}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Body */}
      {widget.expanded && (
        <div className="p-3 space-y-3 bg-white">
          {/* Row 1: Title & Type */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Title</Label>
              <Input
                placeholder="e.g., Cases Needing Updates"
                value={widget.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                className="h-8 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs">Widget Type</Label>
              <Select value={widget.type} onValueChange={(val) => onChangeType(val as WidgetType)}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WIDGET_TYPE_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <div>
                        <span>{opt.label}</span>
                        <span className="text-gray-400 ml-1 text-xs">- {opt.description}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: Board & Source column */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Source Board</Label>
              <Select value={widget.boardSlug} onValueChange={onChangeBoard}>
                <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Select board" /></SelectTrigger>
                <SelectContent>
                  {!board && widget.boardSlug && (
                    <SelectItem value={widget.boardSlug} disabled>Board not selected on this dashboard ({widget.boardSlug})</SelectItem>
                  )}
                  {boards.map(b => (
                    <SelectItem key={b.boardSlug} value={b.boardSlug}>{b.boardName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {widget.type !== 'count' && (
              <div>
                <Label className="text-xs">{widget.type === 'pie_chart' ? 'Group By Column' : 'Source Column'}</Label>
                <Select
                  value={widget.sourceColumnId || NONE}
                  onValueChange={(val) => onUpdate({ sourceColumnId: val === NONE ? '' : val })}
                  disabled={!widget.boardSlug}
                >
                  <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Select column" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>— None —</SelectItem>
                    {boardColumns.map(col => (
                      <SelectItem key={col.id} value={col.id}>
                        {col.name} <span className="text-gray-400">({col.type})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {isList && (
                  <p className="text-[10px] text-gray-400 mt-0.5">Fallback edit field when no editable columns are chosen.</p>
                )}
              </div>
            )}
          </div>

          {/* Metric / pie value configuration */}
          {(widget.type === 'count' || widget.type === 'pie_chart') && widget.boardSlug && (
            <WidgetMetricConfig widget={widget} columns={boardColumns} allBoards={allBoards || boards} onUpdate={onUpdate} />
          )}

          {/* Drill-through (metric only): users click the card to see the rows behind the number */}
          {widget.type === 'count' && widget.boardSlug && (
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <Checkbox
                  id={`drill-toggle-${widget.id}`}
                  className="mt-0.5"
                  checked={!!widget.drillthrough}
                  onCheckedChange={(checked) => onUpdate({ drillthrough: checked === true })}
                />
                <div>
                  <Label htmlFor={`drill-toggle-${widget.id}`} className="text-xs cursor-pointer">Allow drill-through</Label>
                  <p className="text-[10px] text-gray-400">
                    Users can click the card to see the rows behind the number: each row’s name plus the columns picked below
                    (the aggregated column when none are picked). Rows are filtered and audited exactly like a list widget.
                  </p>
                </div>
              </div>
              {widget.drillthrough && (
                <WidgetColumnPicker
                  widget={widget}
                  columns={boardColumns}
                  visibleColumns={board?.visibleColumns}
                  onUpdate={onUpdate}
                  allowEditable={false}
                  emptyHint="No columns selected — the drill-through shows each row’s name and the aggregated column. Pick columns below to show more."
                />
              )}
            </div>
          )}

          {/* Display columns (list only) */}
          {isList && widget.boardSlug && (
            <WidgetColumnPicker
              widget={widget}
              columns={boardColumns}
              visibleColumns={board?.visibleColumns}
              onUpdate={onUpdate}
            />
          )}

          {/* Row 3: Size, Position, Max Items (list), inline editing (list) */}
          <div className="grid grid-cols-4 gap-3">
            <div>
              <Label className="text-xs">Size</Label>
              <Select value={widget.size} onValueChange={(val) => onUpdate({ size: val as AdminWidget['size'] })}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WIDGET_SIZE_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Position</Label>
              <Select value={String(widget.placement || 1)} onValueChange={(val) => onUpdate({ placement: Number(val) })}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {WIDGET_PLACEMENT_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={String(opt.value)}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {isList && (
              <div>
                <Label className="text-xs">Max Items</Label>
                <Select value={String(widget.maxItems || 0)} onValueChange={(val) => onUpdate({ maxItems: Number(val) })}>
                  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">All items</SelectItem>
                    {[5, 10, 20, 50].map(n => (
                      <SelectItem key={n} value={String(n)}>{n} items</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {isList && (
              <div className="flex items-end gap-2 pb-1">
                <Checkbox
                  id={`editable-toggle-${widget.id}`}
                  checked={!!widget.editable}
                  onCheckedChange={(checked) => onUpdate(checked === true ? { editable: true } : { editable: false, editableColumns: [] })}
                />
                <Label htmlFor={`editable-toggle-${widget.id}`} className="text-xs cursor-pointer">Allow inline editing</Label>
              </div>
            )}
          </div>
          {isList && widget.editable && (
            <p className="text-[10px] text-gray-400 -mt-2">
              Tick “Editable” on the display columns users may change. With none ticked, only the source column is editable.
            </p>
          )}

          {/* Patient link column (list, board relation) */}
          {isList && boardColumns.some(col => col.type === 'board_relation') && (
            <div className="grid grid-cols-4 gap-3">
              <div>
                <Label className="text-xs">Patient Link Column</Label>
                <Select
                  value={widget.patientLinkColumnId || NONE}
                  onValueChange={(val) => onUpdate({ patientLinkColumnId: val === NONE ? '' : val })}
                >
                  <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>None</SelectItem>
                    {boardColumns.filter(col => col.type === 'board_relation').map(col => (
                      <SelectItem key={col.id} value={col.id}>{col.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* Filter rules */}
          <WidgetFilterRules widget={widget} columns={boardColumns} onUpdate={onUpdate} />

          {/* Icon & Color */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Icon</Label>
              <div className="flex flex-wrap gap-1 mt-1">
                {WIDGET_ICON_OPTIONS.map(opt => {
                  const IconComp = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`p-1.5 rounded border transition-colors ${widget.icon === opt.value ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'}`}
                      onClick={() => onUpdate({ icon: opt.value })}
                      title={opt.label}
                    >
                      <IconComp className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <Label className="text-xs">Color</Label>
              <div className="flex flex-wrap gap-1 mt-1">
                {WIDGET_COLOR_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`w-6 h-6 rounded-full border-2 transition-colors ${opt.bg} ${widget.color === opt.value ? 'border-gray-800 ring-2 ring-offset-1 ring-gray-400' : 'border-transparent hover:border-gray-300'}`}
                    onClick={() => onUpdate({ color: opt.value })}
                    title={opt.label}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
