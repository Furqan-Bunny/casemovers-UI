'use client';

// Metric-card aggregation (count / sum / avg / min / max of a numeric column) and pie-chart value
// mode (item count vs. sum of a column). Only column types the server will aggregate are offered
// (lib/monday-column-kinds); a saved column that is missing or no longer eligible is shown as a
// disabled "missing" entry with a hint instead of being silently dropped.
import { useMemo } from 'react';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isAggregatableColumnType, isStrictNumericColumnType } from '@/lib/monday-column-kinds';
import type { FieldFormatConfig, WidgetAggregation } from '@/lib/types/dashboard';
import { FieldFormatPopover } from './field-format-popover';
import {
  AGGREGATION_OPTIONS, describeMirrorTarget, type AdminWidget, type BoardColumnLike, type BoardWithColumns,
} from './widget-shared';

const NONE = '__none__';

export function WidgetMetricConfig({
  widget,
  columns,
  allBoards = [],
  onUpdate,
}: {
  widget: AdminWidget;
  columns: BoardColumnLike[];
  /** Every board loaded in the editor (for resolving what a mirror column mirrors). */
  allBoards?: BoardWithColumns[];
  onUpdate: (fields: Partial<AdminWidget>) => void;
}) {
  const eligible = useMemo(() => columns.filter(c => isAggregatableColumnType(c.type)), [columns]);
  const selected = widget.aggregateColumnId ? columns.find(c => c.id === widget.aggregateColumnId) : undefined;
  const selectedMissing = !!widget.aggregateColumnId && !selected;
  const selectedIneligible = !!selected && !isAggregatableColumnType(selected.type);

  const isPie = widget.type === 'pie_chart';
  const aggregation: WidgetAggregation = isPie ? (widget.valueMode === 'sum' ? 'sum' : 'count') : (widget.aggregation || 'count');
  const needsColumn = aggregation !== 'count';

  const setFormat = (patch: Partial<FieldFormatConfig>) => onUpdate({ valueFormat: { ...(widget.valueFormat || {}), ...patch } });
  const replaceFormat = (next: FieldFormatConfig) => onUpdate({ valueFormat: next });
  const clearFormat = () => onUpdate({ valueFormat: undefined });

  const mirrorHint = (() => {
    if (!selected || selected.type !== 'mirror') return null;
    const target = describeMirrorTarget(selected, allBoards);
    if (target?.type) {
      return isStrictNumericColumnType(target.type)
        ? { tone: 'ok' as const, text: `Mirrors “${target.name}” (${target.type})${target.boardName ? ` on ${target.boardName}` : ''}.` }
        : { tone: 'warn' as const, text: `Mirrors “${target.name}” (${target.type}), which is not a number column — rows without a numeric value are skipped.` };
    }
    return { tone: 'info' as const, text: 'Mirror column: each row’s mirrored value is parsed as a number; rows without a numeric value are skipped and counted.' };
  })();

  const columnSelect = (
    <Select
      value={widget.aggregateColumnId || NONE}
      onValueChange={(val) => onUpdate({ aggregateColumnId: val === NONE ? '' : val })}
      disabled={!needsColumn || !widget.boardSlug}
    >
      <SelectTrigger className="h-8 text-sm">
        <SelectValue placeholder="Select numeric column" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>— Select column —</SelectItem>
        {(selectedMissing || selectedIneligible) && widget.aggregateColumnId && (
          <SelectItem value={widget.aggregateColumnId} disabled>
            {selectedMissing ? `Missing column (${widget.aggregateColumnId})` : `${selected!.name} (${selected!.type} — not numeric)`}
          </SelectItem>
        )}
        {eligible.map(col => (
          <SelectItem key={col.id} value={col.id}>
            {col.name} <span className="text-gray-400">({col.type})</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[1fr_1fr_auto] gap-3 items-end">
        <div>
          <Label className="text-xs">{isPie ? 'Slice value' : 'Aggregation'}</Label>
          {isPie ? (
            <Select
              value={aggregation === 'sum' ? 'sum' : 'count'}
              onValueChange={(val) => onUpdate(val === 'sum' ? { valueMode: 'sum' } : { valueMode: 'count', aggregateColumnId: '' })}
            >
              <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="count">Item count</SelectItem>
                <SelectItem value="sum">Sum of a numeric column</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Select
              value={aggregation}
              onValueChange={(val) => {
                const agg = val as WidgetAggregation;
                onUpdate(agg === 'count' ? { aggregation: 'count', aggregateColumnId: '' } : { aggregation: agg });
              }}
            >
              <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                {AGGREGATION_OPTIONS.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>
                    <span>{opt.label}</span>
                    <span className="text-gray-400 ml-1 text-xs">- {opt.description}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div>
          <Label className="text-xs">{isPie ? 'Summed column' : 'Column'}</Label>
          {columnSelect}
        </div>
        <div className="pb-0.5">
          <Label className="text-xs block mb-1">Value format</Label>
          <FieldFormatPopover
            value={widget.valueFormat}
            onChange={setFormat}
            onReplace={replaceFormat}
            onClear={clearFormat}
            showPresets
            sample={aggregation === 'count' ? '1234' : '12345.5'}
            title="Value format"
            buttonClassName="h-8 w-8 border rounded"
          />
        </div>
      </div>

      {needsColumn && widget.boardSlug && eligible.length === 0 && !selectedMissing && (
        <p className="text-[11px] text-amber-600">This board has no numeric columns (numbers, rating or mirror) to aggregate.</p>
      )}
      {needsColumn && selectedMissing && (
        <p className="text-[11px] text-amber-600">The saved column no longer exists on this board. Pick another column or the card will show “Not available”.</p>
      )}
      {needsColumn && selectedIneligible && (
        <p className="text-[11px] text-amber-600">“{selected!.name}” is a {selected!.type} column and cannot be summed. Pick a numeric column.</p>
      )}
      {needsColumn && mirrorHint && (
        <p className={`text-[11px] ${mirrorHint.tone === 'warn' ? 'text-amber-600' : 'text-gray-400'}`}>{mirrorHint.text}</p>
      )}
    </div>
  );
}
