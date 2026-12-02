'use client';

import { useState, useEffect, Fragment } from 'react';
import { SubitemRows } from '@/components/board/subitem-rows';
import { useParams, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { DashboardLoadingScreen } from '@/components/dashboard/loading-screen';
import { ExportButton } from '@/components/dashboard/export-dialog';
import { useRowSelection, resolveRowSelection } from '@/hooks/use-row-selection';
import { RowSelectCell, RowSelectHeaderCell, RowSelectionSummary } from '@/components/board/row-selection';
import type { BoardExportMeta } from '@/lib/export/export-policy';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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
  Building2,
  Pencil,
  Save,
  X,
  SlidersHorizontal,
  ChevronRight,
  ChevronDown
} from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { QueryBuilder, ActiveFilters, SearchFilter, applyFiltersToItems, useDefaultFilter } from '@/components/search/query-builder';
import { EditableCell } from '@/components/board/editable-cell';
import { FileCell } from '@/components/dashboard/file-cell';
import { downloadFilesAsZip } from '@/lib/bulk-download';
import { DownloadCloud } from 'lucide-react';
import { useInlineEdit } from '@/hooks/use-inline-edit';
import { csrfHeaders } from '@/lib/csrf';
import { RelationEditSelect, getRelationName } from '@/components/dashboard/relation-edit-select';
import { sumCommaValues } from '@/lib/utils/sum-columns';
import { formatCellDisplay } from '@/lib/format-cell';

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
    linked_items?: { id: string; name: string }[];
  }[];
  // Multi-client fields
  _clientId?: string;
  _clientName?: string;
}

interface AvailableClient {
  clientId: string;
  clientName: string;
  itemCount: number;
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

// Column types that are read-only and cannot be updated via Monday.com API
const READ_ONLY_COLUMN_TYPES = new Set([
  'lookup', 'formula', 'auto_number', 'item_id', 'button',
  'last_updated', 'creation_log', 'dependency', 'subtasks', 'file'
]);

export default function AttorneyBoardPage() {
  const params = useParams();
  const router = useRouter();
  const boardSlug = params.boardSlug as string;

  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const rowSelectionState = useRowSelection(); // checked rows; bound to the filtered view after the early returns
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc' | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStage, setLoadingStage] = useState('');
  const [fullBoardData, setFullBoardData] = useState<any>(null); // Store full data for client-side pagination
  const [pageLoading, setPageLoading] = useState(false); // For page change loading
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [serverPagination, setServerPagination] = useState<{
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  } | null>(null);

  // Multi-client state
  const [isMultiClient, setIsMultiClient] = useState(false);
  const [availableClients, setAvailableClients] = useState<AvailableClient[]>([]);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('all');

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<BoardItem | null>(null);
  const [editFormData, setEditFormData] = useState<Record<string, string>>({});
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [downloadingRowId, setDownloadingRowId] = useState<string | null>(null);
  const [editableColumns, setEditableColumns] = useState<string[]>([]); // For single client
  const [editableColumnsPerClient, setEditableColumnsPerClient] = useState<Record<string, string[]>>({}); // For multi-client
  const [currentEditableColumns, setCurrentEditableColumns] = useState<string[]>([]); // Currently active editable columns for selected item
  const [isSaving, setIsSaving] = useState(false);
  const [mirrorSourceInfo, setMirrorSourceInfo] = useState<Record<string, { sourceType: string; options: string[] }>>({});
  const [loadingMirrorInfo, setLoadingMirrorInfo] = useState(false);

  // Advanced search state
  const [searchableColumns, setSearchableColumns] = useState<string[]>([]); // For single client
  const [searchableColumnsPerClient, setSearchableColumnsPerClient] = useState<Record<string, string[]>>({}); // For multi-client
  const [sumColumns, setSumColumns] = useState<string[]>([]);
  const [searchFilters, setSearchFilters] = useState<SearchFilter[]>([]);
  const [isQueryBuilderOpen, setIsQueryBuilderOpen] = useState(false);
  const [defaultFilterApplied, setDefaultFilterApplied] = useState(false);

  // Per-column header filters (funnel icon) — { [columnId]: Set<selectedValues> }
  const [columnFilterSelections, setColumnFilterSelections] = useState<Record<string, Set<string>>>({});
  const [columnFilterSearch, setColumnFilterSearch] = useState('');

  // Saved filters - fetch default filter for this board
  const { defaultFilter, isLoading: isLoadingDefaultFilter } = useDefaultFilter(boardSlug);

  useEffect(() => {
    fetchBoardData(1, true); // Initial load with page 1
  }, [boardSlug]);

  // Apply default filter when loaded (only once)
  useEffect(() => {
    if (defaultFilter && !defaultFilterApplied && !isLoadingDefaultFilter) {
      setSearchFilters(defaultFilter.filters);
      setDefaultFilterApplied(true);
      toast.info(`Applied default filter: ${defaultFilter.name}`);
    }
  }, [defaultFilter, defaultFilterApplied, isLoadingDefaultFilter]);

  const fetchBoardData = async (page: number = 1, isInitialLoad: boolean = false, forceRefresh: boolean = false) => {
    try {
      // Show full loading only for initial load, otherwise just page loading indicator
      if (isInitialLoad) {
        setLoading(true);
        setLoadingProgress(0);
        setLoadingStage('Initializing...');
        setFullBoardData(null);
        setIsLoadingMore(false);
      } else {
        setPageLoading(true);
      }
      setError(null);

      // For initial load, use SSE streaming for real progress
      if (isInitialLoad) {
        await new Promise<void>((resolve, reject) => {
          const streamUrl = forceRefresh
            ? `/api/stakeholder/boards/${boardSlug}/stream?forceRefresh=true`
            : `/api/stakeholder/boards/${boardSlug}/stream`;
          const eventSource = new EventSource(streamUrl);

          eventSource.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);

              if (data.type === 'progress') {
                setLoadingProgress(data.progress);
                setLoadingStage(data.stage || 'Loading...');
              } else if (data.type === 'partial') {
                // Progressive loading - show data immediately
                const boardData = data.data;
                setFullBoardData(boardData);

                // Set initial page of items
                const paginatedItems = boardData.items.slice(0, itemsPerPage);
                setBoard({
                  ...boardData,
                  items: paginatedItems,
                  totalItems: boardData.items.length,
                  boardSlug: boardSlug,
                  configuredName: boardData.configuredName || boardData.name
                });

                setLoadedCount(data.loaded || boardData.items.length);
                setTotalCount(data.total || boardData.items.length);
                setLoading(false);

                if (!data.isComplete) {
                  setIsLoadingMore(true);
                } else {
                  setIsLoadingMore(false);
                }

                // Update pagination
                setCurrentPage(1);
                setServerPagination({
                  currentPage: 1,
                  totalPages: Math.ceil(boardData.items.length / itemsPerPage),
                  totalItems: boardData.items.length,
                  itemsPerPage: itemsPerPage,
                  hasNextPage: boardData.items.length > itemsPerPage,
                  hasPrevPage: false
                });

                setIsMultiClient(false);
                setAvailableClients([]);

                // Set editable and searchable columns if available
                if (boardData.editableColumns && Array.isArray(boardData.editableColumns)) {
                  setEditableColumns(boardData.editableColumns.filter((colId: string) => {
                    const col = boardData.columns?.find((c: any) => c.id === colId);
                    return !col || !READ_ONLY_COLUMN_TYPES.has(col.type);
                  }));
                }
                setEditableColumnsPerClient({});

                if (boardData.searchableColumns && Array.isArray(boardData.searchableColumns)) {
                  setSearchableColumns(boardData.searchableColumns);
                }
                if (boardData.sumColumns) setSumColumns(boardData.sumColumns);
                setSearchableColumnsPerClient({});
              } else if (data.type === 'complete') {
                eventSource.close();

                // Store full board data
                const boardData = data.data;
                setFullBoardData(boardData);

                // Set initial page of items
                const startIndex = 0;
                const endIndex = itemsPerPage;
                const paginatedItems = boardData.items.slice(startIndex, endIndex);

                setBoard({
                  ...boardData,
                  items: paginatedItems,
                  totalItems: boardData.items.length,
                  boardSlug: boardSlug,
                  configuredName: boardData.configuredName || boardData.name
                });

                setCurrentPage(1);
                setServerPagination({
                  currentPage: 1,
                  totalPages: Math.ceil(boardData.items.length / itemsPerPage),
                  totalItems: boardData.items.length,
                  itemsPerPage: itemsPerPage,
                  hasNextPage: boardData.items.length > itemsPerPage,
                  hasPrevPage: false
                });

                setIsMultiClient(false);
                setAvailableClients([]);

                // Set editable and searchable columns from board config (filter out read-only types)
                if (boardData.editableColumns && Array.isArray(boardData.editableColumns)) {
                  setEditableColumns(boardData.editableColumns.filter((colId: string) => {
                    const col = boardData.columns?.find((c: any) => c.id === colId);
                    return !col || !READ_ONLY_COLUMN_TYPES.has(col.type);
                  }));
                } else {
                  setEditableColumns([]);
                }
                setEditableColumnsPerClient({});

                if (boardData.searchableColumns && Array.isArray(boardData.searchableColumns)) {
                  setSearchableColumns(boardData.searchableColumns);
                } else {
                  setSearchableColumns([]);
                }
                if (boardData.sumColumns) setSumColumns(boardData.sumColumns);
                setSearchableColumnsPerClient({});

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
      } else {
        // For page changes, use the cached full data
        if (fullBoardData) {
          const startIndex = (page - 1) * itemsPerPage;
          const endIndex = startIndex + itemsPerPage;
          const paginatedItems = fullBoardData.items.slice(startIndex, endIndex);

          setBoard({
            ...fullBoardData,
            items: paginatedItems,
            totalItems: fullBoardData.items.length,
            boardSlug: boardSlug,
            configuredName: fullBoardData.name
          });

          setCurrentPage(page);
          setServerPagination({
            currentPage: page,
            totalPages: Math.ceil(fullBoardData.items.length / itemsPerPage),
            totalItems: fullBoardData.items.length,
            itemsPerPage: itemsPerPage,
            hasNextPage: page < Math.ceil(fullBoardData.items.length / itemsPerPage),
            hasPrevPage: page > 1
          });
        } else {
          // Fallback to regular fetch if no cached data
          const response = await fetch(`/api/stakeholder/boards/${boardSlug}?mergeAll=true&page=${page}&limit=${itemsPerPage}`, {
            credentials: 'include'
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Failed to fetch board data');
          }

          const data = await response.json();
          setBoard(data.board);
          setCurrentPage(page);

          if (data.pagination) {
            setServerPagination(data.pagination);
          }

          if (data.multiClient && data.availableClients) {
            setIsMultiClient(true);
            setAvailableClients(data.availableClients);
          } else {
            setIsMultiClient(false);
            setAvailableClients([]);
          }

          if (data.multiClient && data.editableColumnsPerClient) {
            // Filter out read-only columns per client
            const filteredPerClient: Record<string, string[]> = {};
            const boardCols = data.board?.columns || board?.columns || [];
            for (const [cId, cols] of Object.entries(data.editableColumnsPerClient)) {
              filteredPerClient[cId] = (cols as string[]).filter((colId: string) => {
                const col = boardCols.find((c: any) => c.id === colId);
                return !col || !READ_ONLY_COLUMN_TYPES.has(col.type);
              });
            }
            setEditableColumnsPerClient(filteredPerClient);
            setEditableColumns([]);
          } else if (data.editableColumns && Array.isArray(data.editableColumns)) {
            const boardCols = data.board?.columns || board?.columns || [];
            setEditableColumns(data.editableColumns.filter((colId: string) => {
              const col = boardCols.find((c: any) => c.id === colId);
              return !col || !READ_ONLY_COLUMN_TYPES.has(col.type);
            }));
            setEditableColumnsPerClient({});
          } else {
            setEditableColumns([]);
            setEditableColumnsPerClient({});
          }

          if (data.multiClient && data.searchableColumnsPerClient) {
            setSearchableColumnsPerClient(data.searchableColumnsPerClient);
            setSearchableColumns([]);
          } else if (data.searchableColumns && Array.isArray(data.searchableColumns)) {
            setSearchableColumns(data.searchableColumns);
            setSearchableColumnsPerClient({});
          } else {
            setSearchableColumns([]);
            setSearchableColumnsPerClient({});
          }
          if (data.sumColumns) setSumColumns(data.sumColumns);
        }
      }

    } catch (err: any) {
      console.error('Error fetching board:', err);
      setError(err.message || 'Failed to load board data');
    } finally {
      setLoading(false);
      setPageLoading(false);
      setLoadingProgress(0);
      setIsLoadingMore(false);
    }
  };

  const inlineEdit = useInlineEdit({
    board, setBoard, boardSlug,
    fetchBoardData: async (forceRefresh?: boolean) => { await fetchBoardData(1, true, forceRefresh); },
    clientId: null,
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchBoardData(1, true, true); // Reset to page 1 on refresh with forceRefresh
    setRefreshing(false);
  };

  // Handle page change - client-side pagination (data is already loaded)
  const handlePageChange = (newPage: number) => {
    if (newPage === currentPage || pageLoading) return;
    setCurrentPage(newPage);
  };

  // Get editable columns for a specific item (based on its client)
  const getEditableColumnsForItem = (item: BoardItem): string[] => {
    if (isMultiClient && item._clientId) {
      // Multi-client: get columns for this specific client
      return editableColumnsPerClient[item._clientId] || [];
    }
    // Single client: use global editable columns
    return editableColumns;
  };

  // Check if an item has any editable columns
  const itemHasEditableColumns = (item: BoardItem): boolean => {
    return getEditableColumnsForItem(item).length > 0;
  };

  // Open edit modal for an item
  const handleEditItem = async (item: BoardItem) => {
    setSelectedItem(item);

    // Get editable columns for this specific item's client
    const itemEditableColumns = getEditableColumnsForItem(item);
    setCurrentEditableColumns(itemEditableColumns);

    // Initialize form data with current values
    const initialData: Record<string, string> = {};
    itemEditableColumns.forEach(columnId => {
      const columnValue = item.column_values.find(cv => cv.id === columnId);
      const relColInfo = board?.columns.find((c: any) => c.id === columnId) as any;
      if (relColInfo?.type === 'board_relation') {
        // Preselect the currently-linked contact by its Monday item id.
        const cvAny = columnValue as any;
        let linkedId = '';
        if (Array.isArray(cvAny?.linked_item_ids) && cvAny.linked_item_ids.length) {
          linkedId = String(cvAny.linked_item_ids[0]);
        } else if (cvAny?.value) {
          try { linkedId = String(JSON.parse(cvAny.value)?.linkedPulseIds?.[0]?.linkedPulseId || ''); } catch { /* ignore */ }
        }
        initialData[columnId] = linkedId;
      } else {
        initialData[columnId] = columnValue?.text || '';
      }
    });

    setEditFormData(initialData);
    setMirrorSourceInfo({});
    setIsEditModalOpen(true);

    // Resolve mirror column source types for proper input rendering
    const mirrorCols = itemEditableColumns.filter(colId => {
      const col = board?.columns.find(c => c.id === colId);
      return col && col.type === 'mirror';
    });

    if (mirrorCols.length > 0) {
      setLoadingMirrorInfo(true);
      try {
        const mirrorColumnsData = mirrorCols.map(colId => {
          const col = board?.columns.find(c => c.id === colId) as any;
          let sourceBoardId = '', sourceColumnId = '';
          try {
            const settings = JSON.parse(col?.settings_str || '{}');
            if (settings.displayed_linked_columns) {
              const entries = Object.entries(settings.displayed_linked_columns);
              if (entries.length > 0) {
                sourceBoardId = String(entries[0][0]);
                const colArr = entries[0][1] as string[];
                sourceColumnId = Array.isArray(colArr) && colArr.length > 0 ? colArr[0] : '';
              }
            }
          } catch (e) {}
          return { columnId: colId, sourceBoardId, sourceColumnId };
        }).filter(mc => mc.sourceBoardId && mc.sourceColumnId);

        if (mirrorColumnsData.length > 0) {
          const response = await fetch('/api/stakeholder/mirror-columns/resolve', {
            method: 'POST',
            headers: csrfHeaders({ 'Content-Type': 'application/json' }),
            credentials: 'include',
            body: JSON.stringify({ mirrorColumns: mirrorColumnsData, clientId: item._clientId })
          });
          if (response.ok) {
            const data = await response.json();
            setMirrorSourceInfo(data.columns || {});
          }
        }
      } catch (e) {
        console.error('Failed to resolve mirror columns:', e);
      } finally {
        setLoadingMirrorInfo(false);
      }
    }
  };

  // Handle form field change
  const handleEditFieldChange = (columnId: string, value: string) => {
    setEditFormData(prev => ({
      ...prev,
      [columnId]: value
    }));
  };

  // Save edited item
  const handleSaveEdit = async () => {
    if (!selectedItem || !board) return;

    setIsSaving(true);
    try {
      const response = await fetch(`/api/stakeholder/items/${selectedItem.id}`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          boardSlug: boardSlug,
          columnValues: editFormData,
          clientId: selectedItem._clientId
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update item');
      }

      toast.success('Changes saved successfully!');

      // Optimistic update: reflect edited values in local state immediately
      const editedItemId = selectedItem.id;
      const updateItems = (items: any[]) => items.map((item: any) => {
        if (item.id !== editedItemId) return item;
        const updatedColumnValues = item.column_values.map((cv: any) => {
          if (editFormData[cv.id] !== undefined) {
            const disp = getRelationName(editFormData[cv.id]) ?? editFormData[cv.id];
            return { ...cv, text: disp, display_value: disp };
          }
          return cv;
        });
        return { ...item, column_values: updatedColumnValues };
      });

      setBoard(prev => {
        if (!prev) return prev;
        return { ...prev, items: updateItems(prev.items) };
      });
      // Also update fullBoardData so pagination doesn't revert the change
      setFullBoardData((prev: any) => {
        if (!prev) return prev;
        return { ...prev, items: updateItems(prev.items) };
      });

      setIsEditModalOpen(false);
      setSelectedItem(null);

      // Delayed silent refresh to pick up fully propagated mirror values from Monday.com
      setTimeout(() => {
        try {
          const url = `/api/stakeholder/boards/${boardSlug}/stream?forceRefresh=true`;
          const eventSource = new EventSource(url);
          eventSource.onmessage = (event) => {
            try {
              const data = JSON.parse(event.data);
              if (data.type === 'complete' || data.type === 'partial') {
                setBoard(prev => prev ? { ...prev, items: data.data.items, totalItems: data.data.items.length } : prev);
                if (data.type === 'complete') eventSource.close();
              } else if (data.type === 'error') {
                eventSource.close();
              }
            } catch {}
          };
          eventSource.onerror = () => eventSource.close();
        } catch {}
      }, 4000);
    } catch (err: any) {
      console.error('Error saving item:', err);
      toast.error(err.message || 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  // Get column info by ID
  const getColumnInfo = (columnId: string) => {
    return board?.columns.find(c => c.id === columnId);
  };

  // Get column options from settings_str (works for both dropdown and status columns)
  const getColumnOptions = (column: BoardColumn): string[] => {
    if (!(column as any)?.settings_str) return [];
    try {
      const settings = JSON.parse((column as any).settings_str);
      if (settings.labels) {
        return Object.values(settings.labels)
          .map((label: any) => {
            if (typeof label === 'string') return label;
            if (label && typeof label === 'object' && label.name) return label.name;
            return String(label);
          })
          .filter((label: string) => label && label.trim() !== '');
      }
    } catch (e) {
      console.error('Error parsing column settings:', e);
    }
    return [];
  };

  // Check if any editable columns exist (across all clients for multi-client)
  const hasAnyEditableColumns = isMultiClient
    ? Object.values(editableColumnsPerClient).some(cols => cols.length > 0)
    : editableColumns.length > 0;

  // Get all searchable column IDs (merged for multi-client)
  const getAllSearchableColumnIds = (): string[] => {
    if (isMultiClient) {
      // Merge all searchable columns from all clients (unique)
      const allIds = new Set<string>();
      Object.values(searchableColumnsPerClient).forEach(cols => {
        cols.forEach(id => allIds.add(id));
      });
      return Array.from(allIds);
    }
    return searchableColumns;
  };

  // Check if any searchable columns exist
  const hasAnySearchableColumns = isMultiClient
    ? Object.values(searchableColumnsPerClient).some(cols => cols.length > 0)
    : searchableColumns.length > 0;

  // Get the text value of a column for an item (used for header filtering)
  const getColumnTextValue = (item: BoardItem, columnId: string): string => {
    if (columnId === 'name') return item.name || '';
    if (columnId === '_state') return item.state || 'active';
    if (columnId === '_clientName') return item._clientName || 'Unknown';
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

  // Filter by client first (if multi-client), then by search query, then by advanced filters
  const filteredItems = (() => {
    // Use fullBoardData for filtering if available (has all items), otherwise use board.items
    let items = fullBoardData?.items || board?.items || [];

    // Client filter (for multi-client attorneys)
    if (isMultiClient && selectedClientFilter !== 'all') {
      items = items.filter(item => item._clientId === selectedClientFilter);
    }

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
      items = items.filter((item: BoardItem) => selectedValues.has(getColumnTextValue(item, colId)));
    }

    return items;
  })();

  // Extract the unique set of values present in a column (for the filter dropdown)
  const getUniqueColumnValues = (columnId: string): string[] => {
    const values = new Set<string>();
    for (const item of (fullBoardData?.items || board?.items || []) as BoardItem[]) {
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

  // Reset page when client filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedClientFilter]);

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
    } else if (sortColumn === '_clientName') {
      // Sort by client/practice name for multi-client view
      aValue = (a._clientName || '').toLowerCase();
      bValue = (b._clientName || '').toLowerCase();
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

    // For file columns, return JSX with download links
    if (columnValue.type === 'file' && columnValue.value && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);
        if (parsedValue.files && Array.isArray(parsedValue.files) && parsedValue.files.length > 0) {
          return (
            <div className="flex flex-col gap-1">
              {parsedValue.files.map((file: any, idx: number) => (
                <a
                  key={idx}
                  href={`/api/stakeholder/files/${file.assetId}?itemId=${item.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-600 hover:text-purple-800 underline text-sm flex items-center gap-1"
                >
                  <Eye className="h-3 w-3" />
                  {file.name}
                </a>
              ))}
            </div>
          );
        }
      } catch (e) {
        // Ignore parse errors
      }
    }

    // For board_relation columns, show linked items names
    if (columnValue.type === 'board_relation' && columnValue.linked_items && columnValue.linked_items.length > 0) {
      return columnValue.linked_items.map(li => li.name).join(', ');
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
    // A mirror-of-file column (e.g. Appt Note / Demo Sheet) only carries a raw Monday
    // "protected_static" URL until the server resolves it into downloadable files. During the
    // streamed/partial load that resolution hasn't run yet, so without this the cell briefly
    // shows an ugly raw link before flipping to proper download links. Suppress the raw URL —
    // once resolved, file-mirror columns render via FileCell and never reach this path.
    if (columnValue.type === 'mirror' && /monday\.com\/protected_static/i.test(raw)) {
      return '-';
    }
    return sumCommaValues(raw, columnId, sumColumns);
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar userRole="internal_user" />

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
                  <div className="flex gap-2 items-center">
                    {/* Client Filter Dropdown - Only show for multi-client attorneys */}
                    {isMultiClient && availableClients.length > 0 && (
                      <Select
                        value={selectedClientFilter}
                        onValueChange={setSelectedClientFilter}
                      >
                        <SelectTrigger className="w-[220px]">
                          <Building2 className="h-4 w-4 mr-2 text-purple-600" />
                          <SelectValue placeholder="Filter by Practice" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">
                            <div className="flex items-center justify-between w-full">
                              <span>All Practices</span>
                              <Badge variant="secondary" className="ml-2">
                                {board.totalItems}
                              </Badge>
                            </div>
                          </SelectItem>
                          {availableClients.map((client) => (
                            <SelectItem key={client.clientId} value={client.clientId}>
                              <div className="flex items-center justify-between w-full">
                                <span>{client.clientName}</span>
                                <Badge variant="secondary" className="ml-2">
                                  {client.itemCount}
                                </Badge>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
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
                <div className="mt-4 flex gap-4 flex-wrap">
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
                  {isMultiClient && (
                    <Badge className="bg-purple-100 text-purple-800">
                      <Building2 className="h-3 w-3 mr-1" />
                      {availableClients.length} Practices
                    </Badge>
                  )}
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
                      placeholder="Search by name..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                  {hasAnySearchableColumns && (
                    <Button
                      variant="outline"
                      onClick={() => setIsQueryBuilderOpen(true)}
                      className={searchFilters.length > 0 ? 'border-orange-400 text-orange-600' : ''}
                    >
                      <SlidersHorizontal className="h-4 w-4 mr-2" />
                      Advanced Search
                      {searchFilters.length > 0 && (
                        <Badge className="ml-2 bg-orange-100 text-orange-700">
                          {searchFilters.length}
                        </Badge>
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
                    searchableColumnIds={getAllSearchableColumnIds()}
                    filters={searchFilters}
                    items={board.items}
                    isLoading={isLoadingMore}
                    sumColumns={sumColumns}
                    onApplyFilters={(filters) => {
                      setSearchFilters(filters);
                      setCurrentPage(1); // Reset to page 1 when filters change
                    }}
                    boardSlug={boardSlug}
                  />
                )}

                {/* Active Filters */}
                {searchFilters.length > 0 && (
                  <ActiveFilters
                    filters={searchFilters}
                    onRemoveFilter={(filterId) => {
                      setSearchFilters(prev => prev.filter(f => f.id !== filterId));
                    }}
                    onClearAll={() => setSearchFilters([])}
                    onEditFilters={() => setIsQueryBuilderOpen(true)}
                  />
                )}
              </div>

              {/* Board Table */}
              <Card className="relative">
                {/* Page loading overlay */}
                {pageLoading && (
                  <div className="absolute inset-0 bg-white/70 z-10 flex items-center justify-center">
                    <div className="flex items-center gap-2 text-purple-600">
                      <Loader className="h-6 w-6" />
                      <span>Loading page {currentPage}...</span>
                    </div>
                  </div>
                )}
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
                          {/* Practice column - only for multi-client attorneys */}
                          {isMultiClient && (
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider select-none">
                              <div className="flex items-center gap-1">
                                <span className="cursor-pointer hover:text-gray-700 flex items-center gap-2" onClick={() => handleSort('_clientName')}>
                                  <Building2 className="h-3 w-3" />
                                  Practice
                                  {sortColumn === '_clientName' ? (
                                    sortDirection === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                                  ) : (
                                    <ArrowUpDown className="h-3 w-3 opacity-40" />
                                  )}
                                </span>
                                {renderColumnFilter('_clientName', 'Practice')}
                              </div>
                            </th>
                          )}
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
                          {hasAnyEditableColumns && (
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                              Actions
                            </th>
                          )}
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
                              colSpan={board.columns.length + 2 + (isMultiClient ? 1 : 0) + (hasAnyEditableColumns ? 1 : 0) + (hasFileColumns ? 1 : 0)}
                              className="px-4 py-8 text-center text-gray-500"
                            >
                              {isLoadingMore ? 'Loading patients...' : (searchQuery || searchFilters.length > 0 || Object.values(columnFilterSelections).some(s => s.size > 0) ? 'No items found matching your search' : 'No items in this board')}
                            </td>
                          </tr>
                        ) : (
                          paginatedItems.map((item, index) => {
                          const subitemColumns = (board as any)?.subitemColumns || [];
                          const rowKey = `${item._clientId || 'single'}-${item.id}`;
                          const isExpanded = expandedRows.has(rowKey);
                          return (
                            <Fragment key={rowKey}>
                            <tr
                              className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} cursor-pointer`}
                              onClick={() => router.push(`/dashboard/internal/patients/${item.id}${item._clientId ? `?clientId=${item._clientId}` : ''}`)}
                            >
                              <RowSelectCell selection={selection} id={String(item.id)} />
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                <div className="flex items-center gap-1">
                                  {subitemColumns.length > 0 && (
                                    <button
                                      onClick={(e) => { e.stopPropagation(); setExpandedRows(prev => { const n = new Set(prev); n.has(rowKey) ? n.delete(rowKey) : n.add(rowKey); return n; }); }}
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
                              {/* Practice Badge Cell - only for multi-client */}
                              {isMultiClient && (
                                <td className="px-4 py-3 text-sm">
                                  <Badge
                                    variant="outline"
                                    className="bg-purple-50 text-purple-700 border-purple-200"
                                  >
                                    <Building2 className="h-3 w-3 mr-1" />
                                    {item._clientName || 'Unknown'}
                                  </Badge>
                                </td>
                              )}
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
                                        <FileCell itemId={String(item.id)} columnId={column.id} files={files} canManage={canManage} onChanged={() => fetchBoardData(1, false, true)} />
                                      )}
                                    </td>
                                  );
                                }
                                return (
                                  <EditableCell
                                    key={column.id}
                                    item={item}
                                    column={column}
                                    isEditable={getEditableColumnsForItem(item).includes(column.id)}
                                    displayValue={formatCellDisplay(getColumnValue(item, column.id), (board as any)?.columnFormats?.[column.id])}
                                    isEditing={inlineEdit.isEditing(item.id, column.id)}
                                    isSaving={inlineEdit.isCellSaving(item.id, column.id)}
                                    onStartEdit={() => inlineEdit.startEdit(item.id, column.id, item.column_values.find(cv => cv.id === column.id)?.text || '')}
                                    onSave={(value) => inlineEdit.saveEdit(value)}
                                    onCancel={inlineEdit.cancelEdit}
                                    getColumnOptions={getColumnOptions}
                                    mirrorSourceInfo={inlineEdit.mirrorCache}
                                    boardId={board?.id}
                                  />
                                );
                              })}
                              {/* Show Edit button only if this item's client has editable columns */}
                              {itemHasEditableColumns(item) && (
                                <td className="px-4 py-3 text-sm text-center">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => { e.stopPropagation(); handleEditItem(item); }}
                                    className="hover:bg-blue-50"
                                    style={{ color: '#1A365D' }}
                                  >
                                    <Pencil className="h-4 w-4 mr-1" />
                                    Edit
                                  </Button>
                                </td>
                              )}
                              {/* Show empty cell if no editable columns for this item's client */}
                              {!itemHasEditableColumns(item) && hasAnyEditableColumns && (
                                <td className="px-4 py-3 text-sm text-center">
                                  <span className="text-gray-400 text-xs">-</span>
                                </td>
                              )}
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
                              <SubitemRows itemId={String(item.id)} clientId={(item as any)._clientId || null} columns={subitemColumns} filter={(board as any)?.subitemFilter} colSpan={board.columns.length + 2 + (isMultiClient ? 1 : 0) + (hasAnyEditableColumns ? 1 : 0) + (hasFileColumns ? 1 : 0)} />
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
                  <div className="text-sm text-gray-500 flex items-center gap-2">
                    {pageLoading && <Loader className="h-4 w-4" />}
                    Showing {startIndex + 1} to {Math.min(endIndex, sortedItems.length)} of {sortedItems.length} items
                    {searchQuery && <span className="text-blue-600">(filtered)</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage <= 1 || pageLoading}
                    >
                      Previous
                    </Button>

                    <div className="flex items-center gap-1">
                      {(() => {
                        const pages: (number | string)[] = [];
                        const maxVisible = 7;

                        if (totalPages <= maxVisible) {
                          for (let i = 1; i <= totalPages; i++) {
                            pages.push(i);
                          }
                        } else {
                          pages.push(1);

                          if (currentPage > 3) {
                            pages.push('...');
                          }

                          const start = Math.max(2, currentPage - 1);
                          const end = Math.min(totalPages - 1, currentPage + 1);

                          for (let i = start; i <= end; i++) {
                            if (!pages.includes(i)) {
                              pages.push(i);
                            }
                          }

                          if (currentPage < totalPages - 2) {
                            pages.push('...');
                          }

                          if (!pages.includes(totalPages)) {
                            pages.push(totalPages);
                          }
                        }

                        return pages.map((page, idx) => (
                          page === '...' ? (
                            <span key={`ellipsis-${idx}`} className="px-2 text-gray-400">...</span>
                          ) : (
                            <Button
                              key={page}
                              variant={currentPage === page ? "default" : "outline"}
                              size="sm"
                              onClick={() => handlePageChange(page as number)}
                              disabled={pageLoading}
                              className="w-10"
                            >
                              {page}
                            </Button>
                          )
                        ));
                      })()}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage >= totalPages || pageLoading}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : null}

          {/* Edit Modal */}
          <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
            <DialogContent className="max-w-md sm:max-w-lg mx-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Pencil className="h-5 w-5" style={{ color: '#1A365D' }} />
                  Edit Patient Data
                </DialogTitle>
                <DialogDescription>
                  {selectedItem && (
                    <span>
                      Editing: <strong>{selectedItem.name}</strong>
                      {selectedItem._clientName && (
                        <Badge variant="outline" className="ml-2">
                          {selectedItem._clientName}
                        </Badge>
                      )}
                    </span>
                  )}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4 px-1 max-h-[60vh] overflow-y-auto">
                {loadingMirrorInfo && (
                  <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                    <Loader className="h-4 w-4" />
                    Loading mirror column options...
                  </div>
                )}
                {currentEditableColumns.map(columnId => {
                  const columnInfo = getColumnInfo(columnId);
                  if (!columnInfo) return null;

                  const effectiveType = columnInfo.type === 'mirror' && mirrorSourceInfo[columnId]
                    ? mirrorSourceInfo[columnId].sourceType
                    : columnInfo.type;
                  const effectiveOptions = columnInfo.type === 'mirror' && mirrorSourceInfo[columnId]?.options?.length
                    ? mirrorSourceInfo[columnId].options
                    : getColumnOptions(columnInfo);

                  return (
                    <div key={columnId} className="space-y-2">
                      <Label htmlFor={columnId} className="text-sm font-medium flex items-center gap-2">
                        {columnInfo.title}
                        <Badge variant="outline" className="text-xs">
                          {columnInfo.type === 'mirror' ? `mirror` : columnInfo.type}
                        </Badge>
                      </Label>

                      {effectiveType === 'board_relation' ? (
                        <RelationEditSelect
                          boardId={board?.id || ''}
                          columnId={columnId}
                          label={columnInfo.title}
                          value={editFormData[columnId] || ''}
                          onChange={(v) => handleEditFieldChange(columnId, v)}
                        />
                      ) : effectiveType === 'long_text' || effectiveType === 'text' && (editFormData[columnId]?.length || 0) > 50 ? (
                        <Textarea
                          id={columnId}
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder={`Enter ${columnInfo.title}...`}
                          className="min-h-[100px]"
                        />
                      ) : effectiveType === 'status' || effectiveType === 'color' ? (
                        (() => {
                          return effectiveOptions.length > 0 ? (
                            <Select
                              value={editFormData[columnId] || ''}
                              onValueChange={(value) => handleEditFieldChange(columnId, value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={`Select ${columnInfo.title}`} />
                              </SelectTrigger>
                              <SelectContent className="max-h-[300px]">
                                {effectiveOptions.map((option: string) => (
                                  <SelectItem key={option} value={option}>
                                    {option}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              id={columnId}
                              value={editFormData[columnId] || ''}
                              onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                              placeholder={`Enter ${columnInfo.title}...`}
                            />
                          );
                        })()
                      ) : effectiveType === 'date' ? (
                        <Input
                          id={columnId}
                          type="date"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                        />
                      ) : effectiveType === 'checkbox' ? (
                        <Select
                          value={['v', 'Yes', 'true', '1'].includes(editFormData[columnId] || '') ? 'Yes' : 'No'}
                          onValueChange={(value) => handleEditFieldChange(columnId, value)}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select..." />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Yes">Yes</SelectItem>
                            <SelectItem value="No">No</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : effectiveType === 'numbers' || effectiveType === 'numeric' ? (
                        <Input
                          id={columnId}
                          type="number"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder={`Enter ${columnInfo.title}...`}
                        />
                      ) : effectiveType === 'email' ? (
                        <Input
                          id={columnId}
                          type="email"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder="email@example.com"
                        />
                      ) : effectiveType === 'phone' ? (
                        <Input
                          id={columnId}
                          type="tel"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder="+1 (555) 123-4567"
                        />
                      ) : effectiveType === 'dropdown' ? (
                        (() => {
                          return effectiveOptions.length > 0 ? (
                            <Select
                              value={editFormData[columnId] || ''}
                              onValueChange={(value) => handleEditFieldChange(columnId, value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={`Select ${columnInfo.title}`} />
                              </SelectTrigger>
                              <SelectContent className="max-h-[300px]">
                                {effectiveOptions.map((label: string) => (
                                  <SelectItem key={label} value={label}>
                                    {label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Input
                              id={columnId}
                              value={editFormData[columnId] || ''}
                              onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                              placeholder={`Enter ${columnInfo.title}...`}
                            />
                          );
                        })()
                      ) : (
                        <Input
                          id={columnId}
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder={`Enter ${columnInfo.title}...`}
                        />
                      )}
                    </div>
                  );
                })}

                {currentEditableColumns.length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    <AlertCircle className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                    <p>No editable fields configured for this client.</p>
                    <p className="text-sm">Contact your administrator to enable editing.</p>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2">
                <Button
                  variant="outline"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSaving}
                >
                  <X className="h-4 w-4 mr-1" />
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveEdit}
                  disabled={isSaving || loadingMirrorInfo || currentEditableColumns.length === 0}
                  style={{ backgroundColor: '#1A365D' }}
                  className="hover:opacity-90"
                >
                  {isSaving ? (
                    <>
                      <Loader className="h-4 w-4 mr-1" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-1" />
                      Save Changes
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

        </main>
      </div>
    </div>
  );
}
