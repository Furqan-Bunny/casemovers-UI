'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAdminAllUsers } from '@/hooks/use-admin-all-users';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ClientSelector } from '@/components/admin/client-selector';
import { DashboardFormModal } from '@/components/admin/dashboard-form-modal';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { FieldFormatConfig, BoardExportConfig } from '@/lib/types/dashboard';
import { sanitizeFileColumnGates, sanitizeFileUploadStatusActions, sanitizeExportConfig } from '@/lib/types/dashboard';
import {
  buildExportEnvelope,
  validateImport,
  downloadJson,
  exportFilename,
  type BoardInfoLookup,
  type ExportMode,
} from '@/lib/dashboard-config-io';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  Plus,
  Edit,
  Trash2,
  Eye,
  EyeOff,
  Users,
  Search,
  Settings2,
  Copy,
  Check,
  ChevronRight,
  Grid3x3,
  List,
  BarChart3,
  Filter,
  Save,
  RefreshCw,
  AlertCircle,
  Pencil,
  ChevronDown,
  Download,
  Upload,
  FileJson,
  Sparkles
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// Board and Column interfaces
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

const USER_ROLES = [
  { id: 'medical_practice', name: 'Medical Practice', icon: '🏥' },
  { id: 'internal_user', name: 'Internal User', icon: '👩‍💼' },
  { id: 'external_user', name: 'External User', icon: '👥' },
  { id: 'attorney', name: 'Attorney', icon: '⚖️' },
  { id: 'company_admin', name: 'Company Admin', icon: '👔' },
];

interface DashboardConfig {
  id: string;
  name: string;
  description: string;
  userRole: string;
  subRole?: string | null;
  boards: {
    boardId: string;
    boardName: string;
    boardSlug?: string;
    boardLabel?: string;
    columnLabels?: Record<string, string>;
    columnFormats?: Record<string, FieldFormatConfig>;
    visibleColumns: string[];
    editableColumns?: string[];
    searchableColumns?: string[];
    sumColumns?: string[];
    fileColumns?: string[];
    fileColumnGates?: Record<string, { gateColumnId: string; requiredValues: string[] }>;
    fileUploadStatusActions?: Record<string, { statusColumnId: string; statusValue: string }>;
    exportConfig?: BoardExportConfig;
    filterConfig?: {
      filterType: string;
      filterColumnId: string;
      // For match_column_value (fixed filter: column equals a chosen value)
      filterValue?: string;
      // For match_item_via_relation
      relationColumnId?: string;
      linkedBoardId?: string;
      linkedBoardEmailColumnId?: string;
      // For mirror column (3-step chain)
      isMirrorColumn?: boolean;
      mirrorRelationColumnId?: string;
      parentBoardColumnId?: string;
      finalBoardId?: string;
    };
    cascadeFilterConfig?: {
      fromBoardSlug: string;
      viaColumnId: string;
    };
    showInSidebar?: boolean;
    isPrimaryBoard?: boolean;
    tabGroup?: string;
    enabled: boolean;
  }[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  // NEW: Updates and Timeline configurations
  updatesConfig?: {
    enabled: boolean;
    visibilityMode: 'all' | 'tagged_only';
    allowedTags: string[];
  };
  timelineConfig?: {
    enabled: boolean;
    showCaseCreated: boolean;
    showNotes: boolean;
    boardsConfig: {
      boardId: string;
      boardSlug: string;
      boardName: string;
      includeInTimeline: boolean;
    }[];
    includeBoards?: Record<string, boolean>;
    cardMappings?: Record<string, any>;
    boardFilters?: Record<string, { rules: any[]; logic?: 'and' | 'or' }>;
  };
}

// A format config is worth persisting only if it does something (a non-auto type or any affix/placeholder).
function isMeaningfulFormat(cfg: FieldFormatConfig): boolean {
  if (cfg.type && cfg.type !== 'auto') return true;
  return !!(cfg.prefix || cfg.suffix || cfg.placeholder);
}

export default function CustomDashboardsPage() {
  const router = useRouter();

  // Users/companies that have an individually-built custom dashboard
  const {
    clients: allClients,
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    fetchClients,
    fetchAllExternalUsers,
    fetchAllInternalUsers,
    fetchAllExternalCompanies,
    fetchAllAttorneys,
  } = useAdminAllUsers();
  const [loadingCustom, setLoadingCustom] = useState(false);

  // Client and board state
  const [selectedClient, setSelectedClient] = useState<string>('');
  const [clientBoards, setClientBoards] = useState<MondayBoard[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);

  // Dashboard configurations state
  const [dashboards, setDashboards] = useState<DashboardConfig[]>([]);
  const [loadingDashboards, setLoadingDashboards] = useState(false);
  const [savingDashboard, setSavingDashboard] = useState(false);

  const [selectedDashboard, setSelectedDashboard] = useState<DashboardConfig | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [activeTab, setActiveTab] = useState('all');

  // Deep link from a user's settings page ("Edit this dashboard"):
  // ?client=<client doc id>&edit=<dashboard id>, or &tab=custom.
  const searchParams = useSearchParams();
  const pendingEditId = useRef<string | null>(searchParams.get('edit'));
  useEffect(() => {
    const client = searchParams.get('client');
    if (client) setSelectedClient(client);
    const tab = searchParams.get('tab');
    if (tab) setActiveTab(tab);
    // Read once on arrival; later client/tab changes are the admin's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch boards that client has selected in Monday config
  const fetchClientBoards = useCallback(async () => {
    try {
      setLoadingBoards(true);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page.');
        return;
      }

      // Get client's monday configuration
      const configResponse = await fetch(`/api/admin/monday/configuration?clientId=${selectedClient}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (!configResponse.ok) {
        const errorData = await configResponse.json().catch(() => ({}));
        console.error('Config fetch error:', errorData);
        throw new Error(errorData.error || 'Failed to fetch client configuration');
      }

      const configData = await configResponse.json();
      const selectedBoards = configData.selectedBoards || [];

      if (selectedBoards.length === 0) {
        setClientBoards([]);
        toast.info('This client has no boards selected. Please configure Monday.com boards first.');
        return;
      }

      // Fetch columns for each selected board
      setLoadingColumns(true);
      const columnsResponse = await fetch('/api/admin/monday/columns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient,
          boardIds: selectedBoards.map((b: any) => b.boardId)
        })
      });

      if (!columnsResponse.ok) {
        const errorData = await columnsResponse.json().catch(() => ({}));
        console.error('Columns fetch error:', errorData);

        // If API key is missing or invalid, show helpful message
        if (errorData.error?.includes('API key')) {
          toast.error('Monday.com API key not configured for this client');
          setClientBoards(selectedBoards.map((board: any) => ({
            id: board.boardId,
            name: board.boardName,
            boardSlug: board.boardSlug,
            columns: []
          })));
          return;
        }

        throw new Error(errorData.error || 'Failed to fetch board columns');
      }

      const columnsData = await columnsResponse.json();
      console.log('Columns data received:', columnsData);

      // Merge boards with their columns
      const boardsWithColumns: MondayBoard[] = selectedBoards.map((board: any) => {
        // Get board data from columns response
        const boardData = columnsData.columns?.[board.boardId];

        // Extract columns array from board data
        const columnsArray = boardData?.columns || [];

        console.log(`Board ${board.boardId} columns:`, columnsArray);

        return {
          id: board.boardId,
          name: board.boardName,
          boardSlug: board.boardSlug,
          columns: columnsArray.map((col: any) => ({
            id: col.id,
            name: col.title || col.name || 'Untitled Column',
            type: col.type || 'text',
            settings: col.settings || {}
          }))
        };
      });

      setClientBoards(boardsWithColumns);
      toast.success(`Loaded ${boardsWithColumns.length} board(s) successfully`);
    } catch (error: any) {
      console.error('Error fetching client boards:', error);
      toast.error(error.message || 'Failed to fetch client boards');
      setClientBoards([]);
    } finally {
      setLoadingBoards(false);
      setLoadingColumns(false);
    }
  }, [selectedClient]);

  // Fetch existing dashboard configurations for this client
  const fetchDashboardConfigs = useCallback(async () => {
    try {
      setLoadingDashboards(true);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/dashboard-configs?clientId=${selectedClient}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setDashboards(data.dashboards || []);
      } else if (response.status === 404) {
        // No configs yet, that's fine
        setDashboards([]);
      } else {
        throw new Error('Failed to fetch dashboard configs');
      }
    } catch (error) {
      console.error('Error fetching dashboard configs:', error);
      // Don't show error toast for missing configs
      setDashboards([]);
    } finally {
      setLoadingDashboards(false);
    }
  }, [selectedClient]);

  // Fetch client's boards when client is selected
  useEffect(() => {
    if (selectedClient) {
      fetchClientBoards();
      fetchDashboardConfigs();
    } else {
      setClientBoards([]);
      setDashboards([]);
    }
  }, [selectedClient, fetchClientBoards, fetchDashboardConfigs]);

  // Fetch all users/companies once so we can surface those with a custom dashboard.
  // Fetched globally; filtered per selected client below (handles multi-client entities).
  useEffect(() => {
    setLoadingCustom(true);
    Promise.all([
      fetchClients(),
      fetchAllExternalUsers(),
      fetchAllInternalUsers(),
      fetchAllExternalCompanies(),
      fetchAllAttorneys(),
    ]).finally(() => setLoadingCustom(false));
  }, [fetchClients, fetchAllExternalUsers, fetchAllInternalUsers, fetchAllExternalCompanies, fetchAllAttorneys]);

  // Create/Edit form state - Initialize once and keep stable
  const [formData, setFormData] = useState(() => ({
    name: '',
    description: '',
    userRole: '',
    subRole: null as string | null,
    customSubRole: null as string | null,
    selectedBoards: [] as string[],
    boardConfigs: {} as Record<string, string[]>,
    editableColumns: {} as Record<string, string[]>,
    searchableColumns: {} as Record<string, string[]>,
    sumColumns: {} as Record<string, string[]>,
    fileColumns: {} as Record<string, string[]>,
    fileColumnGates: {} as Record<string, Record<string, { gateColumnId: string; requiredValues: string[] }>>,
    fileUploadStatusActions: {} as Record<string, Record<string, { statusColumnId: string; statusValue: string }>>,
    exportConfigs: {} as Record<string, BoardExportConfig>,
    boardLabels: {} as Record<string, string>,
    columnLabels: {} as Record<string, Record<string, string>>,
    columnFormats: {} as Record<string, Record<string, FieldFormatConfig>>,
    boardFilters: {} as Record<string, {
      filterType: string;
      filterColumnId: string;
      filterValue?: string;
      relationColumnId?: string;
      linkedBoardId?: string;
      linkedBoardEmailColumnId?: string;
      isMirrorColumn?: boolean;
      parentBoardColumnId?: string;
      finalBoardId?: string;
    }>,
    cascadeFilters: {} as Record<string, { fromBoardSlug: string; viaColumnId: string }>,
    displayFilters: {} as Record<string, { rules: any[]; logic?: 'and' | 'or' }>,
    tabGroups: {} as Record<string, string>,
    showInSidebar: {} as Record<string, boolean>,
    isPrimaryBoard: {} as Record<string, boolean>,
    updatesConfig: {
      enabled: false,
      visibilityMode: 'all' as 'all' | 'tagged_only',
      allowedTags: [] as string[]
    },
    timelineConfig: {
      enabled: false,
      showCaseCreated: true,
      showNotes: true,
      includeBoards: {} as Record<string, boolean>
    },
    overviewConfigs: {} as Record<string, any>,
    widgetsConfig: { enabled: false, widgets: [] as any[] }
  }));

  // Compute unique roles that have dashboards for dynamic tabs
  const activeRoles = Array.from(new Set(dashboards.map(d => d.userRole)));

  const filteredDashboards = dashboards.filter(dash => {
    const matchesSearch = !searchQuery ||
      dash.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      dash.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      dash.userRole.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTab = activeTab === 'all' || dash.userRole === activeTab;
    return matchesSearch && matchesTab;
  });

  // Identifiers for the selected client: its document id AND its clientId field,
  // so we can match entities that reference either form (incl. multi-client links).
  const selectedClientIds = new Set<string>();
  if (selectedClient) {
    selectedClientIds.add(selectedClient);
    const field = allClients.find(c => c.id === selectedClient)?.clientId;
    if (field) selectedClientIds.add(field);
  }
  const belongsToSelectedClient = (ids: (string | null | undefined)[]) =>
    ids.some(id => !!id && selectedClientIds.has(id));

  // Users/companies with an individually-built custom dashboard (purple "Custom" badge),
  // scoped to the currently-selected client.
  // People who get a company's dashboard: its users without their own config, and its
  // company admins (who always get the company's).
  const companyUserCount = (companyId: string) => externalUsers.filter(u =>
    u.companyId === companyId && (u.role === 'company_admin' || !u.hasCustomDashboard)
  ).length;

  const customDashboardHolders: {
    key: string; name: string; subtitle?: string; typeLabel: string; icon: string; href: string;
    usedBy?: number; unused?: boolean;
  }[] = [
    ...externalUsers
      .filter(u => u.hasCustomDashboard &&
        belongsToSelectedClient([u.clientId, (u as any).clientDocId]))
      .map(u => ({
        key: `external-${u.id}`,
        name: u.name,
        subtitle: u.email,
        typeLabel: u.role === 'company_admin' ? 'Company Admin' : 'External User',
        icon: '👥',
        href: `/dashboard/admin/users/${u.id}/settings?type=external`,
        // A company admin always gets the company's dashboard; this saved one is never shown.
        unused: u.role === 'company_admin' || !!u.ownDashboardUnused,
      })),
    ...attorneys
      .filter(a => a.hasCustomDashboard &&
        belongsToSelectedClient([a.clientId, ...((a.clients || []).map(c => c.clientId))]))
      .map(a => ({
        key: `attorney-${a.id}`,
        name: a.name,
        subtitle: a.email,
        typeLabel: 'Attorney',
        icon: '⚖️',
        href: `/dashboard/admin/users/${a.id}/settings?type=attorney`,
      })),
    ...internalUsers
      .filter(u => u.hasCustomDashboard &&
        belongsToSelectedClient([u.clientId, (u as any).clientDocId]))
      .map(u => ({
        key: `internal-${u.id}`,
        name: u.name,
        subtitle: u.email,
        typeLabel: 'Internal User',
        icon: '👩‍💼',
        href: `/dashboard/admin/users/${u.id}/settings?type=internal`,
      })),
    ...companies
      .filter(c => c.hasCustomDashboard &&
        belongsToSelectedClient([c.clientId, (c as any).clientDocId, ...((c.clients || []).map(x => x.clientId))]))
      .map(c => ({
        key: `company-${c.id}`,
        name: c.companyName,
        subtitle: c.adminEmail,
        typeLabel: 'Company',
        icon: '🏢',
        href: `/dashboard/admin/users/${c.id}/settings?type=company`,
        usedBy: companyUserCount(c.companyId),
      })),
  ];

  // Role-based dashboards that overlap: active ones for the same role and sub-role are all
  // shown together to the same users, and two with one name can't be told apart.
  const roleKey = (d: DashboardConfig) =>
    `${d.userRole}|${String(d.subRole || '').replace(/_/g, '-')}|${(d as any).customSubRole || ''}`;
  const overlapCount = (d: DashboardConfig) => d.isActive
    ? dashboards.filter(o => o.id !== d.id && o.isActive && roleKey(o) === roleKey(d)).length
    : 0;
  const sameNameCount = (d: DashboardConfig) =>
    dashboards.filter(o => o.id !== d.id && o.name.trim().toLowerCase() === d.name.trim().toLowerCase()).length;
  // Users of this client the directory resolves to a role-based dashboard by this name.
  const roleUsedBy = (d: DashboardConfig) => [
    ...externalUsers.filter(u => belongsToSelectedClient([u.clientId, (u as any).clientDocId])),
    ...internalUsers.filter(u => belongsToSelectedClient([u.clientId, (u as any).clientDocId])),
    ...attorneys.filter(a => belongsToSelectedClient([a.clientId, ...((a.clients || []).map(c => c.clientId))])),
  ].filter((u: any) => u.assignedDashboardName === d.name).length;

  const dashboardWarnings = (d: DashboardConfig) => {
    const out: string[] = [];
    const overlaps = overlapCount(d);
    if (overlaps > 0) out.push(`Shown together with ${overlaps} other active dashboard${overlaps > 1 ? 's' : ''} for the same role`);
    const same = sameNameCount(d);
    if (same > 0) out.push(`${same} other dashboard${same > 1 ? 's have' : ' has'} the same name`);
    return out;
  };

  const filteredCustomHolders = customDashboardHolders.filter(h =>
    !searchQuery ||
    h.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (h.subtitle || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCreateDashboard = () => {
    // Reset form only if modal is not already open
    if (!isCreateModalOpen) {
      setFormData({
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
        displayFilters: {},
        tabGroups: {},
        showInSidebar: {},
        isPrimaryBoard: {},
        updatesConfig: {
          enabled: false,
          visibilityMode: 'all',
          allowedTags: []
        },
        timelineConfig: {
          enabled: false,
          showCaseCreated: true,
          showNotes: true,
          includeBoards: {}
        },
        overviewConfigs: {},
        widgetsConfig: { enabled: false, widgets: [] }
      });
    }
    setIsCreateModalOpen(true);
  };

  const handleEditDashboard = (dashboard: DashboardConfig) => {
    setSelectedDashboard(dashboard);

    // Build timeline includeBoards from timelineConfig.boardsConfig
    const timelineIncludeBoards: Record<string, boolean> = {};
    if (dashboard.timelineConfig?.boardsConfig) {
      dashboard.timelineConfig.boardsConfig.forEach((bc: any) => {
        timelineIncludeBoards[bc.boardId] = bc.includeInTimeline;
      });
    }

    setFormData({
      name: dashboard.name,
      description: dashboard.description,
      userRole: dashboard.userRole,
      subRole: dashboard.subRole || null,
      customSubRole: (dashboard as any).customSubRole || null,
      selectedBoards: dashboard.boards.map(b => b.boardId),
      boardConfigs: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.visibleColumns
      }), {}),
      boardLabels: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.boardLabel ? { [b.boardId]: b.boardLabel } : {})
      }), {}),
      columnLabels: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.columnLabels ? { [b.boardId]: b.columnLabels } : {})
      }), {}),
      columnFormats: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.columnFormats ? { [b.boardId]: b.columnFormats } : {})
      }), {}),
      editableColumns: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.editableColumns || []
      }), {}),
      searchableColumns: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.searchableColumns || []
      }), {}),
      sumColumns: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.sumColumns || []
      }), {}),
      fileColumns: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.fileColumns || []
      }), {}),
      fileColumnGates: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.fileColumnGates && Object.keys(b.fileColumnGates).length > 0 ? { [b.boardId]: b.fileColumnGates } : {})
      }), {}),
      fileUploadStatusActions: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.fileUploadStatusActions && Object.keys(b.fileUploadStatusActions).length > 0 ? { [b.boardId]: b.fileUploadStatusActions } : {})
      }), {}),
      exportConfigs: dashboard.boards.reduce((acc, b) => {
        const exp = sanitizeExportConfig(b.exportConfig);
        return exp ? { ...acc, [b.boardId]: exp } : acc;
      }, {} as Record<string, BoardExportConfig>),
      boardFilters: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.filterConfig ? { [b.boardId]: b.filterConfig } : {})
      }), {}),
      cascadeFilters: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...(b.cascadeFilterConfig ? { [b.boardId]: b.cascadeFilterConfig } : {})
      }), {}),
      displayFilters: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        ...((b as any).displayFilter ? { [b.boardId]: (b as any).displayFilter } : {})
      }), {}),
      showInSidebar: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.showInSidebar !== false
      }), {}),
      isPrimaryBoard: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: b.isPrimaryBoard === true
      }), {}),
      tabGroups: dashboard.boards.reduce((acc, b) => ({
        ...acc,
        [b.boardId]: (b as any).tabGroup || ''
      }), {}),
      updatesConfig: dashboard.updatesConfig || {
        enabled: false,
        visibilityMode: 'all',
        allowedTags: []
      },
      timelineConfig: {
        enabled: dashboard.timelineConfig?.enabled || false,
        showCaseCreated: dashboard.timelineConfig?.showCaseCreated ?? true,
        showNotes: dashboard.timelineConfig?.showNotes ?? true,
        includeBoards: {
          ...timelineIncludeBoards,
          ...(dashboard.timelineConfig?.includeBoards || {})
        },
        cardMappings: dashboard.timelineConfig?.cardMappings || {},
        boardFilters: dashboard.timelineConfig?.boardFilters || {}
      },
      overviewConfigs: (dashboard as any).overviewConfig
        ? { '_global': (dashboard as any).overviewConfig }
        : {},
      widgetsConfig: (dashboard as any).widgetsConfig || { enabled: false, widgets: [] }
    });
    setIsEditModalOpen(true);
  };


  const handleDuplicateDashboard = async (dashboard: DashboardConfig) => {
    if (!selectedClient) {
      toast.error('Please select a client first');
      return;
    }

    try {
      setSavingDashboard(true);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      // The loaded dashboard is already in stored shape, so its config fields
      // (boards, *Config, sub-roles) can be POSTed as-is. The API assigns a
      // fresh id / createdAt; we only override the name.
      const src = dashboard as any;
      const response = await fetch('/api/admin/dashboard-configs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient,
          name: `${dashboard.name} (Copy)`,
          description: dashboard.description || '',
          userRole: dashboard.userRole,
          subRole: dashboard.subRole || null,
          customSubRole: src.customSubRole || null,
          boards: dashboard.boards || [],
          updatesConfig: dashboard.updatesConfig || null,
          timelineConfig: dashboard.timelineConfig || null,
          overviewConfig: src.overviewConfig || null,
          widgetsConfig: src.widgetsConfig || null
        })
      });

      if (!response.ok) {
        throw new Error('Failed to duplicate dashboard configuration');
      }

      toast.success('Dashboard configuration duplicated successfully');
      fetchDashboardConfigs();
    } catch (error) {
      console.error('Error duplicating dashboard:', error);
      toast.error('Failed to duplicate dashboard configuration');
    } finally {
      setSavingDashboard(false);
    }
  };

  const handleSave = async (data: any) => {
    if (!selectedClient) {
      toast.error('Please select a client first');
      return;
    }

    if (!data.name || !data.userRole) {
      toast.error('Please fill in all required fields');
      return;
    }

    const boardsConfig = data.selectedBoards.map((boardId: string) => {
      const board = clientBoards.find(b => b.id === boardId);
      const filterConfig = data.boardFilters?.[boardId];
      const cascadeConfig = data.cascadeFilters?.[boardId];
      const displayFilter = data.displayFilters?.[boardId];
      const editableColumnsForBoard = data.editableColumns?.[boardId] || [];
      const searchableColumnsForBoard = data.searchableColumns?.[boardId] || [];
      const showInSidebarValue = data.showInSidebar?.[boardId] !== false;
      const isPrimaryBoardValue = data.isPrimaryBoard?.[boardId] === true;
      const visibleForBoard = data.boardConfigs[boardId] || [];

      // Rename overrides: keep only non-empty labels for currently-visible columns
      const boardLabelValue = (data.boardLabels?.[boardId] || '').trim();
      const rawColLabels = data.columnLabels?.[boardId] || {};
      const columnLabelsForBoard: Record<string, string> = {};
      for (const colId of visibleForBoard) {
        const lbl = (rawColLabels[colId] || '').trim();
        if (lbl) columnLabelsForBoard[colId] = lbl;
      }

      // Format overrides: keep only meaningful configs for currently-visible columns
      const rawColFormats = data.columnFormats?.[boardId] || {};
      const columnFormatsForBoard: Record<string, FieldFormatConfig> = {};
      for (const colId of visibleForBoard) {
        const cfg = rawColFormats[colId];
        if (cfg && isMeaningfulFormat(cfg)) columnFormatsForBoard[colId] = cfg;
      }

      return {
        boardId,
        boardName: board?.name || '',
        boardSlug: board?.boardSlug || '',
        ...(boardLabelValue ? { boardLabel: boardLabelValue } : {}),
        ...(Object.keys(columnLabelsForBoard).length > 0 ? { columnLabels: columnLabelsForBoard } : {}),
        ...(Object.keys(columnFormatsForBoard).length > 0 ? { columnFormats: columnFormatsForBoard } : {}),
        visibleColumns: visibleForBoard,
        editableColumns: editableColumnsForBoard,
        searchableColumns: searchableColumnsForBoard,
        sumColumns: data.sumColumns[boardId] || [],
        fileColumns: data.fileColumns?.[boardId] || [],
        ...(() => {
          const gates = sanitizeFileColumnGates(data.fileColumnGates?.[boardId]);
          return Object.keys(gates).length > 0 ? { fileColumnGates: gates } : {};
        })(),
        ...(() => {
          const actions = sanitizeFileUploadStatusActions(data.fileUploadStatusActions?.[boardId]);
          return Object.keys(actions).length > 0 ? { fileUploadStatusActions: actions } : {};
        })(),
        ...(() => {
          const exp = sanitizeExportConfig(data.exportConfigs?.[boardId]);
          if (!exp) return {};
          // Only columns the user can see may be excluded (hidden columns never export anyway).
          return { exportConfig: { ...exp, excludedColumns: exp.excludedColumns.filter((id: string) => visibleForBoard.includes(id)) } };
        })(),
        ...(filterConfig && filterConfig.filterType !== 'none' ? { filterConfig } : {}),
        ...(cascadeConfig && cascadeConfig.fromBoardSlug && cascadeConfig.fromBoardSlug !== 'none' ? { cascadeFilterConfig: cascadeConfig } : {}),
        ...(displayFilter && (displayFilter.rules || []).some((r: any) => r.columnId) ? { displayFilter } : {}),
        showInSidebar: showInSidebarValue,
        isPrimaryBoard: isPrimaryBoardValue,
        ...(data.tabGroups?.[boardId] ? { tabGroup: data.tabGroups[boardId] } : {}),
        enabled: true
      };
    });

    try {
      setSavingDashboard(true);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const isEdit = selectedDashboard !== null;
      const url = isEdit
        ? `/api/admin/dashboard-configs/${selectedDashboard.id}`
        : '/api/admin/dashboard-configs';

      // Build timelineConfig with boardsConfig array
      const timelineBoardsConfig = data.selectedBoards.map((boardId: string) => {
        const board = clientBoards.find(b => b.id === boardId);
        return {
          boardId,
          boardSlug: board?.boardSlug || '',
          boardName: board?.name || '',
          includeInTimeline: data.timelineConfig?.includeBoards?.[boardId] || false
        };
      });

      // Always save config with enabled flag (so API knows when to hide tabs)
      const timelineConfig = {
        enabled: data.timelineConfig?.enabled || false,
        showCaseCreated: data.timelineConfig?.showCaseCreated ?? true,
        showNotes: data.timelineConfig?.showNotes ?? true,
        boardsConfig: timelineBoardsConfig,
        includeBoards: data.timelineConfig?.includeBoards || {},
        cardMappings: data.timelineConfig?.cardMappings || {},
        boardFilters: data.timelineConfig?.boardFilters || {}
      };

      const updatesConfig = {
        enabled: data.updatesConfig?.enabled || false,
        visibilityMode: data.updatesConfig?.visibilityMode || 'all',
        allowedTags: data.updatesConfig?.allowedTags || []
      };

      // Overview config (global, not per-board)
      // Build columnTitles map so frontend can display column names instead of IDs
      const rawOverviewConfig = data.overviewConfigs?.['_global'] || null;
      let overviewConfig = rawOverviewConfig;
      if (rawOverviewConfig?.enabled && rawOverviewConfig.sections?.length > 0) {
        const columnTitles: Record<string, string> = {};
        for (const section of rawOverviewConfig.sections) {
          for (const colKey of (section.columns || [])) {
            const [boardId, columnId] = colKey.split(':');
            if (!columnId) continue;
            const board = clientBoards.find(b => b.id === boardId);
            const col = board?.columns?.find((c: any) => c.id === columnId);
            if (col) {
              columnTitles[columnId] = col.name;
            }
          }
        }
        overviewConfig = { ...rawOverviewConfig, columnTitles };
      }

      const response = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient,
          name: data.name,
          description: data.description,
          userRole: data.userRole,
          subRole: data.subRole || null,
          customSubRole: data.customSubRole || null,
          boards: boardsConfig,
          updatesConfig,
          timelineConfig,
          overviewConfig,
          widgetsConfig: data.widgetsConfig || { enabled: false, widgets: [] }
        })
      });

      if (!response.ok) {
        // Surface server-side validation messages (e.g. widget schema errors) to the admin.
        const err = await response.json().catch(() => null);
        const details = Array.isArray(err?.details) ? err.details.slice(0, 3).join('; ') : '';
        throw new Error(details
          ? `${err?.error || 'Invalid configuration'}: ${details}`
          : `Failed to ${isEdit ? 'update' : 'save'} dashboard configuration`);
      }

      toast.success(`Dashboard configuration ${isEdit ? 'updated' : 'saved'} successfully`);
      setIsCreateModalOpen(false);
      setIsEditModalOpen(false);
      fetchDashboardConfigs();
    } catch (error) {
      console.error('Error saving dashboard:', error);
      toast.error((error as Error)?.message || `Failed to ${selectedDashboard ? 'update' : 'save'} dashboard configuration`);
    } finally {
      setSavingDashboard(false);
    }
  };

  const handleDeleteDashboard = async (dashboardId: string) => {
    if (!confirm('Are you sure you want to delete this dashboard configuration?')) {
      return;
    }

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/dashboard-configs/${dashboardId}?clientId=${selectedClient}`, {
        method: 'DELETE',
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Delete error response:', errorData);
        throw new Error(errorData.error || 'Failed to delete dashboard configuration');
      }

      toast.success('Dashboard configuration deleted');
      fetchDashboardConfigs(); // Refresh the list
    } catch (error: any) {
      console.error('Error deleting dashboard:', error);
      toast.error(error.message || 'Failed to delete dashboard configuration');
    }
  };

  const handleToggleActive = async (dashboardId: string) => {
    const dashboard = dashboards.find(d => d.id === dashboardId);
    if (!dashboard) return;

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/dashboard-configs/${dashboardId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient,
          isActive: !dashboard.isActive
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update dashboard status');
      }

      toast.success(`Dashboard ${dashboard.isActive ? 'deactivated' : 'activated'}`);
      fetchDashboardConfigs();
    } catch (error) {
      console.error('Error toggling dashboard:', error);
      toast.error('Failed to update dashboard status');
    }
  };

  const handleBoardSelection = useCallback((boardId: string, checked: boolean) => {
    setFormData((prev) => {
      if (checked) {
        return {
          ...prev,
          selectedBoards: [...prev.selectedBoards, boardId],
          boardConfigs: {
            ...prev.boardConfigs,
            [boardId]: []
          }
        };
      } else {
        const { [boardId]: removed, ...rest } = prev.boardConfigs;
        return {
          ...prev,
          selectedBoards: prev.selectedBoards.filter(id => id !== boardId),
          boardConfigs: rest
        };
      }
    });
  }, []);

  const handleColumnSelection = useCallback((boardId: string, columnId: string, checked: boolean) => {
    setFormData((prev) => {
      const currentColumns = prev.boardConfigs[boardId] || [];
      return {
        ...prev,
        boardConfigs: {
          ...prev.boardConfigs,
          [boardId]: checked
            ? [...currentColumns, columnId]
            : currentColumns.filter(id => id !== columnId)
        }
      };
    });
  }, []);

  // ---- JSON export / import -------------------------------------------------
  // Board metadata lookup (id -> name + {colId: title}) so clean exports show
  // names instead of ids and imports can validate that columns still exist.
  const boardInfoLookup: BoardInfoLookup = clientBoards.reduce((acc, b) => {
    acc[b.id] = {
      name: b.name,
      columns: b.columns.reduce((cols, c) => {
        cols[c.id] = c.name;
        return cols;
      }, {} as Record<string, string>),
    };
    return acc;
  }, {} as BoardInfoLookup);

  const exportDashboard = (dashboard: DashboardConfig, mode: ExportMode) => {
    const src = dashboard as any;
    const envelope = buildExportEnvelope(
      {
        name: dashboard.name,
        description: dashboard.description,
        userRole: dashboard.userRole,
        subRole: dashboard.subRole || null,
        customSubRole: src.customSubRole || null,
        boards: dashboard.boards as any,
        updatesConfig: dashboard.updatesConfig,
        timelineConfig: dashboard.timelineConfig,
        overviewConfig: src.overviewConfig,
        widgetsConfig: src.widgetsConfig,
      },
      { kind: 'role-dashboard', mode, boardInfo: boardInfoLookup, source: { clientId: selectedClient, configId: dashboard.id } }
    );
    downloadJson(exportFilename('role-dashboard', dashboard.name, mode), envelope);
    toast.success(mode === 'clean' ? 'Exported AI-review copy' : 'Exported dashboard JSON');
  };

  const importInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = ''; // allow re-importing the same file
    if (!file) return;

    if (!selectedClient) {
      toast.error('Please select a client first');
      return;
    }
    if (clientBoards.length === 0) {
      toast.error('Boards are still loading. Try again in a moment.');
      return;
    }

    let parsed: any;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      toast.error('Could not read file — invalid JSON.');
      return;
    }

    const result = validateImport(parsed, boardInfoLookup);
    if (!result.ok || !result.config) {
      toast.error(result.errors[0] || 'Import failed.');
      return;
    }
    result.warnings.forEach(w => toast.warning(w));

    try {
      setSavingDashboard(true);
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const cfg = result.config;
      const response = await fetch('/api/admin/dashboard-configs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken || '' },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient,
          name: `${cfg.name || 'Imported Dashboard'} (Imported)`,
          description: cfg.description || '',
          userRole: cfg.userRole || 'external_user',
          subRole: cfg.subRole || null,
          customSubRole: cfg.customSubRole || null,
          boards: cfg.boards || [],
          updatesConfig: cfg.updatesConfig || null,
          timelineConfig: cfg.timelineConfig || null,
          overviewConfig: cfg.overviewConfig || null,
          widgetsConfig: cfg.widgetsConfig || null,
        }),
      });
      if (!response.ok) throw new Error('Failed to import dashboard configuration');
      toast.success('Dashboard imported. Review it, then activate when ready.');
      fetchDashboardConfigs();
    } catch (error: any) {
      console.error('Error importing dashboard:', error);
      toast.error(error.message || 'Failed to import dashboard');
    } finally {
      setSavingDashboard(false);
    }
  };

  useEffect(() => {
    if (!pendingEditId.current || loadingBoards || loadingDashboards || clientBoards.length === 0) return;
    const target = dashboards.find(d => d.id === pendingEditId.current);
    if (!target) return;
    pendingEditId.current = null;
    handleEditDashboard(target);
    // handleEditDashboard is recreated every render; the ref makes this run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboards, clientBoards, loadingBoards, loadingDashboards]);

  return (
    <div className="p-4 md:p-6">
          {/* Page Header */}
          <div className="mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="flex items-center gap-3">
                <LayoutDashboard className="h-8 w-8 text-blue-600" />
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Custom Dashboards</h1>
                  <p className="text-gray-600">Configure Monday.com board visibility for different user roles</p>
                </div>
              </div>
              <div className="w-full lg:w-80">
                <ClientSelector
                  value={selectedClient}
                  onValueChange={setSelectedClient}
                  label="Select Client"
                  placeholder="Choose a medical practice..."
                  required
                />
              </div>
            </div>
          </div>

          {/* No Client Selected Alert */}
          {!selectedClient && (
            <Alert className="mb-6">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Please select a client to view and configure their dashboard settings.
              </AlertDescription>
            </Alert>
          )}

          {/* Loading State */}
          {selectedClient && (loadingBoards || loadingDashboards) && (
            <div className="flex items-center justify-center py-12">
              <Loader className="h-8 w-8 text-gray-400 mr-2" />
              <span className="text-gray-600">Loading...</span>
            </div>
          )}

          {/* Stats - Only show when client is selected and not loading */}
          {selectedClient && !loadingBoards && !loadingDashboards && (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Dashboards</CardTitle>
                <Grid3x3 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{dashboards.length}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active</CardTitle>
                <Eye className="h-4 w-4 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{dashboards.filter(d => d.isActive).length}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">User Roles</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{new Set(dashboards.map(d => d.userRole)).size}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Available Boards</CardTitle>
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{clientBoards.length}</div>
              </CardContent>
            </Card>
          </div>

          {/* Role Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-6">
            <TabsList>
              <TabsTrigger value="all">All ({dashboards.length})</TabsTrigger>
              {activeRoles.map(roleId => {
                const role = USER_ROLES.find(r => r.id === roleId);
                const count = dashboards.filter(d => d.userRole === roleId).length;
                return (
                  <TabsTrigger key={roleId} value={roleId}>
                    {role?.icon} {role?.name || roleId} ({count})
                  </TabsTrigger>
                );
              })}
              {customDashboardHolders.length > 0 && (
                <TabsTrigger value="custom">
                  ✨ Custom ({customDashboardHolders.length})
                </TabsTrigger>
              )}
            </TabsList>
          </Tabs>

          {/* Actions & Search */}
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Search dashboards..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <ToggleGroup type="single" value={viewMode} onValueChange={(val) => val && setViewMode(val as 'card' | 'table')} variant="outline" size="sm">
              <ToggleGroupItem value="card" aria-label="Card view">
                <Grid3x3 className="h-4 w-4" />
              </ToggleGroupItem>
              <ToggleGroupItem value="table" aria-label="Table view">
                <List className="h-4 w-4" />
              </ToggleGroupItem>
            </ToggleGroup>
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={savingDashboard || clientBoards.length === 0}>
              <Upload className="h-4 w-4 mr-2" />
              Import JSON
            </Button>
            <Button onClick={handleCreateDashboard}>
              <Plus className="h-4 w-4 mr-2" />
              Create Dashboard
            </Button>
          </div>

          {/* Custom Dashboards Tab - users/companies with an individual custom dashboard */}
          {activeTab === 'custom' && (
            <div className="space-y-3">
              {loadingCustom ? (
                <div className="flex items-center justify-center py-12">
                  <Loader className="h-6 w-6 text-gray-400 mr-2" />
                  <span className="text-gray-600">Loading custom dashboards...</span>
                </div>
              ) : filteredCustomHolders.length === 0 ? (
                <Card className="p-12 text-center">
                  <LayoutDashboard className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No custom dashboards</h3>
                  <p className="text-gray-600">
                    {searchQuery
                      ? 'Try adjusting your search'
                      : 'Custom dashboards are built individually from a user or company settings page.'}
                  </p>
                </Card>
              ) : (
                filteredCustomHolders.map(holder => (
                  <Card
                    key={holder.key}
                    className="cursor-pointer transition-colors hover:bg-gray-50"
                    onClick={() => router.push(holder.href)}
                  >
                    <CardContent className="flex items-center justify-between py-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{holder.icon}</span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-gray-900">{holder.name}</span>
                            <Badge className="bg-purple-100 text-purple-800 text-xs">Custom</Badge>
                            {holder.unused && (
                              <Badge className="bg-amber-100 text-amber-800 text-xs">Not used</Badge>
                            )}
                          </div>
                          {holder.subtitle && (
                            <p className="text-xs text-muted-foreground">{holder.subtitle}</p>
                          )}
                          {holder.unused ? (
                            <p className="text-xs text-amber-700 mt-0.5">Company admins get their company&apos;s dashboard, so this one is never shown.</p>
                          ) : holder.usedBy !== undefined ? (
                            <p className="text-xs text-gray-600 mt-0.5">Used by {holder.usedBy} {holder.usedBy === 1 ? 'person' : 'people'}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="secondary" className="text-xs">{holder.typeLabel}</Badge>
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          )}

          {/* Table View */}
          {activeTab !== 'custom' && viewMode === 'table' && filteredDashboards.length > 0 && (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Boards</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDashboards.map(dashboard => {
                    const role = USER_ROLES.find(r => r.id === dashboard.userRole);
                    return (
                      <TableRow key={dashboard.id}>
                        <TableCell>
                          <div>
                            <span className="font-medium">{dashboard.name}</span>
                            {dashboard.description && (
                              <p className="text-xs text-muted-foreground mt-0.5">{dashboard.description}</p>
                            )}
                            <p className="text-xs text-gray-600 mt-0.5">Used by {roleUsedBy(dashboard)}</p>
                            {dashboardWarnings(dashboard).map(w => (
                              <p key={w} className="text-xs text-amber-700 mt-0.5 flex items-center gap-1">
                                <AlertCircle className="h-3 w-3 shrink-0" />{w}
                              </p>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="text-xs">
                            {role?.icon} {role?.name || dashboard.userRole}
                            {dashboard.subRole && ` (${dashboard.subRole === 'provider' ? 'Provider' : (dashboard.subRole === 'non_provider' || dashboard.subRole === 'non-provider') ? 'Non-Provider' : (dashboard as any).customSubRole || 'Others'})`}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {dashboard.boards.map(board => (
                              <Badge key={board.boardId} variant="outline" className="text-xs font-normal">
                                {board.boardName}
                              </Badge>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          {dashboard.isActive ? (
                            <Badge className="bg-green-100 text-green-800 text-xs">Active</Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs">Inactive</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => handleToggleActive(dashboard.id)}>
                              {dashboard.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleDuplicateDashboard(dashboard)}>
                              <Copy className="h-4 w-4" />
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" title="Export JSON">
                                  <Download className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => exportDashboard(dashboard, 'full')}>
                                  <FileJson className="h-4 w-4 mr-2" />
                                  Export JSON (full)
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => exportDashboard(dashboard, 'clean')}>
                                  <Sparkles className="h-4 w-4 mr-2" />
                                  Export for AI (clean)
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                            <Button variant="ghost" size="sm" onClick={() => handleEditDashboard(dashboard)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleDeleteDashboard(dashboard.id)}>
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}

          {/* Card View */}
          {activeTab !== 'custom' && viewMode === 'card' && filteredDashboards.length > 0 && (
            <div className="space-y-4">
              {filteredDashboards.map(dashboard => (
                <Card key={dashboard.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <CardTitle className="text-lg">{dashboard.name}</CardTitle>
                          {dashboard.isActive ? (
                            <Badge className="bg-green-100 text-green-800">Active</Badge>
                          ) : (
                            <Badge variant="outline">Inactive</Badge>
                          )}
                        </div>
                        {dashboard.description && (
                          <CardDescription className="mb-3">{dashboard.description}</CardDescription>
                        )}
                        <p className="text-sm text-gray-600 mb-2">Used by {roleUsedBy(dashboard)} {roleUsedBy(dashboard) === 1 ? 'person' : 'people'}</p>
                        {dashboardWarnings(dashboard).map(w => (
                          <p key={w} className="text-sm text-amber-700 mb-2 flex items-center gap-1">
                            <AlertCircle className="h-4 w-4 shrink-0" />{w}
                          </p>
                        ))}
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">
                            {USER_ROLES.find(r => r.id === dashboard.userRole)?.icon}{' '}
                            {USER_ROLES.find(r => r.id === dashboard.userRole)?.name}
                            {dashboard.subRole && ` (${dashboard.subRole === 'provider' ? 'Provider' : (dashboard.subRole === 'non_provider' || dashboard.subRole === 'non-provider') ? 'Non-Provider' : (dashboard as any).customSubRole || 'Others'})`}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => handleToggleActive(dashboard.id)}>
                          {dashboard.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDuplicateDashboard(dashboard)}>
                          <Copy className="h-4 w-4" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" title="Export JSON">
                              <Download className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => exportDashboard(dashboard, 'full')}>
                              <FileJson className="h-4 w-4 mr-2" />
                              Export JSON (full)
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => exportDashboard(dashboard, 'clean')}>
                              <Sparkles className="h-4 w-4 mr-2" />
                              Export for AI (clean)
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                        <Button variant="ghost" size="sm" onClick={() => handleEditDashboard(dashboard)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDeleteDashboard(dashboard.id)}>
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  {dashboard.boards.length > 0 && (
                    <CardContent className="pt-0">
                      <Collapsible>
                        <div className="flex items-center gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            {dashboard.boards.map(board => (
                              <Badge key={board.boardId} variant="outline" className="text-xs font-normal">
                                {board.boardName}
                              </Badge>
                            ))}
                          </div>
                          <CollapsibleTrigger asChild>
                            <Button variant="ghost" size="sm" className="ml-auto shrink-0">
                              <ChevronDown className="h-4 w-4 transition-transform duration-200 [[data-state=open]_&]:rotate-180" />
                              <span className="text-xs ml-1">Details</span>
                            </Button>
                          </CollapsibleTrigger>
                        </div>
                        <CollapsibleContent>
                          <div className="space-y-2 mt-3">
                            {dashboard.boards.map(board => (
                              <div key={board.boardId} className="flex items-center justify-between p-2.5 bg-gray-50 rounded-lg">
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-0.5">
                                    <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
                                    <span className="font-medium text-sm">{board.boardName}</span>
                                  </div>
                                  <div className="flex items-center gap-3 text-xs text-gray-500">
                                    <span className="flex items-center gap-1">
                                      <Eye className="h-3 w-3" />
                                      {board.visibleColumns.length} visible
                                    </span>
                                    {(board.editableColumns?.length || 0) > 0 && (
                                      <span className="flex items-center gap-1 text-green-600">
                                        <Pencil className="h-3 w-3" />
                                        {board.editableColumns?.length} editable
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {board.filterConfig && board.filterConfig.filterType !== 'none' && (
                                  <Badge variant="outline" className="text-xs">
                                    <Filter className="h-3 w-3 mr-1" />
                                    Filtered
                                  </Badge>
                                )}
                              </div>
                            ))}
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )}

          {activeTab !== 'custom' && filteredDashboards.length === 0 && (
            <Card className="p-12 text-center">
              <LayoutDashboard className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No dashboards found</h3>
              <p className="text-gray-600 mb-4">
                {searchQuery || activeTab !== 'all' ? 'Try adjusting your search or filter' : 'Create your first custom dashboard to get started'}
              </p>
              {!searchQuery && activeTab === 'all' && (
                <Button onClick={handleCreateDashboard} disabled={clientBoards.length === 0}>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Dashboard
                </Button>
              )}
            </Card>
          )}
          </>
          )}

      {/* Create Modal */}
      {isCreateModalOpen && (
        <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
          <DashboardFormModal
            isEdit={false}
            clientBoards={clientBoards}
            clientId={selectedClient}
            savingDashboard={savingDashboard}
            onSave={handleSave}
            onCancel={() => setIsCreateModalOpen(false)}
          />
        </Dialog>
      )}

      {/* Edit Modal */}
      {isEditModalOpen && selectedDashboard && (
        <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
          <DashboardFormModal
            isEdit={true}
            initialData={formData}
            clientBoards={clientBoards}
            clientId={selectedClient}
            savingDashboard={savingDashboard}
            onSave={handleSave}
            onCancel={() => setIsEditModalOpen(false)}
          />
        </Dialog>
      )}
    </div>
  );
}
