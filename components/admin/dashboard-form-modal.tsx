'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SecurityConditionsBuilder, type MatchGroup } from '@/components/admin/security-conditions-builder';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  Save,
  ArrowLeft,
  GripVertical,
  RefreshCw,
  AlertCircle,
  Pencil,
  Eye,
  Search,
  Filter,
  LayoutDashboard,
  Settings2,
  MessageSquare,
  Clock,
  Plus,
  X,
  Tag,
  User,
  FileText,
  Briefcase,
  DollarSign,
  Heart,
  Activity,
  Hash,
  Layers,
  Building2,
  MapPin,
  Shield,
  ChevronUp,
  ChevronDown,
  Trash2,
  Star,
  SlidersHorizontal,
  Paperclip,
  Lock,
  Upload
} from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { FieldFormatConfig, WidgetFilterRule, BoardExportConfig } from '@/lib/types/dashboard';
import { WidgetsConfigSection } from '@/components/admin/widgets/widgets-config-section';
import { FieldFormatPopover } from '@/components/admin/widgets/field-format-popover';
import type { AdminWidgetsConfig, BoardWithColumns } from '@/components/admin/widgets/widget-shared';
import { normalizeWidgetsConfig, serializeWidgetsConfig } from '@/lib/widgets/normalize';
import { SUM_COLUMN_ELIGIBLE_TYPES } from '@/lib/monday-column-kinds';
import { ExportSettingsSection } from '@/components/admin/export-settings-section';
import { DashboardLivePreview } from '@/components/admin/dashboard-live-preview';
import { cn } from '@/lib/utils';

import { Loader } from '@/components/ui/loader';
import dynamic from 'next/dynamic';
import { DropLine, DropZone, dragSource, dropTarget, placeInList, placeKey, useDnd, type DropPos } from '@/components/builder/dnd';
interface BoardColumn {
  id: string;
  name: string;
  type: string;
  settings?: {
    boardIds?: number[];
    [key: string]: any;
  };
}

interface MondayBoard {
  id: string;
  name: string;
  boardSlug?: string;
  columns: BoardColumn[];
}

// Updates configuration
interface UpdatesConfig {
  enabled: boolean;
  visibilityMode: 'all' | 'tagged_only';
  allowedTags: string[];
}

// Admin-defined extra field: any board column shown on the timeline card under a custom label.
interface TimelineCustomField {
  id: string;
  label: string;
  columnId: string;
}

// Timeline configuration (form version)
interface TimelineCardMapping {
  titleColumn?: string;
  dateColumn?: string;
  statusColumn?: string;
  chargesColumn?: string;
  categoryColumn?: string;
  billsColumn?: string;
  recordsColumn?: string;
  customFields?: TimelineCustomField[];
}

interface TimelineBoardFilter {
  rules: WidgetFilterRule[];
  logic?: 'and' | 'or';
}

interface TimelineFormConfig {
  enabled: boolean;
  showCaseCreated: boolean;
  showNotes: boolean;
  includeBoards: Record<string, boolean>;
  cardMappings?: Record<string, TimelineCardMapping>;
  boardFilters?: Record<string, TimelineBoardFilter>;
}

// Overview Tab Configuration
interface OverviewSection {
  id: string;
  title: string;
  icon: string;
  color: string;
  columns: string[];
  order: number;
  expanded?: boolean;
  // Optional per-field display filters, keyed by column key ("boardId:columnId").
  // A field's value only counts rows matching these rules (e.g. Total Charges sums
  // only appointments where "Patient Seen" is checked).
  columnFilters?: Record<string, { rules: WidgetFilterRule[]; logic?: 'and' | 'or' }>;
}

interface OverviewConfig {
  enabled: boolean;
  sections: OverviewSection[];
  // Admin rename per Overview field, keyed by "boardId:columnId". Overrides the board-level
  // column rename on the patient Overview tab.
  columnLabelsByKey?: Record<string, string>;
}

// Dashboard Widgets Configuration — types are shared with the renderer, the data route and the
// per-user settings pages (lib/types/dashboard.ts); the editor adds a UI-only `expanded` flag.
type WidgetsConfig = AdminWidgetsConfig;

interface DashboardFormData {
  name: string;
  description: string;
  userRole: string;
  subRole?: string | null;
  customSubRole?: string | null;
  selectedBoards: string[];
  boardConfigs: Record<string, string[]>;
  editableColumns: Record<string, string[]>;
  searchableColumns: Record<string, string[]>;
  sumColumns: Record<string, string[]>;
  fileColumns: Record<string, string[]>;                     // boardId -> file columns allowing add/delete
  exportConfigs: Record<string, BoardExportConfig>;          // boardId -> data export settings (CSV / Excel / PDF)
  boardLabels: Record<string, string>;                       // boardId -> custom board name
  columnLabels: Record<string, Record<string, string>>;      // boardId -> { colId: custom name }
  columnFormats: Record<string, Record<string, FieldFormatConfig>>; // boardId -> { colId: format config }
  boardFilters: Record<string, {
    filterType: string;
    filterColumnId: string;
    // For match_column_value (fixed filter: column equals a chosen value)
    filterValue?: string;
    // For match_item_via_relation
    relationColumnId?: string;
    linkedBoardId?: string;
    linkedBoardEmailColumnId?: string;
    // For mirror column: intermediate parent board hop
    isMirrorColumn?: boolean;
    mirrorRelationColumnId?: string; // The actual relation column on current board that the mirror uses
    parentBoardColumnId?: string;
    finalBoardId?: string;
    // For match_conditions (grouped multi-condition security filter)
    groups?: MatchGroup[];
  }>;
  cascadeFilters: Record<string, { fromBoardSlug: string; viaColumnId: string }>;
  tabGroups: Record<string, string>;   // boardId -> anchor board slug to merge this board's tab into
  showInSidebar: Record<string, boolean>;
  isPrimaryBoard: Record<string, boolean>;
  // NEW: Updates and Timeline configurations
  updatesConfig: UpdatesConfig;
  timelineConfig: TimelineFormConfig;
  // Overview Tab configuration per board
  overviewConfigs: Record<string, OverviewConfig>;
  // Dashboard Widgets configuration
  widgetsConfig: WidgetsConfig;
}

interface UserRole {
  id: string;
  name: string;
  icon: string;
}

interface DashboardFormModalProps {
  isEdit?: boolean;
  initialData?: DashboardFormData;
  clientBoards: MondayBoard[];
  clientId?: string;
  apiBasePath?: string; // e.g., '/api/admin', '/api/medical', '/api/company-admin'
  savingDashboard: boolean;
  onSave: (data: DashboardFormData) => void;
  onCancel: () => void;
  roles?: UserRole[];
  /** 'dialog' (default) renders inside a Dialog; 'page' renders as a full page with a sticky action bar. */
  variant?: 'dialog' | 'page';
  /** Page mode only: text for the back link (e.g. "Custom dashboards"). */
  backLabel?: string;
}

// Canvas mode (page builder only): react-grid-layout loads only when opened.
const WidgetCanvas = dynamic(() => import('@/components/admin/widgets/widget-canvas'), {
  ssr: false,
  loading: () => <div className="flex h-64 items-center justify-center"><Loader className="h-5 w-5 text-secondary-500" /></div>,
});

function PageShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}

const DEFAULT_USER_ROLES: UserRole[] = [
  { id: 'medical_practice', name: 'Medical Practice', icon: '🏥' },
  { id: 'internal_user', name: 'Internal User', icon: '👩‍💼' },
  { id: 'external_user', name: 'External User', icon: '👥' },
  { id: 'attorney', name: 'Attorney', icon: '⚖️' },
  { id: 'company_admin', name: 'Company Admin', icon: '👔' },
];

const DEFAULT_UPDATES_CONFIG: UpdatesConfig = {
  enabled: false,
  visibilityMode: 'all',
  allowedTags: []
};

const DEFAULT_TIMELINE_CONFIG: TimelineFormConfig = {
  enabled: false,
  showCaseCreated: true,
  showNotes: true,
  includeBoards: {},
  cardMappings: {},
  boardFilters: {}
};

const DEFAULT_WIDGETS_CONFIG: WidgetsConfig = {
  enabled: false,
  widgets: []
};

export const DashboardFormModal: React.FC<DashboardFormModalProps> = ({
  isEdit = false,
  initialData,
  clientBoards,
  clientId,
  apiBasePath = '/api/admin',
  savingDashboard,
  onSave,
  onCancel,
  roles = DEFAULT_USER_ROLES,
  variant = 'dialog',
  backLabel = 'Back',
}) => {
  const isPage = variant === 'page';
  const [formData, setFormData] = useState<DashboardFormData>(() => {
    if (initialData) {
      return {
        ...initialData,
        subRole: initialData.subRole || null,
        customSubRole: initialData.customSubRole || null,
        fileColumns: initialData.fileColumns || {},
        fileColumnGates: initialData.fileColumnGates || {},
        fileUploadStatusActions: initialData.fileUploadStatusActions || {},
        exportConfigs: initialData.exportConfigs || {},
        boardLabels: initialData.boardLabels || {},
        columnLabels: initialData.columnLabels || {},
        columnFormats: initialData.columnFormats || {},
        updatesConfig: {
          ...DEFAULT_UPDATES_CONFIG,
          ...(initialData.updatesConfig || {})
        },
        timelineConfig: {
          ...DEFAULT_TIMELINE_CONFIG,
          ...(initialData.timelineConfig || {}),
          includeBoards: initialData.timelineConfig?.includeBoards || {},
          cardMappings: initialData.timelineConfig?.cardMappings || {},
          boardFilters: initialData.timelineConfig?.boardFilters || {}
        },
        widgetsConfig: normalizeWidgetsConfig(initialData.widgetsConfig)
      };
    }
    return {
      name: '',
      description: '',
      userRole: '',
      subRole: null,
      customSubRole: null,
      selectedBoards: [],
      boardConfigs: {},
      editableColumns: {},
      searchableColumns: {},
      sumColumns: {},
      fileColumns: {},
      fileColumnGates: {},
      fileUploadStatusActions: {},
      exportConfigs: {},
      boardLabels: {},
      columnLabels: {},
      columnFormats: {},
      boardFilters: {},
      cascadeFilters: {},
      tabGroups: {},
      showInSidebar: {},
      isPrimaryBoard: {},
      updatesConfig: DEFAULT_UPDATES_CONFIG,
      timelineConfig: DEFAULT_TIMELINE_CONFIG,
      overviewConfigs: {},
      widgetsConfig: DEFAULT_WIDGETS_CONFIG
    };
  });

  // Live preview pane (what the end user gets). On by default on wide screens.
  const [showPreview, setShowPreview] = useState(false);
  // Page builder only: 'canvas' arranges the home page widgets on a full-width grid.
  const [view, setView] = useState<'form' | 'canvas'>('form');
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= (isPage ? 1024 : 1280)) setShowPreview(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // State for new tag input
  const [newTag, setNewTag] = useState('');

  // Column search state per board
  const [columnSearch, setColumnSearch] = useState<Record<string, string>>({});
  // Column search state for overview section fields
  const [overviewColumnSearch, setOverviewColumnSearch] = useState<Record<string, string>>({});

  // State for custom display roles (for "Others" sub-role)
  const [customRoleOptions, setCustomRoleOptions] = useState<string[]>([]);
  const [loadingCustomRoles, setLoadingCustomRoles] = useState(false);

  const fetchCustomDisplayRoles = useCallback(async () => {
    if (!clientId) return;
    setLoadingCustomRoles(true);
    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const url = apiBasePath === '/api/admin'
        ? `${apiBasePath}/external-users/display-roles?clientId=${clientId}`
        : `${apiBasePath}/external-users/display-roles`;

      const response = await fetch(url, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setCustomRoleOptions(data.displayRoles || []);
      }
    } catch (error) {
      console.error('Error fetching custom display roles:', error);
    } finally {
      setLoadingCustomRoles(false);
    }
  }, [clientId, apiBasePath]);

  // Fetch custom roles when subRole changes to 'other'
  useEffect(() => {
    if (formData.subRole === 'other') {
      fetchCustomDisplayRoles();
    }
  }, [formData.subRole, fetchCustomDisplayRoles]);

  // State for parent board columns (for mirror column intermediate step)
  const [parentBoardColumns, setParentBoardColumns] = useState<Record<string, {
    boardId: string;
    boardName: string;
    columns: BoardColumn[];
    loading: boolean;
  }>>({});

  // State for linked board columns (for match_item_via_relation filter)
  const [linkedBoardColumns, setLinkedBoardColumns] = useState<Record<string, {
    boardId: string;
    boardName: string;
    columns: BoardColumn[];
    loading: boolean;
  }>>({});

  // Extract selectable labels from a status/dropdown column's settings.
  // Returns [] for text/number columns (caller shows a free-text input instead).
  const getColumnLabels = (column?: BoardColumn): string[] => {
    const s: any = column?.settings;
    if (!s) return [];
    // status: { labels: { "0": "MoveDocs", "1": "Attorney" } }
    if (s.labels && !Array.isArray(s.labels) && typeof s.labels === 'object') {
      return Object.values(s.labels).filter((l): l is string => typeof l === 'string' && l.trim() !== '');
    }
    // dropdown: { labels: [{ id, name }] }
    if (Array.isArray(s.labels)) {
      return s.labels.map((l: any) => (typeof l === 'string' ? l : l?.name)).filter((n: any): n is string => typeof n === 'string' && n.trim() !== '');
    }
    return [];
  };

  // State for selectable VALUES of a board_relation/mirror filter column (linked board item
  // names), so admins can pick the Match Column Value from a dropdown instead of typing it.
  // Keyed by the linked board id.
  const [relationValueOptions, setRelationValueOptions] = useState<Record<string, {
    names: string[];
    loading: boolean;
  }>>({});

  // Fetch the selectable VALUES (linked board item names) for a board_relation filter column.
  // The /api/admin and /api/medical contexts expose the board-items endpoint; in other
  // contexts (e.g. /api/company-admin) the UI gracefully falls back to a free-text input.
  // '/api/preview-data/columns' = the new UI's live mode (items from the synced copy in AWS).
  const RELATION_VALUE_CONTEXTS = ['/api/admin', '/api/medical', '/api/preview-data/columns'];
  const fetchRelationValues = useCallback(async (linkedBoardId: string) => {
    if (!clientId || !linkedBoardId || !RELATION_VALUE_CONTEXTS.includes(apiBasePath)) return;
    // Skip if already loaded or in-flight
    setRelationValueOptions(prev => {
      if (prev[linkedBoardId]?.names?.length || prev[linkedBoardId]?.loading) return prev;
      return { ...prev, [linkedBoardId]: { names: [], loading: true } };
    });

    try {
      const response = await fetch(`${apiBasePath}/monday/board-items?clientId=${clientId}&boardId=${linkedBoardId}`, {
        credentials: 'include',
      });
      if (response.ok) {
        const data = await response.json();
        setRelationValueOptions(prev => ({
          ...prev,
          [linkedBoardId]: { names: data.names || [], loading: false },
        }));
      } else {
        setRelationValueOptions(prev => ({ ...prev, [linkedBoardId]: { names: [], loading: false } }));
      }
    } catch (error) {
      console.error('Error fetching relation values:', error);
      setRelationValueOptions(prev => ({ ...prev, [linkedBoardId]: { names: [], loading: false } }));
    }
  }, [clientId, apiBasePath]);

  // Auto-load selectable values for any board_relation Match-Column-Value filter in use
  // (covers existing saved configs and newly-picked filter columns).
  useEffect(() => {
    for (const [boardId, filter] of Object.entries(formData.boardFilters)) {
      const boardInfo = clientBoards.find(b => b.id === boardId);
      const preload = (columnId?: string) => {
        if (!columnId) return;
        const col = boardInfo?.columns?.find(c => c.id === columnId);
        if (col && (col.type === 'board_relation' || col.type === 'mirror') && col.settings?.boardIds?.length) {
          fetchRelationValues(String(col.settings.boardIds[0]));
        }
      };
      if (filter?.filterType === 'match_column_value') preload(filter?.filterColumnId);
      if (filter?.filterType === 'match_conditions') {
        for (const g of (filter?.groups || [])) {
          for (const c of (g.conditions || [])) preload(c.columnId);
        }
      }
    }
  }, [formData.boardFilters, clientBoards, fetchRelationValues]);

  // Fetch columns for a linked board
  const fetchLinkedBoardColumns = async (boardId: string, linkedBoardId: string) => {
    if (!clientId || !linkedBoardId) return;

    // Set loading state
    setLinkedBoardColumns(prev => ({
      ...prev,
      [boardId]: { boardId: linkedBoardId, boardName: '', columns: [], loading: true }
    }));

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`${apiBasePath}/monday/columns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId,
          boardIds: [linkedBoardId]
        })
      });

      if (response.ok) {
        const data = await response.json();
        const boardData = data.columns?.[linkedBoardId];
        if (boardData) {
          setLinkedBoardColumns(prev => ({
            ...prev,
            [boardId]: {
              boardId: linkedBoardId,
              boardName: boardData.boardName || `Board ${linkedBoardId}`,
              columns: boardData.columns?.map((col: any) => ({
                id: col.id,
                name: col.title || col.name,
                type: col.type,
                settings: col.settings
              })) || [],
              loading: false
            }
          }));
        }
      } else {
        setLinkedBoardColumns(prev => ({
          ...prev,
          [boardId]: { ...prev[boardId], loading: false }
        }));
      }
    } catch (error) {
      console.error('Error fetching linked board columns:', error);
      setLinkedBoardColumns(prev => ({
        ...prev,
        [boardId]: { ...prev[boardId], loading: false }
      }));
    }
  };

  // Fetch columns for the parent board (mirror intermediate step)
  const fetchParentBoardColumns = async (boardId: string, parentBoardId: string) => {
    if (!clientId || !parentBoardId) return;

    setParentBoardColumns(prev => ({
      ...prev,
      [boardId]: { boardId: parentBoardId, boardName: '', columns: [], loading: true }
    }));

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`${apiBasePath}/monday/columns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId,
          boardIds: [parentBoardId]
        })
      });

      if (response.ok) {
        const data = await response.json();
        const boardData = data.columns?.[parentBoardId];
        if (boardData) {
          setParentBoardColumns(prev => ({
            ...prev,
            [boardId]: {
              boardId: parentBoardId,
              boardName: boardData.boardName || `Board ${parentBoardId}`,
              columns: boardData.columns?.map((col: any) => ({
                id: col.id,
                name: col.title || col.name,
                type: col.type,
                settings: col.settings
              })) || [],
              loading: false
            }
          }));
        }
      } else {
        setParentBoardColumns(prev => ({
          ...prev,
          [boardId]: { ...prev[boardId], loading: false }
        }));
      }
    } catch (error) {
      console.error('Error fetching parent board columns:', error);
      setParentBoardColumns(prev => ({
        ...prev,
        [boardId]: { ...prev[boardId], loading: false }
      }));
    }
  };

  // Handle parent board column selection (mirror intermediate step)
  const handleParentBoardColumnSelect = (boardId: string, parentColumnId: string) => {
    const parentColumns = parentBoardColumns[boardId]?.columns || [];
    const selectedCol = parentColumns.find(c => c.id === parentColumnId);
    const finalBoardId = selectedCol?.settings?.boardIds?.[0]?.toString() || '';

    setFormData({
      ...formData,
      boardFilters: {
        ...formData.boardFilters,
        [boardId]: {
          ...formData.boardFilters[boardId],
          parentBoardColumnId: parentColumnId,
          finalBoardId: finalBoardId,
          linkedBoardEmailColumnId: '' // Reset match column
        }
      }
    });

    // Fetch the final board's columns
    if (finalBoardId) {
      fetchLinkedBoardColumns(boardId, finalBoardId);
    }
  };

  // Handle relation column selection - auto-fetch linked board columns
  const handleRelationColumnSelect = (boardId: string, columnId: string, board: MondayBoard) => {
    const column = board.columns.find(c => c.id === columnId);
    const isMirror = column?.type === 'mirror';

    if (isMirror) {
      // Mirror columns: extract parent board ID from displayed_linked_columns
      const displayedLinkedColumns = column?.settings?.displayed_linked_columns;
      let parentBoardId: string | undefined;
      if (displayedLinkedColumns && typeof displayedLinkedColumns === 'object') {
        const boardIds = Object.keys(displayedLinkedColumns);
        if (boardIds.length > 0) {
          parentBoardId = boardIds[0];
        }
      }

      // Extract the underlying relation column on current board (from mirror's relation_column setting)
      let mirrorRelationColumnId: string | undefined;
      const relationColumnSetting = column?.settings?.relation_column;
      if (relationColumnSetting && typeof relationColumnSetting === 'object') {
        mirrorRelationColumnId = Object.keys(relationColumnSetting)[0];
      }

      setFormData({
        ...formData,
        boardFilters: {
          ...formData.boardFilters,
          [boardId]: {
            ...formData.boardFilters[boardId],
            relationColumnId: columnId,
            isMirrorColumn: true,
            mirrorRelationColumnId: mirrorRelationColumnId || '',
            linkedBoardId: parentBoardId || '',
            parentBoardColumnId: '',
            finalBoardId: '',
            linkedBoardEmailColumnId: ''
          }
        }
      });

      // Fetch parent board columns for intermediate selection
      if (parentBoardId) {
        fetchParentBoardColumns(boardId, parentBoardId);
      }
    } else {
      // board_relation columns: direct link
      const linkedBoardId = column?.settings?.boardIds?.[0]?.toString();

      setFormData({
        ...formData,
        boardFilters: {
          ...formData.boardFilters,
          [boardId]: {
            ...formData.boardFilters[boardId],
            relationColumnId: columnId,
            isMirrorColumn: false,
            linkedBoardId: linkedBoardId || '',
            parentBoardColumnId: '',
            finalBoardId: '',
            linkedBoardEmailColumnId: ''
          }
        }
      });

      // Fetch linked board columns directly
      if (linkedBoardId) {
        fetchLinkedBoardColumns(boardId, linkedBoardId);
      }
    }
  };

  // Re-fetch linked/parent board columns when opening form with existing filter data
  useEffect(() => {
    if (!clientId || !initialData?.boardFilters) return;

    Object.entries(initialData.boardFilters).forEach(([boardId, filter]) => {
      if (filter.filterType !== 'match_item_via_relation') return;

      if (filter.isMirrorColumn) {
        // Mirror: fetch parent board columns, then final board columns
        if (filter.linkedBoardId) {
          fetchParentBoardColumns(boardId, filter.linkedBoardId);
        }
        if (filter.finalBoardId) {
          fetchLinkedBoardColumns(boardId, filter.finalBoardId);
        }
      } else {
        // Direct relation: fetch linked board columns
        if (filter.linkedBoardId) {
          fetchLinkedBoardColumns(boardId, filter.linkedBoardId);
        }
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, initialData]);

  const handleBoardSelection = (boardId: string, checked: boolean) => {
    if (checked) {
      setFormData({
        ...formData,
        selectedBoards: [...formData.selectedBoards, boardId],
        boardConfigs: {
          ...formData.boardConfigs,
          [boardId]: []
        },
        editableColumns: {
          ...formData.editableColumns,
          [boardId]: []
        },
        searchableColumns: {
          ...formData.searchableColumns,
          [boardId]: []
        },
        sumColumns: {
          ...formData.sumColumns,
          [boardId]: []
        },
        fileColumns: {
          ...formData.fileColumns,
          [boardId]: []
        },
        showInSidebar: {
          ...formData.showInSidebar,
          [boardId]: true
        },
        isPrimaryBoard: {
          ...formData.isPrimaryBoard,
          [boardId]: false
        },
        timelineConfig: {
          ...formData.timelineConfig,
          includeBoards: {
            ...(formData.timelineConfig?.includeBoards || {}),
            [boardId]: false // Default to not included in timeline
          }
        }
      });
    } else {
      const { [boardId]: removedConfig, ...restConfigs } = formData.boardConfigs;
      const { [boardId]: removedEditable, ...restEditable } = formData.editableColumns;
      const { [boardId]: removedSearchable, ...restSearchable } = formData.searchableColumns;
      const { [boardId]: removedSum, ...restSum } = formData.sumColumns;
      const { [boardId]: removedFile, ...restFile } = formData.fileColumns;
      const { [boardId]: removedShowInSidebar, ...restShowInSidebar } = formData.showInSidebar;
      const { [boardId]: removedPrimary, ...restPrimary } = formData.isPrimaryBoard;
      const { [boardId]: removedTimeline, ...restTimeline } = formData.timelineConfig?.includeBoards || {};
      const { [boardId]: removedMapping, ...restMappings } = formData.timelineConfig?.cardMappings || {};
      const { [boardId]: removedFilter, ...restFilters } = formData.timelineConfig?.boardFilters || {};
      setFormData({
        ...formData,
        selectedBoards: formData.selectedBoards.filter(id => id !== boardId),
        boardConfigs: restConfigs,
        editableColumns: restEditable,
        searchableColumns: restSearchable,
        sumColumns: restSum,
        fileColumns: restFile,
        showInSidebar: restShowInSidebar,
        isPrimaryBoard: restPrimary,
        timelineConfig: {
          ...formData.timelineConfig,
          includeBoards: restTimeline,
          cardMappings: restMappings,
          boardFilters: restFilters
        }
      });
    }
  };

  // Rename: set custom display name for a board (cosmetic only)
  const handleBoardLabelChange = (boardId: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      boardLabels: { ...prev.boardLabels, [boardId]: value }
    }));
  };

  // Rename: set custom display name for a single (visible) column (cosmetic only)
  const handleColumnLabelChange = (boardId: string, columnId: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      columnLabels: {
        ...prev.columnLabels,
        [boardId]: { ...(prev.columnLabels[boardId] || {}), [columnId]: value }
      }
    }));
  };

  // Format: merge a partial format config for a single (visible) column (cosmetic only)
  const handleColumnFormatChange = (boardId: string, columnId: string, patch: Partial<FieldFormatConfig>) => {
    setFormData(prev => {
      const boardFormats = prev.columnFormats[boardId] || {};
      const current = boardFormats[columnId] || {};
      return {
        ...prev,
        columnFormats: {
          ...prev.columnFormats,
          [boardId]: { ...boardFormats, [columnId]: { ...current, ...patch } }
        }
      };
    });
  };

  const handleColumnSelection = (boardId: string, columnId: string, checked: boolean) => {
    const currentColumns = formData.boardConfigs[boardId] || [];
    const currentEditable = formData.editableColumns[boardId] || [];
    const currentSearchable = formData.searchableColumns[boardId] || [];
    const currentSum = formData.sumColumns[boardId] || [];
    const currentFile = formData.fileColumns[boardId] || [];
    const currentExport = formData.exportConfigs?.[boardId];

    if (checked) {
      setFormData({
        ...formData,
        boardConfigs: {
          ...formData.boardConfigs,
          [boardId]: [...currentColumns, columnId]
        }
      });
    } else {
      setFormData({
        ...formData,
        boardConfigs: {
          ...formData.boardConfigs,
          [boardId]: currentColumns.filter(id => id !== columnId)
        },
        editableColumns: {
          ...formData.editableColumns,
          [boardId]: currentEditable.filter(id => id !== columnId)
        },
        searchableColumns: {
          ...formData.searchableColumns,
          [boardId]: currentSearchable.filter(id => id !== columnId)
        },
        sumColumns: {
          ...formData.sumColumns,
          [boardId]: currentSum.filter(id => id !== columnId)
        },
        fileColumns: {
          ...formData.fileColumns,
          [boardId]: currentFile.filter(id => id !== columnId)
        },
        // A hidden column is never exportable, so it has no business on the export deny-list.
        ...(currentExport ? {
          exportConfigs: {
            ...formData.exportConfigs,
            [boardId]: { ...currentExport, excludedColumns: currentExport.excludedColumns.filter(id => id !== columnId) }
          }
        } : {})
      });
    }
  };

  // Reorder a visible column within the board's ordered visibleColumns array. The end-user
  // board table renders columns in this array order (see boards API routes).
  const handleMoveVisibleColumn = (boardId: string, columnId: string, direction: 'up' | 'down') => {
    const cols = [...(formData.boardConfigs[boardId] || [])];
    const index = cols.indexOf(columnId);
    if (index === -1) return;
    const swapWith = direction === 'up' ? index - 1 : index + 1;
    if (swapWith < 0 || swapWith >= cols.length) return;
    [cols[index], cols[swapWith]] = [cols[swapWith], cols[index]];
    setFormData({
      ...formData,
      boardConfigs: { ...formData.boardConfigs, [boardId]: cols }
    });
  };

  const handleEditableColumnSelection = (boardId: string, columnId: string, checked: boolean) => {
    const currentEditable = formData.editableColumns[boardId] || [];
    setFormData({
      ...formData,
      editableColumns: {
        ...formData.editableColumns,
        [boardId]: checked
          ? [...currentEditable, columnId]
          : currentEditable.filter(id => id !== columnId)
      }
    });
  };

  const handleSearchableColumnSelection = (boardId: string, columnId: string, checked: boolean) => {
    const currentSearchable = formData.searchableColumns[boardId] || [];
    setFormData({
      ...formData,
      searchableColumns: {
        ...formData.searchableColumns,
        [boardId]: checked
          ? [...currentSearchable, columnId]
          : currentSearchable.filter(id => id !== columnId)
      }
    });
  };

  const handleSumColumnSelection = (boardId: string, columnId: string, checked: boolean) => {
    const currentSum = formData.sumColumns[boardId] || [];
    setFormData({
      ...formData,
      sumColumns: {
        ...formData.sumColumns,
        [boardId]: checked
          ? [...currentSum, columnId]
          : currentSum.filter(id => id !== columnId)
      }
    });
  };

  const handleFileColumnSelection = (boardId: string, columnId: string, checked: boolean) => {
    const currentFile = formData.fileColumns[boardId] || [];
    setFormData({
      ...formData,
      fileColumns: {
        ...formData.fileColumns,
        [boardId]: checked
          ? [...currentFile, columnId]
          : currentFile.filter(id => id !== columnId)
      }
    });
  };

  // Set (or clear) a conditional visibility gate for a file column. Passing gate=null
  // removes the gate. A gate hides the file column's files (display + download) unless the
  // chosen status column equals one of requiredValues on that item.
  const setFileColumnGate = (
    boardId: string,
    fileColumnId: string,
    gate: { gateColumnId: string; requiredValues: string[] } | null
  ) => {
    const boardGates = { ...(formData.fileColumnGates[boardId] || {}) };
    // Persist as soon as a gate column is chosen (even with no required values yet) so the
    // value picker can render. Gates with an empty requiredValues list are dropped at SAVE
    // time (treated as "no gate"). Passing null / empty gateColumnId clears the gate.
    if (gate && gate.gateColumnId) {
      boardGates[fileColumnId] = gate;
    } else {
      delete boardGates[fileColumnId];
    }
    setFormData({
      ...formData,
      fileColumnGates: {
        ...formData.fileColumnGates,
        [boardId]: boardGates,
      },
    });
  };

  // Set (or clear) an on-upload status action for a file column. Passing action=null (or an
  // empty status column) removes it. Applied by the upload route after a successful upload.
  const setFileUploadStatusAction = (
    boardId: string,
    fileColumnId: string,
    action: { statusColumnId: string; statusValue: string } | null
  ) => {
    const boardActions = { ...(formData.fileUploadStatusActions[boardId] || {}) };
    if (action && action.statusColumnId) {
      boardActions[fileColumnId] = action;
    } else {
      delete boardActions[fileColumnId];
    }
    setFormData({
      ...formData,
      fileUploadStatusActions: {
        ...formData.fileUploadStatusActions,
        [boardId]: boardActions,
      },
    });
  };

  const rolesRequiringSubRole = ['internal_user', 'external_user'];

  const handleSave = () => {
    if (rolesRequiringSubRole.includes(formData.userRole) && !formData.subRole) {
      return; // Prevent save without sub-role
    }
    if (formData.subRole === 'other' && !formData.customSubRole?.trim()) {
      return; // Prevent save without custom role name
    }
    onSave({ ...formData, widgetsConfig: serializeWidgetsConfig(formData.widgetsConfig) });
  };

  // Add a new tag
  const handleAddTag = () => {
    if (!newTag.trim()) return;

    let tagToAdd = newTag.trim();
    // Ensure tag starts with @
    if (!tagToAdd.startsWith('@')) {
      tagToAdd = '@' + tagToAdd;
    }

    // Don't add duplicates
    if (formData.updatesConfig.allowedTags.includes(tagToAdd)) {
      setNewTag('');
      return;
    }

    setFormData({
      ...formData,
      updatesConfig: {
        ...formData.updatesConfig,
        allowedTags: [...formData.updatesConfig.allowedTags, tagToAdd]
      }
    });
    setNewTag('');
  };

  // Remove a tag
  const handleRemoveTag = (tag: string) => {
    setFormData({
      ...formData,
      updatesConfig: {
        ...formData.updatesConfig,
        allowedTags: formData.updatesConfig.allowedTags.filter(t => t !== tag)
      }
    });
  };

  // Overview Tab icon/color mappings
  const OVERVIEW_ICON_OPTIONS: { value: string; label: string; icon: any }[] = [
    { value: 'user', label: 'Person', icon: User },
    { value: 'file-text', label: 'Document', icon: FileText },
    { value: 'briefcase', label: 'Briefcase', icon: Briefcase },
    { value: 'building2', label: 'Building', icon: Building2 },
    { value: 'dollar-sign', label: 'Dollar', icon: DollarSign },
    { value: 'heart', label: 'Heart', icon: Heart },
    { value: 'activity', label: 'Activity', icon: Activity },
    { value: 'shield', label: 'Shield', icon: Shield },
    { value: 'clock', label: 'Clock', icon: Clock },
    { value: 'hash', label: 'Hash', icon: Hash },
    { value: 'layers', label: 'Layers', icon: Layers },
    { value: 'mail', label: 'Mail', icon: MapPin },
  ];

  const OVERVIEW_COLOR_OPTIONS = [
    { value: 'blue', bg: 'bg-blue-100', text: 'text-blue-600', label: 'Blue' },
    { value: 'purple', bg: 'bg-purple-100', text: 'text-purple-600', label: 'Purple' },
    { value: 'amber', bg: 'bg-amber-100', text: 'text-amber-600', label: 'Amber' },
    { value: 'teal', bg: 'bg-teal-100', text: 'text-teal-600', label: 'Teal' },
    { value: 'green', bg: 'bg-green-100', text: 'text-green-600', label: 'Green' },
    { value: 'red', bg: 'bg-red-100', text: 'text-red-600', label: 'Red' },
    { value: 'orange', bg: 'bg-orange-100', text: 'text-orange-600', label: 'Orange' },
    { value: 'indigo', bg: 'bg-indigo-100', text: 'text-indigo-600', label: 'Indigo' },
  ];

  const getOverviewIcon = (iconName: string) => {
    return OVERVIEW_ICON_OPTIONS.find(o => o.value === iconName)?.icon || FileText;
  };

  const getOverviewColor = (colorName: string) => {
    return OVERVIEW_COLOR_OPTIONS.find(o => o.value === colorName) || OVERVIEW_COLOR_OPTIONS[0];
  };

  // Overview config handlers (global, not per-board)
  const overviewConfig = formData.overviewConfigs['_global'] || { enabled: false, sections: [] };

  const setOverviewConfig = (config: OverviewConfig) => {
    setFormData({
      ...formData,
      overviewConfigs: { ...formData.overviewConfigs, '_global': config }
    });
  };

  const handleAddOverviewSection = () => {
    const newSection: OverviewSection = {
      id: `section-${Date.now()}`,
      title: '',
      icon: 'file-text',
      color: OVERVIEW_COLOR_OPTIONS[overviewConfig.sections.length % OVERVIEW_COLOR_OPTIONS.length].value,
      columns: [],
      order: overviewConfig.sections.length,
      expanded: true
    };
    setOverviewConfig({ ...overviewConfig, sections: [...overviewConfig.sections, newSection] });
  };

  const handleRemoveOverviewSection = (sectionId: string) => {
    setOverviewConfig({ ...overviewConfig, sections: overviewConfig.sections.filter(s => s.id !== sectionId) });
  };

  const handleUpdateOverviewSection = (sectionId: string, field: string, value: any) => {
    setOverviewConfig({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s =>
        s.id === sectionId ? { ...s, [field]: value } : s
      )
    });
  };

  const handleToggleOverviewColumn = (sectionId: string, columnKey: string) => {
    setOverviewConfig({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s => {
        if (s.id !== sectionId) return s;
        const removing = s.columns.includes(columnKey);
        const cols = removing
          ? s.columns.filter(id => id !== columnKey)
          : [...s.columns, columnKey];
        // Drop any field filters for a column that's being removed.
        let columnFilters = s.columnFilters;
        if (removing && columnFilters && columnFilters[columnKey]) {
          const { [columnKey]: _removed, ...rest } = columnFilters;
          columnFilters = rest;
        }
        return { ...s, columns: cols, columnFilters };
      })
    });
  };

  // Rename an Overview field (keyed by "boardId:columnId"); overrides the board-level rename.
  const handleSetOverviewFieldLabel = (columnKey: string, value: string) => {
    const labels = { ...(overviewConfig.columnLabelsByKey || {}) };
    if (value.trim()) labels[columnKey] = value;
    else delete labels[columnKey];
    setOverviewConfig({ ...overviewConfig, columnLabelsByKey: labels });
  };

  // Drag and drop: place a visible column at a position (adds it if it was not visible yet).
  const dnd = useDnd();
  const placeVisibleColumn = (boardId: string, columnId: string, targetId: string | null, pos: DropPos) => {
    setFormData({
      ...formData,
      boardConfigs: { ...formData.boardConfigs, [boardId]: placeKey(formData.boardConfigs[boardId] || [], columnId, targetId, pos) },
    });
  };
  const placeOverviewColumn = (sectionId: string, columnKey: string, targetKey: string, pos: DropPos) => {
    setOverviewConfig({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s => (s.id === sectionId ? { ...s, columns: placeKey(s.columns, columnKey, targetKey, pos) } : s)),
    });
  };

  // Drag a whole Overview section to a new position. The patient page sorts sections by `order`.
  const placeOverviewSection = (sectionId: string, targetId: string, pos: DropPos) => {
    const moving = overviewConfig.sections.find(s => s.id === sectionId);
    if (!moving || sectionId === targetId) return;
    setOverviewConfig({
      ...overviewConfig,
      sections: placeInList(overviewConfig.sections, moving, targetId, pos).map((s, i) => ({ ...s, order: i })),
    });
  };

  // Reorder a field within its section (controls the order shown on the Overview tab).
  const handleMoveOverviewColumn = (sectionId: string, columnKey: string, direction: 'up' | 'down') => {
    setOverviewConfig({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s => {
        if (s.id !== sectionId) return s;
        const cols = [...s.columns];
        const idx = cols.indexOf(columnKey);
        if (idx === -1) return s;
        const swap = direction === 'up' ? idx - 1 : idx + 1;
        if (swap < 0 || swap >= cols.length) return s;
        [cols[idx], cols[swap]] = [cols[swap], cols[idx]];
        return { ...s, columns: cols };
      })
    });
  };

  // --- Overview per-field filter handlers (keyed by "boardId:columnId") ---
  const getOverviewFieldFilter = (section: OverviewSection, columnKey: string) =>
    section.columnFilters?.[columnKey] || { rules: [] as WidgetFilterRule[], logic: 'and' as const };

  const setOverviewFieldFilter = (sectionId: string, columnKey: string, next: { rules: WidgetFilterRule[]; logic?: 'and' | 'or' }) => {
    setOverviewConfig({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s => {
        if (s.id !== sectionId) return s;
        const columnFilters = { ...(s.columnFilters || {}) };
        if (!next.rules || next.rules.length === 0) {
          delete columnFilters[columnKey];
        } else {
          columnFilters[columnKey] = next;
        }
        return { ...s, columnFilters };
      })
    });
  };

  const handleAddOverviewFieldFilter = (section: OverviewSection, columnKey: string) => {
    const current = getOverviewFieldFilter(section, columnKey);
    setOverviewFieldFilter(section.id, columnKey, {
      ...current,
      rules: [...current.rules, { columnId: '', operator: 'equals', value: '' }]
    });
  };

  const handleRemoveOverviewFieldFilter = (section: OverviewSection, columnKey: string, ruleIdx: number) => {
    const current = getOverviewFieldFilter(section, columnKey);
    const rules = [...current.rules];
    rules.splice(ruleIdx, 1);
    setOverviewFieldFilter(section.id, columnKey, { ...current, rules });
  };

  const handleUpdateOverviewFieldFilter = (section: OverviewSection, columnKey: string, ruleIdx: number, update: Partial<WidgetFilterRule>) => {
    const current = getOverviewFieldFilter(section, columnKey);
    const rules = [...current.rules];
    rules[ruleIdx] = { ...rules[ruleIdx], ...update };
    setOverviewFieldFilter(section.id, columnKey, { ...current, rules });
  };

  const handleSetOverviewFieldFilterLogic = (section: OverviewSection, columnKey: string, logic: 'and' | 'or') => {
    const current = getOverviewFieldFilter(section, columnKey);
    setOverviewFieldFilter(section.id, columnKey, { ...current, logic });
  };

  const handleMoveOverviewSection = (sectionId: string, direction: 'up' | 'down') => {
    const sections = [...overviewConfig.sections];
    const index = sections.findIndex(s => s.id === sectionId);
    if (direction === 'up' && index > 0) {
      [sections[index - 1], sections[index]] = [sections[index], sections[index - 1]];
    } else if (direction === 'down' && index < sections.length - 1) {
      [sections[index + 1], sections[index]] = [sections[index], sections[index + 1]];
    }
    setOverviewConfig({ ...overviewConfig, sections });
  };

  // Get all columns from all selected boards, grouped by board
  const getSelectedBoardsWithColumns = () => {
    return formData.selectedBoards
      .map(boardId => {
        const board = clientBoards.find(b => b.id === boardId);
        if (!board) return null;
        return { boardId: board.id, boardName: board.name, boardSlug: board.boardSlug || board.id, columns: board.columns };
      })
      .filter(Boolean) as { boardId: string; boardName: string; boardSlug: string; columns: BoardColumn[] }[];
  };

  // Widget config: the state lives in formData; the editor section (components/admin/widgets/*)
  // receives a functional updater so no handler ever closes over a stale form.
  const widgetsConfig = formData.widgetsConfig || DEFAULT_WIDGETS_CONFIG;
  const updateWidgetsConfig = useCallback((updater: (prev: WidgetsConfig) => WidgetsConfig) => {
    setFormData(prev => ({ ...prev, widgetsConfig: updater(prev.widgetsConfig || DEFAULT_WIDGETS_CONFIG) }));
  }, []);
  const widgetBoards = useMemo<BoardWithColumns[]>(() => formData.selectedBoards
    .map(boardId => {
      const board = clientBoards.find(b => b.id === boardId);
      if (!board) return null;
      return {
        boardId: board.id,
        boardName: board.name,
        boardSlug: board.boardSlug || board.id,
        columns: board.columns,
        visibleColumns: formData.boardConfigs[board.id] || [],
      };
    })
    .filter(Boolean) as BoardWithColumns[], [formData.selectedBoards, formData.boardConfigs, clientBoards]);
  const allWidgetBoards = useMemo<BoardWithColumns[]>(() => clientBoards.map(b => ({
    boardId: b.id, boardName: b.name, boardSlug: b.boardSlug || b.id, columns: b.columns,
  })), [clientBoards]);

  // --- Timeline per-board filter handlers ---
  const getTimelineBoardFilter = (boardId: string): TimelineBoardFilter => {
    return formData.timelineConfig?.boardFilters?.[boardId] || { rules: [], logic: 'and' };
  };

  const setTimelineBoardFilter = (boardId: string, next: TimelineBoardFilter) => {
    setFormData({
      ...formData,
      timelineConfig: {
        ...formData.timelineConfig,
        boardFilters: {
          ...(formData.timelineConfig?.boardFilters || {}),
          [boardId]: next
        }
      }
    });
  };

  const handleAddTimelineFilter = (boardId: string) => {
    const current = getTimelineBoardFilter(boardId);
    setTimelineBoardFilter(boardId, {
      ...current,
      rules: [...current.rules, { columnId: '', operator: 'equals', value: '' }]
    });
  };

  const handleRemoveTimelineFilter = (boardId: string, ruleIndex: number) => {
    const current = getTimelineBoardFilter(boardId);
    const rules = [...current.rules];
    rules.splice(ruleIndex, 1);
    setTimelineBoardFilter(boardId, { ...current, rules });
  };

  const handleUpdateTimelineFilter = (boardId: string, ruleIndex: number, update: Partial<WidgetFilterRule>) => {
    const current = getTimelineBoardFilter(boardId);
    const rules = [...current.rules];
    rules[ruleIndex] = { ...rules[ruleIndex], ...update };
    setTimelineBoardFilter(boardId, { ...current, rules });
  };

  const handleSetTimelineFilterLogic = (boardId: string, logic: 'and' | 'or') => {
    const current = getTimelineBoardFilter(boardId);
    setTimelineBoardFilter(boardId, { ...current, logic });
  };

  // --- Board display filter handlers (show only matching rows on the board) ---
  const getBoardDisplayFilter = (boardId: string): TimelineBoardFilter =>
    (formData.displayFilters as any)?.[boardId] || { rules: [], logic: 'and' };
  const setBoardDisplayFilter = (boardId: string, next: TimelineBoardFilter) => {
    setFormData({
      ...formData,
      displayFilters: { ...((formData.displayFilters as any) || {}), [boardId]: next }
    });
  };
  const handleAddBoardDisplayFilter = (boardId: string) => {
    const current = getBoardDisplayFilter(boardId);
    setBoardDisplayFilter(boardId, { ...current, rules: [...current.rules, { columnId: '', operator: 'equals', value: '' }] });
  };
  const handleRemoveBoardDisplayFilter = (boardId: string, idx: number) => {
    const current = getBoardDisplayFilter(boardId);
    const rules = [...current.rules]; rules.splice(idx, 1);
    setBoardDisplayFilter(boardId, { ...current, rules });
  };
  const handleUpdateBoardDisplayFilter = (boardId: string, idx: number, update: Partial<WidgetFilterRule>) => {
    const current = getBoardDisplayFilter(boardId);
    const rules = [...current.rules]; rules[idx] = { ...rules[idx], ...update };
    setBoardDisplayFilter(boardId, { ...current, rules });
  };

  const saveDisabled = savingDashboard || (rolesRequiringSubRole.includes(formData.userRole) && !formData.subRole) || (formData.subRole === 'other' && !formData.customSubRole?.trim());
  const Shell = isPage ? PageShell : DialogContent;

  return (
    <Shell className={isPage
      ? 'w-full'
      : cn("max-h-[92vh] overflow-hidden transition-[max-width] duration-300", showPreview ? "max-w-[min(1480px,96vw)]" : "max-w-4xl")}>
      {isPage ? (
        <div className="sticky top-16 z-20 -mx-6 -mt-6 mb-6 border-b bg-background/90 px-6 py-3 backdrop-blur lg:-mx-8 lg:-mt-8 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={savingDashboard} className="-ml-2 shrink-0">
                <ArrowLeft className="h-4 w-4" /> {backLabel}
              </Button>
              <div className="h-6 w-px bg-border" />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold leading-tight">
                  {formData.name?.trim() || (isEdit ? 'Edit dashboard' : 'New dashboard')}
                </h1>
                <p className="truncate text-xs text-muted-foreground">
                  {isEdit ? 'Edit dashboard configuration' : 'Create custom dashboard'} · Choose which Monday.com boards and columns each role sees
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden rounded-lg border bg-card p-0.5 lg:flex" role="tablist" aria-label="Builder view">
                {([['form', 'Settings', Settings2], ['canvas', 'Canvas', LayoutDashboard]] as const).map(([id, label, Icon]) => (
                  <Button key={id} type="button" role="tab" aria-selected={view === id} size="sm" variant={view === id ? 'secondary' : 'ghost'} className="h-8" onClick={() => setView(id)}>
                    <Icon className="h-4 w-4" /> {label}
                  </Button>
                ))}
              </div>
              {view === 'form' && (
              <Button type="button" variant={showPreview ? 'secondary' : 'outline'} size="sm" onClick={() => setShowPreview(v => !v)} className="hidden lg:inline-flex">
                <Eye className="h-4 w-4" />
                {showPreview ? 'Hide preview' : 'Show preview'}
              </Button>
              )}
              <Button variant="outline" size="sm" onClick={onCancel} disabled={savingDashboard}>Cancel</Button>
              <Button size="sm" onClick={handleSave} disabled={saveDisabled}>
                {savingDashboard ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {savingDashboard ? 'Saving...' : (isEdit ? 'Update' : 'Create')} Dashboard
              </Button>
            </div>
          </div>
        </div>
      ) : (
      <DialogHeader className="pr-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <DialogTitle>{isEdit ? 'Edit Dashboard Configuration' : 'Create Custom Dashboard'}</DialogTitle>
            <DialogDescription>
              Configure which Monday.com boards and columns are visible for specific user roles
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant={showPreview ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowPreview(v => !v)}
            className="hidden lg:inline-flex"
          >
            <Eye className="h-4 w-4" />
            {showPreview ? 'Hide preview' : 'Show preview'}
          </Button>
        </div>
      </DialogHeader>
      )}

      {isPage && view === 'canvas' ? (
        <WidgetCanvas
          value={widgetsConfig}
          onChange={updateWidgetsConfig}
          boards={widgetBoards}
          allBoards={allWidgetBoards}
          colLabel={(boardId, colId) => (formData.columnLabels?.[boardId]?.[colId] || '').trim()}
        />
      ) : (
      <div className={cn(showPreview && "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]", isPage && showPreview && "gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]")}>
      <div className={isPage ? "min-w-0" : "overflow-y-auto max-h-[calc(92vh-190px)] pr-4"}>
        <div className="space-y-6">
          {/* Basic Info */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="dashboardName">Dashboard Name <span className="text-red-500">*</span></Label>
              <Input
                id="dashboardName"
                placeholder="e.g., Medical Practice Dashboard"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="dashboardDesc">Description</Label>
              <Input
                id="dashboardDesc"
                placeholder="Brief description of this dashboard"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div>
              <Label htmlFor="userRole">User Role <span className="text-red-500">*</span></Label>
              <Select value={formData.userRole} onValueChange={(value) => {
                const keepSubRole = rolesRequiringSubRole.includes(value);
                // Clear 'other' subRole if switching to internal_user (others only applies to external_user)
                const newSubRole = keepSubRole ? (value === 'internal_user' && formData.subRole === 'other' ? null : formData.subRole) : null;
                setFormData({ ...formData, userRole: value, subRole: newSubRole, customSubRole: keepSubRole && newSubRole === 'other' ? formData.customSubRole : null });
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Select user role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map(role => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.icon} {role.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {rolesRequiringSubRole.includes(formData.userRole) && (
              <div>
                <Label htmlFor="subRole">Sub-Role <span className="text-red-500">*</span></Label>
                <Select value={formData.subRole || ''} onValueChange={(value) => setFormData({ ...formData, subRole: value, customSubRole: value === 'other' ? formData.customSubRole : null })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select sub-role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="provider">Provider</SelectItem>
                    <SelectItem value="non-provider">Non-Provider</SelectItem>
                    {formData.userRole === 'external_user' && (
                      <SelectItem value="other">Others</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}

            {formData.subRole === 'other' && (
              <div>
                <Label htmlFor="customSubRole">Specify Role <span className="text-red-500">*</span></Label>
                {loadingCustomRoles ? (
                  <div className="h-10 flex items-center text-sm text-gray-500">
                    <Loader className="h-4 w-4 mr-2" />
                    Loading roles...
                  </div>
                ) : customRoleOptions.length > 0 ? (
                  <Select value={formData.customSubRole || ''} onValueChange={(value) => setFormData({ ...formData, customSubRole: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select custom role" />
                    </SelectTrigger>
                    <SelectContent>
                      {customRoleOptions.map(role => (
                        <SelectItem key={role} value={role}>{role}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <p className="text-sm text-amber-600 italic mt-1">
                    No custom roles found. Invite external users with custom roles first.
                  </p>
                )}
              </div>
            )}
          </div>

          <Separator />

          {/* Updates Configuration Section */}
          <Card className="border-purple-200 bg-purple-50/50">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-purple-600" />
                  <CardTitle className="text-base">Updates Configuration</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600">Enable Updates</Label>
                  <Switch
                    checked={formData.updatesConfig.enabled}
                    onCheckedChange={(checked) => setFormData({
                      ...formData,
                      updatesConfig: { ...formData.updatesConfig, enabled: checked }
                    })}
                  />
                </div>
              </div>
              <CardDescription>
                Control which updates this user type can see. If disabled, Updates tab will be hidden.
              </CardDescription>
            </CardHeader>

            {formData.updatesConfig.enabled && (
              <CardContent className="space-y-4">
                {/* Visibility Mode */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Visibility Mode</Label>
                  <Select
                    value={formData.updatesConfig.visibilityMode}
                    onValueChange={(value: 'all' | 'tagged_only') => setFormData({
                      ...formData,
                      updatesConfig: { ...formData.updatesConfig, visibilityMode: value }
                    })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Updates - Show all updates</SelectItem>
                      <SelectItem value="tagged_only">Tagged Only - Show only updates with specific tags</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Tags Section - Only show when tagged_only is selected */}
                {formData.updatesConfig.visibilityMode === 'tagged_only' && (
                  <div className="space-y-3">
                    <Label className="text-sm font-medium">Allowed Tags</Label>
                    <p className="text-xs text-gray-500">
                      Only updates containing these tags will be visible to this user type.
                    </p>

                    {/* Add new tag */}
                    <div className="flex gap-2">
                      <Input
                        placeholder="Enter tag (e.g., @public)"
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        className="flex-1"
                      />
                      <Button type="button" size="sm" onClick={handleAddTag}>
                        <Plus className="h-4 w-4 mr-1" />
                        Add Tag
                      </Button>
                    </div>

                    {/* Display current tags */}
                    <div className="flex flex-wrap gap-2">
                      {formData.updatesConfig.allowedTags.map(tag => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="px-3 py-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                        >
                          <Tag className="h-3 w-3 mr-1" />
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="ml-2 hover:text-purple-900"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                      {formData.updatesConfig.allowedTags.length === 0 && (
                        <p className="text-xs text-amber-600 italic">
                          No tags added. Add at least one tag for users to see any updates.
                        </p>
                      )}
                    </div>

                    {/* Quick add common tags */}
                    <div className="flex items-center gap-2 pt-2">
                      <span className="text-xs text-gray-500">Quick add:</span>
                      {['@public', '@internal', '@provider', '@attorney'].map(quickTag => (
                        !formData.updatesConfig.allowedTags.includes(quickTag) && (
                          <Button
                            key={quickTag}
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-6 text-xs"
                            onClick={() => {
                              setFormData({
                                ...formData,
                                updatesConfig: {
                                  ...formData.updatesConfig,
                                  allowedTags: [...formData.updatesConfig.allowedTags, quickTag]
                                }
                              });
                            }}
                          >
                            {quickTag}
                          </Button>
                        )
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            )}
          </Card>

          <Separator />

          {/* Timeline Configuration Section */}
          <Card className="border-blue-200 bg-blue-50/50">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  <CardTitle className="text-base">Timeline Configuration</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600">Enable Timeline</Label>
                  <Switch
                    checked={formData.timelineConfig.enabled}
                    onCheckedChange={(checked) => setFormData({
                      ...formData,
                      timelineConfig: { ...formData.timelineConfig, enabled: checked }
                    })}
                  />
                </div>
              </div>
              <CardDescription>
                Control what appears in the timeline for this user type. If disabled, Timeline tab will be hidden.
              </CardDescription>
            </CardHeader>

            {formData.timelineConfig.enabled && (
              <CardContent className="space-y-4">
                {/* Timeline Options */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">Show in Timeline</Label>

                  <div className="space-y-2 p-3 bg-white rounded-lg border">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={formData.timelineConfig.showCaseCreated}
                          onCheckedChange={(checked) => setFormData({
                            ...formData,
                            timelineConfig: { ...formData.timelineConfig, showCaseCreated: checked as boolean }
                          })}
                        />
                        <Label className="text-sm cursor-pointer">Case Created Milestone</Label>
                      </div>
                      <Badge variant="outline" className="text-xs">Milestone</Badge>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={formData.timelineConfig.showNotes}
                          onCheckedChange={(checked) => setFormData({
                            ...formData,
                            timelineConfig: { ...formData.timelineConfig, showNotes: checked as boolean }
                          })}
                        />
                        <Label className="text-sm cursor-pointer">Notes/Updates</Label>
                      </div>
                      <Badge variant="outline" className="text-xs">Activity</Badge>
                    </div>
                  </div>
                </div>

                {/* Board Timeline Inclusion */}
                {formData.selectedBoards.length > 0 && (
                  <div className="space-y-3">
                    <Label className="text-sm font-medium">Include Board Data in Timeline</Label>
                    <p className="text-xs text-gray-500">
                      Select which boards' items should appear as events in the timeline, then configure what each card shows.
                    </p>

                    <div className="space-y-2">
                      {formData.selectedBoards.map(boardId => {
                        const board = clientBoards.find(b => b.id === boardId);
                        if (!board) return null;
                        const isIncluded = formData.timelineConfig?.includeBoards?.[boardId] || false;
                        const mapping = formData.timelineConfig?.cardMappings?.[boardId] || {};

                        const updateCardMapping = (field: keyof TimelineCardMapping, value: string) => {
                          setFormData({
                            ...formData,
                            timelineConfig: {
                              ...formData.timelineConfig,
                              cardMappings: {
                                ...(formData.timelineConfig?.cardMappings || {}),
                                [boardId]: {
                                  ...(formData.timelineConfig?.cardMappings?.[boardId] || {}),
                                  [field]: value || undefined
                                }
                              }
                            }
                          });
                        };

                        // Admin-defined custom fields (label + any board column)
                        const customFields = mapping.customFields || [];
                        const setCustomFields = (next: TimelineCustomField[]) => {
                          setFormData({
                            ...formData,
                            timelineConfig: {
                              ...formData.timelineConfig,
                              cardMappings: {
                                ...(formData.timelineConfig?.cardMappings || {}),
                                [boardId]: {
                                  ...(formData.timelineConfig?.cardMappings?.[boardId] || {}),
                                  customFields: next
                                }
                              }
                            }
                          });
                        };
                        const addCustomField = () => setCustomFields([...customFields, { id: `cf-${Date.now()}`, label: '', columnId: '' }]);
                        const updateCustomField = (id: string, patch: Partial<TimelineCustomField>) =>
                          setCustomFields(customFields.map(cf => cf.id === id ? { ...cf, ...patch } : cf));
                        const removeCustomField = (id: string) => setCustomFields(customFields.filter(cf => cf.id !== id));

                        return (
                          <div key={boardId} className="bg-white rounded-lg border overflow-hidden">
                            {/* Board toggle header */}
                            <div className="flex items-center justify-between p-3">
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  checked={isIncluded}
                                  onCheckedChange={(checked) => setFormData({
                                    ...formData,
                                    timelineConfig: {
                                      ...formData.timelineConfig,
                                      includeBoards: {
                                        ...(formData.timelineConfig?.includeBoards || {}),
                                        [boardId]: checked as boolean
                                      }
                                    }
                                  })}
                                />
                                <Label className="text-sm cursor-pointer font-medium">{board.name}</Label>
                              </div>
                              <Badge variant={isIncluded ? "default" : "outline"} className="text-xs">
                                {isIncluded ? 'Included' : 'Not included'}
                              </Badge>
                            </div>

                            {/* Card field mapping - only show when board is included */}
                            {isIncluded && (
                              <div className="px-3 pb-3 pt-0 border-t bg-gray-50/50">
                                <p className="text-xs text-gray-500 mb-2 mt-2">
                                  Map board columns to timeline card fields:
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {/* Title Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Card Title</Label>
                                    <Select
                                      value={mapping.titleColumn || '_auto'}
                                      onValueChange={(value) => updateCardMapping('titleColumn', value === '_auto' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="Auto (item name)" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_auto">Auto (item name)</SelectItem>
                                        {board.columns.map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {/* Date Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Card Date</Label>
                                    <Select
                                      value={mapping.dateColumn || '_auto'}
                                      onValueChange={(value) => updateCardMapping('dateColumn', value === '_auto' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="Auto (first date column)" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_auto">Auto (first date column)</SelectItem>
                                        {board.columns.filter(col => col.type === 'date' || col.type === 'creation_log').map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {/* Status Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Status</Label>
                                    <Select
                                      value={mapping.statusColumn || '_none'}
                                      onValueChange={(value) => updateCardMapping('statusColumn', value === '_none' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="None" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_none">None</SelectItem>
                                        {board.columns.filter(col => col.type === 'status' || col.type === 'color' || col.type === 'text').map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {/* Charges Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Charges</Label>
                                    <Select
                                      value={mapping.chargesColumn || '_none'}
                                      onValueChange={(value) => updateCardMapping('chargesColumn', value === '_none' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="None" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_none">None</SelectItem>
                                        {board.columns.filter(col => col.type === 'numbers' || col.type === 'formula' || col.type === 'text').map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {/* Category/Type Column - full width */}
                                  <div className="sm:col-span-2">
                                    <Label className="text-xs text-gray-500 mb-1 block">Category / Appointment Type</Label>
                                    <Select
                                      value={mapping.categoryColumn || '_auto'}
                                      onValueChange={(value) => updateCardMapping('categoryColumn', value === '_auto' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="Auto (from board name)" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_auto">Auto (from board name)</SelectItem>
                                        {board.columns.filter(col => col.type === 'status' || col.type === 'color' || col.type === 'text' || col.type === 'dropdown').map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    <p className="text-xs text-gray-400 mt-1">
                                      Different categories will show different icons and colors on timeline cards
                                    </p>
                                  </div>

                                  {/* Bills File Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Bills / Invoice File</Label>
                                    <Select
                                      value={mapping.billsColumn || '_none'}
                                      onValueChange={(value) => updateCardMapping('billsColumn', value === '_none' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="None" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_none">None</SelectItem>
                                        {board.columns.filter(col => col.type === 'file' || col.type === 'files' || col.type === 'link' || col.name.toLowerCase().includes('bill')).map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  {/* Records File Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Records / Documents File</Label>
                                    <Select
                                      value={mapping.recordsColumn || '_none'}
                                      onValueChange={(value) => updateCardMapping('recordsColumn', value === '_none' ? '' : value)}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="None" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="_none">None</SelectItem>
                                        {board.columns.filter(col => col.type === 'file' || col.type === 'files' || col.type === 'link' || col.name.toLowerCase().includes('record')).map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.name} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>

                                {/* Custom Fields — admin can surface any board column under its own label */}
                                <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <Label className="text-xs font-medium text-gray-600">
                                      Custom Fields {customFields.length > 0 && (
                                        <span className="text-gray-400">({customFields.length})</span>
                                      )}
                                    </Label>
                                    <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={addCustomField}>
                                      <Plus className="h-3 w-3 mr-1" /> Add Field
                                    </Button>
                                  </div>
                                  {customFields.length === 0 && (
                                    <p className="text-xs text-gray-400">Add extra fields (e.g. Provider, Insurance) to show on timeline cards.</p>
                                  )}
                                  {customFields.map(cf => (
                                    <div key={cf.id} className="flex items-center gap-2">
                                      <Input
                                        value={cf.label}
                                        onChange={(e) => updateCustomField(cf.id, { label: e.target.value })}
                                        placeholder="Field label"
                                        className="h-8 text-xs flex-1"
                                      />
                                      <Select
                                        value={cf.columnId || '_none'}
                                        onValueChange={(value) => updateCustomField(cf.id, { columnId: value === '_none' ? '' : value })}
                                      >
                                        <SelectTrigger className="h-8 text-xs flex-1">
                                          <SelectValue placeholder="Select column" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="_none">Select column</SelectItem>
                                          {board.columns.map(col => (
                                            <SelectItem key={col.id} value={col.id}>
                                              {col.name} <span className="text-gray-400">({col.type})</span>
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 flex-shrink-0 text-red-500 hover:text-red-600" onClick={() => removeCustomField(cf.id)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>

                                {/* Per-board timeline filters */}
                                {(() => {
                                  const filterCfg = formData.timelineConfig?.boardFilters?.[boardId] || { rules: [], logic: 'and' };
                                  const rules = filterCfg.rules || [];
                                  return (
                                    <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                                      <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                          <Label className="text-xs font-medium text-gray-600">
                                            Filters {rules.length > 0 && (
                                              <span className="text-gray-400">({rules.length} active)</span>
                                            )}
                                          </Label>
                                          {rules.length > 1 && (
                                            <div className="flex items-center bg-gray-100 rounded-md p-0.5">
                                              <button
                                                type="button"
                                                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${(filterCfg.logic || 'and') === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                                onClick={() => handleSetTimelineFilterLogic(boardId, 'and')}
                                              >
                                                AND
                                              </button>
                                              <button
                                                type="button"
                                                className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${filterCfg.logic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                                onClick={() => handleSetTimelineFilterLogic(boardId, 'or')}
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
                                          onClick={() => handleAddTimelineFilter(boardId)}
                                        >
                                          <Plus className="h-3 w-3 mr-1" />
                                          Add filter
                                        </Button>
                                      </div>
                                      {rules.length === 0 && (
                                        <p className="text-xs text-gray-400">
                                          No filters — all items from this board appear in the timeline.
                                        </p>
                                      )}
                                      {rules.map((rule, ruleIdx) => (
                                        <div key={ruleIdx} className="border rounded p-2 bg-white space-y-2">
                                          {ruleIdx > 0 && (
                                            <div className="flex items-center gap-2 pb-1">
                                              <span className={`text-[10px] font-semibold uppercase tracking-wider ${filterCfg.logic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{filterCfg.logic === 'or' ? 'OR' : 'AND'}</span>
                                              <div className="flex-1 border-t border-gray-200" />
                                            </div>
                                          )}
                                          <div className="flex items-start gap-2">
                                            <div className="grid grid-cols-3 gap-2 flex-1">
                                              <Select
                                                value={rule.columnId}
                                                onValueChange={(val) => {
                                                  const col = board.columns.find(c => c.id === val);
                                                  handleUpdateTimelineFilter(boardId, ruleIdx, { columnId: val, columnTitle: col?.name || '' });
                                                }}
                                              >
                                                <SelectTrigger className="h-8 text-xs">
                                                  <SelectValue placeholder="Column" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  {board.columns.map(col => (
                                                    <SelectItem key={col.id} value={col.id}>
                                                      {col.name} <span className="text-gray-400">({col.type})</span>
                                                    </SelectItem>
                                                  ))}
                                                </SelectContent>
                                              </Select>
                                              <Select
                                                value={rule.operator}
                                                onValueChange={(val) => handleUpdateTimelineFilter(boardId, ruleIdx, { operator: val as WidgetFilterRule['operator'] })}
                                              >
                                                <SelectTrigger className="h-8 text-xs">
                                                  <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  <SelectGroup>
                                                    <SelectLabel>Text</SelectLabel>
                                                    <SelectItem value="equals">Equals</SelectItem>
                                                    <SelectItem value="not_equals">Not Equals</SelectItem>
                                                    <SelectItem value="contains">Contains</SelectItem>
                                                    <SelectItem value="not_contains">Not Contains</SelectItem>
                                                  </SelectGroup>
                                                  <SelectGroup>
                                                    <SelectLabel>Date</SelectLabel>
                                                    <SelectItem value="is_today">Is Today</SelectItem>
                                                    <SelectItem value="is_this_week">Is This Week</SelectItem>
                                                    <SelectItem value="is_this_month">Is This Month</SelectItem>
                                                    <SelectItem value="is_past">Is In The Past</SelectItem>
                                                    <SelectItem value="is_future">Is In The Future</SelectItem>
                                                    <SelectItem value="is_before">Is Before</SelectItem>
                                                    <SelectItem value="is_after">Is After</SelectItem>
                                                  </SelectGroup>
                                                  <SelectGroup>
                                                    <SelectLabel>Number</SelectLabel>
                                                    <SelectItem value="greater_than">Greater Than</SelectItem>
                                                    <SelectItem value="less_than">Less Than</SelectItem>
                                                  </SelectGroup>
                                                  <SelectGroup>
                                                    <SelectLabel>Status / Text</SelectLabel>
                                                    <SelectItem value="is_empty">Is Empty</SelectItem>
                                                    <SelectItem value="is_not_empty">Is Not Empty</SelectItem>
                                                  </SelectGroup>
                                                  <SelectGroup>
                                                    <SelectLabel>Checkbox</SelectLabel>
                                                    <SelectItem value="is_checked">Is Checked</SelectItem>
                                                    <SelectItem value="is_unchecked">Is Unchecked</SelectItem>
                                                  </SelectGroup>
                                                </SelectContent>
                                              </Select>
                                              {['is_before', 'is_after'].includes(rule.operator) ? (
                                                <Input
                                                  type="date"
                                                  placeholder="Date"
                                                  value={rule.value}
                                                  onChange={(e) => handleUpdateTimelineFilter(boardId, ruleIdx, { value: e.target.value })}
                                                  className="h-8 text-xs"
                                                />
                                              ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                                <Input
                                                  type="number"
                                                  placeholder="Number"
                                                  value={rule.value}
                                                  onChange={(e) => handleUpdateTimelineFilter(boardId, ruleIdx, { value: e.target.value })}
                                                  className="h-8 text-xs"
                                                />
                                              ) : !['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'].includes(rule.operator) ? (
                                                <Input
                                                  placeholder="Value"
                                                  value={rule.value}
                                                  onChange={(e) => handleUpdateTimelineFilter(boardId, ruleIdx, { value: e.target.value })}
                                                  className="h-8 text-xs"
                                                />
                                              ) : <div />}
                                            </div>
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="sm"
                                              className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                              onClick={() => handleRemoveTimelineFilter(boardId, ruleIdx)}
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {formData.selectedBoards.every(id => !formData.timelineConfig?.includeBoards?.[id]) && (
                      <p className="text-xs text-amber-600 italic">
                        No boards selected for timeline. Only milestones and notes will appear.
                      </p>
                    )}
                  </div>
                )}

                {formData.selectedBoards.length === 0 && (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Select boards below to configure which ones appear in the timeline.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            )}
          </Card>

          <Separator />

          {/* Overview Tab Configuration */}
          <Card className="border-teal-200 bg-teal-50/50">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-teal-600" />
                  <CardTitle className="text-base">Overview Tab Configuration</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm text-gray-600">Enable</Label>
                  <Switch
                    checked={overviewConfig.enabled}
                    onCheckedChange={(checked) => setOverviewConfig({ ...overviewConfig, enabled: checked })}
                  />
                </div>
              </div>
              <CardDescription>
                Configure sections and fields shown in the patient detail Overview tab. Only configured fields will be displayed (HIPAA compliant).
              </CardDescription>
            </CardHeader>

            {overviewConfig.enabled && (
              <CardContent className="space-y-3">
                {/* No boards selected warning */}
                {formData.selectedBoards.length === 0 && (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      Select boards below first to configure Overview tab fields.
                    </AlertDescription>
                  </Alert>
                )}

                {/* Sections list */}
                {overviewConfig.sections.length === 0 ? (
                  <div className="text-center py-6 border-2 border-dashed border-teal-200 rounded-lg">
                    <Layers className="h-8 w-8 mx-auto text-teal-300 mb-2" />
                    <p className="text-sm text-gray-500">No sections configured yet</p>
                    <p className="text-xs text-gray-400">Add sections to organize patient overview data</p>
                  </div>
                ) : (
                  overviewConfig.sections.map((section, sectionIndex) => {
                    const IconComp = getOverviewIcon(section.icon);
                    const colorInfo = getOverviewColor(section.color);
                    const boardsWithColumns = getSelectedBoardsWithColumns();

                    return (
                      <div key={section.id}
                        {...dropTarget({ key: `osec:${section.id}`, accept: ['osection'], onDrop: (pl, pos) => placeOverviewSection(pl.id, section.id, pos) })}
                        className={cn('relative border rounded-lg bg-white', dnd.payload?.kind === 'osection' && dnd.payload.id === section.id && 'opacity-40')}>
                        <DropLine show={dnd.overKey === `osec:${section.id}`} pos={dnd.pos} />
                        {/* Section Header */}
                        <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-t-lg">
                          <span {...dragSource({ kind: 'osection', id: section.id })} className="cursor-grab rounded text-gray-300 hover:text-gray-500 active:cursor-grabbing" title="Drag to reorder sections" aria-label="Drag section"><GripVertical className="h-4 w-4" /></span>
                          <div className={`w-7 h-7 rounded-md ${colorInfo.bg} flex items-center justify-center flex-shrink-0`}>
                            <IconComp className={`h-3.5 w-3.5 ${colorInfo.text}`} />
                          </div>

                          <Input
                            value={section.title}
                            onChange={(e) => handleUpdateOverviewSection(section.id, 'title', e.target.value)}
                            placeholder="Section title (e.g., Patient Information)"
                            className="h-8 text-sm font-medium flex-1"
                          />

                          <Badge variant="secondary" className="text-xs flex-shrink-0">
                            {section.columns.length} fields
                          </Badge>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <Button
                              variant="ghost" size="sm" className="h-7 w-7 p-0"
                              onClick={() => handleMoveOverviewSection(section.id, 'up')}
                              disabled={sectionIndex === 0}
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost" size="sm" className="h-7 w-7 p-0"
                              onClick={() => handleMoveOverviewSection(section.id, 'down')}
                              disabled={sectionIndex === overviewConfig.sections.length - 1}
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost" size="sm" className="h-7 w-7 p-0"
                              onClick={() => handleUpdateOverviewSection(section.id, 'expanded', !section.expanded)}
                            >
                              {section.expanded
                                ? <ChevronUp className="h-3.5 w-3.5 text-gray-400" />
                                : <ChevronDown className="h-3.5 w-3.5 text-gray-400" />}
                            </Button>
                            <Button
                              variant="ghost" size="sm"
                              className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleRemoveOverviewSection(section.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Section Body (collapsible) */}
                        {section.expanded && (
                          <div className="p-3 space-y-3 border-t">
                            {/* Icon & Color pickers */}
                            <div className="flex gap-3">
                              <div className="flex-1">
                                <Label className="text-xs text-gray-500 mb-1 block">Icon</Label>
                                <Select
                                  value={section.icon}
                                  onValueChange={(value) => handleUpdateOverviewSection(section.id, 'icon', value)}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {OVERVIEW_ICON_OPTIONS.map(opt => {
                                      const OptIcon = opt.icon;
                                      return (
                                        <SelectItem key={opt.value} value={opt.value}>
                                          <span className="flex items-center gap-2">
                                            <OptIcon className="h-3.5 w-3.5" />
                                            {opt.label}
                                          </span>
                                        </SelectItem>
                                      );
                                    })}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex-1">
                                <Label className="text-xs text-gray-500 mb-1 block">Color</Label>
                                <Select
                                  value={section.color}
                                  onValueChange={(value) => handleUpdateOverviewSection(section.id, 'color', value)}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {OVERVIEW_COLOR_OPTIONS.map(opt => (
                                      <SelectItem key={opt.value} value={opt.value}>
                                        <span className="flex items-center gap-2">
                                          <span className={`w-3 h-3 rounded-full ${opt.bg} border`} />
                                          {opt.label}
                                        </span>
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>

                            {/* Column selection - grouped by board */}
                            <div>
                              <Label className="text-xs text-gray-500 mb-1 block">
                                Select fields for this section
                              </Label>
                              <div className="relative mb-2">
                                <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                                <Input
                                  placeholder="Search columns..."
                                  value={overviewColumnSearch[section.id] || ''}
                                  onChange={(e) => setOverviewColumnSearch(prev => ({ ...prev, [section.id]: e.target.value }))}
                                  className="pl-8 h-8 text-xs"
                                />
                              </div>
                              <ScrollArea className="h-48 border rounded-md p-2 bg-gray-50">
                                {boardsWithColumns.length === 0 ? (
                                  <p className="text-xs text-gray-400 text-center py-4">
                                    Select boards below first
                                  </p>
                                ) : (
                                  <div className="space-y-3">
                                    {boardsWithColumns.map(boardGroup => {
                                      const searchTerm = (overviewColumnSearch[section.id] || '').toLowerCase();
                                      const filteredColumns = boardGroup.columns.filter(col => {
                                        if (!searchTerm) return true;
                                        return col.name.toLowerCase().includes(searchTerm) || col.type.toLowerCase().includes(searchTerm);
                                      });
                                      if (searchTerm && filteredColumns.length === 0) return null;
                                      return (
                                        <div key={boardGroup.boardId}>
                                          <p className="text-xs font-semibold text-gray-600 mb-1.5 px-1 flex items-center gap-1">
                                            <LayoutDashboard className="h-3 w-3" />
                                            {boardGroup.boardName}
                                          </p>
                                          <div className="space-y-1 pl-1">
                                            {filteredColumns.map(col => {
                                              const columnKey = `${boardGroup.boardId}:${col.id}`;
                                              return (
                                                <div key={columnKey} className="flex items-center space-x-2">
                                                  <Checkbox
                                                    id={`ov-${section.id}-${columnKey}`}
                                                    checked={section.columns.includes(columnKey)}
                                                    onCheckedChange={() => handleToggleOverviewColumn(section.id, columnKey)}
                                                  />
                                                  <label
                                                    htmlFor={`ov-${section.id}-${columnKey}`}
                                                    className="text-xs cursor-pointer flex-1"
                                                  >
                                                    {col.name}
                                                    <span className="text-gray-400 ml-1">({col.type})</span>
                                                  </label>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </ScrollArea>
                            </div>

                            {/* Selected fields — see active fields at a glance, rename & reorder them */}
                            {section.columns.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <Label className="text-xs text-gray-500 mb-2 block flex items-center gap-1">
                                  <Eye className="h-3 w-3" />
                                  Selected fields ({section.columns.length}) — rename &amp; order how they appear
                                </Label>
                                <div className="border rounded-md divide-y bg-white max-h-64 overflow-y-auto">
                                  {section.columns.map((columnKey, colIdx, arr) => {
                                    const [bId, colId] = columnKey.split(':');
                                    const bg = boardsWithColumns.find(b => String(b.boardId) === String(bId));
                                    const colMeta = bg?.columns.find(c => c.id === colId);
                                    const realName = colMeta?.name || colId;
                                    return (
                                      <div key={columnKey}
                                        {...dropTarget({ key: `ofield:${section.id}:${columnKey}`, accept: [`ofield:${section.id}`], onDrop: (pl, pos) => placeOverviewColumn(section.id, pl.id, columnKey, pos) })}
                                        className={cn('relative flex items-center gap-2 px-2 py-1.5', dnd.payload?.kind === `ofield:${section.id}` && dnd.payload.id === columnKey && 'opacity-40')}>
                                        <DropLine show={dnd.overKey === `ofield:${section.id}:${columnKey}`} pos={dnd.pos} />
                                        <span {...dragSource({ kind: `ofield:${section.id}`, id: columnKey })} className="cursor-grab rounded text-gray-300 hover:text-gray-500 active:cursor-grabbing" title="Drag to reorder" aria-label="Drag field"><GripVertical className="h-3.5 w-3.5" /></span>
                                        <span className="text-xs text-gray-400 w-5 text-right shrink-0">{colIdx + 1}</span>
                                        <div className="min-w-0 flex-1">
                                          <Input
                                            value={overviewConfig.columnLabelsByKey?.[columnKey] || ''}
                                            onChange={(e) => handleSetOverviewFieldLabel(columnKey, e.target.value)}
                                            placeholder={`Rename (default: ${realName})`}
                                            className="h-7 text-xs"
                                          />
                                          <span className="text-[10px] text-gray-400 ml-1">{bg?.boardName || ''}{colMeta ? ` · ${colMeta.type}` : ''}</span>
                                        </div>
                                        <div className="flex items-center gap-0.5 shrink-0">
                                          <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === 0} onClick={() => handleMoveOverviewColumn(section.id, columnKey, 'up')}><ChevronUp className="h-3.5 w-3.5" /></Button>
                                          <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === arr.length - 1} onClick={() => handleMoveOverviewColumn(section.id, columnKey, 'down')}><ChevronDown className="h-3.5 w-3.5" /></Button>
                                          <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleToggleOverviewColumn(section.id, columnKey)}><Trash2 className="h-3.5 w-3.5" /></Button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Per-field filters — only rows matching the rules count toward a field's value */}
                            {section.columns.length > 0 && (
                              <div className="mt-3 pt-3 border-t border-gray-200">
                                <Label className="text-xs text-gray-500 mb-2 block flex items-center gap-1">
                                  <Filter className="h-3 w-3" />
                                  Field filters (optional)
                                </Label>
                                <p className="text-[11px] text-gray-400 mb-2">
                                  Restrict which rows count toward a field&apos;s value. E.g. sum Total Charges only for appointments where &quot;Patient Seen&quot; is checked.
                                </p>
                                <div className="space-y-2">
                                  {section.columns.map(columnKey => {
                                    const [fBoardId, fColId] = columnKey.split(':');
                                    const fBoard = boardsWithColumns.find(b => String(b.boardId) === String(fBoardId));
                                    const fCol = fBoard?.columns.find(c => c.id === fColId);
                                    const fieldLabel = fCol?.name || fColId;
                                    const filterCfg = getOverviewFieldFilter(section, columnKey);
                                    const rules = filterCfg.rules || [];
                                    return (
                                      <div key={columnKey} className="border rounded-md p-2 bg-gray-50">
                                        <div className="flex items-center justify-between mb-1">
                                          <span className="text-xs font-medium text-gray-700 truncate">
                                            {fBoard?.boardName ? `${fBoard.boardName}: ` : ''}{fieldLabel}
                                          </span>
                                          <div className="flex items-center gap-1 shrink-0">
                                            {rules.length > 1 && (
                                              <Select value={filterCfg.logic || 'and'} onValueChange={(v) => handleSetOverviewFieldFilterLogic(section, columnKey, v as 'and' | 'or')}>
                                                <SelectTrigger className="h-6 w-16 text-[10px]"><SelectValue /></SelectTrigger>
                                                <SelectContent>
                                                  <SelectItem value="and">AND</SelectItem>
                                                  <SelectItem value="or">OR</SelectItem>
                                                </SelectContent>
                                              </Select>
                                            )}
                                            <Button variant="ghost" size="sm" className="h-6 text-xs text-indigo-600 hover:text-indigo-800" onClick={() => handleAddOverviewFieldFilter(section, columnKey)}>
                                              <Plus className="h-3 w-3 mr-1" /> Add filter
                                            </Button>
                                          </div>
                                        </div>
                                        {rules.length === 0 ? (
                                          <p className="text-[11px] text-gray-400">No filter — all rows count toward this field.</p>
                                        ) : (
                                          <div className="space-y-2">
                                            {rules.map((rule, ruleIdx) => (
                                              <div key={ruleIdx} className="flex items-start gap-2">
                                                <div className="grid grid-cols-3 gap-2 flex-1">
                                                  <Select
                                                    value={rule.columnId}
                                                    onValueChange={(val) => {
                                                      const col = fBoard?.columns.find(c => c.id === val);
                                                      handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { columnId: val, columnTitle: col?.name || '' });
                                                    }}
                                                  >
                                                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Column" /></SelectTrigger>
                                                    <SelectContent>
                                                      {(fBoard?.columns || []).map(col => (
                                                        <SelectItem key={col.id} value={col.id}>
                                                          {col.name} <span className="text-gray-400">({col.type})</span>
                                                        </SelectItem>
                                                      ))}
                                                    </SelectContent>
                                                  </Select>
                                                  <Select
                                                    value={rule.operator}
                                                    onValueChange={(val) => handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { operator: val as WidgetFilterRule['operator'] })}
                                                  >
                                                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                    <SelectContent>
                                                      <SelectGroup>
                                                        <SelectLabel>Text</SelectLabel>
                                                        <SelectItem value="equals">Equals</SelectItem>
                                                        <SelectItem value="not_equals">Not Equals</SelectItem>
                                                        <SelectItem value="contains">Contains</SelectItem>
                                                        <SelectItem value="not_contains">Not Contains</SelectItem>
                                                      </SelectGroup>
                                                      <SelectGroup>
                                                        <SelectLabel>Date</SelectLabel>
                                                        <SelectItem value="is_today">Is Today</SelectItem>
                                                        <SelectItem value="is_this_week">Is This Week</SelectItem>
                                                        <SelectItem value="is_this_month">Is This Month</SelectItem>
                                                        <SelectItem value="is_past">Is In The Past</SelectItem>
                                                        <SelectItem value="is_future">Is In The Future</SelectItem>
                                                        <SelectItem value="is_before">Is Before</SelectItem>
                                                        <SelectItem value="is_after">Is After</SelectItem>
                                                      </SelectGroup>
                                                      <SelectGroup>
                                                        <SelectLabel>Number</SelectLabel>
                                                        <SelectItem value="greater_than">Greater Than</SelectItem>
                                                        <SelectItem value="less_than">Less Than</SelectItem>
                                                      </SelectGroup>
                                                      <SelectGroup>
                                                        <SelectLabel>Status / Text</SelectLabel>
                                                        <SelectItem value="is_empty">Is Empty</SelectItem>
                                                        <SelectItem value="is_not_empty">Is Not Empty</SelectItem>
                                                      </SelectGroup>
                                                      <SelectGroup>
                                                        <SelectLabel>Checkbox</SelectLabel>
                                                        <SelectItem value="is_checked">Is Checked</SelectItem>
                                                        <SelectItem value="is_unchecked">Is Unchecked</SelectItem>
                                                      </SelectGroup>
                                                    </SelectContent>
                                                  </Select>
                                                  {['is_before', 'is_after'].includes(rule.operator) ? (
                                                    <Input type="date" value={rule.value} onChange={(e) => handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                                  ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                                    <Input type="number" placeholder="Number" value={rule.value} onChange={(e) => handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                                  ) : !['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'].includes(rule.operator) ? (
                                                    <Input placeholder="Value" value={rule.value} onChange={(e) => handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                                  ) : <div />}
                                                </div>
                                                <Button
                                                  type="button"
                                                  variant="ghost"
                                                  size="sm"
                                                  className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                                  onClick={() => handleRemoveOverviewFieldFilter(section, columnKey, ruleIdx)}
                                                >
                                                  <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                              </div>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Add Section Button */}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full border-dashed border-teal-300 text-teal-700 hover:bg-teal-50"
                  onClick={handleAddOverviewSection}
                  disabled={formData.selectedBoards.length === 0}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Section
                </Button>
              </CardContent>
            )}
          </Card>

          {/* Dashboard Widgets Configuration */}
          <WidgetsConfigSection
            value={widgetsConfig}
            onChange={updateWidgetsConfig}
            boards={widgetBoards}
            allBoards={allWidgetBoards}
            noBoardsMessage="Select boards below first to configure widgets."
          />

          <Separator />

          {/* Board & Column Selection */}
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Select Boards & Columns</h3>

            {clientBoards.length === 0 ? (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  No boards available. Please ensure the client has Monday.com boards configured first.
                </AlertDescription>
              </Alert>
            ) : (
              clientBoards.map(board => (
                <Card key={board.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        checked={formData.selectedBoards.includes(board.id)}
                        onCheckedChange={(checked) => handleBoardSelection(board.id, checked as boolean)}
                      />
                      <div className="flex-1">
                        <CardTitle className="text-base">{board.name}</CardTitle>
                        <CardDescription className="text-xs mt-1">
                          {board.columns.length} columns available
                        </CardDescription>
                      </div>
                      {formData.selectedBoards.includes(board.id) && (
                        <>
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 rounded-lg border border-green-200">
                          <Star className="h-4 w-4 text-green-600" />
                          <Label className="text-xs font-medium text-green-700 cursor-pointer">
                            Primary Board
                          </Label>
                          <Checkbox
                            checked={formData.isPrimaryBoard[board.id] === true}
                            onCheckedChange={(checked) => {
                              const newPrimary: Record<string, boolean> = {};
                              Object.keys(formData.isPrimaryBoard).forEach(id => {
                                newPrimary[id] = false;
                              });
                              if (checked) newPrimary[board.id] = true;
                              setFormData({ ...formData, isPrimaryBoard: newPrimary });
                            }}
                          />
                        </div>
                        <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 rounded-lg border border-blue-200">
                          <LayoutDashboard className="h-4 w-4 text-blue-600" />
                          <Label className="text-xs font-medium text-blue-700 cursor-pointer">
                            Show in Sidebar
                          </Label>
                          <Checkbox
                            checked={formData.showInSidebar[board.id] !== false}
                            onCheckedChange={(checked) => {
                              setFormData({
                                ...formData,
                                showInSidebar: {
                                  ...formData.showInSidebar,
                                  [board.id]: checked as boolean
                                }
                              });
                            }}
                          />
                        </div>
                        </>
                      )}
                    </div>
                  </CardHeader>

                  {formData.selectedBoards.includes(board.id) && (
                    <CardContent>
                      <div className="space-y-4">
                        {/* Board Rename (cosmetic display name) */}
                        <div className="space-y-1.5">
                          <Label className="text-sm font-medium flex items-center gap-2">
                            <LayoutDashboard className="h-4 w-4 text-purple-600" />
                            Board Display Name
                          </Label>
                          <Input
                            value={formData.boardLabels[board.id] || ''}
                            onChange={(e) => handleBoardLabelChange(board.id, e.target.value)}
                            placeholder={`Rename (default: ${board.name})`}
                            className="h-9 text-sm"
                          />
                          <p className="text-xs text-gray-500">Leave empty to use the original Monday.com board name.</p>
                        </div>

                        <Separator />

                        {/* Patient Tab — merge this board's items into another board's tab (grouped by source) */}
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <LayoutDashboard className="h-4 w-4 text-teal-600" />
                            <Label className="text-sm font-medium">Patient Tab</Label>
                          </div>
                          <Select
                            value={formData.tabGroups?.[board.id] || 'none'}
                            onValueChange={(val) => setFormData({ ...formData, tabGroups: { ...(formData.tabGroups || {}), [board.id]: val === 'none' ? '' : val } })}
                          >
                            <SelectTrigger className="h-9 text-sm max-w-md"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Show as its own tab (default)</SelectItem>
                              {formData.selectedBoards
                                .filter(bid => bid !== board.id)
                                .map(bid => {
                                  const other = clientBoards.find(cb => cb.id === bid);
                                  const slug = other?.boardSlug;
                                  if (!slug) return null;
                                  return <SelectItem key={bid} value={slug}>Merge into: {other?.name || slug}</SelectItem>;
                                })}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-gray-500">Merge this board&apos;s items into another board&apos;s tab on the patient page (grouped by source). E.g. show &quot;Nashville MRI&quot; appointments under the main Appointments tab.</p>
                        </div>

                        <Separator />

                        {/* Visible Columns Section */}
                        <div className="space-y-3">
                          <div className="flex items-center gap-2">
                            <Eye className="h-4 w-4 text-blue-600" />
                            <Label className="text-sm font-medium">Visible Columns</Label>
                            <Badge variant="secondary" className="text-xs">
                              {(formData.boardConfigs[board.id] || []).length} selected
                            </Badge>
                          </div>
                          <p className="text-xs text-gray-500">Select which columns the user can see in their dashboard.</p>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <Input
                              placeholder="Search columns..."
                              value={columnSearch[board.id] || ''}
                              onChange={(e) => setColumnSearch(prev => ({ ...prev, [board.id]: e.target.value }))}
                              className="pl-9 h-9 text-sm"
                            />
                          </div>
                          {(() => {
                            const search = (columnSearch[board.id] || '').toLowerCase();
                            const shown = board.columns.filter(column => !search ||
                              column.name.toLowerCase().includes(search) ||
                              column.type.toLowerCase().includes(search) ||
                              column.id.toLowerCase().includes(search));
                            // Subitem columns come from the board's separate subitems board, so they
                            // are listed under their own heading rather than mixed in with the item's.
                            const groups = [
                              { label: 'Item columns', columns: shown.filter(c => !c.id.startsWith('subitem__')) },
                              { label: 'Subitem columns', columns: shown.filter(c => c.id.startsWith('subitem__')) },
                            ].filter(g => g.columns.length > 0);
                            return (
                              <div className="space-y-3 p-3 bg-gray-50 rounded-lg max-h-[300px] overflow-y-auto">
                                {groups.map(group => (
                                  <div key={group.label}>
                                    {groups.length > 1 && (
                                      <p className="text-xs font-medium uppercase tracking-wide text-gray-500 mb-2">{group.label}</p>
                                    )}
                                    <div className="grid grid-cols-2 gap-3">
                                      {group.columns.map(column => {
                                        const rawId = column.id.replace(/^subitem__/, '');
                                        return (
                                          <div key={column.id} className="flex flex-col gap-1">
                                            <div className="flex cursor-grab items-start gap-2 active:cursor-grabbing" title={`${column.name} · ID: ${rawId} · ${column.type} · drag into Display Order`}
                                              {...dragSource({ kind: `bcol:${board.id}`, id: column.id }, { effect: 'copy' })}>
                                              <Checkbox
                                                className="mt-0.5"
                                                checked={(formData.boardConfigs[board.id] || []).includes(column.id)}
                                                onCheckedChange={(checked) => handleColumnSelection(board.id, column.id, checked as boolean)}
                                              />
                                              <Label className="text-sm font-normal cursor-pointer min-w-0">
                                                {column.name.replace(/^↳\s*/, '')}
                                                <Badge variant="outline" className="ml-2 text-xs">{column.type}</Badge>
                                                <span className="block text-[11px] text-gray-400 font-mono truncate">{rawId}</span>
                                              </Label>
                                            </div>
                                            {/* Rename: only for selected (visible) columns */}
                                            {(formData.boardConfigs[board.id] || []).includes(column.id) && (
                                              <Input
                                                value={formData.columnLabels[board.id]?.[column.id] || ''}
                                                onChange={(e) => handleColumnLabelChange(board.id, column.id, e.target.value)}
                                                placeholder={`Rename (default: ${column.name})`}
                                                className="h-7 text-xs ml-6"
                                              />
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </div>

                        {/* Display Order — shows selected columns and lets admin order how the end-user sees them */}
                        {((formData.boardConfigs[board.id] || []).length > 0 || dnd.payload?.kind === `bcol:${board.id}`) && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <LayoutDashboard className="h-4 w-4 text-blue-600" />
                              <Label className="text-sm font-medium">Display Order</Label>
                              <Badge variant="secondary" className="text-xs">
                                {(formData.boardConfigs[board.id] || []).length} columns
                              </Badge>
                            </div>
                            <p className="text-xs text-gray-500">The order below is how columns appear to the end-user. Drag rows (or use the arrows) to reorder, or drag a column from the list above.</p>
                            {(formData.boardConfigs[board.id] || []).length === 0 && (
                              <DropZone active over={dnd.overKey === `bcol-end:${board.id}`} className="py-4 text-xs"
                                {...dropTarget({ key: `bcol-end:${board.id}`, accept: [`bcol:${board.id}`], mode: 'inside', onDrop: (pl, pos) => placeVisibleColumn(board.id, pl.id, null, pos) })}>
                                Drop to show this column
                              </DropZone>
                            )}
                            <div className="border rounded-lg divide-y bg-white max-h-[300px] overflow-y-auto">
                              {(formData.boardConfigs[board.id] || []).map((colId, colIdx, arr) => {
                                const colMeta = board.columns.find(c => c.id === colId);
                                // Preview exactly what the end-user sees: "Original (Rename)".
                                const _rename = (formData.columnLabels[board.id]?.[colId] || '').trim();
                                const _orig = (colMeta?.name || colId || '').trim();
                                const displayName = _rename && _rename !== _orig ? `${_orig} (${_rename})` : (_rename || _orig);
                                const fmt = formData.columnFormats[board.id]?.[colId] || {};
                                return (
                                  <div key={colId}
                                    {...dropTarget({ key: `bord:${board.id}:${colId}`, accept: [`bord:${board.id}`, `bcol:${board.id}`], onDrop: (pl, pos) => placeVisibleColumn(board.id, pl.id, colId, pos) })}
                                    className={cn('relative flex items-center gap-2 px-2 py-1.5', dnd.payload?.kind === `bord:${board.id}` && dnd.payload.id === colId && 'opacity-40')}>
                                    <DropLine show={dnd.overKey === `bord:${board.id}:${colId}`} pos={dnd.pos} />
                                    <span {...dragSource({ kind: `bord:${board.id}`, id: colId })} className="cursor-grab rounded text-gray-300 hover:text-gray-500 active:cursor-grabbing" title="Drag to reorder" aria-label="Drag column"><GripVertical className="h-3.5 w-3.5" /></span>
                                    <span className="text-xs text-gray-400 w-5 text-right shrink-0">{colIdx + 1}</span>
                                    <span className="text-sm flex-1 truncate">
                                      {displayName}
                                      {colMeta && <span className="text-gray-400 text-xs ml-1">({colMeta.type})</span>}
                                    </span>
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <FieldFormatPopover
                                        value={fmt}
                                        onChange={(patch) => handleColumnFormatChange(board.id, colId, patch)}
                                        sample={colMeta?.type === 'date' ? '2026-03-14' : (colMeta?.type === 'numbers' || colMeta?.type === 'numeric') ? '12345.5' : undefined}
                                      />
                                      <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === 0} onClick={() => handleMoveVisibleColumn(board.id, colId, 'up')}>
                                        <ChevronUp className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === arr.length - 1} onClick={() => handleMoveVisibleColumn(board.id, colId, 'down')}>
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleColumnSelection(board.id, colId, false)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <Separator />

                        {/* Editable Columns Section */}
                        {(formData.boardConfigs[board.id] || []).length > 0 && (
                          <>
                            <div className="space-y-3">
                              <div className="flex items-center gap-2">
                                <Pencil className="h-4 w-4 text-green-600" />
                                <Label className="text-sm font-medium">Editable Columns</Label>
                                <Badge variant="secondary" className="text-xs bg-green-100 text-green-700">
                                  {(formData.editableColumns[board.id] || []).length} editable
                                </Badge>
                              </div>
                              <p className="text-xs text-gray-500">
                                Select which visible columns the user can <strong>edit</strong>. Changes will sync to Monday.com.
                              </p>
                              <div className="grid grid-cols-2 gap-3 p-3 bg-green-50 rounded-lg border border-green-200">
                                {board.columns
                                  .filter(column => (formData.boardConfigs[board.id] || []).includes(column.id))
                                  .map(column => (
                                    <div key={column.id} className="flex items-center gap-2">
                                      <Checkbox
                                        checked={(formData.editableColumns[board.id] || []).includes(column.id)}
                                        onCheckedChange={(checked) => handleEditableColumnSelection(board.id, column.id, checked as boolean)}
                                      />
                                      <Label className="text-sm font-normal cursor-pointer flex items-center gap-1">
                                        <Pencil className="h-3 w-3 text-green-600" />
                                        {(() => {
                                          // Match the Display Order panel: show "Original (Rename)".
                                          const _rn = (formData.columnLabels[board.id]?.[column.id] || '').trim();
                                          const _og = (column.name || '').trim();
                                          return _rn && _rn !== _og ? `${_og} (${_rn})` : (_rn || _og);
                                        })()}
                                        <Badge variant="outline" className="ml-1 text-xs">{column.type}</Badge>
                                      </Label>
                                    </div>
                                  ))}
                              </div>
                              {(formData.editableColumns[board.id] || []).length === 0 && (
                                <p className="text-xs text-amber-600 italic">
                                  No columns selected for editing. User will only be able to view data.
                                </p>
                              )}
                            </div>

                            <Separator />
                          </>
                        )}

                        {/* Sum Columns Section */}
                        {(formData.boardConfigs[board.id] || []).length > 0 && (() => {
                          const SUM_ELIGIBLE_TYPES = SUM_COLUMN_ELIGIBLE_TYPES;
                          const sumEligibleColumns = board.columns
                            .filter(column => (formData.boardConfigs[board.id] || []).includes(column.id))
                            .filter(column => SUM_ELIGIBLE_TYPES.has(column.type));
                          if (sumEligibleColumns.length === 0) return null;
                          return (
                            <>
                              <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                  <SlidersHorizontal className="h-4 w-4 text-orange-600" />
                                  <Label className="text-sm font-medium">Sum Columns</Label>
                                  <Badge variant="secondary" className="text-xs bg-orange-100 text-orange-700">
                                    {(formData.sumColumns[board.id] || []).length} summed
                                  </Badge>
                                </div>
                                <p className="text-xs text-gray-500">
                                  Select columns that contain comma-separated numeric values (e.g. mirror/subitem columns) to <strong>auto-sum</strong> into a single total.
                                </p>
                                <div className="grid grid-cols-2 gap-3 p-3 bg-orange-50 rounded-lg border border-orange-200">
                                  {sumEligibleColumns.map(column => (
                                    <div key={column.id} className="flex items-center gap-2">
                                      <Checkbox
                                        checked={(formData.sumColumns[board.id] || []).includes(column.id)}
                                        onCheckedChange={(checked) => handleSumColumnSelection(board.id, column.id, checked as boolean)}
                                      />
                                      <Label className="text-sm font-normal cursor-pointer flex items-center gap-1">
                                        <SlidersHorizontal className="h-3 w-3 text-orange-600" />
                                        {column.name}
                                        <Badge variant="outline" className="ml-1 text-xs">{column.type}</Badge>
                                      </Label>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <Separator />
                            </>
                          );
                        })()}

                        {/* File Columns Section — allow end-user to add/delete files (synced to Monday) */}
                        {(formData.boardConfigs[board.id] || []).length > 0 && (() => {
                          const fileTypeColumns = board.columns
                            .filter(column => (formData.boardConfigs[board.id] || []).includes(column.id))
                            .filter(column => column.type === 'file');
                          if (fileTypeColumns.length === 0) return null;
                          return (
                            <>
                              <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                  <Paperclip className="h-4 w-4 text-blue-600" />
                                  <Label className="text-sm font-medium">File Upload Columns</Label>
                                  <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-700">
                                    {(formData.fileColumns[board.id] || []).length} allowed
                                  </Badge>
                                </div>
                                <p className="text-xs text-gray-500">
                                  Select which file columns the user can <strong>add &amp; delete files</strong> on. Files are uploaded directly to Monday.com (not stored in our database).
                                </p>
                                <div className="grid grid-cols-2 gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                                  {fileTypeColumns.map(column => (
                                    <div key={column.id} className="flex items-center gap-2">
                                      <Checkbox
                                        checked={(formData.fileColumns[board.id] || []).includes(column.id)}
                                        onCheckedChange={(checked) => handleFileColumnSelection(board.id, column.id, checked as boolean)}
                                      />
                                      <Label className="text-sm font-normal cursor-pointer flex items-center gap-1">
                                        <Paperclip className="h-3 w-3 text-blue-600" />
                                        {column.name}
                                        <Badge variant="outline" className="ml-1 text-xs">{column.type}</Badge>
                                      </Label>
                                    </div>
                                  ))}
                                </div>
                                {(formData.fileColumns[board.id] || []).length === 0 && (
                                  <p className="text-xs text-amber-600 italic">
                                    No file columns selected. User can only view/download existing files.
                                  </p>
                                )}
                              </div>
                              <Separator />
                            </>
                          );
                        })()}

                        {/* File Visibility Gate Section — hide a file column's files (display + download)
                            unless a sibling status column equals a required value on that item.
                            E.g. hide "Bill" until "Bill Approved" = "Approved". */}
                        {(formData.boardConfigs[board.id] || []).length > 0 && (() => {
                          const visibleFileColumns = board.columns
                            .filter(column => (formData.boardConfigs[board.id] || []).includes(column.id))
                            .filter(column => column.type === 'file');
                          if (visibleFileColumns.length === 0) return null;
                          // Status-type columns are the valid gate columns (they carry labels).
                          const statusColumns = board.columns.filter(
                            col => col.type === 'status' || col.type === 'color'
                          );
                          return (
                            <>
                              <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                  <Lock className="h-4 w-4 text-amber-600" />
                                  <Label className="text-sm font-medium">File Visibility Gate</Label>
                                </div>
                                <p className="text-xs text-gray-500">
                                  Optionally hide a file column&apos;s files (both <strong>viewing and downloading</strong>) until a status column on the same row equals a required value. Example: hide <strong>Bill</strong> until <strong>Bill Approved</strong> = <strong>Approved</strong>. The appointment row still shows; only the files are gated.
                                </p>
                                <div className="space-y-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                                  {visibleFileColumns.map(fileCol => {
                                    const gate = formData.fileColumnGates[board.id]?.[fileCol.id];
                                    const gateColumn = statusColumns.find(c => c.id === gate?.gateColumnId);
                                    const gateLabels = getColumnLabels(gateColumn);
                                    return (
                                      <div key={fileCol.id} className="space-y-2 pb-2 border-b border-amber-100 last:border-b-0 last:pb-0">
                                        <Label className="text-xs font-medium flex items-center gap-1">
                                          <Paperclip className="h-3 w-3 text-amber-600" />
                                          {fileCol.name}
                                        </Label>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-xs text-gray-500">Only show when</span>
                                          <Select
                                            value={gate?.gateColumnId || '__none__'}
                                            onValueChange={(value) => {
                                              if (value === '__none__') {
                                                setFileColumnGate(board.id, fileCol.id, null);
                                              } else {
                                                setFileColumnGate(board.id, fileCol.id, {
                                                  gateColumnId: value,
                                                  requiredValues: [],
                                                });
                                              }
                                            }}
                                          >
                                            <SelectTrigger className="h-8 text-xs w-48">
                                              <SelectValue placeholder="Select status column" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="__none__">— No gate (always show) —</SelectItem>
                                              {statusColumns.map(col => (
                                                <SelectItem key={col.id} value={col.id}>{col.name}</SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          {gate?.gateColumnId && <span className="text-xs text-gray-500">is</span>}
                                        </div>
                                        {gate?.gateColumnId && (
                                          gateLabels.length > 0 ? (
                                            <div className="flex flex-wrap gap-2 pl-2">
                                              {gateLabels.map(label => {
                                                const checked = gate.requiredValues.includes(label);
                                                return (
                                                  <label key={label} className="flex items-center gap-1 text-xs cursor-pointer bg-white px-2 py-1 rounded border">
                                                    <Checkbox
                                                      checked={checked}
                                                      onCheckedChange={(c) => {
                                                        const next = c
                                                          ? [...gate.requiredValues, label]
                                                          : gate.requiredValues.filter(v => v !== label);
                                                        setFileColumnGate(board.id, fileCol.id, {
                                                          gateColumnId: gate.gateColumnId,
                                                          requiredValues: next,
                                                        });
                                                      }}
                                                    />
                                                    {label}
                                                  </label>
                                                );
                                              })}
                                            </div>
                                          ) : (
                                            <div className="pl-2">
                                              <Input
                                                className="h-8 text-xs"
                                                placeholder="Type required value(s), comma-separated (e.g. Approved)"
                                                value={gate.requiredValues.join(', ')}
                                                onChange={(e) => {
                                                  const next = e.target.value
                                                    .split(',')
                                                    .map(v => v.trim())
                                                    .filter(Boolean);
                                                  setFileColumnGate(board.id, fileCol.id, {
                                                    gateColumnId: gate.gateColumnId,
                                                    requiredValues: next,
                                                  });
                                                }}
                                              />
                                            </div>
                                          )
                                        )}
                                        {gate?.gateColumnId && gate.requiredValues.length === 0 && (
                                          <p className="text-xs text-amber-600 italic pl-2">
                                            Select at least one value, otherwise the gate is ignored (files stay visible).
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                              <Separator />
                            </>
                          );
                        })()}

                        {/* On File Upload → Set Status Section — when a user uploads a file to an
                            upload-enabled column, automatically set a status column on the same row
                            (replaces a Monday automation). E.g. upload to "Bill" → "Bill Approved" = "Pending". */}
                        {(formData.fileColumns[board.id] || []).length > 0 && (() => {
                          const uploadFileColumns = board.columns.filter(col =>
                            (formData.fileColumns[board.id] || []).includes(col.id)
                          );
                          if (uploadFileColumns.length === 0) return null;
                          const statusColumns = board.columns.filter(
                            col => col.type === 'status' || col.type === 'color'
                          );
                          return (
                            <>
                              <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                  <Upload className="h-4 w-4 text-green-600" />
                                  <Label className="text-sm font-medium">On File Upload → Set Status</Label>
                                </div>
                                <p className="text-xs text-gray-500">
                                  When a user uploads a file to one of these columns, automatically set a status column on the same row — no Monday automation needed. Example: uploading to <strong>Bill</strong> sets <strong>Bill Approved</strong> = <strong>Pending</strong>.
                                </p>
                                <div className="space-y-3 p-3 bg-green-50 rounded-lg border border-green-200">
                                  {uploadFileColumns.map(fileCol => {
                                    const action = formData.fileUploadStatusActions[board.id]?.[fileCol.id];
                                    const statusColumn = statusColumns.find(c => c.id === action?.statusColumnId);
                                    const statusLabels = getColumnLabels(statusColumn);
                                    return (
                                      <div key={fileCol.id} className="space-y-2 pb-2 border-b border-green-100 last:border-b-0 last:pb-0">
                                        <Label className="text-xs font-medium flex items-center gap-1">
                                          <Paperclip className="h-3 w-3 text-green-600" />
                                          {fileCol.name}
                                        </Label>
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-xs text-gray-500">On upload, set</span>
                                          <Select
                                            value={action?.statusColumnId || '__none__'}
                                            onValueChange={(value) => {
                                              if (value === '__none__') {
                                                setFileUploadStatusAction(board.id, fileCol.id, null);
                                              } else {
                                                setFileUploadStatusAction(board.id, fileCol.id, { statusColumnId: value, statusValue: '' });
                                              }
                                            }}
                                          >
                                            <SelectTrigger className="h-8 text-xs w-48">
                                              <SelectValue placeholder="Select status column" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="__none__">— No action —</SelectItem>
                                              {statusColumns.map(col => (
                                                <SelectItem key={col.id} value={col.id}>{col.name}</SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          {action?.statusColumnId && <span className="text-xs text-gray-500">=</span>}
                                          {action?.statusColumnId && (
                                            statusLabels.length > 0 ? (
                                              <Select
                                                value={action.statusValue || ''}
                                                onValueChange={(value) => setFileUploadStatusAction(board.id, fileCol.id, { statusColumnId: action.statusColumnId, statusValue: value })}
                                              >
                                                <SelectTrigger className="h-8 text-xs w-40">
                                                  <SelectValue placeholder="Select value" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  {statusLabels.map(label => (
                                                    <SelectItem key={label} value={label}>{label}</SelectItem>
                                                  ))}
                                                </SelectContent>
                                              </Select>
                                            ) : (
                                              <Input
                                                className="h-8 text-xs w-40"
                                                placeholder="Value (e.g. Pending)"
                                                value={action.statusValue || ''}
                                                onChange={(e) => setFileUploadStatusAction(board.id, fileCol.id, { statusColumnId: action.statusColumnId, statusValue: e.target.value })}
                                              />
                                            )
                                          )}
                                        </div>
                                        {action?.statusColumnId && !action.statusValue && (
                                          <p className="text-xs text-amber-600 italic pl-2">
                                            Select a value, otherwise no status is set on upload.
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                              <Separator />
                            </>
                          );
                        })()}

                        {/* Data Export Section — let the end-user download this board's rows as
                            CSV / Excel / PDF. Off by default. When on, every VISIBLE column is
                            exportable unless the admin turns it off; hidden columns never export. */}
                        {(formData.boardConfigs[board.id] || []).length > 0 && (
                          <>
                            <ExportSettingsSection
                              visibleColumns={(formData.boardConfigs[board.id] || []).map(colId => {
                                const col = board.columns.find(c => c.id === colId);
                                const rename = (formData.columnLabels[board.id]?.[colId] || '').trim();
                                return { id: colId, title: rename || col?.name || colId, type: col?.type };
                              })}
                              value={formData.exportConfigs?.[board.id]}
                              onChange={(next) => {
                                const rest = { ...(formData.exportConfigs || {}) };
                                delete rest[board.id];
                                setFormData({
                                  ...formData,
                                  exportConfigs: next ? { ...rest, [board.id]: next } : rest
                                });
                              }}
                            />
                            <Separator />
                          </>
                        )}

                        {/* Data Filtering Section */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Data Filtering (Security)</Label>
                          <p className="text-xs text-gray-500">Filter rows based on user's data. Example: Attorney only sees their assigned cases.</p>

                          <div className="space-y-3 mt-3">
                            <div>
                              <Label htmlFor={`filter-type-${board.id}`} className="text-xs">Filter Type</Label>
                              <Select
                                value={formData.boardFilters[board.id]?.filterType || 'none'}
                                onValueChange={(value) => {
                                  setFormData({
                                    ...formData,
                                    boardFilters: {
                                      ...formData.boardFilters,
                                      [board.id]: {
                                        filterType: value,
                                        filterColumnId: formData.boardFilters[board.id]?.filterColumnId || '',
                                        // Seed one empty group when switching to the grouped filter.
                                        ...(value === 'match_conditions' ? {
                                          groups: (formData.boardFilters[board.id]?.groups?.length
                                            ? formData.boardFilters[board.id]!.groups
                                            : [{ logic: 'or' as const, conditions: [{ columnId: '', operator: 'equals', value: '' }] }])
                                        } : {})
                                      }
                                    }
                                  });
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="No filtering" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">No Filtering (Show All)</SelectItem>
                                  <SelectItem value="match_user_email">Match User Email</SelectItem>
                                  <SelectItem value="match_item_via_relation">Match Item via Relation</SelectItem>
                                  <SelectItem value="match_column_value">Match Column Value</SelectItem>
                                  <SelectItem value="match_conditions">Match Multiple Conditions</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            {formData.boardFilters[board.id]?.filterType === 'match_conditions' && (
                              <SecurityConditionsBuilder
                                columns={board.columns.map(c => ({ id: c.id, title: c.name, type: c.type }))}
                                groups={formData.boardFilters[board.id]?.groups || []}
                                onChange={(groups) => setFormData({
                                  ...formData,
                                  boardFilters: {
                                    ...formData.boardFilters,
                                    [board.id]: {
                                      ...formData.boardFilters[board.id],
                                      filterType: 'match_conditions',
                                      filterColumnId: formData.boardFilters[board.id]?.filterColumnId || '',
                                      groups,
                                    }
                                  }
                                })}
                                getValueOptions={(columnId) => {
                                  const col = board.columns.find(c => c.id === columnId);
                                  if (!col) return [];
                                  const labels = getColumnLabels(col);
                                  if (labels.length > 0) return labels;
                                  const isRel = col.type === 'board_relation' || col.type === 'mirror';
                                  const lb = isRel ? String(col.settings?.boardIds?.[0] || '') : '';
                                  return lb ? (relationValueOptions[lb]?.names || []) : [];
                                }}
                              />
                            )}

                            {formData.boardFilters[board.id]?.filterType === 'match_user_email' && (
                              <div>
                                <Label htmlFor={`filter-column-${board.id}`} className="text-xs">Filter Column</Label>
                                <Select
                                  value={formData.boardFilters[board.id]?.filterColumnId || ''}
                                  onValueChange={(value) => {
                                    setFormData({
                                      ...formData,
                                      boardFilters: {
                                        ...formData.boardFilters,
                                        [board.id]: {
                                          ...formData.boardFilters[board.id],
                                          filterColumnId: value
                                        }
                                      }
                                    });
                                  }}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue placeholder="Select column to match email" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {board.columns
                                      .filter(col => col.type === 'text' || col.type === 'email' || col.type === 'mirror')
                                      .map(column => (
                                        <SelectItem key={column.id} value={column.id}>
                                          {column.name} ({column.type})
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                                <p className="text-xs text-gray-500 mt-1">
                                  Only show rows where this column matches the logged-in user's email
                                </p>
                              </div>
                            )}

                            {formData.boardFilters[board.id]?.filterType === 'match_column_value' && (
                              <div className="space-y-2 p-3 bg-amber-50 border border-amber-200 rounded">
                                <p className="text-xs text-amber-800">Fixed filter: only show rows where the chosen column equals the chosen value (same for everyone with this dashboard).</p>
                                <div>
                                  <Label className="text-xs">Filter Column</Label>
                                  <Select
                                    value={formData.boardFilters[board.id]?.filterColumnId || ''}
                                    onValueChange={(value) => {
                                      setFormData({
                                        ...formData,
                                        boardFilters: {
                                          ...formData.boardFilters,
                                          [board.id]: {
                                            ...formData.boardFilters[board.id],
                                            filterType: 'match_column_value',
                                            filterColumnId: value,
                                            filterValue: ''
                                          }
                                        }
                                      });
                                    }}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue placeholder="Select a column" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {board.columns
                                        .filter(col => !['subtasks', 'name'].includes(col.type))
                                        .map(column => (
                                          <SelectItem key={column.id} value={column.id}>
                                            {column.name} ({column.type})
                                          </SelectItem>
                                        ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                {formData.boardFilters[board.id]?.filterColumnId && (() => {
                                  const selectedCol = board.columns.find(c => c.id === formData.boardFilters[board.id]?.filterColumnId);
                                  const labels = getColumnLabels(selectedCol);
                                  const isRelation = selectedCol?.type === 'board_relation' || selectedCol?.type === 'mirror';
                                  const linkedBoardId = isRelation ? String(selectedCol?.settings?.boardIds?.[0] || '') : '';
                                  const relState = linkedBoardId ? relationValueOptions[linkedBoardId] : undefined;
                                  const relationLoading = relState?.loading === true;
                                  // Prefer status/dropdown labels, otherwise linked-board item names.
                                  const valueOptions = labels.length > 0 ? labels : (relState?.names || []);
                                  const setValue = (value: string) => {
                                    setFormData({
                                      ...formData,
                                      boardFilters: {
                                        ...formData.boardFilters,
                                        [board.id]: {
                                          ...formData.boardFilters[board.id],
                                          filterType: 'match_column_value',
                                          filterColumnId: formData.boardFilters[board.id]?.filterColumnId || '',
                                          filterValue: value
                                        }
                                      }
                                    });
                                  };
                                  return (
                                    <div>
                                      <Label className="text-xs">Value</Label>
                                      {valueOptions.length > 0 ? (
                                        <Select
                                          value={formData.boardFilters[board.id]?.filterValue || ''}
                                          onValueChange={setValue}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select a value" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {valueOptions.map((label) => (
                                              <SelectItem key={label} value={label}>{label}</SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      ) : isRelation && relationLoading ? (
                                        <div className="h-8 flex items-center gap-2 text-xs text-gray-500">
                                          <Loader className="h-3 w-3" /> Loading values…
                                        </div>
                                      ) : (
                                        <Input
                                          className="h-8 text-xs"
                                          placeholder="Enter value"
                                          value={formData.boardFilters[board.id]?.filterValue || ''}
                                          onChange={(e) => setValue(e.target.value)}
                                        />
                                      )}
                                      <p className="text-xs text-gray-500 mt-1">
                                        Only show rows where <span className="font-medium">{selectedCol?.name || 'this column'}</span> equals this value
                                        {isRelation && valueOptions.length === 0 && !relationLoading && (
                                          <span className="block text-amber-700">Type the exact linked item name as it appears on the board (case-insensitive).</span>
                                        )}
                                      </p>
                                    </div>
                                  );
                                })()}
                              </div>
                            )}

                            {formData.boardFilters[board.id]?.filterType === 'match_item_via_relation' && (
                              <div className="space-y-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                                <p className="text-xs text-amber-700 font-medium">
                                  Filter via linked board: Match user identity (email or CaseMoversPortalID) in a related board
                                </p>

                                {/* Relation Column (board_relation in this board) */}
                                <div>
                                  <Label htmlFor={`relation-column-${board.id}`} className="text-xs">Relation Column</Label>
                                  <Select
                                    value={formData.boardFilters[board.id]?.relationColumnId || ''}
                                    onValueChange={(value) => handleRelationColumnSelect(board.id, value, board)}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue placeholder="Select relation column" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {board.columns
                                        .filter(col => col.type === 'board_relation' || col.type === 'mirror')
                                        .map(column => (
                                          <SelectItem key={column.id} value={column.id}>
                                            {column.name} ({column.type === 'mirror' ? 'mirror' : 'relation'})
                                          </SelectItem>
                                        ))}
                                    </SelectContent>
                                  </Select>
                                  <p className="text-xs text-gray-500 mt-1">
                                    Select the relation column that links to another board
                                  </p>
                                </div>

                                {/* === MIRROR COLUMN: Intermediate parent board step === */}
                                {formData.boardFilters[board.id]?.isMirrorColumn && formData.boardFilters[board.id]?.linkedBoardId && (
                                  <>
                                    {/* Parent Board Info */}
                                    <div className="p-2 bg-blue-50 rounded border border-blue-200">
                                      <p className="text-xs text-blue-700">
                                        <span className="font-medium">Parent Board: </span>
                                        {parentBoardColumns[board.id]?.boardName || `Board ID: ${formData.boardFilters[board.id]?.linkedBoardId}`}
                                      </p>
                                    </div>

                                    {/* Select relation column on parent board */}
                                    <div>
                                      <Label className="text-xs">Select Relation Column on Parent Board</Label>
                                      {parentBoardColumns[board.id]?.loading ? (
                                        <div className="h-8 flex items-center text-xs text-gray-500">
                                          Loading parent board columns...
                                        </div>
                                      ) : parentBoardColumns[board.id]?.columns?.length > 0 ? (
                                        <Select
                                          value={formData.boardFilters[board.id]?.parentBoardColumnId || ''}
                                          onValueChange={(value) => handleParentBoardColumnSelect(board.id, value)}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select relation column on parent board" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {parentBoardColumns[board.id]?.columns
                                              .filter(col => col.type === 'board_relation')
                                              .map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.name} (relation)
                                                </SelectItem>
                                              ))}
                                          </SelectContent>
                                        </Select>
                                      ) : (
                                        <p className="text-xs text-gray-500 mt-1">No columns found on parent board</p>
                                      )}
                                      <p className="text-xs text-gray-500 mt-1">
                                        Select the relation column that links to the board where user identity is stored
                                      </p>
                                    </div>

                                    {/* Final Board Info */}
                                    {formData.boardFilters[board.id]?.finalBoardId && (
                                      <div className="p-2 bg-green-50 rounded border border-green-200">
                                        <p className="text-xs text-green-700">
                                          <span className="font-medium">Final Board: </span>
                                          {linkedBoardColumns[board.id]?.boardName || `Board ID: ${formData.boardFilters[board.id]?.finalBoardId}`}
                                        </p>
                                      </div>
                                    )}

                                    {/* Match Column (in final board) */}
                                    {formData.boardFilters[board.id]?.finalBoardId && (
                                      <div>
                                        <Label className="text-xs">Match Column (in final board)</Label>
                                        {linkedBoardColumns[board.id]?.loading ? (
                                          <div className="h-8 flex items-center text-xs text-gray-500">
                                            Loading columns...
                                          </div>
                                        ) : linkedBoardColumns[board.id]?.columns?.length > 0 ? (
                                          <Select
                                            value={formData.boardFilters[board.id]?.linkedBoardEmailColumnId || ''}
                                            onValueChange={(value) => {
                                              setFormData({
                                                ...formData,
                                                boardFilters: {
                                                  ...formData.boardFilters,
                                                  [board.id]: {
                                                    ...formData.boardFilters[board.id],
                                                    linkedBoardEmailColumnId: value
                                                  }
                                                }
                                              });
                                            }}
                                          >
                                            <SelectTrigger className="h-8 text-xs">
                                              <SelectValue placeholder="Select column to match user identity" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {linkedBoardColumns[board.id]?.columns.map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.name} ({column.type})
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                        ) : (
                                          <p className="text-xs text-gray-500 mt-1">No columns found</p>
                                        )}
                                        <p className="text-xs text-gray-500 mt-1">
                                          Column to match user identity (email, portal ID, etc.)
                                        </p>
                                      </div>
                                    )}
                                  </>
                                )}

                                {/* === RELATION COLUMN: Direct link (no intermediate step) === */}
                                {!formData.boardFilters[board.id]?.isMirrorColumn && formData.boardFilters[board.id]?.linkedBoardId && (
                                  <>
                                    {/* Linked Board Info (auto-detected) */}
                                    <div className="p-2 bg-green-50 rounded border border-green-200">
                                      <p className="text-xs text-green-700">
                                        <span className="font-medium">Linked Board: </span>
                                        {linkedBoardColumns[board.id]?.boardName || `Board ID: ${formData.boardFilters[board.id]?.linkedBoardId}`}
                                      </p>
                                    </div>

                                    {/* Match Column (in linked board) */}
                                    <div>
                                      <Label htmlFor={`linked-email-column-${board.id}`} className="text-xs">Match Column (in linked board)</Label>
                                      {linkedBoardColumns[board.id]?.loading ? (
                                        <div className="h-8 flex items-center text-xs text-gray-500">
                                          Loading columns...
                                        </div>
                                      ) : linkedBoardColumns[board.id]?.columns?.length > 0 ? (
                                        <Select
                                          value={formData.boardFilters[board.id]?.linkedBoardEmailColumnId || ''}
                                          onValueChange={(value) => {
                                            setFormData({
                                              ...formData,
                                              boardFilters: {
                                                ...formData.boardFilters,
                                                [board.id]: {
                                                  ...formData.boardFilters[board.id],
                                                  linkedBoardEmailColumnId: value
                                                }
                                              }
                                            });
                                          }}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select column to match user email" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {linkedBoardColumns[board.id]?.columns.map(column => (
                                              <SelectItem key={column.id} value={column.id}>
                                                {column.name} ({column.type})
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      ) : (
                                        <Input
                                          id={`linked-email-column-${board.id}`}
                                          className="h-8 text-xs"
                                          placeholder="Enter column ID"
                                          value={formData.boardFilters[board.id]?.linkedBoardEmailColumnId || ''}
                                          onChange={(e) => {
                                            setFormData({
                                              ...formData,
                                              boardFilters: {
                                                ...formData.boardFilters,
                                                [board.id]: {
                                                  ...formData.boardFilters[board.id],
                                                  linkedBoardEmailColumnId: e.target.value
                                              }
                                            }
                                          });
                                        }}
                                      />
                                    )}
                                    <p className="text-xs text-gray-500 mt-1">
                                      Column in linked board to match user identity (email, portal ID, etc.)
                                    </p>
                                  </div>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <Separator />

                        {/* Cascading Filter Section */}
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Cascading Filter (Linked Data)</Label>
                          <p className="text-xs text-gray-500">Filter this board based on filtered items from another board. Example: Show only orders for allowed patients.</p>

                          <div className="space-y-3 mt-3">
                            <div>
                              <Label htmlFor={`cascade-board-${board.id}`} className="text-xs">Cascade From Board</Label>
                              <Select
                                value={formData.cascadeFilters[board.id]?.fromBoardSlug || 'none'}
                                onValueChange={(value) => {
                                  if (value === 'none') {
                                    const { [board.id]: removed, ...rest } = formData.cascadeFilters;
                                    setFormData({
                                      ...formData,
                                      cascadeFilters: rest
                                    });
                                  } else {
                                    setFormData({
                                      ...formData,
                                      cascadeFilters: {
                                        ...formData.cascadeFilters,
                                        [board.id]: {
                                          fromBoardSlug: value,
                                          viaColumnId: formData.cascadeFilters[board.id]?.viaColumnId || ''
                                        }
                                      }
                                    });
                                  }
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue placeholder="No cascading" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">No Cascading Filter</SelectItem>
                                  {formData.selectedBoards
                                    .filter(boardId => boardId !== board.id)
                                    .map(boardId => {
                                      const sourceBoard = clientBoards.find(b => b.id === boardId);
                                      return sourceBoard ? (
                                        <SelectItem key={sourceBoard.id} value={sourceBoard.boardSlug || sourceBoard.id}>
                                          {sourceBoard.name}
                                        </SelectItem>
                                      ) : null;
                                    })}
                                </SelectContent>
                              </Select>
                            </div>

                            {formData.cascadeFilters[board.id]?.fromBoardSlug && formData.cascadeFilters[board.id]?.fromBoardSlug !== 'none' && (
                              <div>
                                <Label htmlFor={`cascade-column-${board.id}`} className="text-xs">Via Link Column</Label>
                                <Select
                                  value={formData.cascadeFilters[board.id]?.viaColumnId || ''}
                                  onValueChange={(value) => {
                                    setFormData({
                                      ...formData,
                                      cascadeFilters: {
                                        ...formData.cascadeFilters,
                                        [board.id]: {
                                          ...formData.cascadeFilters[board.id],
                                          viaColumnId: value
                                        }
                                      }
                                    });
                                  }}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue placeholder="Select link column" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {board.columns
                                      .filter(col => col.type === 'board_relation')
                                      .map(column => (
                                        <SelectItem key={column.id} value={column.id}>
                                          {column.name} (board_relation)
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                                <p className="text-xs text-gray-500 mt-1">
                                  Select the column that links to the source board
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Board Display Filter — show only rows matching these rules */}
                      {(() => {
                        const df = getBoardDisplayFilter(board.id);
                        return (
                          <div className="mt-4 pt-4 border-t space-y-2">
                            <div className="flex items-center justify-between">
                              <div>
                                <Label className="text-sm font-medium flex items-center gap-2">
                                  <SlidersHorizontal className="h-4 w-4 text-orange-600" />
                                  Board Filter (Display)
                                  {df.rules.length > 0 && <span className="text-xs text-gray-400">({df.rules.length} active)</span>}
                                </Label>
                                <p className="text-xs text-gray-500">Show only rows matching these rules. Empty = show all.</p>
                              </div>
                              <div className="flex items-center gap-2">
                                {df.rules.length > 1 && (
                                  <div className="flex items-center bg-gray-100 rounded-md p-0.5">
                                    <button type="button" className={`px-2 py-0.5 text-[10px] font-semibold rounded ${(df.logic || 'and') === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400'}`} onClick={() => setBoardDisplayFilter(board.id, { ...df, logic: 'and' })}>AND</button>
                                    <button type="button" className={`px-2 py-0.5 text-[10px] font-semibold rounded ${df.logic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400'}`} onClick={() => setBoardDisplayFilter(board.id, { ...df, logic: 'or' })}>OR</button>
                                  </div>
                                )}
                                <Button type="button" variant="ghost" size="sm" className="h-6 text-xs text-indigo-600 hover:text-indigo-800" onClick={() => handleAddBoardDisplayFilter(board.id)}>
                                  <Plus className="h-3 w-3 mr-1" />Add filter
                                </Button>
                              </div>
                            </div>
                            {df.rules.map((rule, ruleIdx) => (
                              <div key={ruleIdx} className="border rounded p-2 bg-gray-50 space-y-2">
                                {ruleIdx > 0 && (
                                  <div className="flex items-center gap-2 pb-1">
                                    <span className={`text-[10px] font-semibold uppercase tracking-wider ${df.logic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{df.logic === 'or' ? 'OR' : 'AND'}</span>
                                    <div className="flex-1 border-t border-gray-200" />
                                  </div>
                                )}
                                <div className="flex items-start gap-2">
                                  <div className="grid grid-cols-3 gap-2 flex-1">
                                    <Select value={rule.columnId} onValueChange={(val) => { const col = board.columns.find(c => c.id === val); handleUpdateBoardDisplayFilter(board.id, ruleIdx, { columnId: val, columnTitle: val === '__updated_at__' ? 'Last Updated (Monday)' : (col?.name || '') }); }}>
                                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Column" /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="__updated_at__">Last Updated (Monday)</SelectItem>
                                        {board.columns.map(col => (
                                          <SelectItem key={col.id} value={col.id}>{col.name} <span className="text-gray-400">({col.type})</span></SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                    <Select value={rule.operator} onValueChange={(val) => handleUpdateBoardDisplayFilter(board.id, ruleIdx, { operator: val as WidgetFilterRule['operator'] })}>
                                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectGroup>
                                          <SelectLabel>Text</SelectLabel>
                                          <SelectItem value="equals">Equals</SelectItem>
                                          <SelectItem value="not_equals">Not Equals</SelectItem>
                                          <SelectItem value="contains">Contains</SelectItem>
                                          <SelectItem value="not_contains">Not Contains</SelectItem>
                                        </SelectGroup>
                                        <SelectGroup>
                                          <SelectLabel>Date</SelectLabel>
                                          <SelectItem value="is_today">Is Today</SelectItem>
                                          <SelectItem value="is_this_week">Is This Week</SelectItem>
                                          <SelectItem value="is_this_month">Is This Month</SelectItem>
                                          <SelectItem value="is_past">Is In The Past</SelectItem>
                                          <SelectItem value="is_future">Is In The Future</SelectItem>
                                          <SelectItem value="is_before">Is Before</SelectItem>
                                          <SelectItem value="is_after">Is After</SelectItem>
                                          <SelectItem value="updated_within_days">Updated within last N days</SelectItem>
                                          <SelectItem value="not_updated_within_days">Not updated in last N days</SelectItem>
                                        </SelectGroup>
                                        <SelectGroup>
                                          <SelectLabel>Number</SelectLabel>
                                          <SelectItem value="greater_than">Greater Than</SelectItem>
                                          <SelectItem value="less_than">Less Than</SelectItem>
                                        </SelectGroup>
                                        <SelectGroup>
                                          <SelectLabel>Status / Text</SelectLabel>
                                          <SelectItem value="is_empty">Is Empty</SelectItem>
                                          <SelectItem value="is_not_empty">Is Not Empty</SelectItem>
                                        </SelectGroup>
                                        <SelectGroup>
                                          <SelectLabel>Checkbox</SelectLabel>
                                          <SelectItem value="is_checked">Is Checked</SelectItem>
                                          <SelectItem value="is_unchecked">Is Unchecked</SelectItem>
                                        </SelectGroup>
                                      </SelectContent>
                                    </Select>
                                    {['is_before', 'is_after'].includes(rule.operator) ? (
                                      <Input type="date" value={rule.value} onChange={(e) => handleUpdateBoardDisplayFilter(board.id, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                    ) : ['updated_within_days', 'not_updated_within_days'].includes(rule.operator) ? (
                                      <Input type="number" min={1} placeholder="days" value={rule.value} onChange={(e) => handleUpdateBoardDisplayFilter(board.id, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                    ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                      <Input type="number" placeholder="Number" value={rule.value} onChange={(e) => handleUpdateBoardDisplayFilter(board.id, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                    ) : !['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'].includes(rule.operator) ? (
                                      <Input placeholder="Value" value={rule.value} onChange={(e) => handleUpdateBoardDisplayFilter(board.id, ruleIdx, { value: e.target.value })} className="h-8 text-xs" />
                                    ) : <div />}
                                  </div>
                                  <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0" onClick={() => handleRemoveBoardDisplayFilter(board.id, ruleIdx)}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </CardContent>
                  )}
                </Card>
              ))
            )}
          </div>
        </div>
      </div>
      {showPreview && (
        <div className={isPage ? "hidden lg:block lg:sticky lg:top-[8.5rem] lg:h-[calc(100vh-10rem)] min-h-0" : "hidden h-[calc(92vh-190px)] min-h-0 lg:block"}>
          <DashboardLivePreview
            formData={formData}
            boards={clientBoards as any}
            roleLabel={[
              roles.find(r => r.id === formData.userRole)?.name,
              formData.subRole === 'other' ? formData.customSubRole : formData.subRole === 'non-provider' ? 'Non-Provider' : formData.subRole === 'provider' ? 'Provider' : null,
            ].filter(Boolean).join(' · ') || undefined}
          />
        </div>
      )}
      </div>
      )}

      {isPage ? (
        <div className="mt-8 flex justify-end gap-2 border-t pt-5">
          <Button variant="outline" onClick={onCancel} disabled={savingDashboard}>Cancel</Button>
          <Button onClick={handleSave} disabled={saveDisabled}>
            {savingDashboard ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {savingDashboard ? 'Saving...' : (isEdit ? 'Update' : 'Create')} Dashboard
          </Button>
        </div>
      ) : (
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={savingDashboard}>
          Cancel
        </Button>
        <Button onClick={handleSave} disabled={saveDisabled}>
          {savingDashboard ? (
            <Loader className="h-4 w-4 mr-2" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          {savingDashboard ? 'Saving...' : (isEdit ? 'Update' : 'Create')} Dashboard
        </Button>
      </DialogFooter>
      )}
    </Shell>
  );
};
