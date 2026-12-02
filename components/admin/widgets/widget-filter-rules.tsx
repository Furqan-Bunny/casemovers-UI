'use client';

// Widget filter rules editor (AND/OR). Operators are grouped by what the chosen column kind
// supports; a saved operator outside that set remains visible as "Current (legacy)".
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2 } from 'lucide-react';
import type { WidgetFilterOperator, WidgetFilterRule } from '@/lib/types/dashboard';
import { OPERATOR_LABELS, UPDATED_AT_COLUMN_ID, operatorGroupsForColumn, valueInputKind } from './filter-operators';
import type { AdminWidget, BoardColumnLike } from './widget-shared';

export function WidgetFilterRules({
  widget,
  columns,
  onUpdate,
}: {
  widget: AdminWidget;
  columns: BoardColumnLike[];
  onUpdate: (fields: Partial<AdminWidget>) => void;
}) {
  const rules: WidgetFilterRule[] = widget.filterRules || [];
  const logic = widget.filterLogic === 'or' ? 'or' : 'and';

  const setRules = (next: WidgetFilterRule[]) => onUpdate({ filterRules: next });
  const addRule = () => setRules([...rules, { columnId: '', operator: 'equals', value: '' }]);
  const removeRule = (i: number) => setRules(rules.filter((_, idx) => idx !== i));
  const updateRule = (i: number, patch: Partial<WidgetFilterRule>) => {
    const current = rules[i];
    const next: WidgetFilterRule = { ...current, ...patch };
    if (patch.columnId !== undefined) {
      const col = columns.find(c => c.id === patch.columnId);
      next.columnTitle = patch.columnId === UPDATED_AT_COLUMN_ID ? 'Last Updated (Monday)' : col?.name;
      // Reset an operator the new column kind does not offer.
      const allowed = operatorGroupsForColumn(patch.columnId, col?.type).flatMap(g => g.operators);
      if (!allowed.includes(next.operator)) next.operator = allowed[0] || 'equals';
    }
    if (patch.operator !== undefined && valueInputKind(next.operator) === 'none') next.value = '';
    setRules(rules.map((r, idx) => (idx === i ? next : r)));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Label className="text-xs font-medium text-gray-600">
            Filter Rules {rules.length > 0 && <span className="text-gray-400">({rules.length} active)</span>}
          </Label>
          {rules.length > 1 && (
            <div className="flex items-center bg-gray-100 rounded-md p-0.5">
              <button
                type="button"
                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${logic === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                onClick={() => onUpdate({ filterLogic: 'and' })}
              >
                AND
              </button>
              <button
                type="button"
                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${logic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                onClick={() => onUpdate({ filterLogic: 'or' })}
              >
                OR
              </button>
            </div>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 text-xs text-indigo-600 hover:text-indigo-800"
          onClick={addRule}
        >
          <Plus className="h-3 w-3 mr-1" />
          Add filter
        </Button>
      </div>

      {rules.map((rule, ruleIdx) => {
        const col = rule.columnId === UPDATED_AT_COLUMN_ID ? undefined : columns.find(c => c.id === rule.columnId);
        const columnMissing = !!rule.columnId && rule.columnId !== UPDATED_AT_COLUMN_ID && !col;
        const groups = operatorGroupsForColumn(rule.columnId, rule.columnId === UPDATED_AT_COLUMN_ID ? 'last_updated' : col?.type, rule.operator);
        const kind = valueInputKind(rule.operator);
        return (
          <div key={ruleIdx} className="border rounded p-2 bg-gray-50 space-y-2">
            {ruleIdx > 0 && (
              <div className="flex items-center gap-2 pb-1">
                <span className={`text-[10px] font-semibold uppercase tracking-wider ${logic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{logic === 'or' ? 'OR' : 'AND'}</span>
                <div className="flex-1 border-t border-gray-200" />
              </div>
            )}
            <div className="flex items-start gap-2">
              <div className="grid grid-cols-3 gap-2 flex-1">
                <Select
                  value={rule.columnId}
                  onValueChange={(val) => updateRule(ruleIdx, { columnId: val })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Column" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={UPDATED_AT_COLUMN_ID}>Last Updated (Monday)</SelectItem>
                    {columnMissing && (
                      <SelectItem value={rule.columnId} disabled>Missing column ({rule.columnId})</SelectItem>
                    )}
                    {columns.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} <span className="text-gray-400">({c.type})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={rule.operator}
                  onValueChange={(val) => updateRule(ruleIdx, { operator: val as WidgetFilterOperator })}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {groups.map(group => (
                      <SelectGroup key={group.label}>
                        <SelectLabel>{group.label}</SelectLabel>
                        {group.operators.map(op => (
                          <SelectItem key={op} value={op}>{OPERATOR_LABELS[op] || op}</SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
                {kind === 'date' ? (
                  <Input type="date" placeholder="Date" value={rule.value} onChange={(e) => updateRule(ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                ) : kind === 'days' ? (
                  <Input type="number" min={1} placeholder="days" value={rule.value} onChange={(e) => updateRule(ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                ) : kind === 'number' ? (
                  <Input type="number" placeholder="Number" value={rule.value} onChange={(e) => updateRule(ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                ) : kind === 'text' ? (
                  <Input placeholder="Value" value={rule.value} onChange={(e) => updateRule(ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                ) : <div />}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                onClick={() => removeRule(ruleIdx)}
                title="Remove filter"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
            {columnMissing && (
              <p className="text-[10px] text-amber-600">This column no longer exists on the board; the rule matches nothing until it is changed.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
