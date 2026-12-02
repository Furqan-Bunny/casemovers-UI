'use client';

import * as React from 'react';
import type { Column } from '@tanstack/react-table';
import { Check, PlusCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';

export interface FacetOption {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}

// Multi-select filter for one column ("Status: Active, Pending"). Options come
// from the data (with counts) unless fixed ones are passed in.
export function FacetFilter<TData>({
  column,
  title,
  options,
}: {
  column: Column<TData, unknown>;
  title: string;
  options?: FacetOption[];
}) {
  const facets = column.getFacetedUniqueValues();
  const selected = new Set((column.getFilterValue() as string[]) || []);

  const opts: FacetOption[] = React.useMemo(() => {
    if (options) return options;
    return Array.from(facets.keys())
      .filter(v => v !== undefined && v !== null && String(v) !== '')
      .map(v => ({ label: String(v), value: String(v) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [options, facets]);

  // Column needs a matching filterFn; set one if the column has none.
  React.useEffect(() => {
    const def: any = column.columnDef;
    if (!def.filterFn || def.filterFn === 'auto') {
      def.filterFn = (row: any, id: string, value: string[]) => {
        if (!value?.length) return true;
        const v = row.getValue(id);
        if (Array.isArray(v)) return v.some(x => value.includes(String(x)));
        return value.includes(String(v ?? ''));
      };
    }
  }, [column]);

  const set = (next: Set<string>) => column.setFilterValue(next.size ? Array.from(next) : undefined);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn('border-dashed', selected.size > 0 && 'border-solid border-secondary-300 bg-secondary-50/50')}>
          <PlusCircle className="h-3.5 w-3.5" />
          {title}
          {selected.size > 0 && (
            <>
              <span className="mx-0.5 h-4 w-px bg-border" />
              {selected.size > 2 ? (
                <span className="rounded bg-secondary-100 px-1.5 text-xs font-medium text-secondary-800">{selected.size} selected</span>
              ) : (
                opts
                  .filter(o => selected.has(o.value))
                  .map(o => (
                    <span key={o.value} className="max-w-[120px] truncate rounded bg-secondary-100 px-1.5 text-xs font-medium text-secondary-800">
                      {o.label}
                    </span>
                  ))
              )}
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-60 p-0" align="start">
        <Command>
          <CommandInput placeholder={`Filter ${title.toLowerCase()}…`} />
          <CommandList>
            <CommandEmpty>No options.</CommandEmpty>
            <CommandGroup>
              {opts.map(o => {
                const on = selected.has(o.value);
                return (
                  <CommandItem
                    key={o.value}
                    value={o.label}
                    onSelect={() => {
                      const next = new Set(selected);
                      on ? next.delete(o.value) : next.add(o.value);
                      set(next);
                    }}
                  >
                    <span
                      className={cn(
                        'mr-2 flex h-4 w-4 items-center justify-center rounded-[5px] border',
                        on ? 'border-secondary-600 bg-secondary-600 text-white' : 'border-slate-400'
                      )}
                    >
                      {on && <Check className="h-3 w-3" />}
                    </span>
                    {o.icon && <o.icon className="mr-2 h-4 w-4 text-muted-foreground" />}
                    <span className="flex-1 truncate">{o.label}</span>
                    <span className="ml-2 font-mono text-xs tabular text-muted-foreground">{facets.get(o.value) ?? ''}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {selected.size > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem onSelect={() => set(new Set())} className="justify-center text-center">
                    Clear filter
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
