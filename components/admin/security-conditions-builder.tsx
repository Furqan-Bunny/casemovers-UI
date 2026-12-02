'use client';

// Reusable builder for the "Match Multiple Conditions" security filter.
// Model (matches lib/utils/filter-rules.ts): AND across GROUPS, OR (default) within a
// group. Expresses e.g. `Referral = Movedocs AND (Medical Practice ∈ {A,B,C} OR Appt = Pre-Op)`.
// Value resolution (status labels / relation item names) is provided by the host page via
// getValueOptions, so this component stays generic across all config surfaces.

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Plus, Trash2 } from 'lucide-react';

import { Loader } from '@/components/ui/loader';
export interface ConditionColumn { id: string; title: string; type: string; }

export interface MatchCondition { columnId: string; operator: string; value: string; columnTitle?: string; }
export interface MatchGroup { logic?: 'and' | 'or'; conditions: MatchCondition[]; }

interface Props {
  columns: ConditionColumn[];
  groups: MatchGroup[];
  onChange: (groups: MatchGroup[]) => void;
  // Returns picklist values (status/dropdown labels or linked-board item names) for a column,
  // or [] when the value should be free text.
  getValueOptions?: (columnId: string) => string[];
  // Whether value options for a column are still loading (relation/mirror fetch in flight),
  // so we can show a spinner instead of a premature free-text box.
  getValueLoading?: (columnId: string) => boolean;
  // Called when a column is chosen, so the host can lazy-load relation/mirror value options.
  onColumnPicked?: (columnId: string) => void;
}

// Operators exposed for a value-scoping security filter. Kept focused (no date math)
// since security scopes are almost always equality / presence checks.
const OPERATORS: { value: string; label: string; noValue?: boolean }[] = [
  { value: 'equals', label: 'is' },
  { value: 'not_equals', label: 'is not' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: "doesn't contain" },
  { value: 'is_empty', label: 'is empty', noValue: true },
  { value: 'is_not_empty', label: 'is not empty', noValue: true },
  { value: 'is_checked', label: 'is checked', noValue: true },
  { value: 'is_unchecked', label: 'is unchecked', noValue: true },
];

const operatorNeedsValue = (op: string) => !OPERATORS.find(o => o.value === op)?.noValue;

export function SecurityConditionsBuilder({ columns, groups, onChange, getValueOptions, getValueLoading, onColumnPicked }: Props) {
  const selectableColumns = columns.filter(c => !['subtasks', 'name'].includes(c.type));

  const emitGroups = (next: MatchGroup[]) => onChange(next);

  const updateCondition = (gi: number, ci: number, patch: Partial<MatchCondition>) => {
    const next = groups.map((g, i) => i !== gi ? g : {
      ...g,
      conditions: g.conditions.map((c, j) => j !== ci ? c : { ...c, ...patch }),
    });
    emitGroups(next);
  };

  const addCondition = (gi: number) => {
    const next = groups.map((g, i) => i !== gi ? g : { ...g, conditions: [...g.conditions, { columnId: '', operator: 'equals', value: '' }] });
    emitGroups(next);
  };

  const removeCondition = (gi: number, ci: number) => {
    const next = groups
      .map((g, i) => i !== gi ? g : { ...g, conditions: g.conditions.filter((_, j) => j !== ci) })
      .filter(g => g.conditions.length > 0);
    emitGroups(next);
  };

  const setGroupLogic = (gi: number, logic: 'and' | 'or') => {
    emitGroups(groups.map((g, i) => i !== gi ? g : { ...g, logic }));
  };

  const addGroup = () => emitGroups([...groups, { logic: 'or', conditions: [{ columnId: '', operator: 'equals', value: '' }] }]);
  const removeGroup = (gi: number) => emitGroups(groups.filter((_, i) => i !== gi));

  return (
    <div className="mt-2 space-y-2 p-3 bg-amber-50 border border-amber-200 rounded">
      <p className="text-xs text-amber-800">
        Only show rows matching ALL groups below. Within a group, a row matches if it satisfies the
        chosen combinator (ANY = OR, ALL = AND). Same scope for everyone with this dashboard.
      </p>

      {(groups || []).map((group, gi) => (
        <div key={gi}>
          {gi > 0 && <div className="text-[11px] font-semibold text-amber-700 py-1">AND</div>}
          <div className="rounded border border-amber-300 bg-white/60 p-2 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1 text-xs">
                <span className="text-gray-600">Match</span>
                <Select value={(group.logic || 'or')} onValueChange={(v) => setGroupLogic(gi, v as 'and' | 'or')}>
                  <SelectTrigger className="h-6 w-[80px] text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="or">ANY</SelectItem>
                    <SelectItem value="and">ALL</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-gray-600">of:</span>
              </div>
              <Button type="button" variant="ghost" size="sm" className="h-6 px-1 text-red-500 hover:text-red-700" onClick={() => removeGroup(gi)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            {group.conditions.map((cond, ci) => {
              const options = cond.columnId && getValueOptions ? getValueOptions(cond.columnId) : [];
              const valueLoading = !!cond.columnId && options.length === 0 && (getValueLoading?.(cond.columnId) ?? false);
              const needsValue = operatorNeedsValue(cond.operator);
              return (
                <div key={ci}>
                  {ci > 0 && <div className="text-[10px] font-semibold text-gray-400 py-0.5 uppercase">{(group.logic || 'or')}</div>}
                  <div className="flex items-center gap-1">
                    <Select
                      value={cond.columnId}
                      onValueChange={(v) => {
                        const col = columns.find(c => c.id === v);
                        updateCondition(gi, ci, { columnId: v, columnTitle: col?.title, value: '' });
                        onColumnPicked?.(v);
                      }}
                    >
                      <SelectTrigger className="h-7 text-xs flex-1 min-w-0"><SelectValue placeholder="Column" /></SelectTrigger>
                      <SelectContent>
                        {selectableColumns.map(col => (
                          <SelectItem key={col.id} value={col.id}>{col.title} ({col.type})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select value={cond.operator} onValueChange={(v) => updateCondition(gi, ci, { operator: v })}>
                      <SelectTrigger className="h-7 text-xs w-[130px] shrink-0"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {OPERATORS.map(op => (<SelectItem key={op.value} value={op.value}>{op.label}</SelectItem>))}
                      </SelectContent>
                    </Select>

                    {needsValue ? (
                      options.length > 0 ? (
                        <Select value={cond.value} onValueChange={(v) => updateCondition(gi, ci, { value: v })}>
                          <SelectTrigger className="h-7 text-xs flex-1 min-w-0"><SelectValue placeholder="Value" /></SelectTrigger>
                          <SelectContent>
                            {options.map(label => (<SelectItem key={label} value={label}>{label}</SelectItem>))}
                          </SelectContent>
                        </Select>
                      ) : valueLoading ? (
                        <div className="h-7 flex-1 min-w-0 flex items-center gap-1.5 text-xs text-gray-500 px-2 border rounded-md bg-gray-50">
                          <Loader className="h-3 w-3" /> Loading values…
                        </div>
                      ) : (
                        <Input
                          className="h-7 text-xs flex-1 min-w-0"
                          placeholder="Value"
                          value={cond.value}
                          onChange={(e) => updateCondition(gi, ci, { value: e.target.value })}
                        />
                      )
                    ) : (
                      <div className="flex-1" />
                    )}

                    <Button type="button" variant="ghost" size="sm" className="h-7 px-1 text-red-500 hover:text-red-700 shrink-0" onClick={() => removeCondition(gi, ci)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}

            <Button type="button" variant="outline" size="sm" className="h-6 text-xs" onClick={() => addCondition(gi)}>
              <Plus className="h-3 w-3 mr-1" /> Add condition
            </Button>
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={addGroup}>
        <Plus className="h-3.5 w-3.5 mr-1" /> Add group (AND)
      </Button>
    </div>
  );
}
