'use client';

import * as React from 'react';
import {
  type ColumnDef,
  type ColumnFiltersState,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
  type Row,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
  SlidersHorizontal,
  Columns3,
  Rows3,
  Inbox,
  SearchX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FacetFilter, type FacetOption } from './facet-filter';
import { AdvancedFilterPopover } from './advanced-filter-popover';
import { rowMatches, cellText, type AdvancedFilterState, type ColumnKind } from './advanced-filter';

export interface DataTableFacet {
  columnId: string;
  title: string;
  /** Fixed options; omitted = built from the data with counts. */
  options?: FacetOption[];
}

export interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, any>[];
  /** Stable id per row (keeps selection across sorting/paging). */
  getRowId?: (row: TData, index: number) => string;
  loading?: boolean;
  searchPlaceholder?: string;
  /** Column ids the search box looks in. Omitted = every column with an accessor. */
  searchColumns?: string[];
  facets?: DataTableFacet[];
  /** Column kinds for advanced filters (default text). */
  columnKinds?: Record<string, ColumnKind>;
  enableAdvancedFilter?: boolean;
  enableRowSelection?: boolean;
  /** Rendered in the selection bar when rows are selected. */
  bulkActions?: (rows: TData[], clear: () => void) => React.ReactNode;
  onRowClick?: (row: TData) => void;
  /** Extra controls on the right of the toolbar (e.g. "Add user"). */
  toolbarRight?: React.ReactNode;
  /** Extra controls after the filters (e.g. a date range). */
  toolbarLeft?: React.ReactNode;
  initialSorting?: SortingState;
  initialPageSize?: number;
  pageSizeOptions?: number[];
  /** Saves column visibility, density and page size per table (no row data). */
  storageKey?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  className?: string;
  /** Hide the toolbar entirely (for embedded tables). */
  hideToolbar?: boolean;
  /** Row highlight. */
  rowClassName?: (row: TData) => string | undefined;
}

type Density = 'compact' | 'comfortable';

function readPrefs(key?: string): { visibility?: VisibilityState; density?: Density; pageSize?: number } {
  if (!key || typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(`cm.table.${key}`) || '{}');
  } catch {
    return {};
  }
}
function writePrefs(key: string | undefined, prefs: object) {
  if (!key) return;
  try {
    window.localStorage.setItem(`cm.table.${key}`, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function DataTable<TData>({
  data,
  columns: userColumns,
  getRowId,
  loading,
  searchPlaceholder = 'Search…',
  searchColumns,
  facets = [],
  columnKinds = {},
  enableAdvancedFilter = true,
  enableRowSelection,
  bulkActions,
  onRowClick,
  toolbarRight,
  toolbarLeft,
  initialSorting = [],
  initialPageSize = 25,
  pageSizeOptions = [10, 25, 50, 100],
  storageKey,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  className,
  hideToolbar,
  rowClassName,
}: DataTableProps<TData>) {
  const prefs = React.useMemo(() => readPrefs(storageKey), [storageKey]);
  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(prefs.visibility || {});
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [globalFilter, setGlobalFilter] = React.useState('');
  const [advanced, setAdvanced] = React.useState<AdvancedFilterState>({ join: 'and', rules: [] });
  const [density, setDensity] = React.useState<Density>(prefs.density || 'comfortable');
  const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: prefs.pageSize || initialPageSize });

  React.useEffect(() => {
    writePrefs(storageKey, { visibility: columnVisibility, density, pageSize: pagination.pageSize });
  }, [storageKey, columnVisibility, density, pagination.pageSize]);

  const columns = React.useMemo<ColumnDef<TData, any>[]>(() => {
    if (!enableRowSelection) return userColumns;
    const select: ColumnDef<TData, any> = {
      id: '__select',
      enableSorting: false,
      enableHiding: false,
      size: 36,
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false}
          onCheckedChange={v => table.toggleAllPageRowsSelected(!!v)}
          aria-label="Select all rows on this page"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={v => row.toggleSelected(!!v)}
          onClick={e => e.stopPropagation()}
          aria-label="Select row"
        />
      ),
    };
    return [select, ...userColumns];
  }, [userColumns, enableRowSelection]);

  // Global search + advanced rules run as one filter over the whole row.
  const globalFilterFn = React.useCallback(
    (row: Row<TData>, _columnId: string, value: { q: string; adv: AdvancedFilterState }) => {
      const q = (value?.q || '').toLowerCase().trim();
      if (q) {
        const cols = searchColumns || row.getAllCells().map(c => c.column.id).filter(id => id !== '__select');
        const hit = cols.some(id => {
          try {
            return cellText(row.getValue(id)).toLowerCase().includes(q);
          } catch {
            return false;
          }
        });
        if (!hit) return false;
      }
      return rowMatches(id => {
        try {
          return row.getValue(id);
        } catch {
          return undefined;
        }
      }, value?.adv);
    },
    [searchColumns]
  );

  const filterValue = React.useMemo(() => ({ q: globalFilter, adv: advanced }), [globalFilter, advanced]);

  const table = useReactTable({
    data,
    columns,
    getRowId: getRowId as any,
    state: { sorting, columnFilters, columnVisibility, rowSelection, globalFilter: filterValue, pagination },
    enableRowSelection: !!enableRowSelection,
    onSortingChange: setSorting,
    onColumnFiltersChange: f => {
      setColumnFilters(f);
      setPagination(p => ({ ...p, pageIndex: 0 }));
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    globalFilterFn: globalFilterFn as any,
    getColumnCanGlobalFilter: () => true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    autoResetPageIndex: false,
  });

  // Keep the page in range when data or filters shrink the result.
  const pageCount = table.getPageCount();
  React.useEffect(() => {
    if (pagination.pageIndex > 0 && pagination.pageIndex >= pageCount) {
      setPagination(p => ({ ...p, pageIndex: Math.max(0, pageCount - 1) }));
    }
  }, [pageCount, pagination.pageIndex]);

  const filteredCount = table.getFilteredRowModel().rows.length;
  const total = data.length;
  const isFiltered = !!globalFilter || columnFilters.length > 0 || advanced.rules.length > 0;
  const selected = table.getSelectedRowModel().rows.map(r => r.original);
  const clearSelection = () => setRowSelection({});
  const resetFilters = () => {
    setGlobalFilter('');
    setColumnFilters([]);
    setAdvanced({ join: 'and', rules: [] });
    setPagination(p => ({ ...p, pageIndex: 0 }));
  };

  const filterableColumns = table
    .getAllLeafColumns()
    .filter(c => c.id !== '__select' && !!c.accessorFn && (c.columnDef as any).meta?.filterable !== false)
    .map(c => ({ id: c.id, title: headerTitle(c.columnDef, c.id), kind: columnKinds[c.id] || 'text' }));

  const cellPad = density === 'compact' ? 'py-1.5' : 'py-3';
  const { pageIndex, pageSize } = pagination;
  const from = filteredCount === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min(filteredCount, (pageIndex + 1) * pageSize);

  return (
    <div className={cn('space-y-3', className)}>
      {!hideToolbar && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={globalFilter}
              onChange={e => {
                setGlobalFilter(e.target.value);
                setPagination(p => ({ ...p, pageIndex: 0 }));
              }}
              placeholder={searchPlaceholder}
              className="pl-9 pr-8"
              aria-label="Search table"
            />
            {globalFilter && (
              <button
                onClick={() => setGlobalFilter('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {facets.map(f => {
            const column = table.getColumn(f.columnId);
            if (!column) return null;
            return <FacetFilter key={f.columnId} column={column} title={f.title} options={f.options} />;
          })}

          {enableAdvancedFilter && filterableColumns.length > 0 && (
            <AdvancedFilterPopover
              columns={filterableColumns}
              value={advanced}
              onChange={v => {
                setAdvanced(v);
                setPagination(p => ({ ...p, pageIndex: 0 }));
              }}
            />
          )}

          {toolbarLeft}

          {isFiltered && (
            <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground">
              Clear all
              <X className="h-3.5 w-3.5" />
            </Button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Table view options">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">View</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Rows3 className="h-3.5 w-3.5" /> Row density
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup value={density} onValueChange={v => setDensity(v as Density)}>
                  <DropdownMenuRadioItem value="comfortable">Comfortable</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Columns3 className="h-3.5 w-3.5" /> Columns
                </DropdownMenuLabel>
                <div className="max-h-64 overflow-y-auto">
                  {table
                    .getAllLeafColumns()
                    .filter(c => c.getCanHide())
                    .map(c => (
                      <DropdownMenuCheckboxItem
                        key={c.id}
                        checked={c.getIsVisible()}
                        onCheckedChange={v => c.toggleVisibility(!!v)}
                        onSelect={e => e.preventDefault()}
                      >
                        {headerTitle(c.columnDef, c.id)}
                      </DropdownMenuCheckboxItem>
                    ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
            {toolbarRight}
          </div>
        </div>
      )}

      {/* Selection bar */}
      <AnimatePresence>
        {enableRowSelection && selected.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-secondary-200 bg-secondary-50 px-3 py-2 text-sm"
          >
            <span className="font-medium text-secondary-800">
              {selected.length} selected
            </span>
            <button className="text-secondary-700 underline-offset-2 hover:underline" onClick={clearSelection}>
              Clear
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-2">{bulkActions?.(selected, clearSelection)}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="overflow-hidden rounded-xl border bg-card shadow-surface">
        <div className="subtle-scroll overflow-x-auto">
          <table className="w-full caption-bottom text-sm">
            <thead className="bg-slate-50/80">
              {table.getHeaderGroups().map(hg => (
                <tr key={hg.id} className="border-b">
                  {hg.headers.map(header => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        style={header.column.columnDef.size && header.column.id === '__select' ? { width: header.column.columnDef.size } : undefined}
                        className="h-10 whitespace-nowrap px-4 text-left align-middle text-xs font-semibold text-slate-600"
                        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            onClick={header.column.getToggleSortingHandler()}
                            className="-ml-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 hover:bg-slate-200/60 hover:text-foreground"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-secondary-600" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="h-3.5 w-3.5 text-secondary-600" />
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 opacity-40" />
                            )}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: Math.min(pageSize, 8) }).map((_, i) => (
                  <tr key={i} className="border-b border-border/70 last:border-0">
                    {table.getVisibleLeafColumns().map(c => (
                      <td key={c.id} className={cn('px-4', cellPad)}>
                        <Skeleton className="h-4 w-full max-w-[160px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : table.getRowModel().rows.length ? (
                table.getRowModel().rows.map(row => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? 'selected' : undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    onKeyDown={
                      onRowClick
                        ? e => {
                            if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row.original);
                          }
                        : undefined
                    }
                    tabIndex={onRowClick ? 0 : undefined}
                    className={cn(
                      'border-b border-border/70 transition-colors last:border-0 hover:bg-blue-50/40 data-[state=selected]:bg-secondary-50/60',
                      onRowClick && 'cursor-pointer focus-visible:bg-blue-50/60',
                      rowClassName?.(row.original)
                    )}
                  >
                    {row.getVisibleCells().map(cell => (
                      <td key={cell.id} className={cn('px-4 align-middle', cellPad)}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={table.getVisibleLeafColumns().length} className="px-4 py-14">
                    <div className="mx-auto flex max-w-sm flex-col items-center text-center">
                      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
                        {isFiltered ? <SearchX className="h-5 w-5 text-slate-500" /> : <Inbox className="h-5 w-5 text-slate-500" />}
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {isFiltered ? 'No rows match these filters' : emptyTitle}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {isFiltered ? 'Change the search or clear the filters to see more.' : emptyDescription}
                      </p>
                      <div className="mt-4">
                        {isFiltered ? (
                          <Button variant="outline" size="sm" onClick={resetFilters}>
                            Clear filters
                          </Button>
                        ) : (
                          emptyAction
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && filteredCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-slate-50/50 px-4 py-2.5 text-sm">
            <p className="text-muted-foreground tabular">
              Showing <span className="font-medium text-foreground">{from}–{to}</span> of{' '}
              <span className="font-medium text-foreground">{filteredCount}</span>
              {isFiltered && filteredCount !== total && <> (filtered from {total})</>}
            </p>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span className="hidden sm:inline">Rows per page</span>
                <Select value={String(pageSize)} onValueChange={v => setPagination({ pageIndex: 0, pageSize: Number(v) })}>
                  <SelectTrigger className="h-8 w-[72px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {pageSizeOptions.map(n => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <PageButtons
                pageIndex={pageIndex}
                pageCount={pageCount}
                onPage={i => setPagination(p => ({ ...p, pageIndex: i }))}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function headerTitle(def: any, id: string): string {
  if (def?.meta?.title) return def.meta.title;
  if (typeof def?.header === 'string') return def.header;
  return id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
}

function PageButtons({ pageIndex, pageCount, onPage }: { pageIndex: number; pageCount: number; onPage: (i: number) => void }) {
  if (pageCount <= 1) return null;
  const pages: (number | '…')[] = [];
  const add = (n: number) => pages.push(n);
  const window = 1;
  for (let i = 0; i < pageCount; i++) {
    if (i === 0 || i === pageCount - 1 || Math.abs(i - pageIndex) <= window) add(i);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  const btn = 'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm transition-colors disabled:pointer-events-none disabled:opacity-40';
  return (
    <nav className="flex items-center gap-1" aria-label="Pagination">
      <button className={cn(btn, 'hover:bg-accent')} onClick={() => onPage(0)} disabled={pageIndex === 0} aria-label="First page">
        <ChevronsLeft className="h-4 w-4" />
      </button>
      <button className={cn(btn, 'hover:bg-accent')} onClick={() => onPage(pageIndex - 1)} disabled={pageIndex === 0} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pages.map((p, i) =>
        p === '…' ? (
          <span key={`e${i}`} className="px-1 text-muted-foreground">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onPage(p)}
            className={cn(btn, 'tabular', p === pageIndex ? 'bg-primary text-white shadow-xs' : 'hover:bg-accent')}
            aria-current={p === pageIndex ? 'page' : undefined}
          >
            {p + 1}
          </button>
        )
      )}
      <button className={cn(btn, 'hover:bg-accent')} onClick={() => onPage(pageIndex + 1)} disabled={pageIndex >= pageCount - 1} aria-label="Next page">
        <ChevronRight className="h-4 w-4" />
      </button>
      <button className={cn(btn, 'hover:bg-accent')} onClick={() => onPage(pageCount - 1)} disabled={pageIndex >= pageCount - 1} aria-label="Last page">
        <ChevronsRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
