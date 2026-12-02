'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { DashboardLoadingScreen, PATIENT_LOADING_STEPS } from '@/components/dashboard/loading-screen';
import { FileCell } from '@/components/dashboard/file-cell';
import { EditableCell } from '@/components/board/editable-cell';
import { formatCellDisplay } from '@/lib/format-cell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { MentionTextarea } from '@/components/ui/mention-textarea';
import { UpdateBody } from '@/components/ui/update-body';
import {
  User,
  ArrowLeft,
  Calendar,
  FileText,
  ClipboardList,
  AlertCircle,
  RefreshCw,
  Eye,
  MessageSquare,
  Plus,
  Send,
  Reply,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Search,
  Pencil,
  Save,
  X,
  Clock,
  LayoutGrid,
  Download,
  Building2
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { CaseEventsTimeline } from '@/components/case-events';
import { PatientOverview } from '@/components/patient-overview';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { QueryBuilder, ActiveFilters, SearchFilter, applyFiltersToItems } from '@/components/search/query-builder';
import { extractFilesFromSelectedRows, downloadFilesAsZip } from '@/lib/bulk-download';
import { sumCommaValues } from '@/lib/utils/sum-columns';

import { Loader, BrandLoader } from '@/components/ui/loader';
// Column types that cannot be edited inline (mirror the board page's rule).
const READ_ONLY_COLUMN_TYPES = new Set([
  'lookup', 'formula', 'auto_number', 'item_id', 'button',
  'last_updated', 'creation_log', 'dependency', 'subtasks', 'board_relation', 'file',
]);

interface PatientData {
  id: string;
  name: string;
  caseId?: string;
  dateOfBirth?: string;
  dateOfInjury?: string;
  status?: string;
  attorneyName?: string;
  attorneyEmail?: string;
  phoneNumber?: string;
  email?: string;
  [key: string]: any;
}

interface BoardData {
  boardId: string;
  boardName: string;
  boardSlug: string;
  items: any[];
  columns: any[];
  searchableColumns?: string[];
  sumColumns?: string[];
  editableColumns?: string[];
}

interface PatientDetails {
  patient: PatientData;
  relatedBoards: BoardData[];
}

interface PatientUpdate {
  id: string;
  text_body: string;
  created_at: string;
  creator: {
    id: string;
    name: string;
  } | null;
  replies?: PatientUpdate[];
}

export default function PatientDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const patientId = params.patientId as string;
  const clientId = searchParams.get('clientId');

  const [data, setData] = useState<PatientDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('');

  // Lazy loading state
  const [loadedBoards, setLoadedBoards] = useState<Record<string, BoardData>>({});
  const [loadingBoard, setLoadingBoard] = useState<string | null>(null);

  // Updates state
  const [updates, setUpdates] = useState<PatientUpdate[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState<string | null>(null);
  const [updatesLoaded, setUpdatesLoaded] = useState(false);

  // Config-based tab visibility (default hidden - admin must enable)
  const [updatesEnabled, setUpdatesEnabled] = useState(false);
  const [timelineEnabled, setTimelineEnabled] = useState(false);
  const [tabsConfigChecked, setTabsConfigChecked] = useState(false);

  // New update form state
  const [showNewUpdateForm, setShowNewUpdateForm] = useState(false);
  const [newUpdateText, setNewUpdateText] = useState('');
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);


  // Reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isPostingReply, setIsPostingReply] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

  // Resolved clientId from the API (for multi-client support)
  const [resolvedClientId, setResolvedClientId] = useState<string | null>(null);

  // Cross-client matching state
  const [crossClientMatches, setCrossClientMatches] = useState<any[]>([]);
  const crossClientMatchesRef = useRef<any[]>([]);

  // Bulk file download state
  const [selectedRows, setSelectedRows] = useState<Record<string, Set<string>>>({});
  const [downloadingBoard, setDownloadingBoard] = useState<string | null>(null);

  const itemHasFiles = (item: any, _columns?: any[]) => {
    return (item.column_values || []).some((cv: any) => {
      if (cv?.type !== 'file' || !cv.value || cv.value === 'null') return false;
      try {
        const parsed = JSON.parse(cv.value);
        return Array.isArray(parsed.files) && parsed.files.length > 0;
      } catch { return false; }
    });
  };

  const hasFileColumns = (board: BoardData) =>
    board.items.some((item: any) => itemHasFiles(item, board.columns));

  const toggleRowSelection = (boardSlug: string, itemId: string) => {
    setSelectedRows(prev => {
      const current = new Set(prev[boardSlug] || []);
      if (current.has(itemId)) {
        current.delete(itemId);
      } else {
        current.add(itemId);
      }
      return { ...prev, [boardSlug]: current };
    });
  };

  const toggleAllSelection = (boardSlug: string, board: BoardData) => {
    const itemsWithFiles = board.items.filter(item => itemHasFiles(item, board.columns));
    setSelectedRows(prev => {
      const current = prev[boardSlug] || new Set();
      if (current.size === itemsWithFiles.length && itemsWithFiles.length > 0) {
        return { ...prev, [boardSlug]: new Set() };
      }
      return { ...prev, [boardSlug]: new Set(itemsWithFiles.map(i => i.id)) };
    });
  };

  const handleBulkDownload = async (boardSlug: string) => {
    const board = loadedBoards[boardSlug];
    const selected = selectedRows[boardSlug];
    if (!board || !selected?.size) return;

    const files = extractFilesFromSelectedRows(board, selected);
    setDownloadingBoard(boardSlug);
    try {
      await downloadFilesAsZip(files);
    } finally {
      setDownloadingBoard(null);
    }
  };

  // Advanced search state per board
  const [boardSearchFilters, setBoardSearchFilters] = useState<Record<string, SearchFilter[]>>({});
  const [boardSearchQueries, setBoardSearchQueries] = useState<Record<string, string>>({});
  const [queryBuilderBoard, setQueryBuilderBoard] = useState<BoardData | null>(null);

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editingBoard, setEditingBoard] = useState<BoardData | null>(null);
  const [editFormData, setEditFormData] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Inline cell editing (per board, keyed by boardSlug:itemId:columnId)
  const [activeCell, setActiveCell] = useState<{ boardSlug: string; itemId: string; columnId: string } | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);

  useEffect(() => {
    fetchPatientDetails();
  }, [patientId, clientId]);

  // Check tabs config on page load
  useEffect(() => {
    const checkTabsConfig = async () => {
      try {
        const updatesUrl = clientId
          ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}&checkOnly=true`
          : `/api/stakeholder/patients/${patientId}/updates?checkOnly=true`;
        const timelineUrl = clientId
          ? `/api/stakeholder/patients/${patientId}/events?clientId=${clientId}&checkOnly=true`
          : `/api/stakeholder/patients/${patientId}/events?checkOnly=true`;

        // Check both configs in parallel
        const [updatesRes, timelineRes] = await Promise.all([
          fetch(updatesUrl, { credentials: 'include' }),
          fetch(timelineUrl, { credentials: 'include' })
        ]);

        if (updatesRes.ok) {
          const updatesData = await updatesRes.json();
          setUpdatesEnabled(updatesData.configEnabled !== false);
        }
        if (timelineRes.ok) {
          const timelineData = await timelineRes.json();
          setTimelineEnabled(timelineData.configEnabled !== false);
        }
      } catch (err) {
        console.error('Error checking tabs config:', err);
      } finally {
        setTabsConfigChecked(true);
      }
    };
    if (patientId) checkTabsConfig();
  }, [patientId, clientId]);

  // Fetch updates when Updates tab is selected
  useEffect(() => {
    if (activeTab === 'updates' && !updatesLoaded) {
      fetchPatientUpdates();
    }
  }, [activeTab, updatesLoaded]);

  // Preload ALL board tabs in parallel once patient data arrives
  useEffect(() => {
    if (data?.relatedBoards && data.relatedBoards.length > 0) {
      const unloadedBoards = data.relatedBoards.filter(
        (b: any) => !loadedBoards[b.boardSlug]
      );
      if (unloadedBoards.length > 0) {
        console.log(`[patient-detail] Preloading ${unloadedBoards.length} boards in parallel`);
        unloadedBoards.forEach((b: any) => prefetchBoardData(b.boardSlug));
      }
    }
  }, [data?.relatedBoards]);

  // Also load on tab change as fallback (in case preload hasn't finished)
  useEffect(() => {
    if (activeTab && activeTab !== 'updates' && activeTab !== 'overview' && data?.relatedBoards) {
      const board = data.relatedBoards.find(b => b.boardSlug === activeTab);
      if (board && !loadedBoards[activeTab] && !loadingBoard) {
        fetchBoardData(activeTab);
      }
    }
  }, [activeTab, data?.relatedBoards]);

  const fetchPatientDetails = async (forceRefresh: boolean = false) => {
    try {
      setLoading(true);
      setError(null);
      setLoadedBoards({});

      // Use lazy=true for faster initial load
      const baseUrl = clientId
        ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&lazy=true`
        : `/api/stakeholder/patients/${patientId}?lazy=true`;
      const url = forceRefresh ? `${baseUrl}&forceRefresh=true` : baseUrl;
      const response = await fetch(url, {
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch patient details');
      }

      const result = await response.json();
      setData(result);

      // Store resolved clientId from API
      if (result.clientId) {
        setResolvedClientId(result.clientId);
      }

      // Store cross-client matches
      if (result.crossClientMatches) {
        setCrossClientMatches(result.crossClientMatches);
        crossClientMatchesRef.current = result.crossClientMatches;
      } else {
        setCrossClientMatches([]);
        crossClientMatchesRef.current = [];
      }

      // Set default active tab
      if (!activeTab) {
        setActiveTab(result.overviewConfig?.enabled ? 'overview' : (result.relatedBoards?.[0]?.boardSlug || 'overview'));
      }
    } catch (err: any) {
      console.error('Error fetching patient details:', err);
      setError(err.message || 'Failed to load patient details');
    } finally {
      setLoading(false);
    }
  };

  // Lazy load individual board data (with loading indicator)
  const fetchBoardData = async (boardSlug: string) => {
    try {
      setLoadingBoard(boardSlug);
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&board=${boardSlug}`
        : `/api/stakeholder/patients/${patientId}?board=${boardSlug}`;

      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch board data');

      const result = await response.json();
      let mergedBoard = result.board;

      // Fetch cross-client data if matches exist (uses boardSlugMap for different slugs)
      if (mergedBoard && crossClientMatchesRef.current.length > 0) {
        const crossFetches = crossClientMatchesRef.current
          .filter((m: any) => {
            const mappedSlug = m.boardSlugMap?.[boardSlug];
            return mappedSlug || m.relatedBoards.some((rb: any) => rb.boardSlug === boardSlug);
          })
          .map(async (match: any) => {
            try {
              const crossSlug = match.boardSlugMap?.[boardSlug] || boardSlug;
              const crossUrl = `/api/stakeholder/patients/${patientId}?board=${crossSlug}&crossClientId=${match.clientId}&crossPatientId=${match.patientItemId}`;
              const res = await fetch(crossUrl, { credentials: 'include' });
              if (!res.ok) return null;
              const r = await res.json();
              return { board: r.board, clientName: match.clientName };
            } catch { return null; }
          });

        const crossResults = await Promise.allSettled(crossFetches);
        for (const cr of crossResults) {
          if (cr.status === 'fulfilled' && cr.value?.board) {
            mergedBoard = {
              ...mergedBoard,
              items: [
                ...mergedBoard.items,
                ...cr.value.board.items.map((item: any) => ({
                  ...item,
                  // Preserve a tab-group member's own source label; else use the cross client's.
                  _clientName: item._clientName || cr.value.clientName,
                  _isCrossClient: true
                }))
              ]
            };
          }
        }
      }

      if (mergedBoard) {
        setLoadedBoards(prev => ({ ...prev, [boardSlug]: mergedBoard }));
      }
    } catch (err: any) {
      console.error(`Error fetching board ${boardSlug}:`, err);
      toast.error(`Failed to load ${boardSlug}`);
    } finally {
      setLoadingBoard(null);
    }
  };

  // Silent background prefetch (no loading indicators, no toast errors)
  const prefetchBoardData = async (boardSlug: string) => {
    try {
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&board=${boardSlug}`
        : `/api/stakeholder/patients/${patientId}?board=${boardSlug}`;

      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) return;

      const result = await response.json();
      let mergedBoard = result.board;
      if (!mergedBoard) return;

      // Fetch cross-client data if matches exist (uses boardSlugMap for different slugs)
      if (crossClientMatchesRef.current.length > 0) {
        const crossFetches = crossClientMatchesRef.current
          .filter((m: any) => {
            const mappedSlug = m.boardSlugMap?.[boardSlug];
            return mappedSlug || m.relatedBoards.some((rb: any) => rb.boardSlug === boardSlug);
          })
          .map(async (match: any) => {
            try {
              const crossSlug = match.boardSlugMap?.[boardSlug] || boardSlug;
              const crossUrl = `/api/stakeholder/patients/${patientId}?board=${crossSlug}&crossClientId=${match.clientId}&crossPatientId=${match.patientItemId}`;
              const res = await fetch(crossUrl, { credentials: 'include' });
              if (!res.ok) return null;
              const r = await res.json();
              return { board: r.board, clientName: match.clientName };
            } catch { return null; }
          });

        const crossResults = await Promise.allSettled(crossFetches);
        for (const cr of crossResults) {
          if (cr.status === 'fulfilled' && cr.value?.board) {
            mergedBoard = {
              ...mergedBoard,
              items: [
                ...mergedBoard.items,
                ...cr.value.board.items.map((item: any) => ({
                  ...item,
                  // Preserve a tab-group member's own source label; else use the cross client's.
                  _clientName: item._clientName || cr.value.clientName,
                  _isCrossClient: true
                }))
              ]
            };
          }
        }
      }

      setLoadedBoards(prev => {
        if (prev[boardSlug]) return prev; // Already loaded by user click
        return { ...prev, [boardSlug]: mergedBoard };
      });
    } catch {
      // Silent fail — tab click will retry
    }
  };

  const fetchPatientUpdates = async () => {
    try {
      setUpdatesLoading(true);
      setUpdatesError(null);

      const url = clientId
        ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}`
        : `/api/stakeholder/patients/${patientId}/updates`;
      const response = await fetch(url, {
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch updates');
      }

      const result = await response.json();
      // Check if updates are disabled via config
      if (result.configEnabled === false) {
        setUpdatesEnabled(false);
        setUpdatesLoaded(true);
        return;
      }

      let allUpdates = result.updates || [];

      // Fetch cross-client updates and merge
      if (crossClientMatchesRef.current.length > 0) {
        const crossFetches = crossClientMatchesRef.current.map(async (match: any) => {
          try {
            const crossUrl = `/api/stakeholder/patients/${match.patientItemId}/updates?clientId=${match.clientId}`;
            const res = await fetch(crossUrl, { credentials: 'include' });
            if (!res.ok) return null;
            const crossData = await res.json();
            if (crossData.configEnabled === false) return null;
            return { updates: crossData.updates || [], clientName: match.clientName };
          } catch { return null; }
        });

        const crossResults = await Promise.allSettled(crossFetches);
        for (const cr of crossResults) {
          if (cr.status === 'fulfilled' && cr.value?.updates) {
            allUpdates = [
              ...allUpdates,
              ...cr.value.updates.map((u: any) => ({
                ...u,
                id: `cross_${u.id}`,
                _clientName: cr.value.clientName,
                _isCrossClient: true
              }))
            ];
          }
        }

        // Sort all updates by date (newest first)
        allUpdates.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      setUpdates(allUpdates);
      setUpdatesLoaded(true);
    } catch (err: any) {
      console.error('Error fetching patient updates:', err);
      setUpdatesError(err.message || 'Failed to load updates');
    } finally {
      setUpdatesLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchPatientDetails(true); // forceRefresh = true to clear cache
    // Also refresh updates if on updates tab
    if (activeTab === 'updates') {
      setUpdatesLoaded(false);
      await fetchPatientUpdates();
    }
    setRefreshing(false);
  };

  // Post a new update
  const postNewUpdate = async () => {
    if (!newUpdateText.trim()) {
      toast.error('Please enter update text');
      return;
    }

    try {
      setIsPostingUpdate(true);
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}`
        : `/api/stakeholder/patients/${patientId}/updates`;

      const response = await fetch(url, {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          text: newUpdateText.trim()
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to post update');
      }

      const result = await response.json();
      toast.success('Update posted successfully');

      // Reset form
      setNewUpdateText('');
      setShowNewUpdateForm(false);

      // Refresh updates
      setUpdatesLoaded(false);
      await fetchPatientUpdates();
    } catch (err: any) {
      console.error('Error posting update:', err);
      toast.error(err.message || 'Failed to post update');
    } finally {
      setIsPostingUpdate(false);
    }
  };

  // Post a reply to an update
  const postReply = async (updateId: string) => {
    if (!replyText.trim()) {
      toast.error('Please enter reply text');
      return;
    }

    try {
      setIsPostingReply(true);
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}`
        : `/api/stakeholder/patients/${patientId}/updates`;

      const response = await fetch(url, {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          text: replyText.trim(),
          updateId: updateId
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to post reply');
      }

      const result = await response.json();
      toast.success('Reply posted successfully');

      // Reset form
      setReplyText('');
      setReplyingToId(null);

      // Refresh updates
      setUpdatesLoaded(false);
      await fetchPatientUpdates();
    } catch (err: any) {
      console.error('Error posting reply:', err);
      toast.error(err.message || 'Failed to post reply');
    } finally {
      setIsPostingReply(false);
    }
  };

  // Toggle replies visibility
  const toggleReplies = (updateId: string) => {
    setExpandedReplies(prev => {
      const newSet = new Set(prev);
      if (newSet.has(updateId)) {
        newSet.delete(updateId);
      } else {
        newSet.add(updateId);
      }
      return newSet;
    });
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dateString;
    }
  };

  // Get filtered items for a board
  const getFilteredBoardItems = (board: BoardData) => {
    let items = board.items;
    const searchQuery = boardSearchQueries[board.boardSlug] || '';
    const filters = boardSearchFilters[board.boardSlug] || [];

    // Basic search filter (item name)
    if (searchQuery) {
      items = items.filter(item =>
        item.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    // Advanced search filters
    if (filters.length > 0) {
      items = applyFiltersToItems(items, filters);
    }

    return items;
  };

  // Get column info by ID from a board
  const getColumnInfo = (board: BoardData, columnId: string) => {
    return board.columns.find((c: any) => c.id === columnId);
  };

  // Get dropdown labels from column settings
  const getDropdownLabels = (column: any): string[] => {
    if (!column?.settings_str) return [];
    try {
      const settings = JSON.parse(column.settings_str);
      if (settings.labels) {
        // Labels can be an object with id: label pairs or id: {id, name} pairs
        return Object.values(settings.labels).map((label: any) => {
          if (typeof label === 'string') return label;
          if (label && typeof label === 'object' && label.name) return label.name;
          return String(label);
        });
      }
    } catch (e) {
      console.error('Error parsing column settings:', e);
    }
    return [];
  };

  // Editable columns shown in the modal — exclude file & other read-only types
  // (files are managed via the Add/Delete file controls, not text editing).
  const getEditableModalColumns = (board: BoardData): string[] => {
    return (board.editableColumns || []).filter((colId) => {
      const col = board.columns.find((c: any) => c.id === colId);
      return col && !READ_ONLY_COLUMN_TYPES.has(col.type);
    });
  };

  // Check if a board has editable columns (excluding file/read-only)
  const boardHasEditableColumns = (board: BoardData): boolean => {
    return getEditableModalColumns(board).length > 0;
  };

  // Open edit modal for an item
  const handleEditItem = (item: any, board: BoardData) => {
    setEditingItem(item);
    setEditingBoard(board);

    // Initialize form data with current values (checkboxes as Yes/No)
    const initialData: Record<string, string> = {};
    getEditableModalColumns(board).forEach(columnId => {
      const columnValue = item.column_values?.find((cv: any) => cv.id === columnId);
      if (columnValue?.type === 'checkbox') {
        let checked = false;
        if (columnValue.value && columnValue.value !== 'null') {
          try {
            const parsed = JSON.parse(columnValue.value);
            checked = parsed.checked === 'true' || parsed.checked === true;
          } catch { /* ignore */ }
        }
        if (!checked && columnValue.text === 'v') checked = true;
        initialData[columnId] = checked ? 'Yes' : 'No';
      } else {
        initialData[columnId] = columnValue?.text || '';
      }
    });

    setEditFormData(initialData);
    setIsEditModalOpen(true);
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
    if (!editingItem || !editingBoard) return;

    setIsSaving(true);
    try {
      const response = await fetch(`/api/stakeholder/items/${editingItem.id}`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          boardSlug: editingBoard.boardSlug,
          columnValues: editFormData,
          clientId: clientId
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update item');
      }

      toast.success('Changes saved successfully!');
      setIsEditModalOpen(false);
      setEditingItem(null);
      setEditingBoard(null);

      // Refresh the data
      await fetchPatientDetails();
    } catch (err: any) {
      console.error('Error saving item:', err);
      toast.error(err.message || 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  };

  // Parse status/dropdown option labels from a column's settings_str (for inline editors).
  const getColumnOptions = (column: any): string[] => {
    if (!column?.settings_str) return [];
    try {
      const settings = JSON.parse(column.settings_str);
      if (settings.labels) {
        return Object.values(settings.labels)
          .map((label: any) => (typeof label === 'string' ? label : label?.name ?? String(label)))
          .filter((label: string) => label && label.trim() !== '');
      }
    } catch {
      // ignore unparseable settings
    }
    return [];
  };

  // Save an inline cell edit to Monday.com via the shared item-update endpoint, then refresh the board.
  const saveCellEdit = async (board: any, item: any, column: any, value: string) => {
    const key = `${board.boardSlug}:${item.id}:${column.id}`;
    setActiveCell(null);
    setSavingCell(key);
    try {
      const res = await fetch(`/api/stakeholder/items/${item.id}`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          boardSlug: board.boardSlug,
          columnValues: { [column.id]: value },
          clientId: clientId,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error || 'Update failed');
      }
      toast.success('Updated');
      await fetchBoardData(board.boardSlug);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update');
    } finally {
      setSavingCell(null);
    }
  };

  // Render a single board-table cell: an editable cell when allowed, otherwise a read-only cell.
  const renderColumnCell = (item: any, column: any, board: any, sumCols?: string[]) => {
    const canEdit =
      !item._isCrossClient &&
      board?.editableColumns?.includes(column.id) &&
      !READ_ONLY_COLUMN_TYPES.has(column.type);

    if (canEdit) {
      const cellKey = `${board.boardSlug}:${item.id}:${column.id}`;
      return (
        <EditableCell
          key={column.id}
          item={item}
          column={column}
          isEditable={true}
          displayValue={formatCellDisplay(getColumnValue(item, column.id, sumCols, board), board?.columnFormats?.[column.id]) as string}
          isEditing={
            activeCell?.boardSlug === board.boardSlug &&
            activeCell?.itemId === item.id &&
            activeCell?.columnId === column.id
          }
          isSaving={savingCell === cellKey}
          onStartEdit={() => setActiveCell({ boardSlug: board.boardSlug, itemId: item.id, columnId: column.id })}
          onSave={(value) => saveCellEdit(board, item, column, value)}
          onCancel={() => setActiveCell(null)}
          getColumnOptions={getColumnOptions}
        />
      );
    }

    return (
      <td key={column.id} className="px-4 py-3 text-sm text-gray-700">
        {formatCellDisplay(getColumnValue(item, column.id, sumCols, board), board?.columnFormats?.[column.id])}
      </td>
    );
  };

  const getColumnValue = (item: any, columnId: string, boardSumColumns?: string[], board?: any) => {
    const columnValue = item.column_values?.find((cv: any) => cv.id === columnId);

    if (!columnValue) return '-';

    // For file columns — render existing files plus add/delete controls when allowed.
    if (columnValue.type === 'file') {
      let files: any[] = [];
      if (columnValue.value && columnValue.value !== 'null') {
        try {
          files = JSON.parse(columnValue.value)?.files || [];
        } catch {
          files = [];
        }
      }
      // Admin-allowed file columns can be managed — but not on cross-client rows.
      const canManage = !!board?.fileColumns?.includes(columnId) && !item._isCrossClient;
      if (files.length === 0 && !canManage) return '-';
      return (
        <FileCell
          itemId={String(item.id)}
          columnId={columnId}
          files={files}
          canManage={canManage}
          onChanged={() => board?.boardSlug && fetchBoardData(board.boardSlug)}
        />
      );
    }

    // For board_relation
    if (columnValue.type === 'board_relation' && columnValue.linked_items && columnValue.linked_items.length > 0) {
      return columnValue.linked_items.map((li: any) => li.name).join(', ');
    }

    // For checkbox columns — Monday.com returns text:"v" for checked
    if (columnValue.type === 'checkbox') {
      if (columnValue.value && columnValue.value !== 'null') {
        try {
          const parsed = JSON.parse(columnValue.value);
          if (parsed.checked === 'true' || parsed.checked === true) return 'Yes';
        } catch {}
      }
      return 'No';
    }

    let raw = '-';
    if (columnValue.display_value && columnValue.display_value !== '') {
      raw = columnValue.display_value;
    } else if (columnValue.text && columnValue.text !== '' && columnValue.text !== 'null') {
      raw = columnValue.text;
    } else if (columnValue.value && columnValue.value !== '' && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);
        if (typeof parsedValue === 'string') raw = parsedValue;
        else if (parsedValue.text) raw = parsedValue.text;
      } catch (e) {
        raw = columnValue.value;
      }
    }
    return sumCommaValues(raw, columnId, boardSumColumns || []);
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar userRole="attorney" activeClientId={clientId || resolvedClientId} />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <DashboardLoadingScreen steps={PATIENT_LOADING_STEPS} heading="Loading patient data" />
          ) : error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : data ? (
            <>
              {/* Back Button */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.back()}
                className="mb-4"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back to Cases
              </Button>

              {/* Patient Header Card */}
              <Card className="mb-6">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="h-14 w-14 rounded-full bg-purple-100 flex items-center justify-center">
                        <User className="h-7 w-7 text-purple-600" />
                      </div>
                      <div>
                        <CardTitle className="text-2xl">{data.patient.name}</CardTitle>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-600">
                          {/* Find and display key fields */}
                          {(() => {
                            const fields: { label: string; value: string }[] = [];

                            // Search for common field patterns in patient data
                            Object.entries(data.patient).forEach(([key, value]) => {
                              if (!value || value === 'null' || value === '') return;
                              const keyLower = key.toLowerCase();

                              // DOI - Date of Injury / Accident / Loss
                              if (keyLower.includes('doi') || keyLower.includes('date_of_injury') || keyLower.includes('injury_date') || keyLower.includes('dateofinjury') || keyLower.includes('accident') || keyLower.includes('incident') || keyLower.includes('loss_date') || keyLower.includes('dol')) {
                                fields.push({ label: 'DOI', value: String(value) });
                              }
                              // DOB - Date of Birth
                              else if (keyLower.includes('dob') || keyLower.includes('date_of_birth') || keyLower.includes('birth_date') || keyLower.includes('dateofbirth') || keyLower.includes('birthday')) {
                                fields.push({ label: 'DOB', value: String(value) });
                              }
                              // Practice / Provider / Clinic
                              else if (keyLower.includes('practice') || keyLower.includes('medical_practice') || keyLower.includes('facility') || keyLower.includes('provider') || keyLower.includes('clinic') || keyLower.includes('office') || keyLower.includes('location') || keyLower.includes('company')) {
                                fields.push({ label: 'Practice', value: String(value) });
                              }
                              // Attorney
                              else if (keyLower.includes('attorney') && !keyLower.includes('email')) {
                                fields.push({ label: 'Attorney', value: String(value) });
                              }
                              // Status
                              else if (keyLower.includes('status') && !keyLower.includes('sub')) {
                                fields.push({ label: 'Status', value: String(value) });
                              }
                              // Phone
                              else if (keyLower.includes('phone') || keyLower.includes('mobile') || keyLower.includes('cell')) {
                                fields.push({ label: 'Phone', value: String(value) });
                              }
                            });

                            return fields.map((field, idx) => (
                              <span key={idx}>
                                <span className="text-gray-500">{field.label}:</span>{' '}
                                <span className="font-medium text-gray-800">{field.value}</span>
                              </span>
                            ));
                          })()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {crossClientMatches.length > 0 && (
                        <Badge className="bg-blue-100 text-blue-800 flex items-center gap-1">
                          <Building2 className="h-3 w-3" />
                          Data from {crossClientMatches.length + 1} medical practices
                        </Badge>
                      )}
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
                </CardHeader>
              </Card>

              {/* Related Boards Tabs + Updates Tab */}
              <Card>
                <CardContent className="p-6">
                  {!((data as any)?.overviewConfig?.enabled || (data?.relatedBoards?.length ?? 0) > 0 || timelineEnabled || updatesEnabled) ? (
                    <div className="text-center py-12 text-gray-500">
                      <FileText className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                      <p className="font-medium text-gray-700">No information available</p>
                      <p className="text-sm mt-1">No tabs have been configured for your access. Please contact your administrator.</p>
                    </div>
                  ) : (
                  <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="mb-4">
                      {/* Overview Tab - Only if config is enabled */}
                      {(data as any).overviewConfig?.enabled && (
                        <TabsTrigger value="overview">
                          <LayoutGrid className="h-4 w-4 mr-2" />
                          Overview
                        </TabsTrigger>
                      )}
                      {/* Dynamic Board Tabs */}
                      {data.relatedBoards.map(boardMeta => {
                        const loadedBoard = loadedBoards[boardMeta.boardSlug];
                        return (
                          <TabsTrigger key={boardMeta.boardSlug} value={boardMeta.boardSlug}>
                            <FileText className="h-4 w-4 mr-2" />
                            {boardMeta.boardName}
                            {loadedBoard ? (
                              <Badge variant="secondary" className="ml-2">
                                {loadedBoard.items.length}
                              </Badge>
                            ) : loadingBoard === boardMeta.boardSlug ? (
                              <Loader className="h-3 w-3 ml-2" />
                            ) : null}
                          </TabsTrigger>
                        );
                      })}
                      {/* Timeline Tab */}
                      {timelineEnabled && <TabsTrigger value="timeline">
                        <Clock className="h-4 w-4 mr-2" />
                        Timeline
                      </TabsTrigger>}
                      {/* Updates Tab */}
                      {updatesEnabled && <TabsTrigger value="updates">
                        <MessageSquare className="h-4 w-4 mr-2" />
                        Updates
                        {updatesLoaded && (
                          <Badge variant="secondary" className="ml-2">
                            {updates.length}
                          </Badge>
                        )}
                      </TabsTrigger>}
                    </TabsList>

                    {/* Overview Tab Content */}
                    {(data as any).overviewConfig?.enabled && (
                      <TabsContent value="overview">
                        <PatientOverview patient={data.patient} overviewConfig={(data as any).overviewConfig} editContext={(data as any).primaryBoard?.boardSlug ? { patientId, boardId: String((data as any).primaryBoard.boardId || ''), boardSlug: (data as any).primaryBoard.boardSlug, clientId: (data as any).clientId, editableColumns: (data as any).primaryBoard.editableColumns || [], columns: (data as any).primaryBoard.columns || [], editValues: (data.patient as any)?._editValues || {} } : null} onSaved={() => fetchPatientDetails(true)} />
                      </TabsContent>
                    )}

                    {/* Board Tabs Content */}
                    {data.relatedBoards.map(boardMeta => {
                      // Use loaded board data if available, otherwise show loading
                      const board = loadedBoards[boardMeta.boardSlug];
                      const isLoading = loadingBoard === boardMeta.boardSlug;

                      // Show loading state
                      if (!board || isLoading) {
                        return (
                          <TabsContent key={boardMeta.boardSlug} value={boardMeta.boardSlug}>
                            <div className="flex items-center justify-center py-12">
                              <BrandLoader label={`Loading ${boardMeta.boardName}`} />
                            </div>
                          </TabsContent>
                        );
                      }

                      const filteredItems = getFilteredBoardItems(board);
                      const hasSearchableColumns = (board.searchableColumns?.length || 0) > 0;
                      const currentFilters = boardSearchFilters[board.boardSlug] || [];
                      const currentSearch = boardSearchQueries[board.boardSlug] || '';
                      const boardHasFiles = hasFileColumns(board);
                      const boardSelected = selectedRows[board.boardSlug] || new Set();
                      const itemsWithFiles = board.items.filter(item => itemHasFiles(item, board.columns));
                      const allSelected = itemsWithFiles.length > 0 && boardSelected.size === itemsWithFiles.length;

                      return (
                        <TabsContent key={board.boardSlug} value={board.boardSlug}>
                          {/* Search Section */}
                          <div className="mb-4 space-y-3">
                            <div className="flex gap-2">
                              <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                                <Input
                                  placeholder="Search by name..."
                                  value={currentSearch}
                                  onChange={(e) => setBoardSearchQueries(prev => ({
                                    ...prev,
                                    [board.boardSlug]: e.target.value
                                  }))}
                                  className="pl-10"
                                />
                              </div>
                              {hasSearchableColumns && (
                                <Button
                                  variant="outline"
                                  onClick={() => setQueryBuilderBoard(board)}
                                  className={currentFilters.length > 0 ? 'border-orange-400 text-orange-600' : ''}
                                >
                                  <SlidersHorizontal className="h-4 w-4 mr-2" />
                                  Advanced Search
                                  {currentFilters.length > 0 && (
                                    <Badge className="ml-2 bg-orange-100 text-orange-700">
                                      {currentFilters.length}
                                    </Badge>
                                  )}
                                </Button>
                              )}
                            </div>

                            {/* Advanced Search (inline panel) */}
                            {queryBuilderBoard?.boardSlug === board.boardSlug && (
                              <QueryBuilder
                                isOpen={true}
                                onClose={() => setQueryBuilderBoard(null)}
                                columns={board.columns}
                                searchableColumnIds={board.searchableColumns || []}
                                filters={currentFilters}
                                items={board.items}
                                sumColumns={board.sumColumns || []}
                                onApplyFilters={(filters) => {
                                  setBoardSearchFilters(prev => ({
                                    ...prev,
                                    [board.boardSlug]: filters
                                  }));
                                }}
                              />
                            )}

                            {/* Active Filters */}
                            {currentFilters.length > 0 && (
                              <ActiveFilters
                                filters={currentFilters}
                                onRemoveFilter={(filterId) => {
                                  setBoardSearchFilters(prev => ({
                                    ...prev,
                                    [board.boardSlug]: (prev[board.boardSlug] || []).filter(f => f.id !== filterId)
                                  }));
                                }}
                                onClearAll={() => {
                                  setBoardSearchFilters(prev => ({
                                    ...prev,
                                    [board.boardSlug]: []
                                  }));
                                }}
                                onEditFilters={() => setQueryBuilderBoard(board)}
                              />
                            )}
                          </div>

                          {/* Results count */}
                          {(currentSearch || currentFilters.length > 0) && (
                            <div className="mb-2 text-sm text-gray-500">
                              Showing {filteredItems.length} of {board.items.length} items
                            </div>
                          )}

                          {boardHasFiles && (
                            <div className="flex items-center justify-end mb-3">
                              <Button
                                size="sm"
                                onClick={() => handleBulkDownload(board.boardSlug)}
                                disabled={!boardSelected.size || downloadingBoard === board.boardSlug}
                                className="bg-[#2B8C82] hover:bg-[#247a71]"
                              >
                                {downloadingBoard === board.boardSlug ? (
                                  <><Loader className="h-4 w-4 mr-2" />Preparing ZIP...</>
                                ) : (
                                  <><Download className="h-4 w-4 mr-2" />Download Files{boardSelected.size > 0 ? ` (${boardSelected.size})` : ''}</>
                                )}
                              </Button>
                            </div>
                          )}

                          <div className="overflow-auto max-h-[65vh]">
                            <table className="w-full">
                              <thead className="bg-gray-50 border-b sticky top-0 z-10">
                                <tr>
                                  {boardHasFiles && (
                                    <th className="px-3 py-3 w-10">
                                      <Checkbox
                                        checked={allSelected}
                                        disabled={itemsWithFiles.length === 0}
                                        onCheckedChange={() => toggleAllSelection(board.boardSlug, board)}
                                      />
                                    </th>
                                  )}
                                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Item Name
                                  </th>
                                  {board.columns.map(column => (
                                    <th
                                      key={column.id}
                                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                                    >
                                      {column.title}
                                    </th>
                                  ))}
                                  {boardHasEditableColumns(board) && (
                                    <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                                      Actions
                                    </th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="bg-white divide-y divide-gray-200">
                                {filteredItems.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={board.columns.length + 1 + (boardHasEditableColumns(board) ? 1 : 0) + (boardHasFiles ? 1 : 0)}
                                      className="px-4 py-8 text-center text-gray-500"
                                    >
                                      {currentSearch || currentFilters.length > 0
                                        ? 'No items match your search criteria'
                                        : `No ${board.boardName.toLowerCase()} found for this patient`}
                                    </td>
                                  </tr>
                                ) : (
                                  filteredItems.map((item, index) => (
                                    <tr
                                      key={item.id}
                                      className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                                    >
                                      {boardHasFiles && (
                                        <td className="px-3 py-3 w-10">
                                          <Checkbox
                                            checked={boardSelected.has(item.id)}
                                            disabled={!itemHasFiles(item, board.columns)}
                                            onCheckedChange={() => toggleRowSelection(board.boardSlug, item.id)}
                                          />
                                        </td>
                                      )}
                                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                        <div className="flex items-center gap-2">
                                          {item.name}
                                          {item._isCrossClient && item._clientName && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-blue-50 text-blue-700 border border-blue-200">
                                              <Building2 className="h-2.5 w-2.5" />
                                              {item._clientName}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      {board.columns.map(column => renderColumnCell(item, column, board, board.sumColumns))}
                                      {boardHasEditableColumns(board) && (
                                        <td className="px-4 py-3 text-sm text-center">
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => handleEditItem(item, board)}
                                            className="hover:bg-blue-50"
                                            style={{ color: '#1A365D' }}
                                          >
                                            <Pencil className="h-4 w-4 mr-1" />
                                            Edit
                                          </Button>
                                        </td>
                                      )}
                                    </tr>
                                  ))
                              )}
                            </tbody>
                          </table>
                        </div>
                        </TabsContent>
                      );
                    })}

                    {/* Timeline Tab Content — forceMount keeps component alive across tab switches */}
                    {timelineEnabled && <TabsContent value="timeline" forceMount className="data-[state=inactive]:hidden">
                      <CaseEventsTimeline
                        patientId={patientId}
                        clientId={clientId}
                        onConfigDisabled={() => setTimelineEnabled(false)}
                        crossClientMatches={crossClientMatches}
                        isActive={activeTab === 'timeline'}
                      />
                    </TabsContent>}

                    {/* Updates Tab Content */}
                    {updatesEnabled && <TabsContent value="updates">
                      {/* New Update Button & Form */}
                      <div className="mb-6">
                        {!showNewUpdateForm ? (
                          <Button
                            onClick={() => setShowNewUpdateForm(true)}
                            className="bg-[#2B8C82] hover:bg-[#247a71]"
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            New Update
                          </Button>
                        ) : (
                          <div className="border rounded-lg p-4 bg-gray-50">
                            <h3 className="font-medium mb-3">Post New Update</h3>
                            <MentionTextarea
                              clientId={clientId}
                              placeholder="Write your update here... Use @ to mention users"
                              value={newUpdateText}
                              onChange={(e) => setNewUpdateText(e.target.value)}
                              className="mb-3 min-h-[100px]"
                            />
                            <div className="flex items-center justify-end">
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setShowNewUpdateForm(false);
                                    setNewUpdateText('');
                                  }}
                                  disabled={isPostingUpdate}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  onClick={postNewUpdate}
                                  disabled={isPostingUpdate || !newUpdateText.trim()}
                                  className="bg-[#2B8C82] hover:bg-[#247a71]"
                                >
                                  {isPostingUpdate ? (
                                    <>
                                      <Loader className="h-4 w-4 mr-2" />
                                      Posting...
                                    </>
                                  ) : (
                                    <>
                                      <Send className="h-4 w-4 mr-2" />
                                      Post Update
                                    </>
                                  )}
                                </Button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {updatesLoading ? (
                        <div className="flex items-center justify-center py-12">
                          <BrandLoader label="Loading updates" />
                        </div>
                      ) : updatesError ? (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription>{updatesError}</AlertDescription>
                        </Alert>
                      ) : updates.length === 0 ? (
                        <div className="text-center py-12 text-gray-500">
                          <MessageSquare className="h-12 w-12 mx-auto mb-4 text-gray-300" />
                          <p>No public updates found for this patient.</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {updates.map((update) => {
                            // Extract author name from text body if it contains "Update from:" pattern
                            let displayName = update.creator?.name || 'Unknown User';
                            let displayText = update.text_body || '';

                            // Check if text contains "📝 Update from: Name (Role)" pattern
                            const updateFromMatch = displayText.match(/📝\s*Update from:\s*([^(\n]+)(?:\s*\([^)]+\))?/i);
                            if (updateFromMatch) {
                              displayName = updateFromMatch[1].trim();
                              // Remove the "📝 Update from: Name (Role)" line from display text
                              displayText = displayText.replace(/📝\s*Update from:\s*[^\n]+\n?/i, '').trim();
                            }

                            // Also handle "@public" tag - remove it from display
                            displayText = displayText.replace(/@public\s*/gi, '').trim();

                            // If creator name is "CaseMovers" or similar system name, use extracted name
                            if (displayName !== 'Unknown User' && (update.creator?.name?.toLowerCase() === 'casemovers' || update.creator?.name?.toLowerCase() === 'system')) {
                              // displayName already set from text extraction
                            } else if (update.creator?.name && update.creator.name.toLowerCase() !== 'casemovers') {
                              displayName = update.creator.name;
                            }

                            return (
                            <div
                              key={update.id}
                              className="border rounded-lg p-4 bg-white hover:shadow-sm transition-shadow"
                            >
                              <div className="flex items-start gap-3">
                                <div className="h-10 w-10 rounded-full bg-[#2B8C82]/10 flex items-center justify-center flex-shrink-0">
                                  <User className="h-5 w-5 text-[#2B8C82]" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between mb-1">
                                    <div className="flex items-center gap-2">
                                      <p className="font-medium text-gray-900">
                                        {displayName}
                                      </p>
                                      {(update as any)._isCrossClient && (update as any)._clientName && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs bg-blue-50 text-blue-700 border border-blue-200">
                                          <Building2 className="h-2.5 w-2.5" />
                                          {(update as any)._clientName}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-sm text-gray-500">
                                      {formatDate(update.created_at)}
                                    </p>
                                  </div>
                                  <div className="text-gray-700 break-words">
                                    <UpdateBody text={displayText} />
                                  </div>

                                  {/* Reply button and replies section */}
                                  <div className="mt-3 pt-3 border-t">
                                    <div className="flex items-center gap-3">
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                          setReplyingToId(replyingToId === update.id ? null : update.id);
                                          setReplyText('');
                                        }}
                                        className="text-gray-600 hover:text-[#2B8C82]"
                                      >
                                        <Reply className="h-4 w-4 mr-1" />
                                        Reply
                                      </Button>
                                      {update.replies && update.replies.length > 0 && (
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={() => toggleReplies(update.id)}
                                          className="text-gray-600"
                                        >
                                          {expandedReplies.has(update.id) ? (
                                            <>
                                              <ChevronUp className="h-4 w-4 mr-1" />
                                              Hide {update.replies.length} {update.replies.length === 1 ? 'reply' : 'replies'}
                                            </>
                                          ) : (
                                            <>
                                              <ChevronDown className="h-4 w-4 mr-1" />
                                              Show {update.replies.length} {update.replies.length === 1 ? 'reply' : 'replies'}
                                            </>
                                          )}
                                        </Button>
                                      )}
                                    </div>

                                    {/* Reply Form */}
                                    {replyingToId === update.id && (
                                      <div className="mt-3 pl-4 border-l-2 border-[#2B8C82]/30">
                                        <MentionTextarea
                                          clientId={clientId}
                                          placeholder="Write your reply... Use @ to mention users"
                                          value={replyText}
                                          onChange={(e) => setReplyText(e.target.value)}
                                          className="mb-2 min-h-[80px]"
                                        />
                                        <div className="flex items-center justify-end">
                                          <div className="flex gap-2">
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              onClick={() => {
                                                setReplyingToId(null);
                                                setReplyText('');
                                              }}
                                              disabled={isPostingReply}
                                            >
                                              Cancel
                                            </Button>
                                            <Button
                                              size="sm"
                                              onClick={() => postReply(update.id)}
                                              disabled={isPostingReply || !replyText.trim()}
                                              className="bg-[#2B8C82] hover:bg-[#247a71]"
                                            >
                                              {isPostingReply ? (
                                                <>
                                                  <Loader className="h-4 w-4 mr-1" />
                                                  Posting...
                                                </>
                                              ) : (
                                                <>
                                                  <Send className="h-4 w-4 mr-1" />
                                                  Reply
                                                </>
                                              )}
                                            </Button>
                                          </div>
                                        </div>
                                      </div>
                                    )}

                                    {/* Replies List */}
                                    {expandedReplies.has(update.id) && update.replies && update.replies.length > 0 && (
                                      <div className="mt-3 space-y-3 pl-4 border-l-2 border-gray-200">
                                        {update.replies.map((reply) => {
                                          // Clean up reply text same as main updates
                                          let replyDisplayName = reply.creator?.name || 'Unknown User';
                                          let replyDisplayText = reply.text_body || '';

                                          const replyFromMatch = replyDisplayText.match(/📝\s*Update from:\s*([^(\n]+)(?:\s*\([^)]+\))?/i);
                                          if (replyFromMatch) {
                                            replyDisplayName = replyFromMatch[1].trim();
                                            replyDisplayText = replyDisplayText.replace(/📝\s*Update from:\s*[^\n]+\n?/i, '').trim();
                                          }
                                          replyDisplayText = replyDisplayText.replace(/@public\s*/gi, '').trim();

                                          if (replyDisplayName !== 'Unknown User' && (reply.creator?.name?.toLowerCase() === 'casemovers' || reply.creator?.name?.toLowerCase() === 'system')) {
                                            // replyDisplayName already set
                                          } else if (reply.creator?.name && reply.creator.name.toLowerCase() !== 'casemovers') {
                                            replyDisplayName = reply.creator.name;
                                          }

                                          return (
                                          <div key={reply.id} className="bg-gray-50 rounded-lg p-3">
                                            <div className="flex items-start gap-2">
                                              <div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0">
                                                <User className="h-4 w-4 text-gray-600" />
                                              </div>
                                              <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between mb-1">
                                                  <p className="font-medium text-sm text-gray-900">
                                                    {replyDisplayName}
                                                  </p>
                                                  <p className="text-xs text-gray-500">
                                                    {formatDate(reply.created_at)}
                                                  </p>
                                                </div>
                                                <div className="text-sm text-gray-700 break-words">
                                                  <UpdateBody text={replyDisplayText} />
                                                </div>
                                              </div>
                                            </div>
                                          </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                            );
                          })}
                        </div>
                      )}
                    </TabsContent>}
                  </Tabs>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}

          {/* Query Builder Modal */}
          {/* Edit Modal */}
          <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
            <DialogContent className="max-w-md sm:max-w-lg mx-4">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Pencil className="h-5 w-5" style={{ color: '#1A365D' }} />
                  Edit Item
                </DialogTitle>
                <DialogDescription>
                  {editingItem && (
                    <span>
                      Editing: <strong>{editingItem.name}</strong>
                      {editingBoard && (
                        <Badge variant="outline" className="ml-2">
                          {editingBoard.boardName}
                        </Badge>
                      )}
                    </span>
                  )}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-4 px-1 max-h-[60vh] overflow-y-auto">
                {editingBoard && getEditableModalColumns(editingBoard).map(columnId => {
                  const columnInfo = getColumnInfo(editingBoard, columnId);
                  if (!columnInfo) return null;

                  return (
                    <div key={columnId} className="space-y-2">
                      <Label htmlFor={columnId} className="text-sm font-medium flex items-center gap-2">
                        {columnInfo.title}
                        <Badge variant="outline" className="text-xs">
                          {columnInfo.type}
                        </Badge>
                      </Label>

                      {columnInfo.type === 'long_text' || (columnInfo.type === 'text' && (editFormData[columnId]?.length || 0) > 50) ? (
                        <Textarea
                          id={columnId}
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder={`Enter ${columnInfo.title}...`}
                          className="min-h-[100px]"
                        />
                      ) : columnInfo.type === 'status' ? (
                        (() => {
                          const labels = getColumnOptions(columnInfo);
                          return labels.length > 0 ? (
                            <Select
                              value={editFormData[columnId] || ''}
                              onValueChange={(value) => handleEditFieldChange(columnId, value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={`Select ${columnInfo.title}`} />
                              </SelectTrigger>
                              <SelectContent className="max-h-[300px]">
                                {labels.map((label: string) => (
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
                      ) : columnInfo.type === 'date' ? (
                        <Input
                          id={columnId}
                          type="date"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                        />
                      ) : columnInfo.type === 'checkbox' ? (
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
                      ) : columnInfo.type === 'numbers' || columnInfo.type === 'numeric' ? (
                        <Input
                          id={columnId}
                          type="number"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder={`Enter ${columnInfo.title}...`}
                        />
                      ) : columnInfo.type === 'email' ? (
                        <Input
                          id={columnId}
                          type="email"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder="email@example.com"
                        />
                      ) : columnInfo.type === 'phone' ? (
                        <Input
                          id={columnId}
                          type="tel"
                          value={editFormData[columnId] || ''}
                          onChange={(e) => handleEditFieldChange(columnId, e.target.value)}
                          placeholder="+1 (555) 123-4567"
                        />
                      ) : columnInfo.type === 'dropdown' ? (
                        (() => {
                          const labels = getDropdownLabels(columnInfo);
                          return labels.length > 0 ? (
                            <Select
                              value={editFormData[columnId] || ''}
                              onValueChange={(value) => handleEditFieldChange(columnId, value)}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder={`Select ${columnInfo.title}`} />
                              </SelectTrigger>
                              <SelectContent className="max-h-[300px]">
                                {labels.map((label: string) => (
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

                {editingBoard && (editingBoard.editableColumns?.length || 0) === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    <AlertCircle className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                    <p>No editable fields configured for this board.</p>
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
                  disabled={isSaving || !editingBoard || (editingBoard.editableColumns?.length || 0) === 0}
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
