'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Filter, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  OPERATOR_LABELS,
  needsValue,
  operatorsFor,
  type AdvancedFilterState,
  type ColumnKind,
  type FilterOperator,
} from './advanced-filter';

interface Col {
  id: string;
  title: string;
  kind: ColumnKind;
}

let ruleSeq = 0;
const newId = () => `r${Date.now().toString(36)}${(ruleSeq++).toString(36)}`;

// "Advanced" filter: any number of column rules, matched with AND / OR.
export function AdvancedFilterPopover({
  columns,
  value,
  onChange,
}: {
  columns: Col[];
  value: AdvancedFilterState;
  onChange: (v: AdvancedFilterState) => void;
}) {
  const activeCount = value.rules.filter(r => r.columnId && (!needsValue(r.operator) || r.value !== '')).length;

  const addRule = () => {
    const c = columns[0];
    onChange({ ...value, rules: [...value.rules, { id: newId(), columnId: c.id, operator: operatorsFor(c.kind)[0], value: '' }] });
  };
  const update = (id: string, patch: Partial<AdvancedFilterState['rules'][number]>) =>
    onChange({ ...value, rules: value.rules.map(r => (r.id === id ? { ...r, ...patch } : r)) });
  const remove = (id: string) => onChange({ ...value, rules: value.rules.filter(r => r.id !== id) });

  return (
    <Popover
      onOpenChange={open => {
        if (open && value.rules.length === 0 && columns.length) addRule();
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn(activeCount > 0 && 'border-secondary-300 bg-secondary-50/50')}>
          <Filter className="h-3.5 w-3.5" />
          Advanced
          {activeCount > 0 && (
            <span className="ml-0.5 rounded bg-secondary-600 px-1.5 text-[11px] font-semibold text-white">{activeCount}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(640px,92vw)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Advanced filters</p>
            <p className="text-xs text-muted-foreground">Show rows that match the rules below.</p>
          </div>
          {value.rules.length > 1 && (
            <div className="flex items-center gap-1 rounded-lg bg-muted p-0.5 text-xs">
              {(['and', 'or'] as const).map(j => (
                <button
                  key={j}
                  onClick={() => onChange({ ...value, join: j })}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition-colors',
                    value.join === j ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {j === 'and' ? 'Match all' : 'Match any'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="max-h-[50vh] space-y-2 overflow-y-auto p-4">
          <AnimatePresence initial={false}>
            {value.rules.map((rule, i) => {
              const col = columns.find(c => c.id === rule.columnId) || columns[0];
              const ops = operatorsFor(col.kind);
              return (
                <motion.div
                  key={rule.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex items-center gap-2"
                >
                  <span className="w-12 shrink-0 text-right text-xs font-medium text-muted-foreground">
                    {i === 0 ? 'Where' : value.join === 'and' ? 'and' : 'or'}
                  </span>
                  <Select
                    value={rule.columnId}
                    onValueChange={v => {
                      const c = columns.find(x => x.id === v)!;
                      const keepOp = operatorsFor(c.kind).includes(rule.operator);
                      update(rule.id, { columnId: v, operator: keepOp ? rule.operator : operatorsFor(c.kind)[0] });
                    }}
                  >
                    <SelectTrigger className="h-8 w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {columns.map(c => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={rule.operator} onValueChange={v => update(rule.id, { operator: v as FilterOperator })}>
                    <SelectTrigger className="h-8 w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ops.map(op => (
                        <SelectItem key={op} value={op}>
                          {OPERATOR_LABELS[op]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {needsValue(rule.operator) ? (
                    <Input
                      className="h-8 flex-1"
                      type={col.kind === 'date' ? 'date' : col.kind === 'number' ? 'number' : 'text'}
                      value={rule.value}
                      onChange={e => update(rule.id, { value: e.target.value })}
                      placeholder="Value"
                    />
                  ) : (
                    <div className="flex-1" />
                  )}
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => remove(rule.id)} aria-label="Remove rule">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between border-t px-4 py-2.5">
          <Button variant="ghost" size="sm" onClick={addRule} className="text-secondary-700">
            <Plus className="h-4 w-4" /> Add rule
          </Button>
          {value.rules.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onChange({ ...value, rules: [] })} className="text-muted-foreground">
              Remove all
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
