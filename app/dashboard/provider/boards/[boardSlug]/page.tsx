'use client';

import { useState, useEffect, useRef, Fragment } from 'react';
import { SubitemRows } from '@/components/board/subitem-rows';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { DashboardLoadingScreen } from '@/components/dashboard/loading-screen';
import { ExportButton } from '@/components/dashboard/export-dialog';
import { useRowSelection, resolveRowSelection } from '@/hooks/use-row-selection';
import { RowSelectCell, RowSelectHeaderCell, RowSelectionSummary } from '@/components/board/row-selection';
import type { BoardExportMeta } from '@/lib/export/export-policy';
import { FileCell } from '@/components/dashboard/file-cell';
import { downloadFilesAsZip } from '@/lib/bulk-download';
import { DownloadCloud } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Database,
  Search,
  RefreshCw,
  AlertCircle,
  Filter,
  Download,
  Eye,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { sumCommaValues } from '@/lib/utils/sum-columns';
import { formatCellDisplay } from '@/lib/format-cell';
import { getPaginationRange } from '@/lib/pagination-range';
import { QueryBuilder, ActiveFilters, SearchFilter, applyFiltersToItems, useDefaultFilter } from '@/components/search/query-builder';
import { toast } from 'sonner';

import { Loader } from '@/components/ui/loader';
interface BoardColumn {
  id: string;
  title: string;
  type: string;
  description?: string;
}

interface BoardItem {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  state: string;
  column_values: {
    id: string;
    text: string;
    value: string;
    type: string;
    display_value?: string;
  }[];
}

interface BoardData {
  id: string;
  name: string;
  description?: string;
  state: string;
  boardSlug: string;
  configuredName: string;
  columns: BoardColumn[];
  items: BoardItem[];
  totalItems: number;
  exportConfig?: BoardExportMeta;
}

export default function ProviderBoardPage() {
  const params = useParams();
  const router = useRouter();
  const boardSlug = params.boardSlug as string;
  const searchParams = useSearchParams();
  const clientIdParam = searchParams.get('clientId');

  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const rowSelectionState = useRowSelection(); // checked rows; bound to the filtered view after the early returns
  const [searchFilters, setSearchFilters] = useState<SearchFilter[]>([]);
  const [isQueryBuilderOpen, setIsQueryBuilderOpen] = useState(false);
  const [defaultFilterApplied, setDefaultFilterApplied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingRowId, setDownloadingRowId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStage, setLoadingStage] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [sumColumns, setSumColumns] = useState<string[]>([]);

  // Per-column header filters (funnel icon) — { [columnId]: Set<selectedValues> }
  const [columnFilterSelections, setColumnFilterSelections] = useState<Record<string, Set<string>>>({});
  const [columnFilterSearch, setColumnFilterSearch] = useState('');

  // Hold the active board SSE stream so we can abort it on navigation / re-fetch.
  // Without this, switching boards leaves the old stream open — it keeps streaming
  // large payloads and re-rendering the unmounted table, making navigation sluggish.
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetchBoardData();
    return () => {
      esRef.current?.close();
      esRef.current = null;
    };
  }, [boardSlug]);

  // Auto-apply the saved default filter on first load (if one is set for this board)
  const { defaultFilter, isLoading: isLoadingDefaultFilter } = useDefaultFilter(boardSlug);
  useEffect(() => {
    if (defaultFilter && !defaultFilterApplied && !isLoadingDefaultFilter) {
      setSearchFilters(defaultFilter.filters);
      setDefaultFilterApplied(true);
      toast.info(`Applied default filter: ${defaultFilter.name}`);
    }
  }, [defaultFilter, defaultFilterApplied, isLoadingDefaultFilter]);

  const fetchBoardData = async (forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      setError(null);
      setLoadingProgress(0);
      setLoadingStage('Initializing...');
      setIsLoadingMore(false);

      // Use SSE streaming for real progress
      const urlParams = new URLSearchParams();
      if (forceRefresh) urlParams.set('forceRefresh', 'true');
      if (clientIdParam) urlParams.set('clientId', clientIdParam);
      const qs = urlParams.toString();
      const streamUrl = `/api/stakeholder/boards/${boardSlug}/stream${qs ? `?${qs}` : ''}`;

      // Abort any prior stream before starting a new one.
      esRef.current?.close();

      await new Promise<void>((resolve, reject) => {
        const eventSource = new EventSource(streamUrl);
        esRef.current = eventSource;

        eventSource.onmessage = (event) => {
          let data: any;
          try {
            data = JSON.parse(event.data);
          } catch (e) {
            // A malformed (e.g. truncated terminal) message must still settle the promise,
            // otherwise loading spins forever. Close and reject.
            console.error('Error parsing SSE data:', e);
            eventSource.close();
            setIsLoadingMore(false);
            reject(new Error('Received malformed data from the server. Please refresh.'));
            return;
          }
          try {
            if (data.type === 'progress') {
              setLoadingProgress(data.progress);
              setLoadingStage(data.stage || 'Loading...');
            } else if (data.type === 'partial') {
              // Progressive loading - show data immediately
              const boardData = data.data;
              setBoard({
                ...boardData,
                totalItems: boardData.items.length,
                boardSlug: boardSlug,
                configuredName: boardData.configuredName || boardData.name
              });
              setLoadedCount(data.loaded || boardData.items.length);
              setTotalCount(data.total || boardData.items.length);
              setLoading(false);
              setIsLoadingMore(!data.isComplete);
            } else if (data.type === 'complete') {
              eventSource.close();

              const boardData = data.data;
              setBoard({
                ...boardData,
                totalItems: boardData.items.length,
                boardSlug: boardSlug,
                configuredName: boardData.configuredName || boardData.name
              });
              setIsLoadingMore(false);
              if (data.data.sumColumns) setSumColumns(data.data.sumColumns);

              resolve();
            } else if (data.type === 'error') {
              eventSource.close();
              reject(new Error(data.error));
            }
          } catch (e) {
            console.error('Error parsing SSE data:', e);
          }
        };

        eventSource.onerror = (err) => {
          console.error('SSE error:', err);
          eventSource.close();
          reject(new Error('Connection lost. Please check your internet connection and try again.'));
        };
      });

    } catch (err: any) {
      console.error('Error fetching board:', err);
      setError(err.message || 'Failed to load board data');
    } finally {
      setLoading(false);
      setLoadingProgress(0);
      setIsLoadingMore(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchBoardData(true); // forceRefresh = true to clear cache
    setRefreshing(false);
  };

  // Get the text value of a column for an item (used for header filtering)
  const getColumnTextValue = (item: BoardItem, columnId: string): string => {
    if (columnId === 'name') return item.name || '';
    if (columnId === '_state') return item.state || 'active';
    const cv = item.column_values.find(v => v.id === columnId) as any;
    if (!cv) return '(Empty)';
    if (cv.type === 'checkbox') {
      if (cv.value && cv.value !== 'null') {
        try {
          const parsed = JSON.parse(cv.value);
          if (parsed.checked === 'true' || parsed.checked === true) return 'Yes';
        } catch {}
      }
      return 'No';
    }
    const text = cv.display_value || cv.text || '';
    if (text && text !== 'null') return text;
    return '(Empty)';
  };

  // Filter items by search query and per-column header filters
  const filteredItems = (() => {
    let items = board?.items || [];

    // Basic search filter (item name)
    if (searchQuery) {
      items = items.filter(item =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Advanced search filters
    if (searchFilters.length > 0) {
      items = applyFiltersToItems(items, searchFilters);
    }

    // Per-column header filters
    for (const [colId, selectedValues] of Object.entries(columnFilterSelections)) {
      if (selectedValues.size === 0) continue;
      items = items.filter(item => selectedValues.has(getColumnTextValue(item, colId)));
    }

    return items;
  })();

  // Extract the unique set of values present in a column (for the filter dropdown)
  const getUniqueColumnValues = (columnId: string): string[] => {
    const values = new Set<string>();
    for (const item of board?.items || []) {
      values.add(getColumnTextValue(item, columnId));
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  };

  const toggleColumnFilter = (columnId: string, value: string) => {
    setColumnFilterSelections(prev => {
      const current = new Set(prev[columnId] || []);
      if (current.has(value)) current.delete(value);
      else current.add(value);
      return { ...prev, [columnId]: current };
    });
    setCurrentPage(1);
  };

  const selectAllColumnFilter = (columnId: string, values: string[]) => {
    setColumnFilterSelections(prev => ({ ...prev, [columnId]: new Set(values) }));
    setCurrentPage(1);
  };

  const clearColumnFilter = (columnId: string) => {
    setColumnFilterSelections(prev => ({ ...prev, [columnId]: new Set() }));
    setCurrentPage(1);
  };

  // Reusable filter funnel button + dropdown for a column header
  const renderColumnFilter = (columnId: string, columnTitle: string) => {
    const isActive = (columnFilterSelections[columnId]?.size || 0) > 0;
    const uniqueVals = getUniqueColumnValues(columnId);
    return (
      <Popover onOpenChange={(open) => { if (open) setColumnFilterSearch(''); }}>
        <PopoverTrigger asChild onClick={(e) => e.stopPropagation()}>
          <button className={`ml-1 p-0.5 rounded hover:bg-gray-200 ${isActive ? 'text-orange-500' : 'text-gray-400 hover:text-gray-600'}`}>
            <Filter className="h-3 w-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-3" onClick={(e) => e.stopPropagation()}>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-700">Filter: {columnTitle}</span>
              {isActive && <span className="text-xs text-orange-600">{columnFilterSelections[columnId].size} selected</span>}
            </div>
            {uniqueVals.length > 5 && (
              <Input
                placeholder="Search values..."
                value={columnFilterSearch}
                onChange={(e) => setColumnFilterSearch(e.target.value)}
                className="h-7 text-xs"
              />
            )}
            <div className="flex gap-2">
              <button className="text-xs text-blue-600 hover:underline" onClick={() => selectAllColumnFilter(columnId, uniqueVals)}>Select All</button>
              <button className="text-xs text-blue-600 hover:underline" onClick={() => clearColumnFilter(columnId)}>Clear</button>
            </div>
            <ScrollArea className="max-h-48">
              <div className="space-y-1">
                {uniqueVals
                  .filter(v => !columnFilterSearch || v.toLowerCase().includes(columnFilterSearch.toLowerCase()))
                  .map(val => (
                    <label key={val} className="flex items-center gap-2 py-0.5 px-1 rounded hover:bg-gray-50 cursor-pointer text-xs">
                      <Checkbox
                        checked={columnFilterSelections[columnId]?.has(val) || false}
                        onCheckedChange={() => toggleColumnFilter(columnId, val)}
                      />
                      <span className="truncate">{val}</span>
                    </label>
                  ))}
                {uniqueVals.filter(v => !columnFilterSearch || v.toLowerCase().includes(columnFilterSearch.toLowerCase())).length === 0 && (
                  <p className="text-xs text-gray-400 py-2 text-center">No matching values</p>
                )}
              </div>
            </ScrollArea>
            {isLoadingMore && (
              <div className="px-1 py-1.5 text-xs text-gray-500 flex items-center gap-1.5 border-t">
                <Loader className="h-3 w-3" /> Loading more options…
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    );
  };

  // Sorting logic
  const handleSort = (columnId: string) => {
    if (sortColumn === columnId) {
      // Cycle through: asc -> desc -> null (original order)
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else if (sortDirection === 'desc') {
        setSortColumn(null);
        setSortDirection(null);
      }
    } else {
      setSortColumn(columnId);
      setSortDirection('asc');
    }
    setCurrentPage(1); // Reset to page 1 when sorting
  };

  const sortedItems = [...filteredItems].sort((a, b) => {
    if (!sortColumn || !sortDirection) return 0;

    let aValue = '';
    let bValue = '';

    if (sortColumn === 'name') {
      aValue = a.name.toLowerCase();
      bValue = b.name.toLowerCase();
    } else {
      const aCol = a.column_values.find(cv => cv.id === sortColumn);
      const bCol = b.column_values.find(cv => cv.id === sortColumn);

      aValue = (aCol?.display_value || aCol?.text || '').toLowerCase();
      bValue = (bCol?.display_value || bCol?.text || '').toLowerCase();
    }

    if (sortDirection === 'asc') {
      return aValue.localeCompare(bValue);
    } else {
      return bValue.localeCompare(aValue);
    }
  });

  // Pagination logic
  const totalPages = Math.ceil(sortedItems.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedItems = sortedItems.slice(startIndex, endIndex);

  // Row selection. Only ids in the filtered + sorted view (all pages) are ever exposed, so a
  // row the active filters hide can never be exported or downloaded.
  const selection = resolveRowSelection(rowSelectionState, sortedItems.map((it: any) => String(it.id)));
  const selectedItems = selection.count > 0 ? sortedItems.filter((it: any) => selection.isSelected(String(it.id))) : null;

  // ---- Bulk file (ZIP) download helpers ----
  const hasFileColumns = (board?.columns || []).some((c: any) => c.type === 'file' || c._isFileMirror);

  const collectItemFiles = (item: any): { assetId: string; itemId: string; mirrorItemId?: string; mirrorColumnId?: string }[] => {
    const out: { assetId: string; itemId: string; mirrorItemId?: string; mirrorColumnId?: string }[] = [];
    const parentId = String(item.id);
    for (const col of (board?.columns || []) as any[]) {
      if (col.type === 'file') {
        const cv = item.column_values.find((c: any) => c.id === col.id);
        if (cv?.value && cv.value !== 'null') {
          try {
            for (const f of (JSON.parse(cv.value)?.files || [])) {
              if (f?.assetId != null) out.push({ assetId: String(f.assetId), itemId: parentId });
            }
          } catch { /* skip */ }
        }
      } else if (col._isFileMirror) {
        for (const f of ((item as any)._mirrorFiles?.[col.id] || [])) {
          out.push({ assetId: String(f.assetId), itemId: parentId, mirrorItemId: String(f.mirrorItemId), mirrorColumnId: String(f.mirrorColumnId) });
        }
      }
    }
    return out;
  };

  // Files on the selected rows when there is a selection, otherwise on every row the filters leave visible.
  const allBoardFiles = hasFileColumns ? (selectedItems ?? filteredItems).flatMap((it: any) => collectItemFiles(it)) : [];

  const handleDownloadAllFiles = async () => {
    if (allBoardFiles.length === 0) return;
    setDownloadingAll(true);
    try {
      await downloadFilesAsZip(allBoardFiles);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download files');
    } finally {
      setDownloadingAll(false);
    }
  };

  const handleDownloadRowFiles = async (item: any) => {
    const rowFiles = collectItemFiles(item);
    if (rowFiles.length === 0) return;
    setDownloadingRowId(String(item.id));
    try {
      await downloadFilesAsZip(rowFiles);
    } catch (err: any) {
      toast.error(err.message || 'Failed to download files');
    } finally {
      setDownloadingRowId(null);
    }
  };

  // Reset to page 1 when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const getColumnValue = (item: BoardItem, columnId: string) => {
    const columnValue = item.column_values.find(cv => cv.id === columnId);
    if (!columnValue) return '-';

    // Handle board_relation type separately (not subject to sumColumns)
    if (columnValue.value && columnValue.value !== '' && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);
        if (columnValue.type === 'board_relation') {
          if (parsedValue.linkedPulseIds && Array.isArray(parsedValue.linkedPulseIds)) {
            return parsedValue.linkedPulseIds.length > 0 ? `${parsedValue.linkedPulseIds.length} linked item(s)` : '-';
          }
        }
      } catch (e) {
        // Fall through to normal handling
      }
    }

    // For checkbox columns — Monday returns text "v" for checked; show Yes/No.
    if (columnValue.type === 'checkbox') {
      if (columnValue.value && columnValue.value !== 'null') {
        try {
          const parsed = JSON.parse(columnValue.value);
          if (parsed.checked === 'true' || parsed.checked === true) return 'Yes';
        } catch { /* ignore */ }
      }
      return 'No';
    }

    let raw = '-';
    if (columnValue.display_value && columnValue.display_value !== '') {
      raw = columnValue.display_value;
    } else if (columnValue.text && columnValue.text !== '') {
      raw = columnValue.text;
    } else if (columnValue.value && columnValue.value !== '' && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);
        if (columnValue.type === 'mirror') {
          if (typeof parsedValue === 'string') raw = parsedValue;
          else if (parsedValue.text) raw = parsedValue.text;
        } else if (parsedValue.text) raw = parsedValue.text;
        else if (typeof parsedValue === 'string') raw = parsedValue;
      } catch (e) {
        raw = columnValue.value;
      }
    }
    // Suppress a mirror-of-file column's raw Monday "protected_static" URL during the streamed
    // partial load (before the server resolves it into downloadable files) — otherwise the cell
    // briefly shows an ugly raw link. Resolved file-mirrors render via FileCell, not this path.
    if (columnValue.type === 'mirror' && /monday\.com\/protected_static/i.test(raw)) {
      return '-';
    }
    return sumCommaValues(raw, columnId, sumColumns);
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar userRole="provider" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <DashboardLoadingScreen progress={loadingProgress} />
          ) : error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : board ? (
            <>
              {/* Header */}
              <div className="mb-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                      <Database className="h-6 w-6 text-purple-600" />
                      {board.configuredName || board.name}
                    </h1>
                    {board.description && (
                      <p className="text-gray-600 mt-1">{board.description}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {hasFileColumns && allBoardFiles.length > 0 && (
                      <Button variant="outline" size="sm" onClick={handleDownloadAllFiles} disabled={downloadingAll}
                        title={selectedItems ? 'Download the files on the selected rows as a ZIP' : 'Download all files in the current view as a ZIP'}>
                        {downloadingAll ? <Loader className="h-4 w-4 mr-2" /> : <DownloadCloud className="h-4 w-4 mr-2" />}
                        {downloadingAll
                          ? 'Preparing…'
                          : selectedItems
                            ? `Download files for ${selection.count} selected (${allBoardFiles.length})`
                            : `Download all files (${allBoardFiles.length})`}
                      </Button>
                    )}
                    <ExportButton
                      boardSlug={boardSlug}
                      boardName={board.configuredName || board.name}
                      columns={board.columns}
                      exportConfig={board.exportConfig}
                      items={sortedItems}
                      selectedIds={selection.ids}
                      clientId={clientIdParam}
                      nameColumnLabel="Item Name"
                      loading={isLoadingMore}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRefresh}
                      disabled={refreshing}
                    >
                      {refreshing ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                      Refresh
                    </Button>
                  </div>
                </div>

                {/* Stats */}
                <div className="mt-4 flex gap-4">
                  <RowSelectionSummary selection={selection} />
                  <Badge variant="secondary">
                    {filteredItems.length} of {board.totalItems} items
                  </Badge>
                  <Badge variant="secondary">
                    {board.columns.length} columns
                  </Badge>
                  <Badge
                    className={board.state === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}
                  >
                    {board.state}
                  </Badge>
                  {isLoadingMore && (
                    <div className="flex items-center gap-2 text-sm text-orange-600">
                      <Loader className="h-4 w-4" />
                      <span>Loading remaining patients...</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Search */}
              <div className="mb-4 space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search items..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  {((board as any)?.searchableColumns?.length || 0) > 0 && (
                    <Button
                      variant="outline"
                      onClick={() => setIsQueryBuilderOpen(true)}
                      className={searchFilters.length > 0 ? 'border-orange-400 text-orange-600' : ''}
                    >
                      <SlidersHorizontal className="h-4 w-4 mr-2" />
                      Advanced Search
                      {searchFilters.length > 0 && (
                        <Badge className="ml-2 bg-orange-100 text-orange-700">{searchFilters.length}</Badge>
                      )}
                    </Button>
                  )}
                </div>

                {/* Advanced Search (inline panel) */}
                {board && (
                  <QueryBuilder
                    isOpen={isQueryBuilderOpen}
                    onClose={() => setIsQueryBuilderOpen(false)}
                    columns={board.columns}
                    searchableColumnIds={(board as any).searchableColumns || []}
                    filters={searchFilters}
                    items={board.items}
                    isLoading={isLoadingMore}
                    sumColumns={sumColumns}
                    onApplyFilters={(filters) => { setSearchFilters(filters); setCurrentPage(1); }}
                    boardSlug={boardSlug}
                  />
                )}

                {/* Active Filters */}
                {searchFilters.length > 0 && (
                  <ActiveFilters
                    filters={searchFilters}
                    onRemoveFilter={(filterId) => setSearchFilters(prev => prev.filter(f => f.id !== filterId))}
                    onClearAll={() => setSearchFilters([])}
                    onEditFilters={() => setIsQueryBuilderOpen(true)}
                  />
                )}
              </div>

              {/* Board Table */}
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <RowSelectHeaderCell selection={selection} pageIds={paginatedItems.map((it: any) => String(it.id))} />
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider select-none">
                            <div className="flex items-center gap-1">
                              <span className="cursor-pointer hover:text-gray-700 flex items-center gap-2" onClick={() => handleSort('name')}>
                                Item Name
                                {sortColumn === 'name' ? (
                                  sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                                ) : (
                                  <ArrowUpDown className="h-3 w-3 opacity-40" />
                                )}
                              </span>
                              {renderColumnFilter('name', 'Item Name')}
                            </div>
                          </th>
                          {board.columns.map(column => (
                            <th
                              key={column.id}
                              className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider select-none"
                            >
                              <div className="flex items-center gap-1">
                                <span className="cursor-pointer hover:text-gray-700 flex items-center gap-2" onClick={() => handleSort(column.id)}>
                                  {column.title}
                                  {sortColumn === column.id ? (
                                    sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                                  ) : (
                                    <ArrowUpDown className="h-3 w-3 opacity-40" />
                                  )}
                                </span>
                                {renderColumnFilter(column.id, column.title)}
                              </div>
                            </th>
                          ))}
                          {hasFileColumns && (
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                              Files
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {paginatedItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={board.columns.length + 2 + (hasFileColumns ? 1 : 0)}
                              className="px-4 py-8 text-center text-gray-500"
                            >
                              {isLoadingMore ? 'Loading patients...' : (searchQuery || searchFilters.length > 0 || Object.values(columnFilterSelections).some(s => s.size > 0) ? 'No items found matching your search' : 'No items in this board')}
                            </td>
                          </tr>
                        ) : (
                          paginatedItems.map((item, index) => {
                          const subitemColumns = (board as any)?.subitemColumns || [];
                          const isExpanded = expandedRows.has(String(item.id));
                          return (
                            <Fragment key={item.id}>
                            <tr
                              className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} cursor-pointer`}
                              onClick={() => router.push(`/dashboard/provider/patients/${item.id}${clientIdParam ? `?clientId=${clientIdParam}` : ''}`)}
                            >
                              <RowSelectCell selection={selection} id={String(item.id)} />
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                <div className="flex items-center gap-1">
                                  {subitemColumns.length > 0 && (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); setExpandedRows(prev => { const n = new Set(prev); const k = String(item.id); n.has(k) ? n.delete(k) : n.add(k); return n; }); }}
                                      className="p-0.5 rounded hover:bg-gray-200 shrink-0"
                                      aria-label="Toggle subitems"
                                    >
                                      {isExpanded ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
                                    </button>
                                  )}
                                  <span className="text-purple-600 font-medium">
                                    {item.name}
                                  </span>
                                </div>
                              </td>
                              {board.columns.map(column => {
                                // File columns (native OR file-mirror like Appt Note / Demo Sheet):
                                // render downloadable file links instead of the raw file URL text.
                                if (column.type === 'file' || (column as any)._isFileMirror) {
                                  let files: any[] = [];
                                  if ((column as any)._isFileMirror) {
                                    files = (item as any)._mirrorFiles?.[column.id] || [];
                                  } else {
                                    const cv = item.column_values.find(c => c.id === column.id) as any;
                                    if (cv?.value && cv.value !== 'null') {
                                      try { files = JSON.parse(cv.value)?.files || []; } catch { files = []; }
                                    }
                                  }
                                  const canManage = !(column as any)._isFileMirror && !!(board as any).fileColumns?.includes(column.id);
                                  return (
                                    <td key={column.id} className="px-4 py-3 text-sm" onClick={(e) => e.stopPropagation()}>
                                      {files.length === 0 && !canManage ? (
                                        <span className="text-gray-400">-</span>
                                      ) : (
                                        <FileCell itemId={String(item.id)} columnId={column.id} files={files} canManage={canManage} onChanged={() => fetchBoardData(true)} />
                                      )}
                                    </td>
                                  );
                                }
                                return (
                                  <td
                                    key={column.id}
                                    className="px-4 py-3 text-sm text-gray-700"
                                  >
                                    {formatCellDisplay(getColumnValue(item, column.id), (board as any)?.columnFormats?.[column.id])}
                                  </td>
                                );
                              })}
                              {hasFileColumns && (
                                <td className="px-4 py-3 text-sm text-center" onClick={(e) => e.stopPropagation()}>
                                  {collectItemFiles(item).length > 0 && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleDownloadRowFiles(item)}
                                      disabled={downloadingRowId === String(item.id)}
                                      title="Download this row's files as a ZIP"
                                      className="hover:bg-purple-50 text-purple-600"
                                    >
                                      {downloadingRowId === String(item.id) ? <Loader className="h-4 w-4" /> : <DownloadCloud className="h-4 w-4" />}
                                    </Button>
                                  )}
                                </td>
                              )}
                            </tr>
                            {subitemColumns.length > 0 && isExpanded && (
                              <SubitemRows itemId={String(item.id)} clientId={clientIdParam} columns={subitemColumns} filter={(board as any)?.subitemFilter} colSpan={board.columns.length + 2 + (hasFileColumns ? 1 : 0)} />
                            )}
                            </Fragment>
                          ); })
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Pagination */}
              {sortedItems.length > 0 && (
                <div className="mt-4 flex items-center justify-between">
                  <div className="text-sm text-gray-500">
                    Showing {startIndex + 1} to {Math.min(endIndex, sortedItems.length)} of {sortedItems.length} items
                    {sortedItems.length < board.totalItems && ` (filtered from ${board.totalItems} total)`}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>

                    <div className="flex items-center gap-1">
                      {getPaginationRange(currentPage, totalPages).map((page, idx) => (
                        page === '…' ? (
                          <span key={`dots-${idx}`} className="px-2 text-gray-400 select-none">…</span>
                        ) : (
                          <Button
                            key={page}
                            variant={currentPage === page ? "default" : "outline"}
                            size="sm"
                            onClick={() => setCurrentPage(page)}
                            className="w-10"
                          >
                            {page}
                          </Button>
                        )
                      ))}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
