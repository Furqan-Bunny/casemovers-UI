'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { WidgetFilterRule as SharedWidgetFilterRule } from '@/lib/types/dashboard';
import type { AdminWidget, AdminWidgetsConfig } from '@/components/admin/widgets/widget-shared';
import { WidgetMetricConfig } from '@/components/admin/widgets/widget-metric-config';
import { resequenceOrder, serializeWidgetsConfig } from '@/lib/widgets/normalize';
import { SUM_COLUMN_ELIGIBLE_TYPES } from '@/lib/monday-column-kinds';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SecurityConditionsBuilder, type MatchGroup } from '@/components/admin/security-conditions-builder';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { toast } from 'sonner';
import { CopyDashboardPicker } from '@/components/admin/copy-dashboard-picker';
import { EffectiveDashboardPanel } from '@/components/admin/effective-dashboard-panel';
import { ExtensionAccessPanel } from '@/components/admin/extension-access-panel';
import type { EffectiveDashboard } from '@/lib/effective-dashboard';
import { LAW_FIRM_TEMPLATE_ID, LAW_FIRM_TEMPLATE_NAME, LAW_FIRM_TEMPLATE_HREF } from '@/lib/dashboard-template-ids';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { FieldFormatConfig, BoardExportConfig } from '@/lib/types/dashboard';
import { sanitizeFileColumnGates, sanitizeFileUploadStatusActions, sanitizeExportConfig } from '@/lib/types/dashboard';
import { ExportSettingsSection } from '@/components/admin/export-settings-section';
import {
  buildExportEnvelope,
  validateImport,
  downloadJson,
  exportFilename,
  type BoardInfoLookup,
  type ExportMode,
} from '@/lib/dashboard-config-io';
import {
  ArrowLeft,
  ArrowRightLeft,
  User,
  Copy,
  Mail,
  Building2,
  Shield,
  Calendar,
  LayoutDashboard,
  Plus,
  Settings2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Save,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Edit,
  Search,
  Grip,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  MessageSquare,
  Tag,
  X,
  Settings,
  Layers,
  FileText,
  Briefcase,
  Activity,
  Hash,
  Star,
  DollarSign,
  Heart,
  MapPin,
  SlidersHorizontal,
  Pencil,
  Paperclip,
  Download,
  Upload,
  FileJson,
  Sparkles,
  Lock
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';

import { Loader } from '@/components/ui/loader';
// Interfaces
interface UserData {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  clientId?: string;
  clientName?: string;
  companyId?: string;
  companyName?: string;
  companyDomain?: string;
  lawFirmName?: string;
  clients?: { clientId: string; clientName: string }[];
  createdAt?: string;
  lastLoginAt?: string;
  userType: 'external' | 'internal' | 'attorney' | 'company';
  customDashboardConfig?: CustomDashboardConfig | null;
  isMedicalPracticeAdmin?: boolean;
  isCompanyAdmin?: boolean;
}

interface UpdatesConfig {
  enabled: boolean;
  visibilityMode: 'all' | 'tagged_only';
  allowedTags: string[];
}

interface TimelineCustomField {
  id: string;
  label: string;
  columnId: string;
}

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

interface TimelineBoardConfig {
  boardId: string;
  boardSlug: string;
  boardName: string;
  includeInTimeline: boolean;
}

type TimelineFilterOperator =
  | 'equals' | 'not_equals' | 'contains' | 'not_contains'
  | 'is_empty' | 'is_not_empty' | 'is_checked' | 'is_unchecked'
  | 'is_today' | 'is_this_week' | 'is_this_month' | 'is_past' | 'is_future' | 'is_before' | 'is_after'
  | 'greater_than' | 'less_than';

interface TimelineFilterRule {
  columnId: string;
  operator: TimelineFilterOperator;
  value: string;
  columnTitle?: string;
}

interface TimelineBoardFilter {
  rules: TimelineFilterRule[];
  logic?: 'and' | 'or';
}

interface TimelineConfig {
  enabled: boolean;
  showCaseCreated: boolean;
  showNotes: boolean;
  boardsConfig: TimelineBoardConfig[];
  includeBoards?: Record<string, boolean>;
  cardMappings?: Record<string, TimelineCardMapping>;
  boardFilters?: Record<string, TimelineBoardFilter>;
}

interface OverviewSection {
  id: string;
  title: string;
  icon: string;
  color: string;
  columns: string[];
  order: number;
  expanded?: boolean;
  // Optional per-field display filters, keyed by column key ("boardId:columnId").
  columnFilters?: Record<string, { rules: WidgetFilterRule[]; logic?: 'and' | 'or' }>;
}

interface OverviewConfig {
  enabled: boolean;
  sections: OverviewSection[];
  // Admin rename per Overview field, keyed by "boardId:columnId". Overrides the board-level rename.
  columnLabelsByKey?: Record<string, string>;
}

interface CustomDashboardConfig {
  enabled: boolean;
  boards: BoardConfig[];
  updatesConfig?: UpdatesConfig;
  timelineConfig?: TimelineConfig;
  overviewConfig?: OverviewConfig;
  widgetsConfig?: WidgetsConfig;
}

interface BoardColumn {
  id: string;
  title: string;
  type: string;
  settings?: {
    boardIds?: number[];
    [key: string]: any;
  };
}

interface FilterConfig {
  filterType: string;
  filterColumnId: string;
  // For match_column_value filter type (fixed admin-set value)
  filterValue?: string;
  // For match_item_via_relation filter type
  relationColumnId?: string;
  linkedBoardId?: string;
  linkedBoardEmailColumnId?: string;
  // For mirror column (3-step chain)
  isMirrorColumn?: boolean;
  mirrorRelationColumnId?: string;
  parentBoardColumnId?: string;
  finalBoardId?: string;
  // For match_conditions (grouped multi-condition security filter)
  groups?: MatchGroup[];
}

interface CascadeFilterConfig {
  fromBoardSlug: string;
  viaColumnId: string;
}

interface BoardConfig {
  boardId: string;
  boardName: string;
  boardSlug: string;
  boardLabel?: string;                     // custom display name (cosmetic)
  columnLabels?: Record<string, string>;   // { mondayColumnId: custom name } — visible columns only
  columnFormats?: Record<string, FieldFormatConfig>; // { mondayColumnId: format config } — visible columns only
  visibleColumns: string[];
  editableColumns: string[];
  searchableColumns: string[];
  sumColumns?: string[];
  fileColumns?: string[];                  // file columns the user may add/delete files on (synced to Monday)
  // Conditional file visibility gates: hide a file column's files (display + download) until
  // a status column on the same row equals a required value (e.g. hide "Bill" until "Bill
  // Approved" = "Approved"). { [fileColumnId]: { gateColumnId, requiredValues } }.
  fileColumnGates?: Record<string, { gateColumnId: string; requiredValues: string[] }>;
  // On-upload status actions: uploading to a file column auto-sets a status column (e.g.
  // upload to "Bill" → "Bill Approved" = "Pending"). { [fileColumnId]: { statusColumnId, statusValue } }.
  fileUploadStatusActions?: Record<string, { statusColumnId: string; statusValue: string }>;
  // Data export (CSV / Excel / PDF): off unless enabled; visible columns export unless excluded.
  exportConfig?: BoardExportConfig;
  filterConfig?: FilterConfig;
  cascadeFilterConfig?: CascadeFilterConfig;
  displayFilter?: { rules: TimelineFilterRule[]; logic?: 'and' | 'or' };  // admin display filter (show only matching rows)
  enabled: boolean;
  expanded?: boolean;
  showInSidebar?: boolean;
  isPrimaryBoard?: boolean;
  // Anchor board slug(s) — THIS board merges into those board(s)' tab(s) on the patient page
  // (grouped by source) instead of getting its own tab. Array = merge into MULTIPLE tabs (e.g.
  // Nashville MRI under both OneTree AND Sport Ortho Appointments). Empty/undefined = own tab.
  // A plain string is still accepted for backward compatibility.
  tabGroup?: string | string[];
  clientId?: string;    // which linked client this board belongs to (multi-client companies)
  clientName?: string;  // display name of the owning client
}

// Widget types are shared with the admin dashboard modal and the renderer (lib/types/dashboard.ts).
// TODO(widgets): swap this page's inline widget editor for <WidgetsConfigSection /> from
// components/admin/widgets so per-user overrides get the same metric/column/filter UI.
type WidgetFilterRule = SharedWidgetFilterRule;
type DashboardWidget = AdminWidget;
type WidgetsConfig = AdminWidgetsConfig;

interface AvailableBoard {
  id: string;
  name: string;
  boardSlug?: string;
  columns: BoardColumn[];
  clientId?: string;    // which linked client this board comes from
  clientName?: string;
}

export default function UserSettingsPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const userId = params.userId as string;
  const userType = searchParams.get('type') || 'external';

  // State
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [configMode, setConfigMode] = useState<'default' | 'custom' | 'copy' | 'template'>('default');
  // This page edits a shared dashboard template (not a user) — e.g. the Law Firm Template that
  // new law firms are linked to. It is always a full custom dashboard.
  const isTemplatePage = userType === 'template';
  const [detaching, setDetaching] = useState(false);
  // Name of the user whose dashboard was copied (kept so the Copy screen stays put and
  // shows WHICH user was copied, instead of silently jumping to the Custom editor).
  const [copiedSourceName, setCopiedSourceName] = useState<string | null>(null);
  // Source user id + type of a copied dashboard, so saved copies stay linked to their source
  // and later edits can be synced to everyone who shares this dashboard.
  const [copiedSourceMeta, setCopiedSourceMeta] = useState<{ id: string; userType: string } | null>(null);
  // Independent copy: when true this dashboard is DETACHED from its source — no copiedFrom*
  // link is written, so it's excluded from sync groups and shows its own name (`dashboardName`)
  // instead of a "Copied from X" label. Also used by the "Make independent" (detach) action.
  const [isIndependentCopy, setIsIndependentCopy] = useState(false);
  const [dashboardName, setDashboardName] = useState('');
  // Sync-modal state: after saving, if this dashboard is shared, offer to push changes to the group.
  const [syncModal, setSyncModal] = useState<{ open: boolean; members: any[]; sourceUserId: string; sourceName: string; loading: boolean } | null>(null);
  const [customBoards, setCustomBoards] = useState<BoardConfig[]>([]);
  const [availableBoards, setAvailableBoards] = useState<AvailableBoard[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [selectedBoardToAdd, setSelectedBoardToAdd] = useState<string>('');
  const [defaultConfig, setDefaultConfig] = useState<any>(null);
  const [effectiveDashboard, setEffectiveDashboard] = useState<EffectiveDashboard | null>(null);
  const [isMedicalPracticeAdmin, setIsMedicalPracticeAdmin] = useState(false);

  // Updates and Timeline configuration state
  const [updatesConfig, setUpdatesConfig] = useState<UpdatesConfig>({
    enabled: false,
    visibilityMode: 'all',
    allowedTags: []
  });
  const [timelineConfig, setTimelineConfig] = useState<TimelineConfig>({
    enabled: false,
    showCaseCreated: true,
    showNotes: true,
    boardsConfig: [],
    includeBoards: {},
    cardMappings: {}
  });
  const [newTag, setNewTag] = useState('');
  const [overviewConfig, setOverviewConfigState] = useState<OverviewConfig>({
    enabled: false,
    sections: []
  });
  const [widgetsConfig, setWidgetsConfig] = useState<WidgetsConfig>({
    enabled: false,
    widgets: []
  });

  // Load another user's effective dashboard config into the custom editor (one-time copy),
  // then switch to Custom mode so it can be reviewed/tweaked and saved normally.
  const applyCopiedConfig = (cfg: any, sourceName: string, source?: { id: string; userType: string }) => {
    setCustomBoards(Array.isArray(cfg?.boards) ? cfg.boards : []);
    setUpdatesConfig(cfg?.updatesConfig || { enabled: false, visibilityMode: 'all', allowedTags: [] });
    setTimelineConfig(cfg?.timelineConfig || { enabled: false, showCaseCreated: true, showNotes: true, boardsConfig: [], includeBoards: {}, cardMappings: {} });
    setOverviewConfigState(cfg?.overviewConfig || { enabled: false, sections: [] });
    setWidgetsConfig(cfg?.widgetsConfig || { enabled: false, widgets: [] });
    // Stay on the Copy screen (do NOT jump to Custom) and remember the source, so the
    // admin can see whose dashboard was copied while reviewing it before saving.
    if (isTemplatePage) {
      // The template never links to its source; the copy is just its starting content.
      setConfigMode('custom');
      setCopiedSourceName(null);
      setCopiedSourceMeta(null);
      toast.success(`Loaded ${sourceName}'s dashboard into the template. Review and click Save Changes.`);
      return;
    }
    setConfigMode('copy');
    setCopiedSourceName(sourceName);
    setIsIndependentCopy(false); // fresh copies default to LINKED; admin can "Make independent"
    if (source) setCopiedSourceMeta(source);
    toast.success(`Copied dashboard from ${sourceName}. Review and click Save Changes.`);
  };

  // Detach a template-linked company: load a copy of the template into the Custom editor so this
  // company gets its own dashboard (saved as an independent copy, no longer following the template).
  const detachFromTemplate = async () => {
    setDetaching(true);
    try {
      const res = await fetch(`/api/admin/users/${LAW_FIRM_TEMPLATE_ID}?type=template`, {
        headers: { 'x-csrf-token': getCSRFToken() || '' },
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load the template');
      const cfg = data.user?.customDashboardConfig;
      if (!cfg?.enabled) throw new Error(`${LAW_FIRM_TEMPLATE_NAME} has not been set up yet`);
      applyCopiedConfig(cfg, LAW_FIRM_TEMPLATE_NAME);
      setIsIndependentCopy(true);
      setCopiedSourceMeta(null);
    } catch (e: any) {
      toast.error(e.message || 'Failed to detach');
    } finally {
      setDetaching(false);
    }
  };

  // ---- JSON export / import ------------------------------------------------
  // Board metadata (id -> name + {colId: title}) so clean exports show names and
  // imports can validate that referenced columns still exist for this user.
  const buildBoardInfoLookup = (): BoardInfoLookup =>
    availableBoards.reduce((acc, b: any) => {
      acc[b.id] = {
        name: b.name,
        clientName: b.clientName,
        columns: (b.columns || []).reduce((cols: Record<string, string>, c: any) => {
          cols[c.id] = c.title || c.name || c.id;
          return cols;
        }, {}),
      };
      return acc;
    }, {} as BoardInfoLookup);

  const exportUserDashboard = (mode: ExportMode) => {
    if (customBoards.length === 0) {
      toast.error('No boards configured to export. Add boards (or switch to Custom) first.');
      return;
    }
    const envelope = buildExportEnvelope(
      {
        name: dashboardName || userData?.name || 'User Dashboard',
        userRole: userData?.userType,
        boards: customBoards,
        updatesConfig,
        timelineConfig,
        overviewConfig,
        widgetsConfig,
      },
      { kind: 'user-dashboard', mode, boardInfo: buildBoardInfoLookup(), source: { userId, userType } }
    );
    downloadJson(exportFilename('user-dashboard', dashboardName || userData?.name || 'user', mode), envelope);
    toast.success(mode === 'clean' ? 'Exported AI-review copy' : 'Exported dashboard JSON');
  };

  const importInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = ''; // allow re-importing the same file
    if (!file) return;

    if (availableBoards.length === 0) {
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

    const result = validateImport(parsed, buildBoardInfoLookup());
    if (!result.ok || !result.config) {
      toast.error(result.errors[0] || 'Import failed.');
      return;
    }
    result.warnings.forEach(w => toast.warning(w));

    const cfg = result.config;
    // Load the imported config into the Custom editor (like a copy). Nothing is
    // saved until the admin reviews and clicks Save Changes. Cast across the
    // page-local BoardConfig type (structurally compatible with the lib type).
    setCustomBoards((cfg.boards as any) || []);
    setUpdatesConfig(cfg.updatesConfig || { enabled: false, visibilityMode: 'all', allowedTags: [] });
    setTimelineConfig(cfg.timelineConfig || { enabled: false, showCaseCreated: true, showNotes: true, boardsConfig: [], includeBoards: {}, cardMappings: {} });
    setOverviewConfigState(cfg.overviewConfig || { enabled: false, sections: [] });
    setWidgetsConfig(cfg.widgetsConfig || { enabled: false, widgets: [] });
    setConfigMode('custom');
    setCopiedSourceName(null);
    setCopiedSourceMeta(null);
    setIsIndependentCopy(false);
    toast.success('Imported. Review the boards below, then click Save Changes.');
  };

  // Column search state
  const [columnSearch, setColumnSearch] = useState<Record<string, string>>({});
  const [overviewColumnSearch, setOverviewColumnSearch] = useState<Record<string, string>>({});

  // Widget constants
  const WIDGET_TYPE_OPTIONS = [
    { value: 'count', label: 'Metric Card', description: 'Count, sum, average, min or max' },
    { value: 'list', label: 'Items List', description: 'List of recent items' },
    { value: 'pie_chart', label: 'Pie Chart', description: 'Value distribution' },
    { value: 'line_chart', label: 'Line Chart', description: 'Trend over time' },
  ];

  const WIDGET_SIZE_OPTIONS = [
    { value: 'small', label: 'Small (1 col)' },
    { value: 'medium', label: 'Medium (2 col)' },
    { value: 'large', label: 'Large (Full width)' },
  ];

  const WIDGET_PLACEMENT_OPTIONS = [
    { value: 1, label: 'Slot 1 - After Welcome Header' },
    { value: 2, label: 'Slot 2 - After Info Section' },
    { value: 3, label: 'Slot 3 - After Stats/Metrics' },
    { value: 4, label: 'Slot 4 - After Main Content' },
    { value: 5, label: 'Slot 5 - Bottom of Page' },
  ];

  // Overview Tab icon/color options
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
    setOverviewConfigState({ ...overviewConfig, sections: [...overviewConfig.sections, newSection] });
  };

  const handleRemoveOverviewSection = (sectionId: string) => {
    setOverviewConfigState({ ...overviewConfig, sections: overviewConfig.sections.filter(s => s.id !== sectionId) });
  };

  const handleUpdateOverviewSection = (sectionId: string, field: string, value: any) => {
    setOverviewConfigState({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s =>
        s.id === sectionId ? { ...s, [field]: value } : s
      )
    });
  };

  const handleToggleOverviewColumn = (sectionId: string, columnKey: string) => {
    setOverviewConfigState({
      ...overviewConfig,
      sections: overviewConfig.sections.map(s => {
        if (s.id !== sectionId) return s;
        const removing = s.columns.includes(columnKey);
        const cols = removing
          ? s.columns.filter(id => id !== columnKey)
          : [...s.columns, columnKey];
        let columnFilters = s.columnFilters;
        if (removing && columnFilters && columnFilters[columnKey]) {
          const { [columnKey]: _removed, ...rest } = columnFilters;
          columnFilters = rest;
        }
        return { ...s, columns: cols, columnFilters };
      })
    });
  };

  const handleSetOverviewFieldLabel = (columnKey: string, value: string) => {
    const labels = { ...(overviewConfig.columnLabelsByKey || {}) };
    if (value.trim()) labels[columnKey] = value;
    else delete labels[columnKey];
    setOverviewConfigState({ ...overviewConfig, columnLabelsByKey: labels });
  };

  const handleMoveOverviewColumn = (sectionId: string, columnKey: string, direction: 'up' | 'down') => {
    setOverviewConfigState({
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
    setOverviewConfigState({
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
    setOverviewFieldFilter(section.id, columnKey, { ...current, rules: [...current.rules, { columnId: '', operator: 'equals', value: '' }] });
  };
  const handleRemoveOverviewFieldFilter = (section: OverviewSection, columnKey: string, ruleIdx: number) => {
    const current = getOverviewFieldFilter(section, columnKey);
    const rules = [...current.rules]; rules.splice(ruleIdx, 1);
    setOverviewFieldFilter(section.id, columnKey, { ...current, rules });
  };
  const handleUpdateOverviewFieldFilter = (section: OverviewSection, columnKey: string, ruleIdx: number, update: Partial<WidgetFilterRule>) => {
    const current = getOverviewFieldFilter(section, columnKey);
    const rules = [...current.rules]; rules[ruleIdx] = { ...rules[ruleIdx], ...update };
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
    setOverviewConfigState({ ...overviewConfig, sections });
  };

  // Widget handler functions
  const handleAddWidget = () => {
    const firstBoard = customBoards[0];
    const newWidget: DashboardWidget = {
      id: `widget-${Date.now()}`,
      title: '',
      type: 'count',
      boardSlug: firstBoard?.boardSlug || '',
      sourceColumnId: '',
      size: 'small',
      placement: 1,
      icon: 'hash',
      color: OVERVIEW_COLOR_OPTIONS[widgetsConfig.widgets.length % OVERVIEW_COLOR_OPTIONS.length].value,
      order: widgetsConfig.widgets.length,
      expanded: true
    };
    setWidgetsConfig({ ...widgetsConfig, widgets: [...widgetsConfig.widgets, newWidget] });
  };

  const handleRemoveWidget = (widgetId: string) => {
    setWidgetsConfig({ ...widgetsConfig, widgets: widgetsConfig.widgets.filter(w => w.id !== widgetId) });
  };

  const handleUpdateWidget = (widgetId: string, field: string, value: any) => {
    setWidgetsConfig({
      ...widgetsConfig,
      widgets: widgetsConfig.widgets.map(w =>
        w.id === widgetId ? { ...w, [field]: value } : w
      )
    });
  };

  const handleUpdateWidgetFields = (widgetId: string, fields: Record<string, any>) => {
    setWidgetsConfig({
      ...widgetsConfig,
      widgets: widgetsConfig.widgets.map(w =>
        w.id === widgetId ? { ...w, ...fields } : w
      )
    });
  };

  const handleMoveWidget = (widgetId: string, direction: 'up' | 'down') => {
    const widgets = [...widgetsConfig.widgets];
    const index = widgets.findIndex(w => w.id === widgetId);
    if (direction === 'up' && index > 0) {
      [widgets[index - 1], widgets[index]] = [widgets[index], widgets[index - 1]];
    } else if (direction === 'down' && index < widgets.length - 1) {
      [widgets[index + 1], widgets[index]] = [widgets[index], widgets[index + 1]];
    }
    setWidgetsConfig({ ...widgetsConfig, widgets: resequenceOrder(widgets) });
  };

  const getWidgetFilterRules = (widget: DashboardWidget): WidgetFilterRule[] => {
    if (widget.filterRules && widget.filterRules.length > 0) return widget.filterRules;
    if (widget.filterRule) return [widget.filterRule];
    return [];
  };

  const handleAddFilterRule = (widgetId: string) => {
    setWidgetsConfig({
      ...widgetsConfig,
      widgets: widgetsConfig.widgets.map(w => {
        if (w.id !== widgetId) return w;
        const newRule: WidgetFilterRule = { columnId: '', operator: 'equals', value: '' };
        const existing = w.filterRules || (w.filterRule ? [w.filterRule] : []);
        const { filterRule, ...rest } = w;
        return { ...rest, filterRules: [...existing, newRule] };
      })
    });
  };

  const handleRemoveFilterRule = (widgetId: string, ruleIndex: number) => {
    setWidgetsConfig({
      ...widgetsConfig,
      widgets: widgetsConfig.widgets.map(w => {
        if (w.id !== widgetId) return w;
        const rules = [...(w.filterRules || [])];
        rules.splice(ruleIndex, 1);
        const { filterRule, ...rest } = w;
        return { ...rest, filterRules: rules };
      })
    });
  };

  const handleUpdateFilterRule = (widgetId: string, ruleIndex: number, update: Partial<WidgetFilterRule>) => {
    setWidgetsConfig({
      ...widgetsConfig,
      widgets: widgetsConfig.widgets.map(w => {
        if (w.id !== widgetId) return w;
        const rules = [...(w.filterRules || (w.filterRule ? [w.filterRule] : []))];
        rules[ruleIndex] = { ...rules[ruleIndex], ...update };
        const { filterRule, ...rest } = w;
        return { ...rest, filterRules: rules };
      })
    });
  };

  const getColumnsForBoard = (boardSlug: string) => {
    const board = customBoards.find(b => b.boardSlug === boardSlug);
    if (!board) return [];
    const boardInfo = availableBoards.find(b => b.id === board.boardId);
    return boardInfo?.columns || [];
  };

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

  // Sum columns handler
  const handleToggleSumColumn = (boardId: string, columnId: string) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      const sumCols = b.sumColumns || [];
      if (sumCols.includes(columnId)) {
        return { ...b, sumColumns: sumCols.filter(id => id !== columnId) };
      } else {
        return { ...b, sumColumns: [...sumCols, columnId] };
      }
    }));
  };

  // File upload columns handler — which file columns the user may add/delete files on
  const handleToggleFileColumn = (boardId: string, columnId: string) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      const fileCols = b.fileColumns || [];
      if (fileCols.includes(columnId)) {
        return { ...b, fileColumns: fileCols.filter(id => id !== columnId) };
      } else {
        return { ...b, fileColumns: [...fileCols, columnId] };
      }
    }));
  };

  // File visibility gate handler — set/clear a gate on a file column. Persists as soon as a
  // gate column is chosen (values may be empty); empty-value gates are dropped on save.
  const handleSetFileColumnGate = (
    boardId: string,
    fileColumnId: string,
    gate: { gateColumnId: string; requiredValues: string[] } | null
  ) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      const gates = { ...(b.fileColumnGates || {}) };
      if (gate && gate.gateColumnId) {
        gates[fileColumnId] = gate;
      } else {
        delete gates[fileColumnId];
      }
      return { ...b, fileColumnGates: gates };
    }));
  };

  // On-upload status action handler — set/clear "on upload to this column, set status X = Y".
  const handleSetFileUploadStatusAction = (
    boardId: string,
    fileColumnId: string,
    action: { statusColumnId: string; statusValue: string } | null
  ) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      const actions = { ...(b.fileUploadStatusActions || {}) };
      if (action && action.statusColumnId) {
        actions[fileColumnId] = action;
      } else {
        delete actions[fileColumnId];
      }
      return { ...b, fileUploadStatusActions: actions };
    }));
  };

  // Data export handler — set (or clear) this board's CSV / Excel / PDF export settings.
  const handleSetExportConfig = (boardId: string, next: BoardExportConfig | undefined) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      if (!next) {
        const rest = { ...b };
        delete rest.exportConfig;
        return rest;
      }
      return { ...b, exportConfig: next };
    }));
  };

  // Get columns from custom boards for overview section configuration
  const getCustomBoardsWithColumns = () => {
    return customBoards
      .map(board => {
        const availBoard = availableBoards.find(b => b.id === board.boardId);
        return {
          boardId: board.boardId,
          boardName: board.boardName,
          columns: availBoard?.columns || []
        };
      })
      .filter(b => b.columns.length > 0);
  };

  // State for linked board columns (for match_item_via_relation filter)
  const [linkedBoardColumns, setLinkedBoardColumns] = useState<Record<string, {
    boardId: string;
    boardName: string;
    columns: BoardColumn[];
    loading: boolean;
  }>>({});

  // State for parent board columns (for mirror column intermediate step)
  const [parentBoardColumns, setParentBoardColumns] = useState<Record<string, {
    boardId: string;
    boardName: string;
    columns: BoardColumn[];
    loading: boolean;
  }>>({});

  // State for selectable VALUES of a board_relation filter column (linked board item names),
  // so admins can pick the Match Column Value from a dropdown instead of typing it.
  // Keyed by the linked board id.
  const [relationValueOptions, setRelationValueOptions] = useState<Record<string, {
    names: string[];
    loading: boolean;
  }>>({});

  // State for the DISTINCT VALUES actually present in a board column (e.g. a "Law Firm"
  // mirror), used to populate the widget filter Value dropdown. Keyed by "boardId:columnId".
  // This reads the source board's own column, so it is correct for mirror/relation columns
  // whose options don't map to the linked board's item names.
  const [columnValueOptions, setColumnValueOptions] = useState<Record<string, {
    names: string[];
    loading: boolean;
  }>>({});

  const fetchColumnValues = useCallback(async (boardId: string, columnId: string, boardClientId?: string) => {
    const cid = boardClientId || clientId;
    if (!cid || !boardId || !columnId) return;
    const key = `${boardId}:${columnId}`;
    setColumnValueOptions(prev => {
      if (prev[key]?.names?.length || prev[key]?.loading) return prev;
      return { ...prev, [key]: { names: [], loading: true } };
    });
    try {
      const response = await fetch(`/api/admin/monday/board-items?clientId=${cid}&boardId=${boardId}&columnId=${columnId}`, {
        credentials: 'include',
      });
      const data = response.ok ? await response.json() : null;
      setColumnValueOptions(prev => ({ ...prev, [key]: { names: data?.names || [], loading: false } }));
    } catch (error) {
      console.error('Error fetching column values:', error);
      setColumnValueOptions(prev => ({ ...prev, [key]: { names: [], loading: false } }));
    }
  }, [clientId]);

  // Move to internal state
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  // Get CSRF token
  const getCSRFToken = useCallback(() => {
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'csrf-token') {
        return decodeURIComponent(value);
      }
    }
    return null;
  }, []);

  // Fetch user data
  const fetchUserData = useCallback(async () => {
    try {
      setLoading(true);
      const csrfToken = getCSRFToken();

      console.log('[Fetch] Fetching user with:', { userId, userType });

      const response = await fetch(`/api/admin/users/${userId}?type=${userType}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch user');
      }

      const data = await response.json();
      console.log('[Fetch] User data received:', {
        userType: data.user?.userType,
        clientId: data.clientId,
        isMedicalPracticeAdmin: data.user?.isMedicalPracticeAdmin
      });

      setUserData(data.user);
      setClientId(data.clientId);
      setDefaultConfig(data.defaultConfig);
      setEffectiveDashboard(data.effectiveDashboard || null);

      // Set config mode based on existing config
      if (data.user.customDashboardConfig?.enabled) {
        const cfg = data.user.customDashboardConfig;
        // Restore independent-copy state (own name, no source link, excluded from sync).
        setIsIndependentCopy(cfg.isIndependent === true);
        setDashboardName(cfg.customName || '');
        // A LINKED copy persists its source, so restore the Copy screen (with the
        // "Copied from X" banner). Independent copies + plain custom use the Custom editor.
        if (cfg.templateId) {
          // Linked to a shared template: nothing to edit here (the template is edited on its own page).
          setConfigMode('template');
        } else if (!cfg.isIndependent && cfg.copiedFromName) {
          setConfigMode('copy');
          setCopiedSourceName(cfg.copiedFromName);
          if (cfg.copiedFromUserId) {
            setCopiedSourceMeta({
              id: cfg.copiedFromUserId,
              userType: cfg.copiedFromUserType || 'external',
            });
          }
        } else {
          setConfigMode('custom');
        }
        setCustomBoards(cfg.boards || []);

        // Load updates config
        if (data.user.customDashboardConfig.updatesConfig) {
          setUpdatesConfig(data.user.customDashboardConfig.updatesConfig);
        } else {
          setUpdatesConfig({ enabled: false, visibilityMode: 'all', allowedTags: [] });
        }

        // Load timeline config
        if (data.user.customDashboardConfig.timelineConfig) {
          const tc = data.user.customDashboardConfig.timelineConfig;
          setTimelineConfig({
            ...tc,
            includeBoards: tc.includeBoards || {},
            cardMappings: tc.cardMappings || {},
            boardFilters: tc.boardFilters || {}
          });
        } else {
          setTimelineConfig({ enabled: false, showCaseCreated: true, showNotes: true, boardsConfig: [], includeBoards: {}, cardMappings: {}, boardFilters: {} });
        }
        // Load overview config
        if (data.user.customDashboardConfig.overviewConfig) {
          const loadedOverview = data.user.customDashboardConfig.overviewConfig;
          setOverviewConfigState({
            enabled: loadedOverview.enabled || false,
            sections: (loadedOverview.sections || []).map((s: any) => ({
              ...s,
              expanded: true // Always expand sections on load so user can see fields
            })),
            ...(loadedOverview.columnLabelsByKey ? { columnLabelsByKey: loadedOverview.columnLabelsByKey } : {})
          });
        } else {
          setOverviewConfigState({ enabled: false, sections: [] });
        }
        // Load widgets config
        if (data.user.customDashboardConfig.widgetsConfig) {
          const loadedWidgets = data.user.customDashboardConfig.widgetsConfig;
          setWidgetsConfig({
            enabled: loadedWidgets.enabled || false,
            widgets: (loadedWidgets.widgets || []).map((w: any) => ({
              ...w,
              expanded: true // Always expand widgets on load so user can see settings
            }))
          });
        } else {
          setWidgetsConfig({ enabled: false, widgets: [] });
        }
      } else {
        // A template is always a custom dashboard, even before its first save.
        setConfigMode(userType === 'template' ? 'custom' : 'default');
        setCustomBoards([]);
        setUpdatesConfig({ enabled: false, visibilityMode: 'all', allowedTags: [] });
        setTimelineConfig({ enabled: false, showCaseCreated: true, showNotes: true, boardsConfig: [] });
        setOverviewConfigState({ enabled: false, sections: [] });
        setWidgetsConfig({ enabled: false, widgets: [] });
      }

      // Set medical practice admin state
      setIsMedicalPracticeAdmin(data.user.isMedicalPracticeAdmin || false);

    } catch (error: any) {
      console.error('Error fetching user data:', error);
      toast.error(error.message || 'Failed to load user data');
    } finally {
      setLoading(false);
    }
  }, [userId, userType, getCSRFToken]);

  // Fetch available boards. For multi-client companies, fetch boards from EVERY linked
  // client (tagging each board with its clientId/clientName) so the admin can configure
  // boards per client. Otherwise just the primary client.
  const fetchAvailableBoards = useCallback(async () => {
    if (!clientId) return;

    // Multi-client companies expose their linked practices via userData.clients — for the
    // company admin AND for external users who belong to that company — so board configuration
    // offers boards from every practice, not just the user's own client.
    const clientsToFetch = (userData?.clients && userData.clients.length > 0)
      ? userData.clients
      : [{ clientId, clientName: userData?.clientName || '' }];

    try {
      setLoadingBoards(true);
      const csrfToken = getCSRFToken();
      const allBoards: AvailableBoard[] = [];

      for (const c of clientsToFetch) {
        const cid = c.clientId;
        if (!cid) continue;

        try {
          // Get this client's monday configuration
          const configResponse = await fetch(`/api/admin/monday/configuration?clientId=${cid}`, {
            headers: { 'x-csrf-token': csrfToken || '' },
            credentials: 'include'
          });
          if (!configResponse.ok) continue;

          const configData = await configResponse.json();
          const selectedBoards = configData.selectedBoards || [];
          if (selectedBoards.length === 0) continue;

          // Fetch columns for this client's selected boards
          let columnsData: any = null;
          const columnsResponse = await fetch('/api/admin/monday/columns', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-csrf-token': csrfToken || ''
            },
            credentials: 'include',
            body: JSON.stringify({
              clientId: cid,
              boardIds: selectedBoards.map((b: any) => b.boardId)
            })
          });
          if (columnsResponse.ok) {
            columnsData = await columnsResponse.json();
          }

          for (const board of selectedBoards) {
            const boardData = columnsData?.columns?.[board.boardId];
            const columnsArray = boardData?.columns || [];
            allBoards.push({
              id: board.boardId,
              name: board.boardName,
              boardSlug: board.boardSlug,
              clientId: cid,
              clientName: c.clientName,
              columns: columnsArray.map((col: any) => ({
                id: col.id,
                title: col.title || col.name || 'Untitled Column',
                type: col.type || 'text',
                settings: col.settings || {}
              }))
            });
          }
        } catch (e) {
          console.error(`Error fetching boards for client ${cid}:`, e);
        }
      }

      setAvailableBoards(allBoards);
    } catch (error: any) {
      console.error('Error fetching boards:', error);
      toast.error('Failed to fetch available boards');
    } finally {
      setLoadingBoards(false);
    }
  }, [clientId, userType, userData, getCSRFToken]);

  // Fetch columns for a linked board (for match_item_via_relation filter)
  const fetchLinkedBoardColumns = useCallback(async (boardId: string, linkedBoardId: string, boardClientId?: string) => {
    const cid = boardClientId || clientId;
    if (!cid || !linkedBoardId) return;

    // Set loading state
    setLinkedBoardColumns(prev => ({
      ...prev,
      [boardId]: { boardId: linkedBoardId, boardName: '', columns: [], loading: true }
    }));

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/monday/columns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: cid,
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
                title: col.title || col.name,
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
  }, [clientId, getCSRFToken]);

  // Fetch the selectable VALUES (linked board item names) for a board_relation filter column,
  // so the Match Column Value field can be a dropdown instead of free text.
  const fetchRelationValues = useCallback(async (linkedBoardId: string, boardClientId?: string) => {
    const cid = boardClientId || clientId;
    if (!cid || !linkedBoardId) return;
    // Skip if already loaded or in-flight
    setRelationValueOptions(prev => {
      if (prev[linkedBoardId]?.names?.length || prev[linkedBoardId]?.loading) return prev;
      return { ...prev, [linkedBoardId]: { names: [], loading: true } };
    });

    try {
      const response = await fetch(`/api/admin/monday/board-items?clientId=${cid}&boardId=${linkedBoardId}`, {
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
  }, [clientId]);

  // Auto-load selectable values for any board_relation Match-Column-Value filter in use
  // (covers existing saved configs and newly-picked filter columns).
  useEffect(() => {
    for (const b of customBoards) {
      const boardInfo = availableBoards.find(a => a.id === b.boardId);
      const preload = (columnId?: string) => {
        if (!columnId) return;
        const col = boardInfo?.columns?.find((c: any) => c.id === columnId);
        if (col && (col.type === 'board_relation' || col.type === 'mirror') && col.settings?.boardIds?.length) {
          fetchRelationValues(String(col.settings.boardIds[0]), b.clientId);
        }
      };
      if (b.filterConfig?.filterType === 'match_column_value') preload(b.filterConfig?.filterColumnId);
      // Grouped multi-condition filter: preload DISTINCT board values for every relation/mirror
      // column it references (fetchColumnValues reads the column's real values off the board — it
      // works for mirror columns too, unlike the linked-board-name path).
      if (b.filterConfig?.filterType === 'match_conditions') {
        for (const g of (b.filterConfig?.groups || [])) {
          for (const c of (g.conditions || [])) {
            if (!c.columnId) continue;
            const col = boardInfo?.columns?.find((x: any) => x.id === c.columnId);
            if (col && (col.type === 'board_relation' || col.type === 'mirror')) {
              fetchColumnValues(b.boardId, c.columnId, b.clientId);
            }
          }
        }
      }
    }
  }, [customBoards, availableBoards, fetchRelationValues, fetchColumnValues]);

  // Auto-load selectable values for any WIDGET filter rule that targets a
  // board_relation/mirror column, so its Value field renders a dropdown of the
  // real values (e.g. Law Firm names) instead of a free-text box. Reads the
  // DISTINCT values from the source board's own column — correct even for mirror
  // columns whose options don't map to a linked board's item names.
  useEffect(() => {
    for (const w of widgetsConfig.widgets) {
      if (!w.boardSlug) continue;
      const board = customBoards.find(b => b.boardSlug === w.boardSlug);
      if (!board) continue;
      const boardInfo = availableBoards.find(a => a.id === board.boardId);
      const cols = boardInfo?.columns || [];
      const rules = (w.filterRules && w.filterRules.length > 0) ? w.filterRules : (w.filterRule ? [w.filterRule] : []);
      for (const rule of rules) {
        if (!rule?.columnId) continue;
        const col = cols.find((c: any) => c.id === rule.columnId);
        // status/dropdown already have inline labels; only relation/mirror need a fetch.
        if (!col || (col.type !== 'board_relation' && col.type !== 'mirror')) continue;
        fetchColumnValues(board.boardId, rule.columnId, board.clientId);
      }
    }
  }, [widgetsConfig, customBoards, availableBoards, fetchColumnValues]);

  // Fetch columns for a parent board (mirror column intermediate step)
  const fetchParentBoardColumns = useCallback(async (boardId: string, parentBoardId: string, boardClientId?: string) => {
    const cid = boardClientId || clientId;
    if (!cid || !parentBoardId) return;

    setParentBoardColumns(prev => ({
      ...prev,
      [boardId]: { boardId: parentBoardId, boardName: '', columns: [], loading: true }
    }));

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/monday/columns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: cid,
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
                title: col.title || col.name,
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
  }, [clientId, getCSRFToken]);

  // Re-fetch linked/parent board columns when loading existing filter data
  useEffect(() => {
    if (!clientId || customBoards.length === 0) return;

    customBoards.forEach(board => {
      if (board.filterConfig?.filterType !== 'match_item_via_relation') return;

      if (board.filterConfig.isMirrorColumn) {
        if (board.filterConfig.linkedBoardId && !parentBoardColumns[board.boardId]) {
          fetchParentBoardColumns(board.boardId, board.filterConfig.linkedBoardId, board.clientId);
        }
        if (board.filterConfig.finalBoardId && !linkedBoardColumns[board.boardId]) {
          fetchLinkedBoardColumns(board.boardId, board.filterConfig.finalBoardId, board.clientId);
        }
      } else {
        if (board.filterConfig.linkedBoardId && !linkedBoardColumns[board.boardId]) {
          fetchLinkedBoardColumns(board.boardId, board.filterConfig.linkedBoardId, board.clientId);
        }
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, customBoards.length]);

  // Backfill clientId/clientName onto boards loaded from older configs (saved before
  // per-client tagging existed), matching by boardId against availableBoards. Then
  // re-load their linked-board columns using the CORRECT client so the filter UI shows
  // the column dropdown (instead of falling back to "Enter column ID").
  useEffect(() => {
    if (availableBoards.length === 0 || customBoards.length === 0) return;
    const toBackfill = customBoards.filter(
      b => !b.clientId && availableBoards.find(a => a.id === b.boardId)?.clientId
    );
    if (toBackfill.length === 0) return;

    toBackfill.forEach(b => {
      const cid = availableBoards.find(a => a.id === b.boardId)?.clientId;
      if (!cid) return;
      const fc = b.filterConfig;
      if (fc?.filterType === 'match_item_via_relation') {
        if (fc.isMirrorColumn) {
          if (fc.linkedBoardId) fetchParentBoardColumns(b.boardId, fc.linkedBoardId, cid);
          if (fc.finalBoardId) fetchLinkedBoardColumns(b.boardId, fc.finalBoardId, cid);
        } else if (fc.linkedBoardId) {
          fetchLinkedBoardColumns(b.boardId, fc.linkedBoardId, cid);
        }
      }
    });

    setCustomBoards(prev => prev.map(b => {
      if (b.clientId) return b;
      const ab = availableBoards.find(a => a.id === b.boardId);
      return ab?.clientId ? { ...b, clientId: ab.clientId, clientName: ab.clientName } : b;
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableBoards, customBoards]);

  // Initial data fetch
  useEffect(() => {
    if (userId) {
      fetchUserData();
    }
  }, [userId, fetchUserData]);

  // Fetch boards when clientId is available
  useEffect(() => {
    if (clientId) {
      fetchAvailableBoards();
    }
  }, [clientId, fetchAvailableBoards]);

  // Get status badge color
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="h-3 w-3 mr-1" /> Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800"><Clock className="h-3 w-3 mr-1" /> Pending</Badge>;
      case 'revoked':
        return <Badge className="bg-red-100 text-red-800"><XCircle className="h-3 w-3 mr-1" /> Revoked</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800">{status}</Badge>;
    }
  };

  // Get role display name
  const getRoleDisplayName = (role: string) => {
    const roles: Record<string, string> = {
      'provider': 'Provider',
      'non-provider': 'Non-Provider',
      'non_provider': 'Non-Provider',
      'medical': 'Medical Practice',
      'medical_practice': 'Medical Practice',
      'attorney': 'Attorney',
      'company_admin': 'Company Admin'
    };
    return roles[role] || role;
  };

  // Add board to custom config
  const handleAddBoard = () => {
    if (!selectedBoardToAdd) return;

    const board = availableBoards.find(b => b.id === selectedBoardToAdd);
    if (!board) return;

    // Check if already added
    if (customBoards.some(b => b.boardId === board.id)) {
      toast.error('This board is already added');
      return;
    }

    const newBoard: BoardConfig = {
      boardId: board.id,
      boardName: board.name,
      boardSlug: board.boardSlug || board.name.toLowerCase().replace(/\s+/g, '-'),
      visibleColumns: [],
      editableColumns: [],
      searchableColumns: [],
      enabled: true,
      expanded: true,
      showInSidebar: true,
      isPrimaryBoard: false,
      clientId: board.clientId,
      clientName: board.clientName
    };

    setCustomBoards([...customBoards, newBoard]);
    setSelectedBoardToAdd('');
    toast.success(`${board.name} added to dashboard`);
  };

  // Remove board from custom config
  const handleRemoveBoard = (boardId: string) => {
    setCustomBoards(customBoards.filter(b => b.boardId !== boardId));
    toast.success('Board removed');
  };

  // Toggle board enabled
  const handleToggleBoard = (boardId: string) => {
    setCustomBoards(customBoards.map(b =>
      b.boardId === boardId ? { ...b, enabled: !b.enabled } : b
    ));
  };

  // Toggle board expanded
  const handleToggleExpanded = (boardId: string) => {
    setCustomBoards(customBoards.map(b =>
      b.boardId === boardId ? { ...b, expanded: !b.expanded } : b
    ));
  };

  // Rename: set a board's custom display name (cosmetic only)
  const handleBoardLabelChange = (boardId: string, value: string) => {
    setCustomBoards(prev => prev.map(b =>
      b.boardId === boardId ? { ...b, boardLabel: value } : b
    ));
  };

  // Rename: set a single (visible) column's custom display name (cosmetic only)
  const handleColumnLabelChange = (boardId: string, columnId: string, value: string) => {
    setCustomBoards(prev => prev.map(b =>
      b.boardId === boardId
        ? { ...b, columnLabels: { ...(b.columnLabels || {}), [columnId]: value } }
        : b
    ));
  };

  // Format: merge a partial format config for a single (visible) column (cosmetic only)
  const handleColumnFormatChange = (boardId: string, columnId: string, patch: Partial<FieldFormatConfig>) => {
    setCustomBoards(prev => prev.map(b =>
      b.boardId === boardId
        ? { ...b, columnFormats: { ...(b.columnFormats || {}), [columnId]: { ...(b.columnFormats?.[columnId] || {}), ...patch } } }
        : b
    ));
  };

  // Toggle column in a category
  const handleToggleColumn = (boardId: string, columnId: string, category: 'visibleColumns' | 'editableColumns' | 'searchableColumns') => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      const columns = b[category];
      if (columns.includes(columnId)) {
        // Removing column
        const updated = { ...b, [category]: columns.filter(id => id !== columnId) };

        // If removing from visible, also remove from editable, searchable and file columns
        if (category === 'visibleColumns') {
          updated.editableColumns = updated.editableColumns.filter(id => id !== columnId);
          updated.searchableColumns = updated.searchableColumns.filter(id => id !== columnId);
          if (updated.fileColumns) {
            updated.fileColumns = updated.fileColumns.filter(id => id !== columnId);
          }
          // A hidden column is never exportable, so it has no business on the export deny-list.
          if (updated.exportConfig) {
            updated.exportConfig = {
              ...updated.exportConfig,
              excludedColumns: updated.exportConfig.excludedColumns.filter(id => id !== columnId),
            };
          }
        }

        return updated;
      } else {
        return { ...b, [category]: [...columns, columnId] };
      }
    }));
  };

  // Reorder a visible column within a board's ordered visibleColumns array. The end-user
  // board table renders columns in this array order (see boards API routes).
  const handleMoveVisibleColumn = (boardId: string, columnId: string, direction: 'up' | 'down') => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      const cols = [...b.visibleColumns];
      const index = cols.indexOf(columnId);
      if (index === -1) return b;
      const swapWith = direction === 'up' ? index - 1 : index + 1;
      if (swapWith < 0 || swapWith >= cols.length) return b;
      [cols[index], cols[swapWith]] = [cols[swapWith], cols[index]];
      return { ...b, visibleColumns: cols };
    }));
  };

  // Update filter config
  const handleUpdateFilterConfig = (
    boardId: string,
    filterType: string,
    filterColumnId: string,
    relationConfig?: {
      relationColumnId?: string;
      linkedBoardId?: string;
      linkedBoardEmailColumnId?: string;
      isMirrorColumn?: boolean;
      mirrorRelationColumnId?: string;
      parentBoardColumnId?: string;
      finalBoardId?: string;
      filterValue?: string;
    }
  ) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      if (filterType === 'none') {
        const { filterConfig, ...rest } = b;
        return rest as BoardConfig;
      }

      const newFilterConfig: FilterConfig = { filterType, filterColumnId };

      // Fixed value for match_column_value
      if (filterType === 'match_column_value') {
        newFilterConfig.filterValue = relationConfig?.filterValue;
      }

      // Grouped multi-condition filter: keep existing groups or seed one empty group/condition.
      if (filterType === 'match_conditions') {
        newFilterConfig.groups = (b.filterConfig?.groups && b.filterConfig.groups.length > 0)
          ? b.filterConfig.groups
          : [{ logic: 'or', conditions: [{ columnId: '', operator: 'equals', value: '' }] }];
      }

      // Add relation config for match_item_via_relation
      if (filterType === 'match_item_via_relation' && relationConfig) {
        newFilterConfig.relationColumnId = relationConfig.relationColumnId;
        newFilterConfig.linkedBoardId = relationConfig.linkedBoardId;
        newFilterConfig.linkedBoardEmailColumnId = relationConfig.linkedBoardEmailColumnId;
        newFilterConfig.isMirrorColumn = relationConfig.isMirrorColumn;
        newFilterConfig.mirrorRelationColumnId = relationConfig.mirrorRelationColumnId;
        newFilterConfig.parentBoardColumnId = relationConfig.parentBoardColumnId;
        newFilterConfig.finalBoardId = relationConfig.finalBoardId;
      }

      return {
        ...b,
        filterConfig: newFilterConfig
      };
    }));
  };

  // Update just the grouped conditions for a match_conditions filter.
  const handleUpdateFilterGroups = (boardId: string, groups: MatchGroup[]) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      return { ...b, filterConfig: { ...(b.filterConfig || {}), filterType: 'match_conditions', filterColumnId: b.filterConfig?.filterColumnId || '', groups } };
    }));
  };

  // Handle relation column selection - auto-fetch linked board columns
  const handleRelationColumnSelect = (boardId: string, columnId: string) => {
    const boardInfo = availableBoards.find(b => b.id === boardId);
    const column = boardInfo?.columns.find(c => c.id === columnId);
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

      // Extract the underlying relation column on current board
      let mirrorRelationColumnId: string | undefined;
      const relationColumnSetting = column?.settings?.relation_column;
      if (relationColumnSetting && typeof relationColumnSetting === 'object') {
        mirrorRelationColumnId = Object.keys(relationColumnSetting)[0];
      }

      setCustomBoards(customBoards.map(b => {
        if (b.boardId !== boardId) return b;
        return {
          ...b,
          filterConfig: {
            ...b.filterConfig,
            filterType: 'match_item_via_relation',
            filterColumnId: b.filterConfig?.filterColumnId || '',
            relationColumnId: columnId,
            isMirrorColumn: true,
            mirrorRelationColumnId: mirrorRelationColumnId || '',
            linkedBoardId: parentBoardId || '',
            parentBoardColumnId: '',
            finalBoardId: '',
            linkedBoardEmailColumnId: ''
          }
        };
      }));

      if (parentBoardId) {
        fetchParentBoardColumns(boardId, parentBoardId);
      }
    } else {
      // Direct relation column
      const linkedBoardId = column?.settings?.boardIds?.[0]?.toString();

      setCustomBoards(customBoards.map(b => {
        if (b.boardId !== boardId) return b;
        return {
          ...b,
          filterConfig: {
            ...b.filterConfig,
            filterType: 'match_item_via_relation',
            filterColumnId: b.filterConfig?.filterColumnId || '',
            relationColumnId: columnId,
            isMirrorColumn: false,
            linkedBoardId: linkedBoardId || '',
            parentBoardColumnId: '',
            finalBoardId: '',
            linkedBoardEmailColumnId: ''
          }
        };
      }));

      if (linkedBoardId) {
        fetchLinkedBoardColumns(boardId, linkedBoardId, customBoards.find(b => b.boardId === boardId)?.clientId);
      }
    }
  };

  // Handle parent board column selection (mirror intermediate step)
  const handleParentBoardColumnSelect = (boardId: string, parentColumnId: string) => {
    const parentCols = parentBoardColumns[boardId]?.columns || [];
    const selectedCol = parentCols.find(c => c.id === parentColumnId);
    const finalBoardId = selectedCol?.settings?.boardIds?.[0]?.toString() || '';

    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;
      return {
        ...b,
        filterConfig: {
          ...b.filterConfig,
          filterType: 'match_item_via_relation',
          filterColumnId: b.filterConfig?.filterColumnId || '',
          parentBoardColumnId: parentColumnId,
          finalBoardId: finalBoardId,
          linkedBoardEmailColumnId: ''
        }
      };
    }));

    if (finalBoardId) {
      fetchLinkedBoardColumns(boardId, finalBoardId, customBoards.find(b => b.boardId === boardId)?.clientId);
    }
  };

  // Update cascade filter config
  const handleUpdateCascadeFilter = (boardId: string, fromBoardSlug: string, viaColumnId: string) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      if (fromBoardSlug === 'none' || !fromBoardSlug) {
        const { cascadeFilterConfig, ...rest } = b;
        return rest as BoardConfig;
      }

      return {
        ...b,
        cascadeFilterConfig: { fromBoardSlug, viaColumnId }
      };
    }));
  };

  // Toggle and auto-save Medical Practice Admin flag
  const handleToggleMedicalPracticeAdmin = async (checked: boolean) => {
    if (!userData) return;

    // Update local state immediately
    setIsMedicalPracticeAdmin(checked);

    try {
      const csrfToken = getCSRFToken();

      console.log('[AutoSave] Saving isMedicalPracticeAdmin:', checked);

      const response = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          userType: userData.userType,
          clientId: clientId,
          customDashboardConfig: userData.customDashboardConfig || { enabled: false, boards: [] },
          isMedicalPracticeAdmin: checked
        })
      });

      const responseData = await response.json();
      console.log('[AutoSave] Response:', response.status, responseData);

      if (!response.ok) {
        // Revert on error
        setIsMedicalPracticeAdmin(!checked);
        throw new Error((Array.isArray(responseData?.details) && responseData.details.length
          ? `${responseData.error || 'Invalid configuration'}: ${responseData.details.slice(0, 3).join('; ')}`
          : responseData.error || 'Failed to save'));
      }

      toast.success(checked ? 'Medical Practice Admin enabled' : 'Medical Practice Admin disabled');
    } catch (error: any) {
      console.error('Error saving medical practice admin:', error);
      toast.error(error.message || 'Failed to save');
    }
  };

  // Move external user to internal
  const handleMoveToInternal = async () => {
    if (!userData || userData.userType !== 'external') return;

    try {
      setIsMoving(true);
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/users/move-to-internal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          externalUserId: userId,
          keepRole: true
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to move user');
      }

      toast.success('User moved to internal users successfully!');
      setShowMoveConfirm(false);

      // Redirect to the users list after successful move
      setTimeout(() => {
        router.push('/dashboard/admin/users');
      }, 1500);

    } catch (error: any) {
      console.error('Error moving user:', error);
      toast.error(error.message || 'Failed to move user');
    } finally {
      setIsMoving(false);
    }
  };

  // Save configuration
  // Performs the actual save (POST). Returns true on success. Callers decide when to invoke it
  // (directly for non-shared dashboards, or after the sync-modal choice for shared ones).
  const performSave = async (): Promise<boolean> => {
    if (!userData) {
      toast.error('Missing required data');
      return false;
    }

    // clientId is required for dashboard config, but not for isMedicalPracticeAdmin
    if (!clientId && (configMode === 'custom' || (configMode === 'copy' && copiedSourceName))) {
      toast.error('Client ID is required for custom dashboard configuration');
      return false;
    }

    try {
      setSaving(true);
      const csrfToken = getCSRFToken();

      console.log('[Save] Starting save with:', {
        userType: userData.userType,
        clientId,
        isMedicalPracticeAdmin,
        configMode
      });

      // Build timeline boardsConfig from customBoards
      const timelineBoardsConfig = customBoards.map(b => {
        const existingConfig = timelineConfig.boardsConfig.find(tc => tc.boardId === b.boardId);
        return {
          boardId: b.boardId,
          boardSlug: b.boardSlug,
          boardName: b.boardName,
          includeInTimeline: existingConfig?.includeInTimeline || false
        };
      });

      const customDashboardConfig = configMode === 'template' ? {
        enabled: true,
        templateId: LAW_FIRM_TEMPLATE_ID,
        companyDocId: String(userId),
        boards: []
      } : (configMode === 'custom' || (configMode === 'copy' && copiedSourceName)) ? {
        enabled: true,
        // Independent copy → NO copiedFrom* link (excluded from sync groups) + its own name.
        // Linked copy → persist the source link so the Copy screen + user directory show
        // "Copied from X" and future edits can be synced to the whole group.
        ...(isTemplatePage
          ? {}
          : isIndependentCopy
          ? { isIndependent: true }
          : {
              ...(configMode === 'copy' && copiedSourceName ? { copiedFromName: copiedSourceName } : {}),
              ...(configMode === 'copy' && copiedSourceMeta ? { copiedFromUserId: copiedSourceMeta.id, copiedFromUserType: copiedSourceMeta.userType } : {}),
            }),
        ...(dashboardName.trim() ? { customName: dashboardName.trim() } : {}),
        boards: customBoards.map(b => {
          // Rename overrides: keep only non-empty labels for currently-visible columns
          const boardLabelValue = (b.boardLabel || '').trim();
          const rawColLabels = b.columnLabels || {};
          const columnLabelsForBoard: Record<string, string> = {};
          for (const colId of b.visibleColumns) {
            const lbl = (rawColLabels[colId] || '').trim();
            if (lbl) columnLabelsForBoard[colId] = lbl;
          }
          // Format overrides: keep only meaningful configs for currently-visible columns
          const rawColFormats = b.columnFormats || {};
          const columnFormatsForBoard: Record<string, FieldFormatConfig> = {};
          for (const colId of b.visibleColumns) {
            const cfg = rawColFormats[colId];
            if (cfg && ((cfg.type && cfg.type !== 'auto') || cfg.prefix || cfg.suffix || cfg.placeholder)) {
              columnFormatsForBoard[colId] = cfg;
            }
          }
          // Resolve the board's owning client at SAVE time from availableBoards (each is tagged
          // with its clientId when fetched). The load-time backfill effect is async, so relying
          // on b.clientId alone would silently DROP the clientId if the admin saves before boards
          // finish loading — which collapses multi-client sidebar groups and makes cross-client
          // boards fetch with the wrong Monday key. Fall back to b.clientId for single-client.
          const ownerBoard = availableBoards.find(a => a.id === b.boardId);
          const effClientId = b.clientId || ownerBoard?.clientId;
          const effClientName = b.clientName || ownerBoard?.clientName;
          return {
          boardId: b.boardId,
          boardName: b.boardName,
          boardSlug: b.boardSlug,
          ...(boardLabelValue ? { boardLabel: boardLabelValue } : {}),
          ...(Object.keys(columnLabelsForBoard).length > 0 ? { columnLabels: columnLabelsForBoard } : {}),
          ...(Object.keys(columnFormatsForBoard).length > 0 ? { columnFormats: columnFormatsForBoard } : {}),
          visibleColumns: b.visibleColumns,
          editableColumns: b.editableColumns,
          searchableColumns: b.searchableColumns,
          ...(b.sumColumns && b.sumColumns.length > 0 ? { sumColumns: b.sumColumns } : {}),
          ...(b.fileColumns && b.fileColumns.length > 0 ? { fileColumns: b.fileColumns } : {}),
          ...(() => {
            const gates = sanitizeFileColumnGates(b.fileColumnGates);
            return Object.keys(gates).length > 0 ? { fileColumnGates: gates } : {};
          })(),
          ...(() => {
            const actions = sanitizeFileUploadStatusActions(b.fileUploadStatusActions);
            return Object.keys(actions).length > 0 ? { fileUploadStatusActions: actions } : {};
          })(),
          ...(() => {
            const exp = sanitizeExportConfig(b.exportConfig);
            if (!exp) return {};
            // Only columns the user can see may be excluded (hidden columns never export anyway).
            return { exportConfig: { ...exp, excludedColumns: exp.excludedColumns.filter(id => b.visibleColumns.includes(id)) } };
          })(),
          ...(b.filterConfig && b.filterConfig.filterType !== 'none' ? { filterConfig: b.filterConfig } : {}),
          ...(b.cascadeFilterConfig && b.cascadeFilterConfig.fromBoardSlug !== 'none' ? { cascadeFilterConfig: b.cascadeFilterConfig } : {}),
          ...(b.displayFilter && (b.displayFilter.rules || []).some((r: any) => r.columnId) ? { displayFilter: b.displayFilter } : {}),
          enabled: b.enabled,
          showInSidebar: b.showInSidebar !== false, // Default to true if not set
          isPrimaryBoard: b.isPrimaryBoard === true,
          ...((Array.isArray(b.tabGroup) ? b.tabGroup.length : b.tabGroup) ? { tabGroup: b.tabGroup } : {}),
          ...(effClientId ? { clientId: effClientId } : {}),
          ...(effClientName ? { clientName: effClientName } : {})
          };
        }),
        // Include updates config (save enabled: false to hide tab)
        updatesConfig: {
          enabled: updatesConfig.enabled,
          visibilityMode: updatesConfig.visibilityMode,
          allowedTags: updatesConfig.allowedTags
        },
        // Include timeline config (save enabled: false to hide tab)
        timelineConfig: {
          enabled: timelineConfig.enabled,
          showCaseCreated: timelineConfig.showCaseCreated,
          showNotes: timelineConfig.showNotes,
          boardsConfig: timelineBoardsConfig,
          includeBoards: timelineConfig.includeBoards || {},
          cardMappings: timelineConfig.cardMappings || {},
          boardFilters: timelineConfig.boardFilters || {}
        },
        // Include overview config with column titles for display
        overviewConfig: (() => {
          const columnTitles: Record<string, string> = {};
          if (overviewConfig.enabled && overviewConfig.sections?.length > 0) {
            for (const section of overviewConfig.sections) {
              for (const colKey of (section.columns || [])) {
                const [boardId, columnId] = colKey.split(':');
                if (!columnId) continue;
                const board = availableBoards.find(b => b.id === boardId);
                const col = board?.columns?.find(c => c.id === columnId);
                if (col) {
                  columnTitles[columnId] = col.title;
                }
              }
            }
          }
          return {
            enabled: overviewConfig.enabled,
            sections: overviewConfig.sections.map(s => ({
              id: s.id,
              title: s.title,
              icon: s.icon,
              color: s.color,
              columns: s.columns,
              order: s.order,
              ...(s.columnFilters && Object.keys(s.columnFilters).length > 0 ? { columnFilters: s.columnFilters } : {})
            })),
            columnTitles,
            ...(overviewConfig.columnLabelsByKey && Object.keys(overviewConfig.columnLabelsByKey).length > 0 ? { columnLabelsByKey: overviewConfig.columnLabelsByKey } : {}),
          };
        })(),
        // Include widgets config
        widgetsConfig: serializeWidgetsConfig(widgetsConfig)
      } : {
        enabled: false,
        boards: []
      };

      const response = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          userType: userData.userType,
          clientId: clientId,
          customDashboardConfig: customDashboardConfig,
          isMedicalPracticeAdmin: isMedicalPracticeAdmin
        })
      });

      const responseData = await response.json();
      console.log('[Save] Response:', response.status, responseData);

      if (!response.ok) {
        throw new Error((Array.isArray(responseData?.details) && responseData.details.length
          ? `${responseData.error || 'Invalid configuration'}: ${responseData.details.slice(0, 3).join('; ')}`
          : responseData.error || 'Failed to save configuration'));
      }

      toast.success('Settings saved successfully');
      return true;
    } catch (error: any) {
      console.error('Error saving settings:', error);
      toast.error(error.message || 'Failed to save settings');
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Save Changes button handler. If this dashboard is shared (copied to/from other users),
  // ask FIRST whether to apply changes to just this user or sync to the whole group — the
  // actual save runs only AFTER the admin picks an option in the modal. Non-shared dashboards
  // save immediately.
  const handleSave = async () => {
    if (!userData) {
      toast.error('Missing required data');
      return;
    }
    if (!clientId && (configMode === 'custom' || (configMode === 'copy' && copiedSourceName))) {
      toast.error('Client ID is required for custom dashboard configuration');
      return;
    }

    // Independent copies are standalone — never offer to sync them to a group.
    const isShareable = !isTemplatePage && !isIndependentCopy && (configMode === 'custom' || (configMode === 'copy' && !!copiedSourceName));
    if (isShareable) {
      // Check whether other users share this dashboard BEFORE saving. Show the Save button
      // loader during this check so the click clearly registers (the modal may take a moment).
      setSaving(true);
      const sourceUserId = copiedSourceMeta?.id || String(userId);
      const sourceName = copiedSourceName || userData?.name || '';
      try {
        const res = await fetch(
          `/api/admin/dashboard-sync-group?sourceUserId=${encodeURIComponent(sourceUserId)}&sourceName=${encodeURIComponent(sourceName)}&excludeUserId=${encodeURIComponent(String(userId))}`,
          { credentials: 'include' }
        );
        if (res.ok) {
          const d = await res.json();
          const members = d.members || [];
          if (members.length > 0) {
            // Defer the save until the admin chooses in the modal.
            setSaving(false);
            setSyncModal({ open: true, members, sourceUserId, sourceName, loading: false });
            return;
          }
        }
      } catch { /* membership check is best-effort — fall through to a normal save */ }
      setSaving(false);
    }

    await performSave();
  };

  // "Only this user": save just this user's dashboard, then close the modal.
  const handleSaveThisUserOnly = async () => {
    if (!syncModal) return;
    setSyncModal({ ...syncModal, loading: true });
    const ok = await performSave();
    if (ok) setSyncModal(null);
    else setSyncModal(s => (s ? { ...s, loading: false } : s));
  };

  // "Sync to all": save this user first, then push the saved dashboard to every other user
  // who shares it (the sync group).
  const handleSyncToGroup = async () => {
    if (!syncModal) return;
    setSyncModal({ ...syncModal, loading: true });
    try {
      const saved = await performSave();
      if (!saved) throw new Error('Save failed');
      const csrfToken = getCSRFToken();
      const res = await fetch('/api/admin/dashboard-sync-group', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken || '' },
        credentials: 'include',
        body: JSON.stringify({ sourceUserId: syncModal.sourceUserId, sourceName: syncModal.sourceName, updatedUserId: String(userId) }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Sync failed');
      toast.success(`Synced dashboard to ${d.synced ?? syncModal.members.length} user(s)`);
      setSyncModal(null);
    } catch (e: any) {
      toast.error(e.message || 'Sync failed');
      setSyncModal(s => (s ? { ...s, loading: false } : s));
    }
  };

  // Format date
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Skeleton className="h-8 w-48 mb-6" />
        <div className="grid gap-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <AlertCircle className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <p className="text-gray-500">User not found</p>
          <Button variant="outline" className="mt-4" onClick={() => router.back()}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Sync-to-group modal — shown after saving a dashboard that other users share */}
      {syncModal?.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <div className="flex items-start gap-3 mb-4">
              <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
                <Copy className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Sync this dashboard?</h3>
                <p className="text-sm text-gray-500 mt-0.5">
                  {syncModal.members.length} other user{syncModal.members.length === 1 ? '' : 's'} share this dashboard. Push your changes to {syncModal.members.length === 1 ? 'them' : 'all of them'}?
                </p>
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto border rounded-md divide-y mb-4">
              {syncModal.members.map((m: any) => (
                <div key={`${m.userType}-${m.id}`} className="flex items-center gap-2 px-3 py-2">
                  <User className="h-4 w-4 text-gray-400 shrink-0" />
                  <span className="text-sm truncate flex-1">{m.name}</span>
                  {m.clientName && <span className="text-xs text-gray-400 truncate">{m.clientName}</span>}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" disabled={syncModal.loading} onClick={handleSaveThisUserOnly}>
                Only this user
              </Button>
              <Button size="sm" disabled={syncModal.loading} onClick={handleSyncToGroup}>
                {syncModal.loading ? <Loader className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
                Sync to all
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Back Button */}
      <Button
        variant="ghost"
        className="mb-6 -ml-2"
        onClick={() => router.push('/dashboard/admin/users')}
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Users
      </Button>

      {/* Page Title */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{isTemplatePage ? LAW_FIRM_TEMPLATE_NAME : 'User Settings'}</h1>
        <p className="text-gray-500 mt-1">{isTemplatePage ? 'The shared dashboard every linked law firm sees' : 'Configure dashboard and permissions for this user'}</p>
      </div>

      {/* User Details Card */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-blue-100 flex items-center justify-center">
                <User className="h-7 w-7 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-xl">{userData.name}</CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-600">{userData.email}</span>
                </div>
              </div>
            </div>
            {getStatusBadge(userData.status)}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Role</p>
              <p className="font-medium flex items-center gap-2">
                <Shield className="h-4 w-4 text-gray-400" />
                {getRoleDisplayName(userData.role)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Client</p>
              <p className="font-medium flex items-center gap-2">
                <Building2 className="h-4 w-4 text-gray-400" />
                {userData.clientName || 'N/A'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Created</p>
              <p className="font-medium flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                {formatDate(userData.createdAt)}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Last Login</p>
              <p className="font-medium flex items-center gap-2">
                <Clock className="h-4 w-4 text-gray-400" />
                {formatDate(userData.lastLoginAt) || 'Never'}
              </p>
            </div>
            {userData.lawFirmName && (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Law Firm</p>
                <p className="font-medium">{userData.lawFirmName}</p>
              </div>
            )}
            {userData.companyName && (
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Company</p>
                <p className="font-medium">{userData.companyName}</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Move to Internal Users - Only for External Users */}
      {userData.userType === 'external' && (
        <Card className="mb-6 border-orange-200">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ArrowRightLeft className="h-5 w-5 text-orange-600" />
                <div>
                  <CardTitle>Move to Internal Users</CardTitle>
                  <CardDescription>
                    Permanently move this user from External to Internal users
                  </CardDescription>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {!showMoveConfirm ? (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-orange-50 border border-orange-200">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-orange-600 mt-0.5" />
                    <div>
                      <p className="font-medium text-orange-900">What will happen:</p>
                      <ul className="text-sm text-orange-700 mt-2 space-y-1 list-disc list-inside">
                        <li>User data will be moved to Internal Users collection</li>
                        <li>Role ({userData.role}) will remain the same</li>
                        <li>User will need to login again using Internal User login</li>
                        <li>All activity logs will be preserved</li>
                        <li>This action cannot be undone</li>
                      </ul>
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  className="border-orange-400 text-orange-700 hover:bg-orange-50"
                  onClick={() => setShowMoveConfirm(true)}
                >
                  <ArrowRightLeft className="h-4 w-4 mr-2" />
                  Move to Internal Users
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-lg bg-red-50 border border-red-200">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
                    <div>
                      <p className="font-medium text-red-900">Confirm Migration</p>
                      <p className="text-sm text-red-700 mt-1">
                        Are you sure you want to move <strong>{userData.name}</strong> ({userData.email}) to Internal Users?
                        This action cannot be undone.
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setShowMoveConfirm(false)}
                    disabled={isMoving}
                  >
                    Cancel
                  </Button>
                  <Button
                    className="bg-orange-600 hover:bg-orange-700"
                    onClick={handleMoveToInternal}
                    disabled={isMoving}
                  >
                    {isMoving ? (
                      <>
                        <Loader className="h-4 w-4 mr-2" />
                        Moving...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="h-4 w-4 mr-2" />
                        Yes, Move User
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Medical Practice Admin Switch - Only for Internal Users */}
      {userData.userType === 'internal' && (
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-purple-600" />
                <div>
                  <CardTitle>Medical Practice Admin</CardTitle>
                  <CardDescription>
                    Grant this internal user access to the medical practice dashboard
                  </CardDescription>
                </div>
              </div>
              <Switch
                checked={isMedicalPracticeAdmin}
                onCheckedChange={handleToggleMedicalPracticeAdmin}
              />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`p-4 rounded-lg border ${isMedicalPracticeAdmin ? 'bg-purple-50 border-purple-200' : 'bg-gray-50 border-gray-200'}`}>
              {isMedicalPracticeAdmin ? (
                <div className="flex items-start gap-3">
                  <CheckCircle className="h-5 w-5 text-purple-600 mt-0.5" />
                  <div>
                    <p className="font-medium text-purple-900">Admin Access Enabled</p>
                    <p className="text-sm text-purple-700 mt-1">
                      This user will see the same dashboard as medical practice clients.
                      They will have access to practice-level views and functionality.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-gray-400 mt-0.5" />
                  <div>
                    <p className="font-medium text-gray-700">Admin Access Disabled</p>
                    <p className="text-sm text-gray-500 mt-1">
                      This user will see the standard internal user dashboard.
                      Enable this to grant medical practice admin privileges.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {userData.userType === 'internal' && <ExtensionAccessPanel internalUserId={userId} />}

      {/* Dashboard Configuration Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <LayoutDashboard className="h-5 w-5 text-blue-600" />
              <div>
                <CardTitle>Dashboard Configuration</CardTitle>
                <CardDescription>
                  {userData?.isCompanyAdmin
                    ? 'Dashboard settings are managed at Company level'
                    : 'Choose which boards and data this user can see'
                  }
                </CardDescription>
              </div>
            </div>
            {!userData?.isCompanyAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={fetchAvailableBoards}
                disabled={loadingBoards}
              >
                {loadingBoards ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                Refresh Boards
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isTemplatePage ? (
            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              You are editing the <strong>{LAW_FIRM_TEMPLATE_NAME}</strong>. New law firms are linked to it automatically, and every linked company sees these boards and widgets with its own cases. Scope boards by the company (relation / cascade filters), never by a firm&apos;s name.
            </div>
          ) : (
            <EffectiveDashboardPanel effective={effectiveDashboard} />
          )}
          {/* Company Admin Message */}
          {userData?.isCompanyAdmin ? (
            <div className="text-center py-8 border-2 border-dashed rounded-lg bg-gray-50">
              <Building2 className="h-12 w-12 mx-auto text-gray-400 mb-3" />
              <p className="text-gray-600 font-medium">This user is a Company Admin</p>
              <p className="text-sm text-gray-500 mt-1">
                Dashboard settings are managed at the Company level, not individually.
              </p>
              {userData.companyName && (
                <p className="text-sm text-blue-600 mt-2">
                  Company: {userData.companyName}
                </p>
              )}
            </div>
          ) : (
            <>
          {/* Config Mode Selection */}
          <div className="mb-6">
            <Label className="text-base font-medium mb-3 block">Configuration Mode</Label>
            <RadioGroup
              value={configMode}
              onValueChange={(value) => {
                setConfigMode(value as 'default' | 'custom' | 'copy' | 'template');
                // Leaving Copy clears the "copied from" banner (Custom keeps the boards it loaded).
                if (value !== 'copy') setCopiedSourceName(null);
              }}
              className="space-y-3"
            >
              {!isTemplatePage && (
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <RadioGroupItem value="default" id="default" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="default" className="font-medium cursor-pointer">
                    Use Default (Role-based)
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    {userType === 'external' && userData.companyId
                      ? `User will see their company's dashboard${userData.companyName ? ` (${userData.companyName})` : ''}, or the standard dashboard for their role (${getRoleDisplayName(userData.role)}) if the company has none`
                      : `User will see the standard dashboard configured for their role (${getRoleDisplayName(userData.role)})`}
                  </p>
                  {defaultConfig && (
                    <div className="mt-2 p-2 bg-gray-50 rounded text-xs text-gray-600">
                      Default config has {defaultConfig.boards?.length || 0} board(s) configured
                    </div>
                  )}
                </div>
              </div>
              )}
              {userType === 'company' && (
                <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                  <RadioGroupItem value="template" id="template" className="mt-1" />
                  <div className="flex-1">
                    <Label htmlFor="template" className="font-medium cursor-pointer">
                      Use {LAW_FIRM_TEMPLATE_NAME} (linked)
                    </Label>
                    <p className="text-sm text-gray-500 mt-1">
                      Company sees the shared law firm dashboard. Edits to the template apply to every linked company; each company only sees its own cases.
                    </p>
                  </div>
                </div>
              )}
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <RadioGroupItem value="custom" id="custom" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="custom" className="font-medium cursor-pointer">
                    Use Custom Configuration
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    Configure specific boards and columns for this user only
                  </p>
                </div>
              </div>
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <RadioGroupItem value="copy" id="copy" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="copy" className="font-medium cursor-pointer">
                    Copy from another user
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    Load another user's dashboard as a starting point, then review and save
                  </p>
                </div>
              </div>
            </RadioGroup>

            {configMode === 'copy' && (
              copiedSourceName ? (
                isIndependentCopy ? (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-sm text-emerald-800">
                      <strong>Independent copy</strong> — detached from {copiedSourceName}. It will <strong>not</strong> stay in sync and won’t show a “Copied from” label. Give it a name below, then click <strong>Save Changes</strong>.
                    </p>
                    {/* A copy detached from the template has no source user to stay linked to. */}
                    {copiedSourceName !== LAW_FIRM_TEMPLATE_NAME && (
                    <button
                      type="button"
                      onClick={() => setIsIndependentCopy(false)}
                      className="mt-1 text-sm font-medium text-emerald-700 underline hover:text-emerald-900"
                    >
                      Keep it linked instead
                    </button>
                    )}
                  </div>
                ) : (
                <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-green-800">
                      Copied dashboard from <strong>{copiedSourceName}</strong> — stays <strong>linked</strong> (edits can sync to everyone who shares it). Review below and click <strong>Save Changes</strong>.
                    </p>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsIndependentCopy(true)}
                        className="text-sm font-medium text-emerald-700 underline hover:text-emerald-900"
                      >
                        Make independent
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCopiedSourceName(null); setIsIndependentCopy(false); }}
                        className="text-sm font-medium text-green-700 underline hover:text-green-900"
                      >
                        Choose a different user
                      </button>
                    </div>
                  </div>
                </div>
                )
              ) : (
                <CopyDashboardPicker
                  externalUsersUrl="/api/admin/external-users/all"
                  internalUsersUrl="/api/admin/internal-users"
                  companiesUrl="/api/admin/external-companies/all"
                  attorneysUrl="/api/admin/attorneys"
                  buildUserConfigUrl={(id, type) => `/api/admin/users/${id}?type=${type}`}
                  excludeUserId={userId}
                  targetClientNames={
                    // A template spans every practice, so any source's practices fit it.
                    isTemplatePage ? [] :
                    Array.isArray((userData as any)?.clients) && (userData as any).clients.length > 0
                      ? (userData as any).clients.map((c: any) => c.clientName).filter(Boolean)
                      : ((userData as any)?.clientName
                          ? String((userData as any).clientName).split(',').map((s) => s.trim()).filter(Boolean)
                          : [])
                  }
                  getAuthHeaders={() => ({ 'x-csrf-token': getCSRFToken() || '' })}
                  onCopied={applyCopiedConfig}
                />
              )
            )}

            {configMode === 'template' && (
              <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
                <p className="text-sm text-blue-800">
                  This company uses the <strong>{LAW_FIRM_TEMPLATE_NAME}</strong>. Its boards, widgets, overview and timeline come from the template and update when the template changes. Click <strong>Save Changes</strong> to apply.
                </p>
                <div className="mt-2 flex items-center gap-4">
                  <a href={LAW_FIRM_TEMPLATE_HREF} className="text-sm font-medium text-blue-700 underline hover:text-blue-900">
                    Edit the template
                  </a>
                  <button
                    type="button"
                    onClick={detachFromTemplate}
                    disabled={detaching}
                    className="text-sm font-medium text-blue-700 underline hover:text-blue-900 disabled:opacity-50"
                  >
                    {detaching ? 'Detaching…' : 'Detach (give this company its own copy)'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Custom Configuration Section (also shown for a copied dashboard so it can be reviewed) */}
          {(configMode === 'custom' || (configMode === 'copy' && copiedSourceName)) && (
            <>
              <Separator className="my-6" />

              {/* Dashboard identity: optional friendly name + independent/detach state.
                  Independent copies are standalone (renameable, no sync, no source label). */}
              <div className="mb-6 rounded-lg border p-4 bg-gray-50/60">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <Label className="text-sm font-medium text-gray-800">Dashboard name (optional)</Label>
                    <p className="text-xs text-gray-500 mt-0.5">Shown in the user directory instead of “Custom”. {isIndependentCopy ? 'This is an independent copy — not synced to any source.' : ''}</p>
                  </div>
                </div>
                <Input
                  value={dashboardName}
                  onChange={(e) => setDashboardName(e.target.value)}
                  placeholder="e.g. Intake Team Dashboard"
                  className="h-9 text-sm mt-2 max-w-sm"
                />
                {isIndependentCopy && (
                  <span className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5">
                    ● Independent — not synced
                  </span>
                )}
              </div>


              {/* Updates Configuration Section */}
              <Card className="mb-6 border-purple-200 bg-purple-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-purple-600" />
                      <div>
                        <CardTitle className="text-base">Updates Configuration</CardTitle>
                        <CardDescription>
                          Control which updates this user can see. If disabled, Updates tab will be hidden.
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={updatesConfig.enabled}
                      onCheckedChange={(checked) => setUpdatesConfig({ ...updatesConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {updatesConfig.enabled && (
                  <CardContent className="space-y-4">
                    {/* Visibility Mode */}
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Visibility Mode</Label>
                      <Select
                        value={updatesConfig.visibilityMode}
                        onValueChange={(value: 'all' | 'tagged_only') => setUpdatesConfig({ ...updatesConfig, visibilityMode: value })}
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
                    {updatesConfig.visibilityMode === 'tagged_only' && (
                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Allowed Tags</Label>
                        <p className="text-xs text-gray-500">
                          Only updates containing these tags will be visible to this user.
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
                                if (!newTag.trim()) return;
                                let tagToAdd = newTag.trim();
                                if (!tagToAdd.startsWith('@')) tagToAdd = '@' + tagToAdd;
                                if (!updatesConfig.allowedTags.includes(tagToAdd)) {
                                  setUpdatesConfig({ ...updatesConfig, allowedTags: [...updatesConfig.allowedTags, tagToAdd] });
                                }
                                setNewTag('');
                              }
                            }}
                            className="flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              if (!newTag.trim()) return;
                              let tagToAdd = newTag.trim();
                              if (!tagToAdd.startsWith('@')) tagToAdd = '@' + tagToAdd;
                              if (!updatesConfig.allowedTags.includes(tagToAdd)) {
                                setUpdatesConfig({ ...updatesConfig, allowedTags: [...updatesConfig.allowedTags, tagToAdd] });
                              }
                              setNewTag('');
                            }}
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Add Tag
                          </Button>
                        </div>

                        {/* Display current tags */}
                        <div className="flex flex-wrap gap-2">
                          {updatesConfig.allowedTags.map(tag => (
                            <Badge
                              key={tag}
                              variant="secondary"
                              className="px-3 py-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                            >
                              <Tag className="h-3 w-3 mr-1" />
                              {tag}
                              <button
                                type="button"
                                onClick={() => setUpdatesConfig({
                                  ...updatesConfig,
                                  allowedTags: updatesConfig.allowedTags.filter(t => t !== tag)
                                })}
                                className="ml-2 hover:text-purple-900"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                          {updatesConfig.allowedTags.length === 0 && (
                            <p className="text-xs text-amber-600 italic">
                              No tags added. Add at least one tag for user to see any updates.
                            </p>
                          )}
                        </div>

                        {/* Quick add common tags */}
                        <div className="flex items-center gap-2 pt-2">
                          <span className="text-xs text-gray-500">Quick add:</span>
                          {['@public', '@internal', '@provider', '@attorney'].map(quickTag => (
                            !updatesConfig.allowedTags.includes(quickTag) && (
                              <Button
                                key={quickTag}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 text-xs"
                                onClick={() => setUpdatesConfig({
                                  ...updatesConfig,
                                  allowedTags: [...updatesConfig.allowedTags, quickTag]
                                })}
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

              {/* Timeline Configuration Section */}
              <Card className="mb-6 border-blue-200 bg-blue-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="h-5 w-5 text-blue-600" />
                      <div>
                        <CardTitle className="text-base">Timeline Configuration</CardTitle>
                        <CardDescription>
                          Control what appears in the timeline for this user. If disabled, Timeline tab will be hidden.
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={timelineConfig.enabled}
                      onCheckedChange={(checked) => setTimelineConfig({ ...timelineConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {timelineConfig.enabled && (
                  <CardContent className="space-y-4">
                    {/* Timeline Options */}
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Show in Timeline</Label>

                      <div className="space-y-2 p-3 bg-white rounded-lg border">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={timelineConfig.showCaseCreated}
                              onCheckedChange={(checked) => setTimelineConfig({
                                ...timelineConfig,
                                showCaseCreated: checked as boolean
                              })}
                            />
                            <Label className="text-sm cursor-pointer">Case Created Milestone</Label>
                          </div>
                          <Badge variant="outline" className="text-xs">Milestone</Badge>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={timelineConfig.showNotes}
                              onCheckedChange={(checked) => setTimelineConfig({
                                ...timelineConfig,
                                showNotes: checked as boolean
                              })}
                            />
                            <Label className="text-sm cursor-pointer">Notes/Updates</Label>
                          </div>
                          <Badge variant="outline" className="text-xs">Activity</Badge>
                        </div>
                      </div>
                    </div>

                    {/* Board Timeline Inclusion */}
                    {customBoards.length > 0 && (
                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Include Board Data in Timeline</Label>
                        <p className="text-xs text-gray-500">
                          Select which boards' items should appear as events in the timeline.
                        </p>

                        <div className="space-y-3 p-3 bg-white rounded-lg border">
                          {customBoards.map(board => {
                            const isIncluded = timelineConfig.boardsConfig.find(bc => bc.boardId === board.boardId)?.includeInTimeline || false;
                            const boardInfo = availableBoards.find(b => b.id === board.boardId);
                            const boardColumns = boardInfo?.columns || [];
                            const mapping = timelineConfig.cardMappings?.[board.boardId] || {};
                            const updateMapping = (field: string, value: string) => {
                              setTimelineConfig({
                                ...timelineConfig,
                                cardMappings: {
                                  ...timelineConfig.cardMappings,
                                  [board.boardId]: {
                                    ...mapping,
                                    [field]: value || undefined
                                  }
                                }
                              });
                            };

                            // Admin-defined custom fields (label + any board column)
                            const customFields: TimelineCustomField[] = mapping.customFields || [];
                            const setCustomFields = (next: TimelineCustomField[]) => {
                              setTimelineConfig({
                                ...timelineConfig,
                                cardMappings: {
                                  ...timelineConfig.cardMappings,
                                  [board.boardId]: { ...mapping, customFields: next }
                                }
                              });
                            };
                            const addCustomField = () => setCustomFields([...customFields, { id: `cf-${Date.now()}`, label: '', columnId: '' }]);
                            const updateCustomField = (id: string, patch: Partial<TimelineCustomField>) =>
                              setCustomFields(customFields.map(cf => cf.id === id ? { ...cf, ...patch } : cf));
                            const removeCustomField = (id: string) => setCustomFields(customFields.filter(cf => cf.id !== id));

                            // Per-board timeline filters
                            const boardFilter: TimelineBoardFilter = timelineConfig.boardFilters?.[board.boardId] || { rules: [], logic: 'and' };
                            const setBoardFilter = (next: TimelineBoardFilter) => {
                              setTimelineConfig({
                                ...timelineConfig,
                                boardFilters: {
                                  ...timelineConfig.boardFilters,
                                  [board.boardId]: next
                                }
                              });
                            };
                            const addFilterRule = () => setBoardFilter({
                              ...boardFilter,
                              rules: [...boardFilter.rules, { columnId: '', operator: 'equals', value: '' }]
                            });
                            const updateFilterRule = (idx: number, update: Partial<TimelineFilterRule>) => {
                              const rules = [...boardFilter.rules];
                              rules[idx] = { ...rules[idx], ...update };
                              setBoardFilter({ ...boardFilter, rules });
                            };
                            const removeFilterRule = (idx: number) => {
                              const rules = [...boardFilter.rules];
                              rules.splice(idx, 1);
                              setBoardFilter({ ...boardFilter, rules });
                            };

                            return (
                            <div key={board.boardId} className="space-y-2">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  checked={isIncluded}
                                  onCheckedChange={(checked) => {
                                    const existingConfig = timelineConfig.boardsConfig.find(bc => bc.boardId === board.boardId);
                                    const newIncludeBoards = { ...timelineConfig.includeBoards, [board.boardId]: checked as boolean };
                                    // Clean cardMappings when board is unchecked
                                    const newCardMappings = { ...timelineConfig.cardMappings };
                                    if (!checked) delete newCardMappings[board.boardId];

                                    if (existingConfig) {
                                      setTimelineConfig({
                                        ...timelineConfig,
                                        includeBoards: newIncludeBoards,
                                        cardMappings: newCardMappings,
                                        boardsConfig: timelineConfig.boardsConfig.map(bc =>
                                          bc.boardId === board.boardId
                                            ? { ...bc, includeInTimeline: checked as boolean }
                                            : bc
                                        )
                                      });
                                    } else {
                                      setTimelineConfig({
                                        ...timelineConfig,
                                        includeBoards: newIncludeBoards,
                                        cardMappings: newCardMappings,
                                        boardsConfig: [
                                          ...timelineConfig.boardsConfig,
                                          {
                                            boardId: board.boardId,
                                            boardSlug: board.boardSlug,
                                            boardName: board.boardName,
                                            includeInTimeline: checked as boolean
                                          }
                                        ]
                                      });
                                    }
                                  }}
                                />
                                <Label className="text-sm cursor-pointer">{board.boardName}</Label>
                              </div>
                              <Badge variant="outline" className="text-xs">Board</Badge>
                            </div>

                            {/* Card Mapping + Filters - shown when board is included */}
                            {isIncluded && (
                              <div className="ml-8 p-3 bg-gray-50 rounded-lg border border-gray-200 space-y-2">
                                {boardColumns.length === 0 && (
                                  <p className="text-xs text-amber-600">
                                    This board's columns haven't loaded yet. Mapping and filter dropdowns will populate once columns load — if this persists, the board's columns couldn't be fetched from Monday.
                                  </p>
                                )}
                                <p className="text-xs font-medium text-gray-600 mb-2">Card Field Mapping</p>
                                <div className="grid grid-cols-2 gap-2">
                                  {/* Date Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Date</Label>
                                    <SearchableSelect
                                      value={mapping.dateColumn || '_auto'}
                                      onValueChange={(v) => updateMapping('dateColumn', v === '_auto' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_auto', label: 'Auto-detect' }, ...boardColumns.filter(col => col.type === 'date').map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>

                                  {/* Status Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Status</Label>
                                    <SearchableSelect
                                      value={mapping.statusColumn || '_none'}
                                      onValueChange={(v) => updateMapping('statusColumn', v === '_none' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_none', label: 'None' }, ...boardColumns.filter(col => col.type === 'status' || col.type === 'color').map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>

                                  {/* Charges Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Charges</Label>
                                    <SearchableSelect
                                      value={mapping.chargesColumn || '_none'}
                                      onValueChange={(v) => updateMapping('chargesColumn', v === '_none' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_none', label: 'None' }, ...boardColumns.filter(col => col.type === 'numbers' || col.type === 'formula' || col.type === 'text').map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>

                                  {/* Category Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Category</Label>
                                    <SearchableSelect
                                      value={mapping.categoryColumn || '_auto'}
                                      onValueChange={(v) => updateMapping('categoryColumn', v === '_auto' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_auto', label: 'Auto' }, ...boardColumns.filter(col => col.type === 'status' || col.type === 'color' || col.type === 'text' || col.type === 'dropdown').map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>

                                  {/* Bills File Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Bills File</Label>
                                    <SearchableSelect
                                      value={mapping.billsColumn || '_none'}
                                      onValueChange={(v) => updateMapping('billsColumn', v === '_none' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_none', label: 'None' }, ...boardColumns.filter(col => col.type === 'file' || col.type === 'files' || col.type === 'link' || col.title.toLowerCase().includes('bill')).map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>

                                  {/* Records File Column */}
                                  <div>
                                    <Label className="text-xs text-gray-500 mb-1 block">Records File</Label>
                                    <SearchableSelect
                                      value={mapping.recordsColumn || '_none'}
                                      onValueChange={(v) => updateMapping('recordsColumn', v === '_none' ? '' : v)}
                                      className="h-8 text-xs"
                                      options={[{ value: '_none', label: 'None' }, ...boardColumns.filter(col => col.type === 'file' || col.type === 'files' || col.type === 'link' || col.title.toLowerCase().includes('record')).map(col => ({ value: col.id, label: col.title }))]}
                                    />
                                  </div>
                                </div>

                                {/* Custom Fields — admin can surface any board column under its own label */}
                                <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <p className="text-xs font-medium text-gray-600">
                                      Custom Fields {customFields.length > 0 && (
                                        <span className="text-gray-400">({customFields.length})</span>
                                      )}
                                    </p>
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
                                      <SearchableSelect
                                        value={cf.columnId || '_none'}
                                        onValueChange={(v) => updateCustomField(cf.id, { columnId: v === '_none' ? '' : v })}
                                        className="flex-1 h-8 text-xs"
                                        placeholder="Select column"
                                        options={[{ value: '_none', label: 'Select column' }, ...boardColumns.map(col => ({ value: col.id, label: col.title }))]}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => removeCustomField(cf.id)}
                                        className="h-8 w-8 flex items-center justify-center flex-shrink-0 text-red-500 hover:text-red-600"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>

                                {/* Per-board timeline filters */}
                                <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <p className="text-xs font-medium text-gray-600">
                                        Filters {boardFilter.rules.length > 0 && (
                                          <span className="text-gray-400">({boardFilter.rules.length} active)</span>
                                        )}
                                      </p>
                                      {boardFilter.rules.length > 1 && (
                                        <div className="flex items-center bg-gray-100 rounded-md p-0.5">
                                          <button
                                            type="button"
                                            className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${(boardFilter.logic || 'and') === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                            onClick={() => setBoardFilter({ ...boardFilter, logic: 'and' })}
                                          >
                                            AND
                                          </button>
                                          <button
                                            type="button"
                                            className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${boardFilter.logic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                            onClick={() => setBoardFilter({ ...boardFilter, logic: 'or' })}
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
                                      onClick={addFilterRule}
                                    >
                                      <Plus className="h-3 w-3 mr-1" />
                                      Add filter
                                    </Button>
                                  </div>
                                  {boardFilter.rules.length === 0 && (
                                    <p className="text-xs text-gray-400">
                                      No filters — all items from this board appear in the timeline.
                                    </p>
                                  )}
                                  {boardFilter.rules.map((rule, ruleIdx) => {
                                    const noValueOps = ['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'];
                                    return (
                                      <div key={ruleIdx} className="border rounded p-2 bg-white space-y-2">
                                        {ruleIdx > 0 && (
                                          <div className="flex items-center gap-2 pb-1">
                                            <span className={`text-[10px] font-semibold uppercase tracking-wider ${boardFilter.logic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{boardFilter.logic === 'or' ? 'OR' : 'AND'}</span>
                                            <div className="flex-1 border-t border-gray-200" />
                                          </div>
                                        )}
                                        <div className="flex items-start gap-2">
                                          <div className="grid grid-cols-3 gap-2 flex-1">
                                            <SearchableSelect
                                              value={rule.columnId || '_col'}
                                              onValueChange={(v) => {
                                                const realId = v === '_col' ? '' : v;
                                                const col = boardColumns.find(c => c.id === realId);
                                                updateFilterRule(ruleIdx, { columnId: realId, columnTitle: col?.title || '' });
                                              }}
                                              className="w-full h-8 text-xs"
                                              placeholder="Column…"
                                              options={[{ value: '_col', label: 'Column…' }, ...boardColumns.map(col => ({ value: col.id, label: col.title }))]}
                                            />
                                            <select
                                              value={rule.operator}
                                              onChange={(e) => updateFilterRule(ruleIdx, { operator: e.target.value as TimelineFilterOperator })}
                                              className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white"
                                            >
                                              <optgroup label="Text">
                                                <option value="equals">Equals</option>
                                                <option value="not_equals">Not Equals</option>
                                                <option value="contains">Contains</option>
                                                <option value="not_contains">Not Contains</option>
                                              </optgroup>
                                              <optgroup label="Date">
                                                <option value="is_today">Is Today</option>
                                                <option value="is_this_week">Is This Week</option>
                                                <option value="is_this_month">Is This Month</option>
                                                <option value="is_past">Is In The Past</option>
                                                <option value="is_future">Is In The Future</option>
                                                <option value="is_before">Is Before</option>
                                                <option value="is_after">Is After</option>
                                              </optgroup>
                                              <optgroup label="Number">
                                                <option value="greater_than">Greater Than</option>
                                                <option value="less_than">Less Than</option>
                                              </optgroup>
                                              <optgroup label="Status / Text">
                                                <option value="is_empty">Is Empty</option>
                                                <option value="is_not_empty">Is Not Empty</option>
                                              </optgroup>
                                              <optgroup label="Checkbox">
                                                <option value="is_checked">Is Checked</option>
                                                <option value="is_unchecked">Is Unchecked</option>
                                              </optgroup>
                                            </select>
                                            {['is_before', 'is_after'].includes(rule.operator) ? (
                                              <input
                                                type="date"
                                                value={rule.value}
                                                onChange={(e) => updateFilterRule(ruleIdx, { value: e.target.value })}
                                                className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white"
                                              />
                                            ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                              <input
                                                type="number"
                                                placeholder="Number"
                                                value={rule.value}
                                                onChange={(e) => updateFilterRule(ruleIdx, { value: e.target.value })}
                                                className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white"
                                              />
                                            ) : !noValueOps.includes(rule.operator) ? (
                                              <input
                                                placeholder="Value"
                                                value={rule.value}
                                                onChange={(e) => updateFilterRule(ruleIdx, { value: e.target.value })}
                                                className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white"
                                              />
                                            ) : <div />}
                                          </div>
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                            onClick={() => removeFilterRule(ruleIdx)}
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            </div>
                          );
                          })}
                        </div>

                        {!timelineConfig.boardsConfig.some(bc => bc.includeInTimeline) && (
                          <p className="text-xs text-amber-600 italic">
                            No boards selected for timeline. Only milestones and notes will appear.
                          </p>
                        )}
                      </div>
                    )}

                    {customBoards.length === 0 && (
                      <div className="p-4 bg-gray-50 rounded-lg border text-sm text-gray-500">
                        <AlertCircle className="h-4 w-4 inline mr-2" />
                        Add boards below to configure which ones appear in the timeline.
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>

              {/* Overview Tab Configuration */}
              <Card className="mb-6 border-teal-200 bg-teal-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Layers className="h-5 w-5 text-teal-600" />
                      <div>
                        <CardTitle className="text-base">Overview Tab Configuration</CardTitle>
                        <CardDescription>
                          Configure sections and fields shown in the patient detail Overview tab. Only configured fields will be displayed (HIPAA compliant).
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={overviewConfig.enabled}
                      onCheckedChange={(checked) => setOverviewConfigState({ ...overviewConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {overviewConfig.enabled && (
                  <CardContent className="space-y-3">
                    {loadingBoards && (
                      <div className="flex items-center gap-2 text-sm text-gray-500 py-2 px-3 bg-gray-50 border rounded-md">
                        <Loader className="h-4 w-4" />
                        Loading board columns… field names and filters will appear once loaded.
                      </div>
                    )}
                    {customBoards.length === 0 && !loadingBoards && (
                      <Alert>
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          Add boards above first to configure Overview tab fields.
                        </AlertDescription>
                      </Alert>
                    )}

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
                        const boardsWithColumns = getCustomBoardsWithColumns();

                        return (
                          <div key={section.id} className="border rounded-lg bg-white overflow-hidden">
                            <div className="flex items-center gap-2 p-3 bg-gray-50">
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

                            {section.expanded && (
                              <div className="p-3 space-y-3 border-t">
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
                                        Add boards above first
                                      </p>
                                    ) : (
                                      <div className="space-y-3">
                                        {boardsWithColumns.map(boardGroup => {
                                          const ovSearch = (overviewColumnSearch[section.id] || '').toLowerCase();
                                          const filteredCols = boardGroup.columns.filter(col => {
                                            if (!ovSearch) return true;
                                            return col.title.toLowerCase().includes(ovSearch) || col.type.toLowerCase().includes(ovSearch);
                                          });
                                          if (filteredCols.length === 0 && ovSearch) return null;
                                          return (
                                          <div key={boardGroup.boardId}>
                                            <p className="text-xs font-semibold text-gray-600 mb-1.5 px-1 flex items-center gap-1">
                                              <LayoutDashboard className="h-3 w-3" />
                                              {boardGroup.boardName}
                                            </p>
                                            <div className="space-y-1 pl-1">
                                              {filteredCols.map(col => {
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
                                                      {col.title}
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
                                        const realName = colMeta?.title || (loadingBoards ? 'loading…' : colId);
                                        return (
                                          <div key={columnKey} className="flex items-center gap-2 px-2 py-1.5">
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
                                    <Label className="text-xs text-gray-500 mb-1 block">Field filters (optional)</Label>
                                    <p className="text-[11px] text-gray-400 mb-2">Restrict which rows count toward a field&apos;s value. E.g. sum Total Charges only for appointments where &quot;Patient Seen&quot; is checked.</p>
                                    <div className="space-y-2">
                                      {section.columns.map(columnKey => {
                                        const [fBoardId, fColId] = columnKey.split(':');
                                        const fBoard = boardsWithColumns.find(b => String(b.boardId) === String(fBoardId));
                                        const fCol = fBoard?.columns.find(c => c.id === fColId);
                                        const fieldLabel = fCol?.title || fColId;
                                        const filterCfg = getOverviewFieldFilter(section, columnKey);
                                        const rules = filterCfg.rules || [];
                                        return (
                                          <div key={columnKey} className="border rounded-md p-2 bg-gray-50">
                                            <div className="flex items-center justify-between mb-1">
                                              <span className="text-xs font-medium text-gray-700 truncate">{fBoard?.boardName ? `${fBoard.boardName}: ` : ''}{fieldLabel}</span>
                                              <div className="flex items-center gap-1 shrink-0">
                                                {rules.length > 1 && (
                                                  <Select value={filterCfg.logic || 'and'} onValueChange={(v) => handleSetOverviewFieldFilterLogic(section, columnKey, v as 'and' | 'or')}>
                                                    <SelectTrigger className="h-6 w-16 text-[10px]"><SelectValue /></SelectTrigger>
                                                    <SelectContent><SelectItem value="and">AND</SelectItem><SelectItem value="or">OR</SelectItem></SelectContent>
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
                                                      <Select value={rule.columnId} onValueChange={(val) => { const col = fBoard?.columns.find(c => c.id === val); handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { columnId: val, columnTitle: col?.title || '' }); }}>
                                                        <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Column" /></SelectTrigger>
                                                        <SelectContent>
                                                          {(fBoard?.columns || []).map(col => (<SelectItem key={col.id} value={col.id}>{col.title} <span className="text-gray-400">({col.type})</span></SelectItem>))}
                                                        </SelectContent>
                                                      </Select>
                                                      <Select value={rule.operator} onValueChange={(val) => handleUpdateOverviewFieldFilter(section, columnKey, ruleIdx, { operator: val as WidgetFilterRule['operator'] })}>
                                                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                        <SelectContent>
                                                          <SelectItem value="equals">Equals</SelectItem>
                                                          <SelectItem value="not_equals">Not Equals</SelectItem>
                                                          <SelectItem value="contains">Contains</SelectItem>
                                                          <SelectItem value="not_contains">Not Contains</SelectItem>
                                                          <SelectItem value="is_checked">Is Checked</SelectItem>
                                                          <SelectItem value="is_unchecked">Is Unchecked</SelectItem>
                                                          <SelectItem value="is_empty">Is Empty</SelectItem>
                                                          <SelectItem value="is_not_empty">Is Not Empty</SelectItem>
                                                          <SelectItem value="is_today">Is Today</SelectItem>
                                                          <SelectItem value="is_this_week">Is This Week</SelectItem>
                                                          <SelectItem value="is_this_month">Is This Month</SelectItem>
                                                          <SelectItem value="is_past">Is In The Past</SelectItem>
                                                          <SelectItem value="is_future">Is In The Future</SelectItem>
                                                          <SelectItem value="is_before">Is Before</SelectItem>
                                                          <SelectItem value="is_after">Is After</SelectItem>
                                                          <SelectItem value="greater_than">Greater Than</SelectItem>
                                                          <SelectItem value="less_than">Less Than</SelectItem>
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
                                                    <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0" onClick={() => handleRemoveOverviewFieldFilter(section, columnKey, ruleIdx)}>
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

                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-dashed border-teal-300 text-teal-700 hover:bg-teal-50"
                      onClick={handleAddOverviewSection}
                      disabled={customBoards.length === 0}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Add Section
                    </Button>
                  </CardContent>
                )}
              </Card>

              {/* Dashboard Widgets Configuration */}
              <Card className="mb-6 border-indigo-200 bg-indigo-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <LayoutDashboard className="h-5 w-5 text-indigo-600" />
                      <div>
                        <CardTitle className="text-base">Dashboard Widgets</CardTitle>
                        <CardDescription>
                          Configure metric cards and charts shown on the dashboard home page
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={widgetsConfig.enabled}
                      onCheckedChange={(checked) => setWidgetsConfig({ ...widgetsConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {widgetsConfig.enabled && (
                  <CardContent className="space-y-4">
                    {widgetsConfig.widgets.length === 0 ? (
                      <p className="text-sm text-gray-500 text-center py-4">
                        No widgets configured yet. Add your first widget below.
                      </p>
                    ) : (
                      widgetsConfig.widgets.map((widget, widgetIndex) => {
                        const boardColumns = getColumnsForBoard(widget.boardSlug);
                        const WidgetIcon = getOverviewIcon(widget.icon);
                        const widgetColor = getOverviewColor(widget.color);

                        return (
                          <div key={widget.id} className="border rounded-lg overflow-hidden">
                            {/* Widget Header */}
                            <div
                              className={`flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-50 ${widgetColor.bg}`}
                              onClick={() => handleUpdateWidget(widget.id, 'expanded', !widget.expanded)}
                            >
                              <div className="flex items-center gap-2">
                                <WidgetIcon className={`h-4 w-4 ${widgetColor.text}`} />
                                <span className="text-sm font-medium">
                                  {widget.title || `Widget ${widgetIndex + 1}`}
                                </span>
                                <Badge variant="outline" className="text-xs">
                                  {WIDGET_TYPE_OPTIONS.find(t => t.value === widget.type)?.label || widget.type}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="ghost" size="sm" className="h-6 w-6 p-0"
                                  onClick={(e) => { e.stopPropagation(); handleMoveWidget(widget.id, 'up'); }}
                                  disabled={widgetIndex === 0}
                                >
                                  <ChevronUp className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="ghost" size="sm" className="h-6 w-6 p-0"
                                  onClick={(e) => { e.stopPropagation(); handleMoveWidget(widget.id, 'down'); }}
                                  disabled={widgetIndex === widgetsConfig.widgets.length - 1}
                                >
                                  <ChevronDown className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                                  onClick={(e) => { e.stopPropagation(); handleRemoveWidget(widget.id); }}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>

                            {/* Widget Body */}
                            {widget.expanded && (
                              <div className="p-3 space-y-3 bg-white">
                                {/* Row 1: Title & Type */}
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <Label className="text-xs">Title</Label>
                                    <Input
                                      placeholder="e.g., Cases Needing Updates"
                                      value={widget.title}
                                      onChange={(e) => handleUpdateWidget(widget.id, 'title', e.target.value)}
                                      className="h-8 text-sm"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs">Widget Type</Label>
                                    <Select
                                      value={widget.type}
                                      onValueChange={(val) => handleUpdateWidgetFields(widget.id, {
                                        type: val,
                                        // Metric/pie-only fields do not carry across widget types (mirrors use-widgets-editor.changeType).
                                        ...(val !== 'count' ? { aggregation: undefined, drillthrough: undefined } : {}),
                                        ...(val !== 'pie_chart' ? { valueMode: undefined } : {}),
                                        ...(val !== 'count' && val !== 'pie_chart' ? { aggregateColumnId: '', valueFormat: undefined } : {}),
                                      })}
                                    >
                                      <SelectTrigger className="h-8 text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {WIDGET_TYPE_OPTIONS.map(opt => (
                                          <SelectItem key={opt.value} value={opt.value}>
                                            <div>
                                              <span>{opt.label}</span>
                                              <span className="text-gray-400 ml-1 text-xs">- {opt.description}</span>
                                            </div>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>

                                {/* Row 2: Board & Column */}
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <Label className="text-xs">Source Board</Label>
                                    <Select
                                      value={widget.boardSlug}
                                      onValueChange={(val) => {
                                        // Every column reference belongs to the old board; clear all of them (same as the widgets editor's changeBoard).
                                        const updates: Record<string, any> = { boardSlug: val, sourceColumnId: '', displayColumns: [], editableColumns: [], fileColumns: [], columnConfigs: undefined, patientLinkColumnId: '', aggregateColumnId: '' };
                                        if (widget.filterRule) {
                                          updates.filterRule = { ...widget.filterRule, columnId: '', columnTitle: undefined };
                                        }
                                        if (widget.filterRules && widget.filterRules.length > 0) {
                                          updates.filterRules = widget.filterRules.map(r => ({ ...r, columnId: '', columnTitle: undefined }));
                                        }
                                        handleUpdateWidgetFields(widget.id, updates);
                                      }}
                                    >
                                      <SelectTrigger className="h-8 text-sm">
                                        <SelectValue placeholder="Select board" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {customBoards.map(b => (
                                          <SelectItem key={b.boardSlug} value={b.boardSlug}>
                                            {b.boardName}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div>
                                    <Label className="text-xs">Source Column</Label>
                                    <Select
                                      value={widget.sourceColumnId}
                                      onValueChange={(val) => handleUpdateWidget(widget.id, 'sourceColumnId', val)}
                                      disabled={!widget.boardSlug}
                                    >
                                      <SelectTrigger className="h-8 text-sm">
                                        <SelectValue placeholder="Select column" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {boardColumns.map(col => (
                                          <SelectItem key={col.id} value={col.id}>
                                            {col.title} <span className="text-gray-400">({col.type})</span>
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                </div>

                                {/* Metric aggregation (count / sum / avg / min / max) and pie slice value — shared with the dashboard modal */}
                                {(widget.type === 'count' || widget.type === 'pie_chart') && widget.boardSlug && (
                                  <WidgetMetricConfig
                                    widget={widget}
                                    columns={boardColumns.map(col => ({ id: col.id, name: col.title, type: col.type, settings: col.settings }))}
                                    onUpdate={(fields) => handleUpdateWidgetFields(widget.id, fields)}
                                  />
                                )}

                                {/* Drill-through (metric only): users click the card to see the rows behind the number */}
                                {widget.type === 'count' && widget.boardSlug && (
                                  <div className="flex items-start gap-2">
                                    <Checkbox
                                      id={`drill-toggle-${widget.id}`}
                                      className="mt-0.5"
                                      checked={!!widget.drillthrough}
                                      onCheckedChange={(checked) => handleUpdateWidget(widget.id, 'drillthrough', checked === true)}
                                    />
                                    <div>
                                      <Label htmlFor={`drill-toggle-${widget.id}`} className="text-xs cursor-pointer">Allow drill-through</Label>
                                      <p className="text-[10px] text-gray-400">Users can click the card to see the rows behind the number. Pick the columns to show under Display Columns (the aggregated column when none are picked).</p>
                                    </div>
                                  </div>
                                )}

                                {/* Display Columns (list, and metric cards with drill-through) */}
                                {(widget.type === 'list' || (widget.type === 'count' && widget.drillthrough)) && widget.boardSlug && (
                                  <div>
                                    <Label className="text-xs">
                                      Display Columns
                                      {widget.displayColumns && widget.displayColumns.length > 0 && (
                                        <Badge variant="secondary" className="ml-2 text-[10px] py-0 px-1.5">
                                          {widget.displayColumns.length} selected
                                        </Badge>
                                      )}
                                    </Label>
                                    <div className="border rounded p-2 mt-1 max-h-[140px] overflow-y-auto space-y-1">
                                      {boardColumns.length === 0 ? (
                                        <p className="text-xs text-gray-400">No columns available</p>
                                      ) : (
                                        boardColumns.map(col => {
                                          const isSelected = widget.displayColumns?.includes(col.id) || false;
                                          return (
                                            <div key={col.id} className="flex items-center gap-2">
                                              <Checkbox
                                                id={`dc-${widget.id}-${col.id}`}
                                                checked={isSelected}
                                                onCheckedChange={(checked) => {
                                                  const current = widget.displayColumns || [];
                                                  const updated = checked
                                                    ? [...current, col.id]
                                                    : current.filter(id => id !== col.id);
                                                  if (!checked) {
                                                    // Removing a display column also revokes its editable / file-upload permission
                                                    handleUpdateWidgetFields(widget.id, {
                                                      displayColumns: updated,
                                                      editableColumns: (widget.editableColumns || []).filter(id => id !== col.id),
                                                      fileColumns: (widget.fileColumns || []).filter(id => id !== col.id),
                                                    });
                                                  } else {
                                                    handleUpdateWidget(widget.id, 'displayColumns', updated);
                                                  }
                                                }}
                                              />
                                              <Label htmlFor={`dc-${widget.id}-${col.id}`} className="text-xs cursor-pointer">
                                                {col.title} <span className="text-gray-400">({col.type})</span>
                                              </Label>
                                            </div>
                                          );
                                        })
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* Row 3: Size, Placement, Max Items (list only), Editable toggle */}
                                <div className="grid grid-cols-4 gap-3">
                                  <div>
                                    <Label className="text-xs">Size</Label>
                                    <Select
                                      value={widget.size}
                                      onValueChange={(val) => handleUpdateWidget(widget.id, 'size', val)}
                                    >
                                      <SelectTrigger className="h-8 text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {WIDGET_SIZE_OPTIONS.map(opt => (
                                          <SelectItem key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  <div>
                                    <Label className="text-xs">Position</Label>
                                    <Select
                                      value={String(widget.placement || 1)}
                                      onValueChange={(val) => handleUpdateWidget(widget.id, 'placement', Number(val))}
                                    >
                                      <SelectTrigger className="h-8 text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {WIDGET_PLACEMENT_OPTIONS.map(opt => (
                                          <SelectItem key={opt.value} value={String(opt.value)}>
                                            {opt.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                  {widget.type === 'list' && (
                                    <div>
                                      <Label className="text-xs">Max Items</Label>
                                      <Select
                                        value={String(widget.maxItems || 0)}
                                        onValueChange={(val) => handleUpdateWidget(widget.id, 'maxItems', Number(val))}
                                      >
                                        <SelectTrigger className="h-8 text-sm">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="0">All items</SelectItem>
                                          {[5, 10, 20, 50].map(n => (
                                            <SelectItem key={n} value={String(n)}>{n} items</SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  )}
                                  {widget.type === 'list' && (
                                    <div className="flex items-end gap-2">
                                      <Checkbox
                                        id={`editable-toggle-${widget.id}`}
                                        checked={!!widget.editable}
                                        onCheckedChange={(checked) => {
                                          const updates: Record<string, any> = { editable: !!checked };
                                          if (!checked) updates.editableColumns = [];
                                          handleUpdateWidgetFields(widget.id, updates);
                                        }}
                                      />
                                      <Label htmlFor={`editable-toggle-${widget.id}`} className="text-xs cursor-pointer">
                                        Allow inline editing
                                      </Label>
                                    </div>
                                  )}
                                </div>

                                {/* Editable Columns (list only, when editable is enabled) */}
                                {widget.type === 'list' && widget.editable && widget.boardSlug && (
                                  <div>
                                    <Label className="text-xs">
                                      Editable Columns
                                      {widget.editableColumns && widget.editableColumns.length > 0 && (
                                        <Badge variant="secondary" className="ml-2 text-[10px] py-0 px-1.5">
                                          {widget.editableColumns.length} selected
                                        </Badge>
                                      )}
                                    </Label>
                                    <p className="text-[10px] text-gray-400 mb-1">
                                      Select which columns users can edit. If none selected, only the source column is editable.
                                    </p>
                                    <div className="border rounded p-2 mt-1 max-h-[140px] overflow-y-auto space-y-1">
                                      {boardColumns.length === 0 ? (
                                        <p className="text-xs text-gray-400">No columns available</p>
                                      ) : (
                                        boardColumns
                                          // Only columns the widget actually displays can be made editable
                                          .filter(col => (widget.displayColumns || []).includes(col.id))
                                          .filter(col => !['lookup', 'formula', 'auto_number', 'item_id', 'button', 'last_updated', 'creation_log', 'dependency', 'subtasks', 'name', 'pulse_updated', 'board_relation'].includes(col.type))
                                          .map(col => {
                                            const isSelected = widget.editableColumns?.includes(col.id) || false;
                                            return (
                                              <div key={col.id} className="flex items-center gap-2">
                                                <Checkbox
                                                  id={`ec-${widget.id}-${col.id}`}
                                                  checked={isSelected}
                                                  onCheckedChange={(checked) => {
                                                    const current = widget.editableColumns || [];
                                                    const updated = checked
                                                      ? [...current, col.id]
                                                      : current.filter(id => id !== col.id);
                                                    handleUpdateWidget(widget.id, 'editableColumns', updated);
                                                  }}
                                                />
                                                <Label htmlFor={`ec-${widget.id}-${col.id}`} className="text-xs cursor-pointer">
                                                  {col.title} <span className="text-gray-400">({col.type})</span>
                                                </Label>
                                              </div>
                                            );
                                          })
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* File Upload Columns (list only) — which displayed file columns the user may add/delete files on */}
                                {widget.type === 'list' && widget.boardSlug && boardColumns.some(col => col.type === 'file' && (widget.displayColumns || []).includes(col.id)) && (
                                  <div>
                                    <Label className="text-xs">
                                      File Upload Columns
                                      {widget.fileColumns && widget.fileColumns.length > 0 && (
                                        <Badge variant="secondary" className="ml-2 text-[10px] py-0 px-1.5">
                                          {widget.fileColumns.length} allowed
                                        </Badge>
                                      )}
                                    </Label>
                                    <p className="text-[10px] text-gray-400 mb-1">
                                      Select which file columns the user can add &amp; delete files on. Files upload directly to Monday.com (not stored in our database).
                                    </p>
                                    <div className="border rounded p-2 mt-1 max-h-[140px] overflow-y-auto space-y-1">
                                      {boardColumns
                                        .filter(col => col.type === 'file' && (widget.displayColumns || []).includes(col.id))
                                        .map(col => {
                                          const isSelected = widget.fileColumns?.includes(col.id) || false;
                                          return (
                                            <div key={col.id} className="flex items-center gap-2">
                                              <Checkbox
                                                id={`fc-${widget.id}-${col.id}`}
                                                checked={isSelected}
                                                onCheckedChange={(checked) => {
                                                  const current = widget.fileColumns || [];
                                                  const updated = checked
                                                    ? [...current, col.id]
                                                    : current.filter(id => id !== col.id);
                                                  handleUpdateWidget(widget.id, 'fileColumns', updated);
                                                }}
                                              />
                                              <Label htmlFor={`fc-${widget.id}-${col.id}`} className="text-xs cursor-pointer">
                                                {col.title} <span className="text-gray-400">({col.type})</span>
                                              </Label>
                                            </div>
                                          );
                                        })}
                                    </div>
                                  </div>
                                )}

                                {/* Patient Link Column */}
                                <div className="grid grid-cols-4 gap-3">
                                  {widget.type === 'list' && boardColumns.some(col => col.type === 'board_relation') && (
                                    <div>
                                      <Label className="text-xs">Patient Link Column</Label>
                                      <Select
                                        value={widget.patientLinkColumnId || '__none__'}
                                        onValueChange={(val) => handleUpdateWidget(widget.id, 'patientLinkColumnId', val === '__none__' ? '' : val)}
                                      >
                                        <SelectTrigger className="h-8 text-sm">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="__none__">None</SelectItem>
                                          {boardColumns.filter(col => col.type === 'board_relation').map(col => (
                                            <SelectItem key={col.id} value={col.id}>
                                              {col.title}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                  )}
                                </div>

                                {/* Filter Rules Section */}
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                      <Label className="text-xs font-medium text-gray-600">
                                        Filter Rules {getWidgetFilterRules(widget).length > 0 && (
                                          <span className="text-gray-400">
                                            ({getWidgetFilterRules(widget).length} active)
                                          </span>
                                        )}
                                      </Label>
                                      {getWidgetFilterRules(widget).length > 1 && (
                                        <div className="flex items-center bg-gray-100 rounded-md p-0.5">
                                          <button
                                            type="button"
                                            className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${(widget.filterLogic || 'and') === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                            onClick={() => handleUpdateWidget(widget.id, 'filterLogic', 'and')}
                                          >
                                            AND
                                          </button>
                                          <button
                                            type="button"
                                            className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${widget.filterLogic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`}
                                            onClick={() => handleUpdateWidget(widget.id, 'filterLogic', 'or')}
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
                                      onClick={() => handleAddFilterRule(widget.id)}
                                    >
                                      <Plus className="h-3 w-3 mr-1" />
                                      Add filter
                                    </Button>
                                  </div>

                                  {getWidgetFilterRules(widget).map((rule, ruleIdx) => (
                                    <div key={ruleIdx} className="border rounded p-2 bg-gray-50 space-y-2">
                                      {ruleIdx > 0 && (
                                        <div className="flex items-center gap-2 pb-1">
                                          <span className={`text-[10px] font-semibold uppercase tracking-wider ${widget.filterLogic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{widget.filterLogic === 'or' ? 'OR' : 'AND'}</span>
                                          <div className="flex-1 border-t border-gray-200" />
                                        </div>
                                      )}
                                      <div className="flex items-start gap-2">
                                        <div className="grid grid-cols-3 gap-2 flex-1">
                                          <Select
                                            value={rule.columnId}
                                            onValueChange={(val) => handleUpdateFilterRule(widget.id, ruleIdx, { columnId: val })}
                                          >
                                            <SelectTrigger className="h-8 text-xs">
                                              <SelectValue placeholder="Column" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {boardColumns.map(col => (
                                                <SelectItem key={col.id} value={col.id}>
                                                  {col.title}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                          <Select
                                            value={rule.operator}
                                            onValueChange={(val) => handleUpdateFilterRule(widget.id, ruleIdx, { operator: val as WidgetFilterRule['operator'] })}
                                          >
                                            <SelectTrigger className="h-8 text-xs">
                                              <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="equals">Equals</SelectItem>
                                              <SelectItem value="not_equals">Not Equals</SelectItem>
                                              <SelectItem value="contains">Contains</SelectItem>
                                              <SelectItem value="not_contains">Not Contains</SelectItem>
                                              <SelectItem value="is_today">Is Today</SelectItem>
                                              <SelectItem value="is_this_week">Is This Week</SelectItem>
                                              <SelectItem value="is_this_month">Is This Month</SelectItem>
                                              <SelectItem value="is_past">Is In The Past</SelectItem>
                                              <SelectItem value="is_future">Is In The Future</SelectItem>
                                              <SelectItem value="is_before">Is Before</SelectItem>
                                              <SelectItem value="is_after">Is After</SelectItem>
                                              <SelectItem value="greater_than">Greater Than</SelectItem>
                                              <SelectItem value="less_than">Less Than</SelectItem>
                                              <SelectItem value="is_empty">Is Empty</SelectItem>
                                              <SelectItem value="is_not_empty">Is Not Empty</SelectItem>
                                            </SelectContent>
                                          </Select>
                                          {['is_before', 'is_after'].includes(rule.operator) ? (
                                            <Input
                                              type="date"
                                              value={rule.value}
                                              onChange={(e) => handleUpdateFilterRule(widget.id, ruleIdx, { value: e.target.value })}
                                              className="h-8 text-xs"
                                            />
                                          ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                            <Input
                                              type="number"
                                              placeholder="Number"
                                              value={rule.value}
                                              onChange={(e) => handleUpdateFilterRule(widget.id, ruleIdx, { value: e.target.value })}
                                              className="h-8 text-xs"
                                            />
                                          ) : !['is_empty', 'is_not_empty', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'].includes(rule.operator) ? (() => {
                                            // For status/dropdown columns (predefined labels) or
                                            // board_relation/mirror columns (linked item names, e.g.
                                            // Law Firm), offer a dropdown of the actual values.
                                            // Falls back to free text if none resolve.
                                            const selectedCol = boardColumns.find(c => c.id === rule.columnId);
                                            const labels = getColumnLabels(selectedCol);
                                            const isRelation = selectedCol?.type === 'board_relation' || selectedCol?.type === 'mirror';
                                            const sourceBoard = customBoards.find(b => b.boardSlug === widget.boardSlug);
                                            const colValState = (isRelation && sourceBoard) ? columnValueOptions[`${sourceBoard.boardId}:${rule.columnId}`] : undefined;
                                            const relationLoading = colValState?.loading === true;
                                            // status/dropdown → inline labels; relation/mirror → distinct values from the source board's column.
                                            const valueOptions = labels.length > 0 ? labels : (colValState?.names || []);
                                            if (valueOptions.length > 0) {
                                              return (
                                                <Select
                                                  value={rule.value}
                                                  onValueChange={(val) => handleUpdateFilterRule(widget.id, ruleIdx, { value: val })}
                                                >
                                                  <SelectTrigger className="h-8 text-xs">
                                                    <SelectValue placeholder="Select value" />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {valueOptions.map((label) => (
                                                      <SelectItem key={label} value={label}>{label}</SelectItem>
                                                    ))}
                                                  </SelectContent>
                                                </Select>
                                              );
                                            }
                                            if (isRelation && relationLoading) {
                                              return (
                                                <div className="h-8 flex items-center gap-1.5 text-xs text-gray-500">
                                                  <Loader className="h-3 w-3" /> Loading…
                                                </div>
                                              );
                                            }
                                            return (
                                              <Input
                                                placeholder="Value"
                                                value={rule.value}
                                                onChange={(e) => handleUpdateFilterRule(widget.id, ruleIdx, { value: e.target.value })}
                                                className="h-8 text-xs"
                                              />
                                            );
                                          })() : <div />}
                                        </div>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                                          onClick={() => handleRemoveFilterRule(widget.id, ruleIdx)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Icon & Color */}
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <Label className="text-xs">Icon</Label>
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {OVERVIEW_ICON_OPTIONS.map(opt => {
                                        const IconComp = opt.icon;
                                        return (
                                          <button
                                            key={opt.value}
                                            type="button"
                                            className={`p-1.5 rounded border transition-colors ${
                                              widget.icon === opt.value
                                                ? 'border-indigo-500 bg-indigo-50'
                                                : 'border-gray-200 hover:bg-gray-50'
                                            }`}
                                            onClick={() => handleUpdateWidget(widget.id, 'icon', opt.value)}
                                            title={opt.label}
                                          >
                                            <IconComp className="h-3.5 w-3.5" />
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                  <div>
                                    <Label className="text-xs">Color</Label>
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {OVERVIEW_COLOR_OPTIONS.map(opt => (
                                        <button
                                          key={opt.value}
                                          type="button"
                                          className={`w-6 h-6 rounded-full border-2 transition-colors ${opt.bg} ${
                                            widget.color === opt.value
                                              ? 'border-gray-800 ring-2 ring-offset-1 ring-gray-400'
                                              : 'border-transparent hover:border-gray-300'
                                          }`}
                                          onClick={() => handleUpdateWidget(widget.id, 'color', opt.value)}
                                          title={opt.label}
                                        />
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}

                    {/* Add Widget Button */}
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                      onClick={handleAddWidget}
                      disabled={customBoards.length === 0}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Add Widget
                    </Button>

                    {customBoards.length === 0 && (
                      <p className="text-xs text-amber-600 text-center">
                        Add boards below first to configure widgets.
                      </p>
                    )}
                  </CardContent>
                )}
              </Card>

              {/* Add Board Section */}
              <div className="mb-6">
                <Label className="text-base font-medium mb-3 block">Add Board</Label>
                {loadingBoards ? (
                  <div className="flex items-center gap-2 text-gray-500">
                    <Loader className="h-4 w-4" />
                    Loading available boards...
                  </div>
                ) : availableBoards.length === 0 ? (
                  <div className="text-sm text-gray-500 p-4 border rounded-lg bg-gray-50">
                    No boards configured for this client. Please configure Monday.com boards first.
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <Select value={selectedBoardToAdd} onValueChange={setSelectedBoardToAdd}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select a board to add..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableBoards
                          .filter(b => !customBoards.some(cb => cb.boardId === b.id))
                          .map(board => (
                            <SelectItem key={board.id} value={board.id}>
                              {board.name}{board.clientName ? ` — ${board.clientName}` : ''} ({board.columns.length} columns)
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button onClick={handleAddBoard} disabled={!selectedBoardToAdd}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Board
                    </Button>
                  </div>
                )}
              </div>

              {/* Configured Boards List */}
              {customBoards.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed rounded-lg">
                  <LayoutDashboard className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="text-gray-500">No boards configured yet</p>
                  <p className="text-sm text-gray-400 mt-1">Add boards above to customize this user's dashboard</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <Label className="text-base font-medium">Configured Boards ({customBoards.length})</Label>
                  {customBoards.map((board) => {
                    const boardInfo = availableBoards.find(b => b.id === board.boardId);
                    const columns = boardInfo?.columns || [];

                    // Admin display filter (show only matching rows) — same rule shape as timeline.
                    const displayFilter = board.displayFilter || { rules: [], logic: 'and' as 'and' | 'or' };
                    const setDisplayFilter = (next: { rules: TimelineFilterRule[]; logic?: 'and' | 'or' }) =>
                      setCustomBoards(customBoards.map(b => b.boardId === board.boardId ? { ...b, displayFilter: next } : b));
                    const addDisplayRule = () => setDisplayFilter({ ...displayFilter, rules: [...displayFilter.rules, { columnId: '', operator: 'equals', value: '' }] });
                    const updateDisplayRule = (idx: number, update: Partial<TimelineFilterRule>) => {
                      const rules = [...displayFilter.rules]; rules[idx] = { ...rules[idx], ...update }; setDisplayFilter({ ...displayFilter, rules });
                    };
                    const removeDisplayRule = (idx: number) => {
                      const rules = [...displayFilter.rules]; rules.splice(idx, 1); setDisplayFilter({ ...displayFilter, rules });
                    };

                    return (
                      <div key={board.boardId} className="border rounded-lg overflow-hidden">
                        {/* Board Header */}
                        <div className="flex items-center justify-between p-4 bg-gray-50">
                          <div className="flex items-center gap-3">
                            <Grip className="h-4 w-4 text-gray-400 cursor-move" />
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-medium">{board.boardName}</h4>
                                {board.clientName && (
                                  <Badge variant="outline" className="text-xs">{board.clientName}</Badge>
                                )}
                              </div>
                              <p className="text-xs text-gray-500">
                                {board.visibleColumns.length} visible, {board.editableColumns.length} editable
                                {(board.sumColumns || []).length > 0 && `, ${(board.sumColumns || []).length} summed`}
                                {board.showInSidebar === false && (
                                  <span className="ml-2 text-blue-600">(Patient Detail Only)</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {/* Primary Board Toggle */}
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 rounded-lg border border-green-200 mr-2">
                              <Star className="h-4 w-4 text-green-600" />
                              <Label className="text-xs font-medium text-green-700 cursor-pointer">
                                Primary
                              </Label>
                              <Checkbox
                                checked={board.isPrimaryBoard === true}
                                onCheckedChange={(checked) => {
                                  // Multiple boards can be Primary — their data is
                                  // combined on the dashboard overview (e.g. one board
                                  // per client for multi-client users). Only toggle the
                                  // clicked board; leave the others as-is.
                                  setCustomBoards(customBoards.map(b =>
                                    b.boardId === board.boardId
                                      ? { ...b, isPrimaryBoard: checked as boolean }
                                      : b
                                  ));
                                }}
                              />
                            </div>
                            {/* Show in Sidebar Toggle */}
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 rounded-lg border border-blue-200 mr-2">
                              <LayoutDashboard className="h-4 w-4 text-blue-600" />
                              <Label className="text-xs font-medium text-blue-700 cursor-pointer">
                                Sidebar
                              </Label>
                              <Checkbox
                                checked={board.showInSidebar !== false}
                                onCheckedChange={(checked) => {
                                  setCustomBoards(customBoards.map(b =>
                                    b.boardId === board.boardId
                                      ? { ...b, showInSidebar: checked as boolean }
                                      : b
                                  ));
                                }}
                              />
                            </div>
                            <Switch
                              checked={board.enabled}
                              onCheckedChange={() => handleToggleBoard(board.boardId)}
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleExpanded(board.boardId)}
                            >
                              {board.expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleRemoveBoard(board.boardId)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {/* Board Column Configuration */}
                        {board.expanded && (
                          <div className="p-4 border-t">
                            {loadingBoards ? (
                              <div className="text-center py-4 text-gray-500 text-sm flex items-center justify-center gap-2">
                                <Loader className="h-4 w-4" />
                                Loading columns...
                              </div>
                            ) : columns.length === 0 ? (
                              <div className="text-center py-4 text-gray-500 text-sm">
                                No columns available for this board
                              </div>
                            ) : (
                              <>
                              {/* Board Rename (cosmetic display name) */}
                              <div className="space-y-1.5 mb-4">
                                <Label className="text-sm font-medium flex items-center gap-2">
                                  <LayoutDashboard className="h-4 w-4 text-purple-600" />
                                  Board Display Name
                                </Label>
                                <Input
                                  value={board.boardLabel || ''}
                                  onChange={(e) => handleBoardLabelChange(board.boardId, e.target.value)}
                                  placeholder={`Rename (default: ${board.boardName})`}
                                  className="h-9 text-sm max-w-md"
                                />
                                <p className="text-xs text-gray-500">Leave empty to use the original Monday.com board name.</p>
                              </div>
                              {/* Patient Tab — merge this board's items into another board's tab (grouped by source) */}
                              <div className="space-y-1.5 mb-4">
                                <Label className="text-sm font-medium flex items-center gap-2">
                                  <LayoutDashboard className="h-4 w-4 text-teal-600" />
                                  Patient Tab
                                </Label>
                                {(() => {
                                  // Multi-select: this board can merge into MULTIPLE anchor tabs
                                  // (e.g. Nashville MRI under BOTH OneTree AND Sport Ortho Appointments).
                                  const anchors: string[] = Array.isArray(board.tabGroup) ? board.tabGroup : (board.tabGroup ? [board.tabGroup] : []);
                                  const candidates = customBoards.filter(b => b.boardId !== board.boardId && b.boardSlug && !(Array.isArray(b.tabGroup) ? b.tabGroup.length : b.tabGroup));
                                  const toggle = (slug: string, on: boolean) => {
                                    const next = on ? Array.from(new Set([...anchors, slug])) : anchors.filter(s => s !== slug);
                                    setCustomBoards(customBoards.map(b => b.boardId === board.boardId ? { ...b, tabGroup: next.length ? next : undefined } : b));
                                  };
                                  return (
                                    <div className="border rounded-md bg-white p-2 max-w-md space-y-1">
                                      {candidates.length === 0 ? (
                                        <p className="text-xs text-gray-400 px-1 py-1">No other boards available to merge into.</p>
                                      ) : (
                                        <>
                                          <p className="text-xs text-gray-500 px-1">{anchors.length === 0 ? 'Shows as its own tab (default). Tick one or more boards to merge into:' : 'Merged into:'}</p>
                                          {candidates.map(b => (
                                            <label key={b.boardId} className="flex items-center gap-2 px-1 py-0.5 text-sm cursor-pointer hover:bg-gray-50 rounded">
                                              <Checkbox checked={anchors.includes(b.boardSlug!)} onCheckedChange={(c) => toggle(b.boardSlug!, !!c)} />
                                              <span>{b.boardLabel || b.boardName}{b.clientName ? ` (${b.clientName})` : ''}</span>
                                            </label>
                                          ))}
                                        </>
                                      )}
                                    </div>
                                  );
                                })()}
                                <p className="text-xs text-gray-500">Merge this board&apos;s items into one or MORE boards&apos; tabs on the patient page (grouped by source). E.g. show &quot;Nashville MRI&quot; appointments under BOTH OneTree AND Sport Ortho Appointments. Leave all unticked to show as its own tab.</p>
                              </div>
                              <div className="grid grid-cols-3 gap-6">
                                {/* Visible Columns */}
                                <div>
                                  <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                                    <Eye className="h-4 w-4 text-blue-600" />
                                    Visible Columns
                                    <Badge variant="secondary" className="text-xs">
                                      {board.visibleColumns.length} selected
                                    </Badge>
                                  </Label>
                                  <div className="relative mb-2">
                                    <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                                    <Input
                                      placeholder="Search columns..."
                                      value={columnSearch[`visible-${board.boardId}`] || ''}
                                      onChange={(e) => setColumnSearch(prev => ({ ...prev, [`visible-${board.boardId}`]: e.target.value }))}
                                      className="pl-8 h-8 text-xs"
                                    />
                                  </div>
                                  <ScrollArea className="h-48 border rounded-md p-3">
                                    <div className="space-y-2">
                                      {columns
                                        .filter(column => {
                                          const search = (columnSearch[`visible-${board.boardId}`] || '').toLowerCase();
                                          if (!search) return true;
                                          return column.title.toLowerCase().includes(search) || column.type.toLowerCase().includes(search) || column.id.toLowerCase().includes(search);
                                        })
                                        // Item columns first, then the subitem columns under their own heading.
                                        .sort((a, b) => Number(a.id.startsWith('subitem__')) - Number(b.id.startsWith('subitem__')))
                                        .map((column, idx, list) => (
                                        <div key={column.id} className="flex flex-col gap-1">
                                          {column.id.startsWith('subitem__') && (idx === 0 || !list[idx - 1].id.startsWith('subitem__')) && (
                                            <p className="pt-2 text-xs font-medium uppercase tracking-wide text-gray-500">Subitem columns</p>
                                          )}
                                          <div className="flex items-start space-x-2" title={`${column.title} · ID: ${column.id.replace(/^subitem__/, '')} · ${column.type}`}>
                                            <Checkbox
                                              id={`visible-${board.boardId}-${column.id}`}
                                              className="mt-0.5"
                                              checked={board.visibleColumns.includes(column.id)}
                                              onCheckedChange={() => handleToggleColumn(board.boardId, column.id, 'visibleColumns')}
                                            />
                                            <label
                                              htmlFor={`visible-${board.boardId}-${column.id}`}
                                              className="text-sm cursor-pointer flex-1 min-w-0"
                                            >
                                              {column.title.replace(/^↳\s*/, '')}
                                              <span className="text-xs text-gray-400 ml-1">({column.type})</span>
                                              <span className="block text-[11px] text-gray-400 font-mono truncate">{column.id.replace(/^subitem__/, '')}</span>
                                            </label>
                                          </div>
                                          {/* Rename: only for selected (visible) columns */}
                                          {board.visibleColumns.includes(column.id) && (
                                            <Input
                                              value={board.columnLabels?.[column.id] || ''}
                                              onChange={(e) => handleColumnLabelChange(board.boardId, column.id, e.target.value)}
                                              placeholder={`Rename (default: ${column.title})`}
                                              className="h-7 text-xs ml-6"
                                            />
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </ScrollArea>
                                </div>

                                {board.visibleColumns.length > 0 && (
                                  <div>
                                    <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                                      <LayoutDashboard className="h-4 w-4 text-blue-600" />
                                      Display Order
                                      <Badge variant="secondary" className="text-xs">{board.visibleColumns.length} columns</Badge>
                                    </Label>
                                    <p className="text-xs text-gray-500 mb-2">The order below is how columns appear to the end-user. Use the arrows to reorder.</p>
                                    <div className="border rounded-md divide-y bg-white max-h-48 overflow-y-auto">
                                      {board.visibleColumns.map((colId, colIdx, arr) => {
                                        const colMeta = columns.find(c => c.id === colId);
                                        // Preview exactly what the end-user sees: "Original (Rename)".
                                        const _rename = (board.columnLabels?.[colId] || '').trim();
                                        const _orig = (colMeta?.title || colId || '').trim();
                                        const displayName = _rename && _rename !== _orig ? `${_orig} (${_rename})` : (_rename || _orig);
                                        const fmt = board.columnFormats?.[colId] || {};
                                        const hasFormat = !!fmt.type && fmt.type !== 'auto';
                                        return (
                                          <div key={colId} className="flex items-center gap-2 px-2 py-1.5">
                                            <span className="text-xs text-gray-400 w-5 text-right shrink-0">{colIdx + 1}</span>
                                            <span className="text-sm flex-1 truncate">{displayName}{colMeta && <span className="text-gray-400 text-xs ml-1">({colMeta.type})</span>}</span>
                                            <div className="flex items-center gap-0.5 shrink-0">
                                              <Popover>
                                                <PopoverTrigger asChild>
                                                  <Button type="button" variant="ghost" size="sm" title="Format" className={`h-6 w-6 p-0 ${hasFormat ? 'text-blue-600' : 'text-gray-400'}`}><SlidersHorizontal className="h-3.5 w-3.5" /></Button>
                                                </PopoverTrigger>
                                                <PopoverContent align="end" className="w-72 p-3 space-y-3">
                                                  <div className="space-y-1">
                                                    <Label className="text-xs font-medium">Format</Label>
                                                    <Select value={fmt.type || 'auto'} onValueChange={(v) => handleColumnFormatChange(board.boardId, colId, { type: v as FieldFormatConfig['type'] })}>
                                                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                      <SelectContent>
                                                        <SelectItem value="auto">Auto (default)</SelectItem>
                                                        <SelectItem value="text">Text</SelectItem>
                                                        <SelectItem value="number">Number</SelectItem>
                                                        <SelectItem value="currency">Currency</SelectItem>
                                                        <SelectItem value="date">Date</SelectItem>
                                                        <SelectItem value="phone">Phone</SelectItem>
                                                      </SelectContent>
                                                    </Select>
                                                  </div>
                                                  {fmt.type === 'date' && (
                                                    <div className="space-y-2">
                                                      <div className="space-y-1">
                                                        <Label className="text-xs">Date style</Label>
                                                        <Select value={fmt.dateStyle || 'MM/DD/YYYY'} onValueChange={(v) => handleColumnFormatChange(board.boardId, colId, { dateStyle: v })}>
                                                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                          <SelectContent>
                                                            <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                                                            <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                                                            <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                                                            <SelectItem value="MMM D, YYYY">MMM D, YYYY</SelectItem>
                                                            <SelectItem value="MMMM D, YYYY">Month D, YYYY</SelectItem>
                                                          </SelectContent>
                                                        </Select>
                                                      </div>
                                                      <div className="flex items-center justify-between">
                                                        <Label className="text-xs">Include time</Label>
                                                        <Switch checked={!!fmt.includeTime} onCheckedChange={(c) => handleColumnFormatChange(board.boardId, colId, { includeTime: c })} />
                                                      </div>
                                                      {fmt.includeTime && (
                                                        <Select value={fmt.timeFormat || '12h'} onValueChange={(v) => handleColumnFormatChange(board.boardId, colId, { timeFormat: v as '12h' | '24h' })}>
                                                          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                                          <SelectContent>
                                                            <SelectItem value="12h">12-hour (1:30 PM)</SelectItem>
                                                            <SelectItem value="24h">24-hour (13:30)</SelectItem>
                                                          </SelectContent>
                                                        </Select>
                                                      )}
                                                    </div>
                                                  )}
                                                  {(fmt.type === 'number' || fmt.type === 'currency') && (
                                                    <div className="space-y-2">
                                                      {fmt.type === 'currency' && (
                                                        <div className="space-y-1">
                                                          <Label className="text-xs">Currency symbol</Label>
                                                          <Input value={fmt.currencySymbol ?? '$'} onChange={(e) => handleColumnFormatChange(board.boardId, colId, { currencySymbol: e.target.value })} className="h-8 text-xs" />
                                                        </div>
                                                      )}
                                                      <div className="space-y-1">
                                                        <Label className="text-xs">Decimal places</Label>
                                                        <Input type="number" min={0} max={6} value={fmt.decimals ?? (fmt.type === 'currency' ? 2 : 0)} onChange={(e) => handleColumnFormatChange(board.boardId, colId, { decimals: Number(e.target.value) })} className="h-8 text-xs" />
                                                      </div>
                                                      <div className="flex items-center justify-between">
                                                        <Label className="text-xs">Thousands separator</Label>
                                                        <Switch checked={fmt.thousandsSeparator !== false} onCheckedChange={(c) => handleColumnFormatChange(board.boardId, colId, { thousandsSeparator: c })} />
                                                      </div>
                                                    </div>
                                                  )}
                                                  <Separator />
                                                  <div className="grid grid-cols-2 gap-2">
                                                    <div className="space-y-1">
                                                      <Label className="text-xs">Prefix</Label>
                                                      <Input value={fmt.prefix || ''} onChange={(e) => handleColumnFormatChange(board.boardId, colId, { prefix: e.target.value })} placeholder="e.g. DOI: " className="h-8 text-xs" />
                                                    </div>
                                                    <div className="space-y-1">
                                                      <Label className="text-xs">Suffix</Label>
                                                      <Input value={fmt.suffix || ''} onChange={(e) => handleColumnFormatChange(board.boardId, colId, { suffix: e.target.value })} placeholder="e.g.  mi" className="h-8 text-xs" />
                                                    </div>
                                                  </div>
                                                  <div className="space-y-1">
                                                    <Label className="text-xs">Empty shows</Label>
                                                    <Input value={fmt.placeholder || ''} onChange={(e) => handleColumnFormatChange(board.boardId, colId, { placeholder: e.target.value })} placeholder="e.g. —" className="h-8 text-xs" />
                                                  </div>
                                                </PopoverContent>
                                              </Popover>
                                              <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === 0} onClick={() => handleMoveVisibleColumn(board.boardId, colId, 'up')}><ChevronUp className="h-3.5 w-3.5" /></Button>
                                              <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0" disabled={colIdx === arr.length - 1} onClick={() => handleMoveVisibleColumn(board.boardId, colId, 'down')}><ChevronDown className="h-3.5 w-3.5" /></Button>
                                              <Button type="button" variant="ghost" size="sm" className="h-6 w-6 p-0 text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleToggleColumn(board.boardId, colId, 'visibleColumns')}><Trash2 className="h-3.5 w-3.5" /></Button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                {/* Editable Columns - Only show columns that are visible */}
                                <div>
                                  <Label className="text-sm font-medium flex items-center gap-2 mb-2">
                                    <Pencil className="h-4 w-4 text-green-600" />
                                    Editable Columns
                                    <Badge variant="secondary" className="text-xs bg-green-100 text-green-700">
                                      {board.editableColumns.length} editable
                                    </Badge>
                                  </Label>
                                  <div className="relative mb-2">
                                    <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
                                    <Input
                                      placeholder="Search columns..."
                                      value={columnSearch[`editable-${board.boardId}`] || ''}
                                      onChange={(e) => setColumnSearch(prev => ({ ...prev, [`editable-${board.boardId}`]: e.target.value }))}
                                      className="pl-8 h-8 text-xs"
                                    />
                                  </div>
                                  <ScrollArea className="h-48 border rounded-md p-3">
                                    {board.visibleColumns.length === 0 ? (
                                      <p className="text-xs text-gray-400 text-center py-4">
                                        Select visible columns first
                                      </p>
                                    ) : (
                                      <div className="space-y-2">
                                        {columns
                                          .filter(column => board.visibleColumns.includes(column.id))
                                          .filter(column => {
                                            const search = (columnSearch[`editable-${board.boardId}`] || '').toLowerCase();
                                            if (!search) return true;
                                            return column.title.toLowerCase().includes(search) || column.type.toLowerCase().includes(search);
                                          })
                                          .map(column => (
                                            <div key={column.id} className="flex items-center space-x-2">
                                              <Checkbox
                                                id={`editable-${board.boardId}-${column.id}`}
                                                checked={board.editableColumns.includes(column.id)}
                                                onCheckedChange={() => handleToggleColumn(board.boardId, column.id, 'editableColumns')}
                                              />
                                              <label
                                                htmlFor={`editable-${board.boardId}-${column.id}`}
                                                className="text-sm cursor-pointer flex-1"
                                              >
                                                {(() => {
                                                  // Match the Display Order panel: show "Original (Rename)".
                                                  const _rn = (board.columnLabels?.[column.id] || '').trim();
                                                  const _og = (column.title || '').trim();
                                                  return _rn && _rn !== _og ? `${_og} (${_rn})` : (_rn || _og);
                                                })()}
                                                <span className="text-xs text-gray-400 ml-1">({column.type})</span>
                                              </label>
                                            </div>
                                          ))}
                                      </div>
                                    )}
                                  </ScrollArea>
                                </div>

                              </div>

                              {/* Sum Columns Section */}
                              {board.visibleColumns.length > 0 && (() => {
                                const SUM_ELIGIBLE_TYPES = SUM_COLUMN_ELIGIBLE_TYPES;
                                const sumEligibleColumns = columns
                                  .filter(column => board.visibleColumns.includes(column.id))
                                  .filter(column => SUM_ELIGIBLE_TYPES.has(column.type));
                                if (sumEligibleColumns.length === 0) return null;
                                return (
                                  <div className="mt-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                      <SlidersHorizontal className="h-4 w-4 text-orange-600" />
                                      <Label className="text-sm font-medium">Sum Columns</Label>
                                      <Badge variant="secondary" className="text-xs bg-orange-100 text-orange-700">
                                        {(board.sumColumns || []).length} summed
                                      </Badge>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                      Select columns that contain comma-separated numeric values (e.g. mirror/subitem columns) to <strong>auto-sum</strong> into a single total.
                                    </p>
                                    <div className="grid grid-cols-2 gap-3 p-3 bg-orange-50 rounded-lg border border-orange-200">
                                      {sumEligibleColumns.map(column => (
                                        <div key={column.id} className="flex items-center gap-2">
                                          <Checkbox
                                            checked={(board.sumColumns || []).includes(column.id)}
                                            onCheckedChange={() => handleToggleSumColumn(board.boardId, column.id)}
                                          />
                                          <Label className="text-sm font-normal cursor-pointer flex items-center gap-1">
                                            <SlidersHorizontal className="h-3 w-3 text-orange-600" />
                                            {column.title}
                                            <Badge variant="outline" className="ml-1 text-xs">{column.type}</Badge>
                                          </Label>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* File Upload Columns Section — allow end-user to add/delete files (synced to Monday) */}
                              {board.visibleColumns.length > 0 && (() => {
                                const fileTypeColumns = columns
                                  .filter(column => board.visibleColumns.includes(column.id))
                                  .filter(column => column.type === 'file');
                                if (fileTypeColumns.length === 0) return null;
                                return (
                                  <div className="mt-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                      <Paperclip className="h-4 w-4 text-blue-600" />
                                      <Label className="text-sm font-medium">File Upload Columns</Label>
                                      <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-700">
                                        {(board.fileColumns || []).length} allowed
                                      </Badge>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                      Select which file columns the user can <strong>add &amp; delete files</strong> on. Files are uploaded directly to Monday.com (not stored in our database).
                                    </p>
                                    <div className="grid grid-cols-2 gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
                                      {fileTypeColumns.map(column => (
                                        <div key={column.id} className="flex items-center gap-2">
                                          <Checkbox
                                            checked={(board.fileColumns || []).includes(column.id)}
                                            onCheckedChange={() => handleToggleFileColumn(board.boardId, column.id)}
                                          />
                                          <Label className="text-sm font-normal cursor-pointer flex items-center gap-1">
                                            <Paperclip className="h-3 w-3 text-blue-600" />
                                            {column.title}
                                            <Badge variant="outline" className="ml-1 text-xs">{column.type}</Badge>
                                          </Label>
                                        </div>
                                      ))}
                                    </div>
                                    {(board.fileColumns || []).length === 0 && (
                                      <p className="text-xs text-amber-600 italic">
                                        No file columns selected. User can only view/download existing files.
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* File Visibility Gate Section — hide a file column's files (display +
                                  download) until a status column equals a required value on that row. */}
                              {board.visibleColumns.length > 0 && (() => {
                                const visibleFileColumns = columns
                                  .filter(column => board.visibleColumns.includes(column.id))
                                  .filter(column => column.type === 'file');
                                if (visibleFileColumns.length === 0) return null;
                                const statusColumns = columns.filter(
                                  col => col.type === 'status' || col.type === 'color'
                                );
                                return (
                                  <div className="mt-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                      <Lock className="h-4 w-4 text-amber-600" />
                                      <Label className="text-sm font-medium">File Visibility Gate</Label>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                      Optionally hide a file column&apos;s files (both <strong>viewing and downloading</strong>) until a status column on the same row equals a required value. Example: hide <strong>Bill</strong> until <strong>Bill Approved</strong> = <strong>Approved</strong>. The row still shows; only the files are gated.
                                    </p>
                                    <div className="space-y-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                                      {visibleFileColumns.map(fileCol => {
                                        const gate = board.fileColumnGates?.[fileCol.id];
                                        const gateColumn = statusColumns.find(c => c.id === gate?.gateColumnId);
                                        const gateLabels = getColumnLabels(gateColumn);
                                        return (
                                          <div key={fileCol.id} className="space-y-2 pb-2 border-b border-amber-100 last:border-b-0 last:pb-0">
                                            <Label className="text-xs font-medium flex items-center gap-1">
                                              <Paperclip className="h-3 w-3 text-amber-600" />
                                              {fileCol.title}
                                            </Label>
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="text-xs text-gray-500">Only show when</span>
                                              <Select
                                                value={gate?.gateColumnId || '__none__'}
                                                onValueChange={(value) => {
                                                  if (value === '__none__') {
                                                    handleSetFileColumnGate(board.boardId, fileCol.id, null);
                                                  } else {
                                                    handleSetFileColumnGate(board.boardId, fileCol.id, { gateColumnId: value, requiredValues: [] });
                                                  }
                                                }}
                                              >
                                                <SelectTrigger className="h-8 text-xs w-48">
                                                  <SelectValue placeholder="Select status column" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  <SelectItem value="__none__">— No gate (always show) —</SelectItem>
                                                  {statusColumns.map(col => (
                                                    <SelectItem key={col.id} value={col.id}>{col.title}</SelectItem>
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
                                                            handleSetFileColumnGate(board.boardId, fileCol.id, { gateColumnId: gate.gateColumnId, requiredValues: next });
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
                                                      const next = e.target.value.split(',').map(v => v.trim()).filter(Boolean);
                                                      handleSetFileColumnGate(board.boardId, fileCol.id, { gateColumnId: gate.gateColumnId, requiredValues: next });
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
                                );
                              })()}

                              {/* On File Upload → Set Status Section — auto-set a status column when a
                                  file is uploaded to an upload-enabled column (replaces a Monday automation). */}
                              {(board.fileColumns || []).length > 0 && (() => {
                                const uploadFileColumns = columns.filter(col =>
                                  (board.fileColumns || []).includes(col.id)
                                );
                                if (uploadFileColumns.length === 0) return null;
                                const statusColumns = columns.filter(
                                  col => col.type === 'status' || col.type === 'color'
                                );
                                return (
                                  <div className="mt-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                      <Upload className="h-4 w-4 text-green-600" />
                                      <Label className="text-sm font-medium">On File Upload → Set Status</Label>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                      When a user uploads a file to one of these columns, automatically set a status column on the same row — no Monday automation needed. Example: uploading to <strong>Bill</strong> sets <strong>Bill Approved</strong> = <strong>Pending</strong>.
                                    </p>
                                    <div className="space-y-3 p-3 bg-green-50 rounded-lg border border-green-200">
                                      {uploadFileColumns.map(fileCol => {
                                        const action = board.fileUploadStatusActions?.[fileCol.id];
                                        const statusColumn = statusColumns.find(c => c.id === action?.statusColumnId);
                                        const statusLabels = getColumnLabels(statusColumn);
                                        return (
                                          <div key={fileCol.id} className="space-y-2 pb-2 border-b border-green-100 last:border-b-0 last:pb-0">
                                            <Label className="text-xs font-medium flex items-center gap-1">
                                              <Paperclip className="h-3 w-3 text-green-600" />
                                              {fileCol.title}
                                            </Label>
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span className="text-xs text-gray-500">On upload, set</span>
                                              <Select
                                                value={action?.statusColumnId || '__none__'}
                                                onValueChange={(value) => {
                                                  if (value === '__none__') {
                                                    handleSetFileUploadStatusAction(board.boardId, fileCol.id, null);
                                                  } else {
                                                    handleSetFileUploadStatusAction(board.boardId, fileCol.id, { statusColumnId: value, statusValue: '' });
                                                  }
                                                }}
                                              >
                                                <SelectTrigger className="h-8 text-xs w-48">
                                                  <SelectValue placeholder="Select status column" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                  <SelectItem value="__none__">— No action —</SelectItem>
                                                  {statusColumns.map(col => (
                                                    <SelectItem key={col.id} value={col.id}>{col.title}</SelectItem>
                                                  ))}
                                                </SelectContent>
                                              </Select>
                                              {action?.statusColumnId && <span className="text-xs text-gray-500">=</span>}
                                              {action?.statusColumnId && (
                                                statusLabels.length > 0 ? (
                                                  <Select
                                                    value={action.statusValue || ''}
                                                    onValueChange={(value) => handleSetFileUploadStatusAction(board.boardId, fileCol.id, { statusColumnId: action.statusColumnId, statusValue: value })}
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
                                                    onChange={(e) => handleSetFileUploadStatusAction(board.boardId, fileCol.id, { statusColumnId: action.statusColumnId, statusValue: e.target.value })}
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
                                );
                              })()}

                              {/* Data Export Section — let the end-user download this board's rows as CSV / Excel /
                                  PDF. Off by default. When on, every VISIBLE column is exportable unless the admin turns
                                  it off here; hidden columns never export. */}
                              {board.visibleColumns.length > 0 && (
                                <div className="mt-4">
                                  <ExportSettingsSection
                                    visibleColumns={board.visibleColumns.map(colId => {
                                      const colMeta = columns.find(c => c.id === colId);
                                      const rename = (board.columnLabels?.[colId] || '').trim();
                                      return { id: colId, title: rename || colMeta?.title || colId, type: colMeta?.type };
                                    })}
                                    value={board.exportConfig}
                                    onChange={(next) => handleSetExportConfig(board.boardId, next)}
                                  />
                                </div>
                              )}

                              {/* Filter Configuration Section */}
                              <Separator className="my-4" />

                              <div className="grid grid-cols-2 gap-6">
                                {/* Matching Filter */}
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium flex items-center gap-2">
                                    <Shield className="h-4 w-4 text-purple-600" />
                                    Data Filtering (Security)
                                  </Label>
                                  <p className="text-xs text-gray-500">Filter rows based on user's data. Example: User only sees their assigned cases.</p>

                                  <div className="space-y-2">
                                    <Label className="text-xs">Filter Type</Label>
                                    <Select
                                      value={board.filterConfig?.filterType || 'none'}
                                      onValueChange={(value) => {
                                        handleUpdateFilterConfig(board.boardId, value, board.filterConfig?.filterColumnId || '', {
                                          relationColumnId: board.filterConfig?.relationColumnId,
                                          linkedBoardId: board.filterConfig?.linkedBoardId,
                                          linkedBoardEmailColumnId: board.filterConfig?.linkedBoardEmailColumnId,
                                          isMirrorColumn: board.filterConfig?.isMirrorColumn,
                                          mirrorRelationColumnId: board.filterConfig?.mirrorRelationColumnId,
                                          parentBoardColumnId: board.filterConfig?.parentBoardColumnId,
                                          finalBoardId: board.filterConfig?.finalBoardId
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

                                    {board.filterConfig?.filterType === 'match_conditions' && (
                                      <SecurityConditionsBuilder
                                        columns={columns.map(c => ({ id: c.id, title: c.title, type: c.type }))}
                                        groups={board.filterConfig?.groups || []}
                                        onChange={(groups) => handleUpdateFilterGroups(board.boardId, groups)}
                                        getValueOptions={(columnId) => {
                                          const col = columns.find(c => c.id === columnId);
                                          if (!col) return [];
                                          const labels = getColumnLabels(col);
                                          if (labels.length > 0) return labels;
                                          // relation/mirror: real distinct values off the board (free-text still allowed).
                                          const isRel = col.type === 'board_relation' || col.type === 'mirror';
                                          return isRel ? (columnValueOptions[`${board.boardId}:${columnId}`]?.names || []) : [];
                                        }}
                                        getValueLoading={(columnId) => {
                                          const col = columns.find(c => c.id === columnId);
                                          const isRel = !!col && (col.type === 'board_relation' || col.type === 'mirror');
                                          return isRel ? (columnValueOptions[`${board.boardId}:${columnId}`]?.loading ?? false) : false;
                                        }}
                                      />
                                    )}

                                    {board.filterConfig?.filterType === 'match_user_email' && (
                                      <div className="mt-2">
                                        <Label className="text-xs">Filter Column</Label>
                                        <Select
                                          value={board.filterConfig?.filterColumnId || ''}
                                          onValueChange={(value) => {
                                            handleUpdateFilterConfig(board.boardId, board.filterConfig?.filterType || 'match_user_email', value);
                                          }}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select column to match email" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {columns
                                              .filter(col => col.type === 'text' || col.type === 'email' || col.type === 'mirror')
                                              .map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.title} ({column.type})
                                                </SelectItem>
                                              ))}
                                          </SelectContent>
                                        </Select>
                                        <p className="text-xs text-gray-500 mt-1">
                                          Only show rows where this column matches the logged-in user's email
                                        </p>
                                      </div>
                                    )}

                                    {board.filterConfig?.filterType === 'match_column_value' && (
                                      <div className="mt-2 space-y-2 p-3 bg-amber-50 border border-amber-200 rounded">
                                        <p className="text-xs text-amber-800">Fixed filter: only show rows where the chosen column equals the chosen value (same for everyone with this dashboard).</p>
                                        <div>
                                          <Label className="text-xs">Filter Column</Label>
                                          <Select
                                            value={board.filterConfig?.filterColumnId || ''}
                                            onValueChange={(value) => {
                                              handleUpdateFilterConfig(board.boardId, 'match_column_value', value, { filterValue: '' });
                                            }}
                                          >
                                            <SelectTrigger className="h-8 text-xs">
                                              <SelectValue placeholder="Select a column" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {columns
                                                .filter(col => !['subtasks', 'name'].includes(col.type))
                                                .map(column => (
                                                  <SelectItem key={column.id} value={column.id}>
                                                    {column.title} ({column.type})
                                                  </SelectItem>
                                                ))}
                                            </SelectContent>
                                          </Select>
                                        </div>
                                        {board.filterConfig?.filterColumnId && (() => {
                                          const selectedCol = columns.find(c => c.id === board.filterConfig?.filterColumnId);
                                          const labels = getColumnLabels(selectedCol);
                                          const isRelation = selectedCol?.type === 'board_relation' || selectedCol?.type === 'mirror';
                                          const linkedBoardId = isRelation ? String(selectedCol?.settings?.boardIds?.[0] || '') : '';
                                          const relState = linkedBoardId ? relationValueOptions[linkedBoardId] : undefined;
                                          const relationLoading = relState?.loading === true;
                                          // Prefer status/dropdown labels, otherwise linked-board item names.
                                          const valueOptions = labels.length > 0 ? labels : (relState?.names || []);
                                          return (
                                            <div>
                                              <Label className="text-xs">Value</Label>
                                              {valueOptions.length > 0 ? (
                                                <Select
                                                  value={board.filterConfig?.filterValue || ''}
                                                  onValueChange={(value) => {
                                                    handleUpdateFilterConfig(board.boardId, 'match_column_value', board.filterConfig?.filterColumnId || '', { filterValue: value });
                                                  }}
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
                                                  value={board.filterConfig?.filterValue || ''}
                                                  onChange={(e) => handleUpdateFilterConfig(board.boardId, 'match_column_value', board.filterConfig?.filterColumnId || '', { filterValue: e.target.value })}
                                                />
                                              )}
                                              <p className="text-xs text-gray-500 mt-1">
                                                Only show rows where <span className="font-medium">{selectedCol?.title || 'this column'}</span> equals this value
                                                {isRelation && valueOptions.length === 0 && !relationLoading && (
                                                  <span className="block text-amber-700">Type the exact linked item name as it appears on the board (case-insensitive).</span>
                                                )}
                                              </p>
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    )}

                                    {board.filterConfig?.filterType === 'match_item_via_relation' && (
                                      <div className="mt-2 space-y-3 p-3 bg-amber-50 rounded-lg border border-amber-200">
                                        <p className="text-xs text-amber-700 font-medium">
                                          Filter via linked board: Match user identity (email or CaseMoversPortalID) in a related board
                                        </p>

                                        {/* Relation/Mirror Column selection */}
                                        <div>
                                          <Label className="text-xs">Relation Column</Label>
                                          <Select
                                            value={board.filterConfig?.relationColumnId || ''}
                                            onValueChange={(value) => handleRelationColumnSelect(board.boardId, value)}
                                          >
                                            <SelectTrigger className="h-8 text-xs mt-1">
                                              <SelectValue placeholder="Select relation column" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {columns
                                                .filter(col => col.type === 'board_relation' || col.type === 'mirror')
                                                .map(column => (
                                                  <SelectItem key={column.id} value={column.id}>
                                                    {column.title} ({column.type === 'mirror' ? 'mirror' : 'relation'})
                                                  </SelectItem>
                                                ))}
                                            </SelectContent>
                                          </Select>
                                          <p className="text-xs text-gray-500 mt-1">
                                            Select the relation or mirror column that links to another board
                                          </p>
                                        </div>

                                        {/* === MIRROR COLUMN: Intermediate parent board step === */}
                                        {board.filterConfig?.isMirrorColumn && board.filterConfig?.linkedBoardId && (
                                          <>
                                            {/* Parent Board Info */}
                                            <div className="p-2 bg-blue-50 rounded border border-blue-200">
                                              <p className="text-xs text-blue-700">
                                                <span className="font-medium">Parent Board: </span>
                                                {parentBoardColumns[board.boardId]?.boardName || `Board ID: ${board.filterConfig?.linkedBoardId}`}
                                              </p>
                                            </div>

                                            {/* Select relation column on parent board */}
                                            <div>
                                              <Label className="text-xs">Select Relation Column on Parent Board</Label>
                                              {parentBoardColumns[board.boardId]?.loading ? (
                                                <div className="h-8 flex items-center text-xs text-gray-500">
                                                  <Loader className="h-3 w-3 mr-2" />
                                                  Loading parent board columns...
                                                </div>
                                              ) : parentBoardColumns[board.boardId]?.columns?.length > 0 ? (
                                                <Select
                                                  value={board.filterConfig?.parentBoardColumnId || ''}
                                                  onValueChange={(value) => handleParentBoardColumnSelect(board.boardId, value)}
                                                >
                                                  <SelectTrigger className="h-8 text-xs mt-1">
                                                    <SelectValue placeholder="Select relation column on parent board" />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {parentBoardColumns[board.boardId]?.columns
                                                      .filter(col => col.type === 'board_relation')
                                                      .map(column => (
                                                        <SelectItem key={column.id} value={column.id}>
                                                          {column.title} (relation)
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
                                            {board.filterConfig?.finalBoardId && (
                                              <div className="p-2 bg-green-50 rounded border border-green-200">
                                                <p className="text-xs text-green-700">
                                                  <span className="font-medium">Final Board: </span>
                                                  {linkedBoardColumns[board.boardId]?.boardName || `Board ID: ${board.filterConfig?.finalBoardId}`}
                                                </p>
                                              </div>
                                            )}

                                            {/* Match Column (in final board) */}
                                            {board.filterConfig?.finalBoardId && (
                                              <div>
                                                <Label className="text-xs">Match Column (in final board)</Label>
                                                {linkedBoardColumns[board.boardId]?.loading ? (
                                                  <div className="h-8 flex items-center text-xs text-gray-500">
                                                    <Loader className="h-3 w-3 mr-2" />
                                                    Loading columns...
                                                  </div>
                                                ) : linkedBoardColumns[board.boardId]?.columns?.length > 0 ? (
                                                  <Select
                                                    value={board.filterConfig?.linkedBoardEmailColumnId || ''}
                                                    onValueChange={(value) => {
                                                      setCustomBoards(customBoards.map(b => {
                                                        if (b.boardId !== board.boardId) return b;
                                                        return { ...b, filterConfig: { ...b.filterConfig!, linkedBoardEmailColumnId: value } };
                                                      }));
                                                    }}
                                                  >
                                                    <SelectTrigger className="h-8 text-xs mt-1">
                                                      <SelectValue placeholder="Select column to match user identity" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                      {linkedBoardColumns[board.boardId]?.columns.map(column => (
                                                        <SelectItem key={column.id} value={column.id}>
                                                          {column.title} ({column.type})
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
                                        {!board.filterConfig?.isMirrorColumn && board.filterConfig?.linkedBoardId && (
                                          <>
                                            {/* Linked Board Info (auto-detected) */}
                                            <div className="p-2 bg-green-50 rounded border border-green-200">
                                              <p className="text-xs text-green-700">
                                                <span className="font-medium">Linked Board: </span>
                                                {linkedBoardColumns[board.boardId]?.boardName || `Board ID: ${board.filterConfig?.linkedBoardId}`}
                                              </p>
                                            </div>

                                            {/* Match Column (in linked board) */}
                                            <div>
                                              <Label className="text-xs">Match Column (in linked board)</Label>
                                              {linkedBoardColumns[board.boardId]?.loading ? (
                                                <div className="h-8 flex items-center text-xs text-gray-500">
                                                  <Loader className="h-3 w-3 mr-2" />
                                                  Loading columns...
                                                </div>
                                              ) : linkedBoardColumns[board.boardId]?.columns?.length > 0 ? (
                                                <Select
                                                  value={board.filterConfig?.linkedBoardEmailColumnId || ''}
                                                  onValueChange={(value) => {
                                                    setCustomBoards(customBoards.map(b => {
                                                      if (b.boardId !== board.boardId) return b;
                                                      return { ...b, filterConfig: { ...b.filterConfig!, linkedBoardEmailColumnId: value } };
                                                    }));
                                                  }}
                                                >
                                                  <SelectTrigger className="h-8 text-xs mt-1">
                                                    <SelectValue placeholder="Select column to match user email" />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {linkedBoardColumns[board.boardId]?.columns.map(column => (
                                                      <SelectItem key={column.id} value={column.id}>
                                                        {column.title} ({column.type})
                                                      </SelectItem>
                                                    ))}
                                                  </SelectContent>
                                                </Select>
                                              ) : (
                                                <Input
                                                  className="h-8 text-xs mt-1"
                                                  placeholder="Enter column ID"
                                                  value={board.filterConfig?.linkedBoardEmailColumnId || ''}
                                                  onChange={(e) => {
                                                    setCustomBoards(customBoards.map(b => {
                                                      if (b.boardId !== board.boardId) return b;
                                                      return { ...b, filterConfig: { ...b.filterConfig!, linkedBoardEmailColumnId: e.target.value } };
                                                    }));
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

                                {/* Cascading Filter */}
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium flex items-center gap-2">
                                    <Settings2 className="h-4 w-4 text-indigo-600" />
                                    Cascading Filter (Linked Data)
                                  </Label>
                                  <p className="text-xs text-gray-500">Filter this board based on filtered items from another board.</p>

                                  <div className="space-y-2">
                                    <Label className="text-xs">Cascade From Board</Label>
                                    <Select
                                      value={board.cascadeFilterConfig?.fromBoardSlug || 'none'}
                                      onValueChange={(value) => {
                                        handleUpdateCascadeFilter(board.boardId, value, board.cascadeFilterConfig?.viaColumnId || '');
                                      }}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="No cascading" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">No Cascading Filter</SelectItem>
                                        {customBoards
                                          .filter(b => b.boardId !== board.boardId && b.enabled)
                                          .map(b => (
                                            <SelectItem key={b.boardId} value={b.boardSlug}>
                                              {b.boardName}
                                            </SelectItem>
                                          ))}
                                      </SelectContent>
                                    </Select>

                                    {board.cascadeFilterConfig?.fromBoardSlug && board.cascadeFilterConfig.fromBoardSlug !== 'none' && (
                                      <div className="mt-2">
                                        <Label className="text-xs">Via Link Column</Label>
                                        <Select
                                          value={board.cascadeFilterConfig?.viaColumnId || ''}
                                          onValueChange={(value) => {
                                            handleUpdateCascadeFilter(board.boardId, board.cascadeFilterConfig?.fromBoardSlug || '', value);
                                          }}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select link column" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {columns
                                              .filter(col => col.type === 'board_relation')
                                              .map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.title} (board_relation)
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
                              <Separator className="my-4" />
                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <div>
                                    <Label className="text-sm font-medium flex items-center gap-2">
                                      <SlidersHorizontal className="h-4 w-4 text-orange-600" />
                                      Board Filter (Display)
                                      {displayFilter.rules.length > 0 && (
                                        <span className="text-xs text-gray-400">({displayFilter.rules.length} active)</span>
                                      )}
                                    </Label>
                                    <p className="text-xs text-gray-500">Show only the rows matching these rules. Leave empty to show all rows.</p>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {displayFilter.rules.length > 1 && (
                                      <div className="flex items-center bg-gray-100 rounded-md p-0.5">
                                        <button type="button" className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${(displayFilter.logic || 'and') === 'and' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`} onClick={() => setDisplayFilter({ ...displayFilter, logic: 'and' })}>AND</button>
                                        <button type="button" className={`px-2 py-0.5 text-[10px] font-semibold rounded transition-colors ${displayFilter.logic === 'or' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-400 hover:text-gray-600'}`} onClick={() => setDisplayFilter({ ...displayFilter, logic: 'or' })}>OR</button>
                                      </div>
                                    )}
                                    <Button type="button" variant="ghost" size="sm" className="h-6 text-xs text-indigo-600 hover:text-indigo-800" onClick={addDisplayRule}>
                                      <Plus className="h-3 w-3 mr-1" />Add filter
                                    </Button>
                                  </div>
                                </div>
                                {displayFilter.rules.map((rule, ruleIdx) => {
                                  const noValueOps = ['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked', 'is_today', 'is_this_week', 'is_this_month', 'is_past', 'is_future'];
                                  return (
                                    <div key={ruleIdx} className="border rounded p-2 bg-white space-y-2">
                                      {ruleIdx > 0 && (
                                        <div className="flex items-center gap-2 pb-1">
                                          <span className={`text-[10px] font-semibold uppercase tracking-wider ${displayFilter.logic === 'or' ? 'text-orange-400' : 'text-gray-400'}`}>{displayFilter.logic === 'or' ? 'OR' : 'AND'}</span>
                                          <div className="flex-1 border-t border-gray-200" />
                                        </div>
                                      )}
                                      <div className="flex items-start gap-2">
                                        <div className="grid grid-cols-3 gap-2 flex-1">
                                          <SearchableSelect
                                            value={rule.columnId || '_col'}
                                            onValueChange={(v) => {
                                              const realId = v === '_col' ? '' : v;
                                              const col = columns.find(c => c.id === realId);
                                              updateDisplayRule(ruleIdx, { columnId: realId, columnTitle: col?.title || '' });
                                            }}
                                            className="w-full h-8 text-xs"
                                            placeholder="Column…"
                                            options={[{ value: '_col', label: 'Column…' }, ...columns.map(col => ({ value: col.id, label: col.title }))]}
                                          />
                                          <select
                                            value={rule.operator}
                                            onChange={(e) => updateDisplayRule(ruleIdx, { operator: e.target.value as TimelineFilterOperator })}
                                            className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white"
                                          >
                                            <optgroup label="Text">
                                              <option value="equals">Equals</option>
                                              <option value="not_equals">Not Equals</option>
                                              <option value="contains">Contains</option>
                                              <option value="not_contains">Not Contains</option>
                                            </optgroup>
                                            <optgroup label="Date">
                                              <option value="is_today">Is Today</option>
                                              <option value="is_this_week">Is This Week</option>
                                              <option value="is_this_month">Is This Month</option>
                                              <option value="is_past">Is In The Past</option>
                                              <option value="is_future">Is In The Future</option>
                                              <option value="is_before">Is Before</option>
                                              <option value="is_after">Is After</option>
                                            </optgroup>
                                            <optgroup label="Number">
                                              <option value="greater_than">Greater Than</option>
                                              <option value="less_than">Less Than</option>
                                            </optgroup>
                                            <optgroup label="Status / Text">
                                              <option value="is_empty">Is Empty</option>
                                              <option value="is_not_empty">Is Not Empty</option>
                                            </optgroup>
                                            <optgroup label="Checkbox">
                                              <option value="is_checked">Is Checked</option>
                                              <option value="is_unchecked">Is Unchecked</option>
                                            </optgroup>
                                          </select>
                                          {['is_before', 'is_after'].includes(rule.operator) ? (
                                            <input type="date" value={rule.value} onChange={(e) => updateDisplayRule(ruleIdx, { value: e.target.value })} className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white" />
                                          ) : ['greater_than', 'less_than'].includes(rule.operator) ? (
                                            <input type="number" placeholder="Number" value={rule.value} onChange={(e) => updateDisplayRule(ruleIdx, { value: e.target.value })} className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white" />
                                          ) : !noValueOps.includes(rule.operator) ? (
                                            <input placeholder="Value" value={rule.value} onChange={(e) => updateDisplayRule(ruleIdx, { value: e.target.value })} className="w-full h-8 px-2 text-xs border border-gray-200 rounded-md bg-white" />
                                          ) : <div />}
                                        </div>
                                        <Button type="button" variant="ghost" size="sm" className="h-8 w-8 p-0 text-red-400 hover:text-red-600 hover:bg-red-50 shrink-0" onClick={() => removeDisplayRule(ruleIdx)}>
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* Save Button + JSON export/import */}
          <div className="mt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2">
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
              <Button variant="outline" onClick={() => importInputRef.current?.click()} disabled={availableBoards.length === 0}>
                <Upload className="h-4 w-4 mr-2" />
                Import JSON
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" disabled={customBoards.length === 0}>
                    <Download className="h-4 w-4 mr-2" />
                    Export JSON
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuItem onClick={() => exportUserDashboard('full')}>
                    <FileJson className="h-4 w-4 mr-2" />
                    Export JSON (full)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportUserDashboard('clean')}>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Export for AI (clean)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <Button onClick={handleSave} disabled={saving} size="lg">
              {saving ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
          </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
