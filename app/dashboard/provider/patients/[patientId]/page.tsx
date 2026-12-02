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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { MentionTextarea } from '@/components/ui/mention-textarea';
import { UpdateBody } from '@/components/ui/update-body';
import {
  User,
  ArrowLeft,
  FileText,
  AlertCircle,
  RefreshCw,
  Eye,
  MessageSquare,
  Plus,
  Send,
  Reply,
  ChevronDown,
  ChevronUp,
  ChevronRight,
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
  [key: string]: any;
}

interface BoardData {
  boardId: string;
  boardName: string;
  boardSlug: string;
  items: any[];
  columns: any[];
  searchableColumns?: string[];
  editableColumns?: string[];
  sumColumns?: string[];
  columnFormats?: Record<string, any>;
}

interface PatientDetails {
  patient: PatientData;
  relatedBoards: BoardData[];
}

interface PatientUpdate {
  id: string;
  text_body: string;
  created_at: string;
  creator: { id: string; name: string; } | null;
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

  const [loadedBoards, setLoadedBoards] = useState<Record<string, BoardData>>({});
  const [loadingBoard, setLoadingBoard] = useState<string | null>(null);

  // Resolved clientId from the API (for multi-client support)
  const [resolvedClientId, setResolvedClientId] = useState<string | null>(null);
  const [primaryClientName, setPrimaryClientName] = useState<string>('');
  // Cross-client matching state
  const [crossClientMatches, setCrossClientMatches] = useState<any[]>([]);
  const crossClientMatchesRef = useRef<any[]>([]);
  // Collapsed per-client groups in the multi-source grouped view (keyed by boardSlug -> Set of group names)
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, Set<string>>>({});

  const [updates, setUpdates] = useState<PatientUpdate[]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState<string | null>(null);
  const [updatesLoaded, setUpdatesLoaded] = useState(false);

  // Config-based tab visibility (default hidden - admin must enable)
  const [updatesEnabled, setUpdatesEnabled] = useState(false);
  const [timelineEnabled, setTimelineEnabled] = useState(false);
  const [tabsConfigChecked, setTabsConfigChecked] = useState(false);

  const [showNewUpdateForm, setShowNewUpdateForm] = useState(false);
  const [newUpdateText, setNewUpdateText] = useState('');
  const [isPostingUpdate, setIsPostingUpdate] = useState(false);


  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isPostingReply, setIsPostingReply] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set());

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

  const [boardSearchFilters, setBoardSearchFilters] = useState<Record<string, SearchFilter[]>>({});
  const [boardSearchQueries, setBoardSearchQueries] = useState<Record<string, string>>({});
  const [queryBuilderBoard, setQueryBuilderBoard] = useState<BoardData | null>(null);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [editingBoard, setEditingBoard] = useState<BoardData | null>(null);
  const [editFormData, setEditFormData] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // Inline cell editing (per board, keyed by boardSlug:itemId:columnId)
  const [activeCell, setActiveCell] = useState<{ boardSlug: string; itemId: string; columnId: string } | null>(null);
  const [savingCell, setSavingCell] = useState<string | null>(null);

  useEffect(() => { fetchPatientDetails(); }, [patientId, clientId]);

  // Check tabs config on page load
  useEffect(() => {
    const checkTabsConfig = async () => {
      try {
        // Check updates config
        const updatesUrl = clientId
          ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}&checkOnly=true`
          : `/api/stakeholder/patients/${patientId}/updates?checkOnly=true`;
        const updatesRes = await fetch(updatesUrl, { credentials: 'include' });
        if (updatesRes.ok) {
          const updatesData = await updatesRes.json();
          setUpdatesEnabled(updatesData.configEnabled !== false);
        }

        // Check timeline config
        const timelineUrl = clientId
          ? `/api/stakeholder/patients/${patientId}/events?clientId=${clientId}&checkOnly=true`
          : `/api/stakeholder/patients/${patientId}/events?checkOnly=true`;
        const timelineRes = await fetch(timelineUrl, { credentials: 'include' });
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

  useEffect(() => {
    if (activeTab === 'updates' && !updatesLoaded) fetchPatientUpdates();
  }, [activeTab, updatesLoaded]);

  useEffect(() => {
    if (activeTab && !['updates', 'overview', 'timeline'].includes(activeTab) && data?.relatedBoards) {
      const board = data.relatedBoards.find(b => b.boardSlug === activeTab);
      // Only fetch if this tab isn't already loaded and isn't being fetched right now.
      if (board && !loadedBoards[activeTab] && loadingBoard !== activeTab) fetchBoardData(activeTab);
    }
  }, [activeTab, data?.relatedBoards, loadedBoards, loadingBoard]);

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

  const fetchPatientDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      setLoadedBoards({});
      const url = clientId ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&lazy=true` : `/api/stakeholder/patients/${patientId}?lazy=true`;
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to fetch patient details'); }
      const result = await response.json();
      setData(result);
      // Store resolved clientId/name and cross-client matches for multi-client support
      setResolvedClientId(result.clientId ?? null);
      setPrimaryClientName(result.clientName || '');
      setCrossClientMatches(result.crossClientMatches || []);
      crossClientMatchesRef.current = result.crossClientMatches || [];
      if (!activeTab) setActiveTab(result.overviewConfig?.enabled ? 'overview' : (result.relatedBoards?.[0]?.boardSlug || 'overview'));
    } catch (err: any) { setError(err.message || 'Failed to load patient details'); } finally { setLoading(false); }
  };

  const fetchBoardData = async (boardSlug: string) => {
    try {
      setLoadingBoard(boardSlug);
      const url = clientId ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&board=${boardSlug}` : `/api/stakeholder/patients/${patientId}?board=${boardSlug}`;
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
                  // Preserve a tab-group member's own source label (e.g. Nashville MRI); only the
                  // cross board's OWN items get tagged with the cross client's name.
                  _clientName: item._clientName || cr.value.clientName,
                  _isCrossClient: true
                }))
              ],
              _crossClientColumns: {
                ...(mergedBoard._crossClientColumns || {}),
                ...(cr.value.board._crossClientColumns || {}),
                [cr.value.clientName]: cr.value.board.columns
              },
              _crossClientSumColumns: {
                ...(mergedBoard._crossClientSumColumns || {}),
                ...(cr.value.board._crossClientSumColumns || {}),
                [cr.value.clientName]: cr.value.board.sumColumns || []
              },
              _crossClientColumnFormats: {
                ...(mergedBoard._crossClientColumnFormats || {}),
                ...(cr.value.board._crossClientColumnFormats || {}),
                [cr.value.clientName]: cr.value.board.columnFormats || {}
              }
            };
          }
        }
      }

      if (mergedBoard) setLoadedBoards(prev => ({ ...prev, [boardSlug]: mergedBoard }));
    } catch (err: any) { toast.error(`Failed to load ${boardSlug}`); } finally { setLoadingBoard(null); }
  };

  // Silent background prefetch (no loading indicators, no toast errors)
  const prefetchBoardData = async (boardSlug: string) => {
    try {
      const url = clientId
        ? `/api/stakeholder/patients/${patientId}?clientId=${clientId}&board=${boardSlug}`
        : `/api/stakeholder/patients/${patientId}?board=${boardSlug}`;
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) return; // Silently fail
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
                  // Preserve a tab-group member's own source label (e.g. Nashville MRI); only the
                  // cross board's OWN items get tagged with the cross client's name.
                  _clientName: item._clientName || cr.value.clientName,
                  _isCrossClient: true
                }))
              ],
              _crossClientColumns: {
                ...(mergedBoard._crossClientColumns || {}),
                ...(cr.value.board._crossClientColumns || {}),
                [cr.value.clientName]: cr.value.board.columns
              },
              _crossClientSumColumns: {
                ...(mergedBoard._crossClientSumColumns || {}),
                ...(cr.value.board._crossClientSumColumns || {}),
                [cr.value.clientName]: cr.value.board.sumColumns || []
              },
              _crossClientColumnFormats: {
                ...(mergedBoard._crossClientColumnFormats || {}),
                ...(cr.value.board._crossClientColumnFormats || {}),
                [cr.value.clientName]: cr.value.board.columnFormats || {}
              }
            };
          }
        }
      }

      setLoadedBoards(prev => {
        // Don't overwrite if already loaded
        if (prev[boardSlug]) return prev;
        return { ...prev, [boardSlug]: mergedBoard };
      });
    } catch (err: any) {
      // Silent fail - no toast, no console error for background prefetch
      console.log(`[prefetch] Board ${boardSlug} prefetch skipped:`, err.message);
    }
  };

  const fetchPatientUpdates = async () => {
    try {
      setUpdatesLoading(true);
      setUpdatesError(null);
      const url = clientId ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}` : `/api/stakeholder/patients/${patientId}/updates`;
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to fetch updates'); }
      const result = await response.json();
      // Check if updates are disabled via config
      if (result.configEnabled === false) {
        setUpdatesEnabled(false);
        setUpdatesLoaded(true);
        return;
      }
      setUpdates(result.updates || []);
      setUpdatesLoaded(true);
    } catch (err: any) { setUpdatesError(err.message || 'Failed to load updates'); } finally { setUpdatesLoading(false); }
  };

  const handleRefresh = async () => { setRefreshing(true); await fetchPatientDetails(); if (activeTab === 'updates') { setUpdatesLoaded(false); await fetchPatientUpdates(); } setRefreshing(false); };

  const postNewUpdate = async () => {
    if (!newUpdateText.trim()) { toast.error('Please enter update text'); return; }
    try {
      setIsPostingUpdate(true);
      const url = clientId ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}` : `/api/stakeholder/patients/${patientId}/updates`;
      const response = await fetch(url, { method: 'POST', headers: csrfHeaders({ 'Content-Type': 'application/json' }), credentials: 'include', body: JSON.stringify({ text: newUpdateText.trim() }) });
      if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to post update'); }
      toast.success('Update posted successfully');
      setNewUpdateText(''); setShowNewUpdateForm(false); setUpdatesLoaded(false); await fetchPatientUpdates();
    } catch (err: any) { toast.error(err.message || 'Failed to post update'); } finally { setIsPostingUpdate(false); }
  };

  const postReply = async (updateId: string) => {
    if (!replyText.trim()) { toast.error('Please enter reply text'); return; }
    try {
      setIsPostingReply(true);
      const url = clientId ? `/api/stakeholder/patients/${patientId}/updates?clientId=${clientId}` : `/api/stakeholder/patients/${patientId}/updates`;
      const response = await fetch(url, { method: 'POST', headers: csrfHeaders({ 'Content-Type': 'application/json' }), credentials: 'include', body: JSON.stringify({ text: replyText.trim(), updateId }) });
      if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to post reply'); }
      toast.success('Reply posted successfully');
      setReplyText(''); setReplyingToId(null); setUpdatesLoaded(false); await fetchPatientUpdates();
    } catch (err: any) { toast.error(err.message || 'Failed to post reply'); } finally { setIsPostingReply(false); }
  };

  const toggleReplies = (updateId: string) => { setExpandedReplies(prev => { const newSet = new Set(prev); newSet.has(updateId) ? newSet.delete(updateId) : newSet.add(updateId); return newSet; }); };

  const formatDate = (dateString: string) => { try { return new Date(dateString).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return dateString; } };

  const toggleGroupCollapse = (boardSlug: string, groupName: string) => {
    setCollapsedGroups(prev => {
      const boardGroups = new Set(prev[boardSlug] || []);
      if (boardGroups.has(groupName)) {
        boardGroups.delete(groupName);
      } else {
        boardGroups.add(groupName);
      }
      return { ...prev, [boardSlug]: boardGroups };
    });
  };

  const getFilteredBoardItems = (board: BoardData) => {
    let items = board.items;
    const searchQuery = boardSearchQueries[board.boardSlug] || '';
    const filters = boardSearchFilters[board.boardSlug] || [];
    if (searchQuery) items = items.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()));
    if (filters.length > 0) items = applyFiltersToItems(items, filters);
    return items;
  };

  const getColumnInfo = (board: BoardData, columnId: string) => board.columns.find((c: any) => c.id === columnId);

  // Color palette for client/source name badges — every distinct source gets its own colour.
  const clientBadgeColors: { bg: string; text: string; border: string }[] = [
    { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
    { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
    { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
    { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
    { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
    { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
    { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
    { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
    { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
    { bg: 'bg-fuchsia-50', text: 'text-fuchsia-700', border: 'border-fuchsia-200' },
    { bg: 'bg-lime-50', text: 'text-lime-700', border: 'border-lime-200' },
    { bg: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-200' },
  ];

  const getClientBadgeColor = (clientName: string) => {
    // Stable ordered list: primary first, then cross-client names. Unknown source (e.g. a
    // tab-group board name) falls back to a stable hash so it still gets a distinct colour
    // instead of always colliding on the first palette slot.
    const allNames = [primaryClientName, ...crossClientMatches.map((m: any) => m.clientName)].filter(Boolean);
    const idx = allNames.indexOf(clientName);
    if (idx >= 0) return clientBadgeColors[idx % clientBadgeColors.length];
    const name = clientName || '';
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    const base = allNames.length % clientBadgeColors.length;
    return clientBadgeColors[(base + (h % Math.max(1, clientBadgeColors.length - allNames.length))) % clientBadgeColors.length];
  };

  // Build a mapping: primary column ID → cross-client column ID (matched by title)
  // Returns { [clientName]: { [primaryColId]: crossColId } }
  const buildCrossClientColumnMap = (board: BoardData): Record<string, Record<string, string>> => {
    const result: Record<string, Record<string, string>> = {};
    const crossCols = (board as any)._crossClientColumns;
    if (!crossCols) return result;

    // Build primary title → id lookup. Match by ORIGINAL Monday title (not the rename) so a
    // column renamed differently per client still pairs correctly across clients.
    const primaryTitleToId: Record<string, string> = {};
    for (const col of board.columns) {
      primaryTitleToId[((col as any)._originalTitle ?? col.title).toLowerCase().trim()] = col.id;
    }

    for (const [clientName, cols] of Object.entries(crossCols)) {
      const mapping: Record<string, string> = {};
      for (const col of (cols as any[])) {
        const title = (col._originalTitle ?? col.title).toLowerCase().trim();
        if (primaryTitleToId[title]) {
          // Map primary column ID → this cross-client column ID
          mapping[primaryTitleToId[title]] = col.id;
        }
      }
      result[clientName] = mapping;
    }
    return result;
  };

  // Resolve the actual column ID for an item (handles cross-client column mapping)
  const resolveColumnId = (item: any, primaryColumnId: string, crossColMap: Record<string, Record<string, string>>): string => {
    if (!item._isCrossClient || !item._clientName) return primaryColumnId;
    return crossColMap[item._clientName]?.[primaryColumnId] || primaryColumnId;
  };

  const getDropdownLabels = (column: any): string[] => {
    if (!column?.settings_str) return [];
    try { const settings = JSON.parse(column.settings_str); if (settings.labels) return Object.values(settings.labels).map((label: any) => typeof label === 'string' ? label : label?.name || String(label)); } catch (e) {}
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

  const boardHasEditableColumns = (board: BoardData): boolean => getEditableModalColumns(board).length > 0;

  const handleEditItem = (item: any, board: BoardData) => {
    setEditingItem(item); setEditingBoard(board);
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
    setEditFormData(initialData); setIsEditModalOpen(true);
  };

  const handleEditFieldChange = (columnId: string, value: string) => setEditFormData(prev => ({ ...prev, [columnId]: value }));

  const handleSaveEdit = async () => {
    if (!editingItem || !editingBoard) return;
    setIsSaving(true);
    try {
      const response = await fetch(`/api/stakeholder/items/${editingItem.id}`, { method: 'PUT', headers: csrfHeaders({ 'Content-Type': 'application/json' }), credentials: 'include', body: JSON.stringify({ boardSlug: editingBoard.boardSlug, columnValues: editFormData, clientId }) });
      if (!response.ok) { const errorData = await response.json(); throw new Error(errorData.error || 'Failed to update item'); }
      toast.success('Changes saved successfully!'); setIsEditModalOpen(false); setEditingItem(null); setEditingBoard(null); await fetchPatientDetails();
    } catch (err: any) { toast.error(err.message || 'Failed to save changes'); } finally { setIsSaving(false); }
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
          clientId,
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
  const renderColumnCell = (item: any, column: any, board: any, sumCols?: string[], crossColMap?: Record<string, Record<string, string>>, formatsOverride?: Record<string, any>) => {
    // Per-column display formatting (currency/date/etc.); cross-client/tab-group rows use their
    // own source board's formats via formatsOverride, others fall back to the board's formats.
    const fmtCfg = (formatsOverride || board?.columnFormats)?.[column.id];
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
          displayValue={formatCellDisplay(getColumnValue(item, column.id, sumCols, board, crossColMap), fmtCfg) as string}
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
        {formatCellDisplay(getColumnValue(item, column.id, sumCols, board, crossColMap), fmtCfg)}
      </td>
    );
  };

  const getColumnValue = (item: any, columnId: string, boardSumColumns?: string[], board?: any, crossColMap?: Record<string, Record<string, string>>) => {
    // For cross-client rows the column IDs differ; resolve to the real column id first.
    const resolvedColumnId = crossColMap ? resolveColumnId(item, columnId, crossColMap) : columnId;
    const columnValue = item.column_values?.find((cv: any) => cv.id === resolvedColumnId);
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
          columnId={resolvedColumnId}
          files={files}
          canManage={canManage}
          onChanged={() => board?.boardSlug && fetchBoardData(board.boardSlug)}
        />
      );
    }
    if (columnValue.type === 'board_relation' && columnValue.linked_items?.length > 0) return columnValue.linked_items.map((li: any) => li.name).join(', ');
    if (columnValue.type === 'checkbox') { if (columnValue.value && columnValue.value !== 'null') { try { const parsed = JSON.parse(columnValue.value); if (parsed.checked === 'true' || parsed.checked === true) return 'Yes'; } catch {} } return 'No'; }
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
      <Sidebar userRole="provider" />
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          {loading ? (
              <DashboardLoadingScreen steps={PATIENT_LOADING_STEPS} heading="Loading patient data" />
            ) : error ? (<Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>) : data ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => { if (typeof window !== 'undefined' && window.history.length > 1) router.back(); else router.push('/dashboard/provider'); }} className="mb-4"><ArrowLeft className="h-4 w-4 mr-2" />Back to Cases</Button>
              <Card className="mb-6">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="h-14 w-14 rounded-full bg-purple-100 flex items-center justify-center"><User className="h-7 w-7 text-purple-600" /></div>
                      <div>
                        <CardTitle className="text-2xl">{data.patient.name}</CardTitle>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm text-gray-600">
                          {(() => { const fields: { label: string; value: string }[] = []; Object.entries(data.patient).forEach(([key, value]) => { if (!value || value === 'null' || value === '') return; const keyLower = key.toLowerCase(); if (keyLower.includes('doi') || keyLower.includes('date_of_injury') || keyLower.includes('injury_date')) fields.push({ label: 'DOI', value: String(value) }); else if (keyLower.includes('dob') || keyLower.includes('date_of_birth')) fields.push({ label: 'DOB', value: String(value) }); else if (keyLower.includes('practice') || keyLower.includes('provider') || keyLower.includes('clinic')) fields.push({ label: 'Practice', value: String(value) }); else if (keyLower.includes('attorney') && !keyLower.includes('email')) fields.push({ label: 'Attorney', value: String(value) }); else if (keyLower.includes('status') && !keyLower.includes('sub')) fields.push({ label: 'Status', value: String(value) }); else if (keyLower.includes('phone')) fields.push({ label: 'Phone', value: String(value) }); }); return fields.map((field, idx) => (<span key={idx}><span className="text-gray-500">{field.label}:</span> <span className="font-medium text-gray-800">{field.value}</span></span>)); })()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {crossClientMatches.length > 0 && (
                        <Badge className="bg-blue-100 text-blue-800 flex items-center gap-1">
                          <Building2 className="h-3 w-3" />
                          Data from {[primaryClientName, ...crossClientMatches.map((m: any) => m.clientName)].filter(Boolean).join(', ')}
                        </Badge>
                      )}
                      <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>{refreshing ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}Refresh</Button>
                    </div>
                  </div>
                </CardHeader>
              </Card>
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
                      {(data as any).overviewConfig?.enabled && <TabsTrigger value="overview"><LayoutGrid className="h-4 w-4 mr-2" />Overview</TabsTrigger>}
                      {data.relatedBoards.map(boardMeta => { const loadedBoard = loadedBoards[boardMeta.boardSlug]; return (<TabsTrigger key={boardMeta.boardSlug} value={boardMeta.boardSlug}><FileText className="h-4 w-4 mr-2" />{boardMeta.boardName}{loadedBoard ? <Badge variant="secondary" className="ml-2">{loadedBoard.items.length}</Badge> : loadingBoard === boardMeta.boardSlug ? <Loader className="h-3 w-3 ml-2" /> : null}</TabsTrigger>); })}
                      {timelineEnabled && <TabsTrigger value="timeline"><Clock className="h-4 w-4 mr-2" />Timeline</TabsTrigger>}
                      {updatesEnabled && <TabsTrigger value="updates"><MessageSquare className="h-4 w-4 mr-2" />Updates{updatesLoaded && <Badge variant="secondary" className="ml-2">{updates.length}</Badge>}</TabsTrigger>}
                    </TabsList>
                    {(data as any).overviewConfig?.enabled && <TabsContent value="overview"><PatientOverview patient={data.patient} overviewConfig={(data as any).overviewConfig} editContext={(data as any).primaryBoard?.boardSlug ? { patientId, boardId: String((data as any).primaryBoard.boardId || ''), boardSlug: (data as any).primaryBoard.boardSlug, clientId: (data as any).clientId, editableColumns: (data as any).primaryBoard.editableColumns || [], columns: (data as any).primaryBoard.columns || [], editValues: (data.patient as any)?._editValues || {} } : null} onSaved={() => fetchPatientDetails()} /></TabsContent>}
                    {data.relatedBoards.map(boardMeta => {
                      const board = loadedBoards[boardMeta.boardSlug];
                      // Show the spinner only until the board object exists. Once it's loaded
                      // (even with 0 items, e.g. a Pure Pharmacy tab with count 0), render the
                      // table's own empty state instead of spinning on a background refetch.
                      if (!board) return (
                        <TabsContent key={boardMeta.boardSlug} value={boardMeta.boardSlug}>
                          <div className="flex items-center justify-center py-12">
                            <BrandLoader label={`Loading ${boardMeta.boardName}`} />
                          </div>
                        </TabsContent>
                      );
                      const filteredItems = getFilteredBoardItems(board);
                      const crossColMap = buildCrossClientColumnMap(board);
                      const hasSearchableColumns = (board.searchableColumns?.length || 0) > 0;
                      const currentFilters = boardSearchFilters[board.boardSlug] || [];
                      const currentSearch = boardSearchQueries[board.boardSlug] || '';

                      const boardHasFiles = hasFileColumns(board);
                      const boardSelected = selectedRows[board.boardSlug] || new Set();
                      const itemsWithFiles = board.items.filter(item => itemHasFiles(item, board.columns));
                      const allSelected = itemsWithFiles.length > 0 && boardSelected.size === itemsWithFiles.length;

                      return (
                        <TabsContent key={board.boardSlug} value={board.boardSlug}>
                          <div className="mb-4 space-y-3">
                            <div className="flex gap-2">
                              <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                                <Input placeholder="Search by name..." value={currentSearch} onChange={(e) => setBoardSearchQueries(prev => ({ ...prev, [board.boardSlug]: e.target.value }))} className="pl-10" />
                              </div>
                              {hasSearchableColumns && (
                                <Button variant="outline" onClick={() => setQueryBuilderBoard(board)} className={currentFilters.length > 0 ? 'border-orange-400 text-orange-600' : ''}>
                                  <SlidersHorizontal className="h-4 w-4 mr-2" />Advanced Search
                                  {currentFilters.length > 0 && <Badge className="ml-2 bg-orange-100 text-orange-700">{currentFilters.length}</Badge>}
                                </Button>
                              )}
                            </div>
                            {queryBuilderBoard?.boardSlug === board.boardSlug && (
                              <QueryBuilder
                                isOpen={true}
                                onClose={() => setQueryBuilderBoard(null)}
                                columns={board.columns}
                                searchableColumnIds={board.searchableColumns || []}
                                filters={currentFilters}
                                items={board.items}
                                sumColumns={board.sumColumns || []}
                                onApplyFilters={(filters) => setBoardSearchFilters(prev => ({ ...prev, [board.boardSlug]: filters }))}
                              />
                            )}
                            {currentFilters.length > 0 && (
                              <ActiveFilters
                                filters={currentFilters}
                                onRemoveFilter={(filterId) => setBoardSearchFilters(prev => ({ ...prev, [board.boardSlug]: (prev[board.boardSlug] || []).filter(f => f.id !== filterId) }))}
                                onClearAll={() => setBoardSearchFilters(prev => ({ ...prev, [board.boardSlug]: [] }))}
                                onEditFilters={() => setQueryBuilderBoard(board)}
                              />
                            )}
                          </div>
                          {(currentSearch || currentFilters.length > 0) && <div className="mb-2 text-sm text-gray-500">Showing {filteredItems.length} of {board.items.length} items</div>}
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
                          {(() => {
                            // Base the grouped-vs-flat decision on the FULL dataset, not the
                            // currently-filtered items — a search that hides the only cross-client
                            // item should not collapse the grouped view into a flat one.
                            const hasMultipleSources = board.items.some((item: any) => item._isCrossClient);

                            if (!hasMultipleSources) {
                              // Single source — one flat table, exactly as before.
                              return (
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
                                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item Name</th>
                                        {board.columns.map(column => <th key={column.id} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{column.title}</th>)}
                                        {boardHasEditableColumns(board) && <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>}
                                      </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                      {filteredItems.length === 0 ? (
                                        <tr>
                                          <td colSpan={board.columns.length + 1 + (boardHasEditableColumns(board) ? 1 : 0) + (boardHasFiles ? 1 : 0)} className="px-4 py-8 text-center text-gray-500">
                                            {currentSearch || currentFilters.length > 0 ? 'No items match your search criteria' : `No ${board.boardName.toLowerCase()} found`}
                                          </td>
                                        </tr>
                                      ) : filteredItems.map((item, index) => (
                                        <tr key={item.id} className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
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
                                              <span>{item.name}</span>
                                              {item._isCrossClient && item._clientName && (() => {
                                                const c = getClientBadgeColor(item._clientName);
                                                return (
                                                  <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium border ${c.bg} ${c.text} ${c.border}`}>
                                                    {item._clientName}
                                                  </span>
                                                );
                                              })()}
                                            </div>
                                          </td>
                                          {board.columns.map((column) => renderColumnCell(item, column, board, board.sumColumns, crossColMap))}
                                          {boardHasEditableColumns(board) && <td className="px-4 py-3 text-sm text-center"><Button variant="ghost" size="sm" onClick={() => handleEditItem(item, board)} className="hover:bg-blue-50" style={{ color: '#1A365D' }}><Pencil className="h-4 w-4 mr-1" />Edit</Button></td>}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              );
                            }

                            // Multi-source — group the FILTERED items by client, each group in its
                            // own collapsible section with its own table.
                            const groups: { name: string; items: any[]; columns: any[]; sumCols: string[]; columnFormats?: Record<string, any> }[] = [];
                            const primaryItems = filteredItems.filter((item: any) => !item._isCrossClient);
                            if (primaryItems.length > 0) {
                              groups.push({
                                name: primaryClientName || board.boardName,
                                items: primaryItems,
                                columns: board.columns,
                                sumCols: board.sumColumns || [],
                                columnFormats: (board as any).columnFormats || {}
                              });
                            }
                            const crossClientGroupMap: Record<string, any[]> = {};
                            for (const item of filteredItems) {
                              if (item._isCrossClient && item._clientName) {
                                if (!crossClientGroupMap[item._clientName]) crossClientGroupMap[item._clientName] = [];
                                crossClientGroupMap[item._clientName].push(item);
                              }
                            }
                            for (const [clientName, items] of Object.entries(crossClientGroupMap)) {
                              groups.push({
                                name: clientName,
                                items,
                                columns: (board as any)._crossClientColumns?.[clientName] || board.columns,
                                sumCols: (board as any)._crossClientSumColumns?.[clientName] || board.sumColumns || [],
                                columnFormats: (board as any)._crossClientColumnFormats?.[clientName] || (board as any).columnFormats || {}
                              });
                            }

                            if (filteredItems.length === 0 || groups.length === 0) {
                              return (
                                <div className="px-4 py-8 text-center text-gray-500">
                                  {currentSearch || currentFilters.length > 0 ? 'No items match your search criteria' : `No ${board.boardName.toLowerCase()} found`}
                                </div>
                              );
                            }

                            const boardCollapsed = collapsedGroups[board.boardSlug] || new Set<string>();

                            return (
                              <div className="space-y-3">
                                {groups.map((group) => {
                                  const isCollapsed = boardCollapsed.has(group.name);
                                  const groupHasFiles = group.items.some((item: any) => itemHasFiles(item, group.columns));
                                  return (
                                    <div key={group.name} className="border rounded-lg overflow-hidden">
                                      <div
                                        className="flex items-center gap-2 px-4 py-2.5 bg-gray-100 cursor-pointer hover:bg-gray-200 transition-colors select-none"
                                        onClick={() => toggleGroupCollapse(board.boardSlug, group.name)}
                                      >
                                        {isCollapsed ? (
                                          <ChevronRight className="h-4 w-4 text-gray-600 flex-shrink-0" />
                                        ) : (
                                          <ChevronDown className="h-4 w-4 text-gray-600 flex-shrink-0" />
                                        )}
                                        <Building2 className="h-4 w-4 text-gray-500 flex-shrink-0" />
                                        <span className="font-medium text-sm text-gray-800">{group.name}</span>
                                        <Badge variant="secondary" className="ml-1 text-xs">
                                          {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                                        </Badge>
                                      </div>
                                      {!isCollapsed && (
                                        <div className="overflow-auto max-h-[65vh]">
                                          <table className="w-full">
                                            <thead className="bg-gray-50 border-b sticky top-0 z-10">
                                              <tr>
                                                {groupHasFiles && (
                                                  <th className="px-3 py-3 w-10">
                                                    <Checkbox
                                                      checked={(() => {
                                                        const withFiles = group.items.filter(item => itemHasFiles(item, group.columns));
                                                        return withFiles.length > 0 && withFiles.every(item => boardSelected.has(item.id));
                                                      })()}
                                                      disabled={group.items.filter(item => itemHasFiles(item, group.columns)).length === 0}
                                                      onCheckedChange={() => {
                                                        const withFiles = group.items.filter(item => itemHasFiles(item, group.columns));
                                                        setSelectedRows(prev => {
                                                          const current = new Set(prev[board.boardSlug] || []);
                                                          const allGroupSelected = withFiles.every(item => current.has(item.id));
                                                          if (allGroupSelected) {
                                                            withFiles.forEach(item => current.delete(item.id));
                                                          } else {
                                                            withFiles.forEach(item => current.add(item.id));
                                                          }
                                                          return { ...prev, [board.boardSlug]: current };
                                                        });
                                                      }}
                                                    />
                                                  </th>
                                                )}
                                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Item Name</th>
                                                {group.columns.map((column: any) => <th key={column.id} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{column.title}</th>)}
                                                {boardHasEditableColumns(board) && <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>}
                                              </tr>
                                            </thead>
                                            <tbody className="bg-white divide-y divide-gray-200">
                                              {group.items.map((item: any, index: number) => (
                                                <tr key={item.id} className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                                  {groupHasFiles && (
                                                    <td className="px-3 py-3 w-10">
                                                      <Checkbox
                                                        checked={boardSelected.has(item.id)}
                                                        disabled={!itemHasFiles(item, group.columns)}
                                                        onCheckedChange={() => toggleRowSelection(board.boardSlug, item.id)}
                                                      />
                                                    </td>
                                                  )}
                                                  <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                                    <div className="flex items-center gap-2">
                                                      <span>{item.name}</span>
                                                      {(() => {
                                                        const clientLabel = item._isCrossClient ? item._clientName : primaryClientName;
                                                        if (!clientLabel) return null;
                                                        const c = getClientBadgeColor(clientLabel);
                                                        return (
                                                          <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium border ${c.bg} ${c.text} ${c.border}`}>
                                                            {clientLabel}
                                                          </span>
                                                        );
                                                      })()}
                                                    </div>
                                                  </td>
                                                  {/* group.columns already belong to this item's own client, so pass no crossColMap */}
                                                  {group.columns.map((column: any) => renderColumnCell(item, column, board, group.sumCols, undefined, group.columnFormats))}
                                                  {boardHasEditableColumns(board) && (
                                                    <td className="px-4 py-3 text-sm text-center">
                                                      {!item._isCrossClient && (
                                                        <Button variant="ghost" size="sm" onClick={() => handleEditItem(item, board)} className="hover:bg-blue-50" style={{ color: '#1A365D' }}>
                                                          <Pencil className="h-4 w-4 mr-1" />Edit
                                                        </Button>
                                                      )}
                                                    </td>
                                                  )}
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })()}
                        </TabsContent>
                      );
                    })}
                    {timelineEnabled && <TabsContent value="timeline" forceMount className="data-[state=inactive]:hidden"><CaseEventsTimeline patientId={patientId} clientId={clientId} onConfigDisabled={() => setTimelineEnabled(false)} crossClientMatches={crossClientMatches} primaryClientName={primaryClientName} isActive={activeTab === 'timeline'} /></TabsContent>}
                    {updatesEnabled && <TabsContent value="updates">
                      <div className="mb-6">{!showNewUpdateForm ? <Button onClick={() => setShowNewUpdateForm(true)} className="bg-[#2B8C82] hover:bg-[#247a71]"><Plus className="h-4 w-4 mr-2" />New Update</Button> : <div className="border rounded-lg p-4 bg-gray-50"><h3 className="font-medium mb-3">Post New Update</h3><MentionTextarea clientId={clientId} placeholder="Write your update here... Use @ to mention users" value={newUpdateText} onChange={(e) => setNewUpdateText(e.target.value)} className="mb-3 min-h-[100px]" /><div className="flex items-center justify-end"><div className="flex gap-2"><Button variant="outline" onClick={() => { setShowNewUpdateForm(false); setNewUpdateText(''); }} disabled={isPostingUpdate}>Cancel</Button><Button onClick={postNewUpdate} disabled={isPostingUpdate || !newUpdateText.trim()} className="bg-[#2B8C82] hover:bg-[#247a71]">{isPostingUpdate ? <><Loader className="h-4 w-4 mr-2" />Posting...</> : <><Send className="h-4 w-4 mr-2" />Post Update</>}</Button></div></div></div>}</div>
                      {updatesLoading ? <div className="flex items-center justify-center py-12"><BrandLoader /><span className="ml-2 text-gray-600">Loading updates...</span></div> : updatesError ? <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{updatesError}</AlertDescription></Alert> : updates.length === 0 ? <div className="text-center py-12 text-gray-500"><MessageSquare className="h-12 w-12 mx-auto mb-4 text-gray-300" /><p>No updates found for this patient.</p></div> : <div className="space-y-4">{updates.map((update) => { let displayName = update.creator?.name || 'Unknown User'; let displayText = update.text_body || ''; const updateFromMatch = displayText.match(/📝\s*Update from:\s*([^(\n]+)(?:\s*\([^)]+\))?/i); if (updateFromMatch) { displayName = updateFromMatch[1].trim(); displayText = displayText.replace(/📝\s*Update from:\s*[^\n]+\n?/i, '').trim(); } displayText = displayText.replace(/@public\s*/gi, '').trim(); if (update.creator?.name && update.creator.name.toLowerCase() !== 'casemovers' && update.creator.name.toLowerCase() !== 'system') displayName = update.creator.name; return (<div key={update.id} className="border rounded-lg p-4 bg-white hover:shadow-sm transition-shadow"><div className="flex items-start gap-3"><div className="h-10 w-10 rounded-full bg-[#2B8C82]/10 flex items-center justify-center flex-shrink-0"><User className="h-5 w-5 text-[#2B8C82]" /></div><div className="flex-1 min-w-0"><div className="flex items-center justify-between mb-1"><p className="font-medium text-gray-900">{displayName}</p><p className="text-sm text-gray-500">{formatDate(update.created_at)}</p></div><div className="text-gray-700 whitespace-pre-wrap break-words"><UpdateBody text={displayText} /></div><div className="mt-3 pt-3 border-t"><div className="flex items-center gap-3"><Button variant="ghost" size="sm" onClick={() => { setReplyingToId(replyingToId === update.id ? null : update.id); setReplyText(''); }} className="text-gray-600 hover:text-[#2B8C82]"><Reply className="h-4 w-4 mr-1" />Reply</Button>{update.replies && update.replies.length > 0 && <Button variant="ghost" size="sm" onClick={() => toggleReplies(update.id)} className="text-gray-600">{expandedReplies.has(update.id) ? <><ChevronUp className="h-4 w-4 mr-1" />Hide {update.replies.length} {update.replies.length === 1 ? 'reply' : 'replies'}</> : <><ChevronDown className="h-4 w-4 mr-1" />Show {update.replies.length} {update.replies.length === 1 ? 'reply' : 'replies'}</>}</Button>}</div>{replyingToId === update.id && <div className="mt-3 pl-4 border-l-2 border-[#2B8C82]/30"><MentionTextarea clientId={clientId} placeholder="Write your reply... Use @ to mention users" value={replyText} onChange={(e) => setReplyText(e.target.value)} className="mb-2 min-h-[80px]" /><div className="flex items-center justify-end"><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => { setReplyingToId(null); setReplyText(''); }} disabled={isPostingReply}>Cancel</Button><Button size="sm" onClick={() => postReply(update.id)} disabled={isPostingReply || !replyText.trim()} className="bg-[#2B8C82] hover:bg-[#247a71]">{isPostingReply ? <><Loader className="h-4 w-4 mr-1" />Posting...</> : <><Send className="h-4 w-4 mr-1" />Reply</>}</Button></div></div></div>}{expandedReplies.has(update.id) && update.replies && update.replies.length > 0 && <div className="mt-3 space-y-3 pl-4 border-l-2 border-gray-200">{update.replies.map((reply) => { let replyDisplayName = reply.creator?.name || 'Unknown User'; let replyDisplayText = reply.text_body || ''; const replyFromMatch = replyDisplayText.match(/📝\s*Update from:\s*([^(\n]+)(?:\s*\([^)]+\))?/i); if (replyFromMatch) { replyDisplayName = replyFromMatch[1].trim(); replyDisplayText = replyDisplayText.replace(/📝\s*Update from:\s*[^\n]+\n?/i, '').trim(); } replyDisplayText = replyDisplayText.replace(/@public\s*/gi, '').trim(); if (reply.creator?.name && reply.creator.name.toLowerCase() !== 'casemovers' && reply.creator.name.toLowerCase() !== 'system') replyDisplayName = reply.creator.name; return (<div key={reply.id} className="bg-gray-50 rounded-lg p-3"><div className="flex items-start gap-2"><div className="h-8 w-8 rounded-full bg-gray-200 flex items-center justify-center flex-shrink-0"><User className="h-4 w-4 text-gray-600" /></div><div className="flex-1 min-w-0"><div className="flex items-center justify-between mb-1"><p className="font-medium text-sm text-gray-900">{replyDisplayName}</p><p className="text-xs text-gray-500">{formatDate(reply.created_at)}</p></div><div className="text-sm text-gray-700 whitespace-pre-wrap break-words"><UpdateBody text={replyDisplayText} /></div></div></div></div>); })}</div>}</div></div></div></div>); })}</div>}
                    </TabsContent>}
                  </Tabs>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}
          <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}><DialogContent className="max-w-md sm:max-w-lg mx-4"><DialogHeader><DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" style={{ color: '#1A365D' }} />Edit Item</DialogTitle><DialogDescription>{editingItem && <span>Editing: <strong>{editingItem.name}</strong>{editingBoard && <Badge variant="outline" className="ml-2">{editingBoard.boardName}</Badge>}</span>}</DialogDescription></DialogHeader><div className="space-y-4 py-4 px-1 max-h-[60vh] overflow-y-auto">{editingBoard && getEditableModalColumns(editingBoard).map(columnId => { const columnInfo = getColumnInfo(editingBoard, columnId); if (!columnInfo) return null; return (<div key={columnId} className="space-y-2"><Label htmlFor={columnId} className="text-sm font-medium flex items-center gap-2">{columnInfo.title}<Badge variant="outline" className="text-xs">{columnInfo.type}</Badge></Label>{columnInfo.type === 'long_text' ? <Textarea id={columnId} value={editFormData[columnId] || ''} onChange={(e) => handleEditFieldChange(columnId, e.target.value)} placeholder={`Enter ${columnInfo.title}...`} className="min-h-[100px]" /> : columnInfo.type === 'status' ? (() => { const labels = getColumnOptions(columnInfo); return labels.length > 0 ? <Select value={editFormData[columnId] || ''} onValueChange={(value) => handleEditFieldChange(columnId, value)}><SelectTrigger><SelectValue placeholder={`Select ${columnInfo.title}`} /></SelectTrigger><SelectContent className="max-h-[300px]">{labels.map((label: string) => <SelectItem key={label} value={label}>{label}</SelectItem>)}</SelectContent></Select> : <Input id={columnId} value={editFormData[columnId] || ''} onChange={(e) => handleEditFieldChange(columnId, e.target.value)} placeholder={`Enter ${columnInfo.title}...`} />; })() : columnInfo.type === 'date' ? <Input id={columnId} type="date" value={editFormData[columnId] || ''} onChange={(e) => handleEditFieldChange(columnId, e.target.value)} /> : columnInfo.type === 'checkbox' ? <Select value={['v', 'Yes', 'true', '1'].includes(editFormData[columnId] || '') ? 'Yes' : 'No'} onValueChange={(value) => handleEditFieldChange(columnId, value)}><SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger><SelectContent><SelectItem value="Yes">Yes</SelectItem><SelectItem value="No">No</SelectItem></SelectContent></Select> : columnInfo.type === 'dropdown' ? (() => { const labels = getDropdownLabels(columnInfo); return labels.length > 0 ? <Select value={editFormData[columnId] || ''} onValueChange={(value) => handleEditFieldChange(columnId, value)}><SelectTrigger><SelectValue placeholder={`Select ${columnInfo.title}`} /></SelectTrigger><SelectContent className="max-h-[300px]">{labels.map((label: string) => <SelectItem key={label} value={label}>{label}</SelectItem>)}</SelectContent></Select> : <Input id={columnId} value={editFormData[columnId] || ''} onChange={(e) => handleEditFieldChange(columnId, e.target.value)} placeholder={`Enter ${columnInfo.title}...`} />; })() : <Input id={columnId} value={editFormData[columnId] || ''} onChange={(e) => handleEditFieldChange(columnId, e.target.value)} placeholder={`Enter ${columnInfo.title}...`} />}</div>); })}{editingBoard && getEditableModalColumns(editingBoard).length === 0 && <div className="text-center py-8 text-gray-500"><AlertCircle className="h-8 w-8 mx-auto mb-2 text-gray-400" /><p>No editable fields configured for this board.</p></div>}</div><DialogFooter className="gap-2"><Button variant="outline" onClick={() => setIsEditModalOpen(false)} disabled={isSaving}><X className="h-4 w-4 mr-1" />Cancel</Button><Button onClick={handleSaveEdit} disabled={isSaving || !editingBoard || (editingBoard && getEditableModalColumns(editingBoard).length === 0)} style={{ backgroundColor: '#1A365D' }} className="hover:opacity-90">{isSaving ? <><Loader className="h-4 w-4 mr-1" />Saving...</> : <><Save className="h-4 w-4 mr-1" />Save Changes</>}</Button></DialogFooter></DialogContent></Dialog>
        </main>
      </div>
    </div>
  );
}
