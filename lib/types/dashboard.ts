// Dashboard Configuration Types

// Board Column
export interface BoardColumn {
  id: string;
  name: string;
  type: string;
}

// Monday.com Board
export interface MondayBoard {
  id: string;
  name: string;
  boardSlug?: string;
  columns: BoardColumn[];
}

// User roles for dashboards
export const USER_ROLES = [
  { id: 'medical_practice', name: 'Medical Practice', icon: '🏥' },
  { id: 'internal_user', name: 'Internal User', icon: '👩‍💼' },
  { id: 'external_user', name: 'External User', icon: '👥' },
  { id: 'attorney', name: 'Attorney', icon: '⚖️' },
  { id: 'company_admin', name: 'Company Admin', icon: '👔' },
] as const;

// Updates Configuration - controls what updates users can see
export interface UpdatesConfig {
  enabled: boolean;                    // Master toggle - if false, hide updates tab
  visibilityMode: 'all' | 'tagged_only';  // 'all' = show all updates, 'tagged_only' = only matching tags
  allowedTags: string[];               // Dynamic tags like ['@public', '@internal', '@provider']
}

// Timeline Board Configuration - per board settings for timeline
export interface TimelineBoardConfig {
  boardId: string;
  boardSlug: string;
  boardName: string;
  includeInTimeline: boolean;          // Whether to show this board's data in timeline
}

// A single filter rule applied to a board's items before they become timeline events.
export interface TimelineFilterRule {
  columnId: string;
  operator:
    | 'equals' | 'not_equals' | 'contains' | 'not_contains'
    | 'is_empty' | 'is_not_empty' | 'is_checked' | 'is_unchecked'
    | 'is_today' | 'is_this_week' | 'is_this_month' | 'is_past' | 'is_future' | 'is_before' | 'is_after'
    | 'greater_than' | 'less_than'
    | 'updated_within_days' | 'not_updated_within_days';
  value: string;
  columnTitle?: string;   // denormalized display name for timeline filter summary
}

// Per-board filter config: only items matching these rules appear in the timeline.
export interface TimelineBoardFilter {
  rules: TimelineFilterRule[];
  logic?: 'and' | 'or';                // how multiple rules combine (default 'and')
}

// Timeline Configuration - controls what appears in timeline
export interface TimelineConfig {
  enabled: boolean;                    // Master toggle - if false, hide timeline tab
  showCaseCreated: boolean;            // Show "Case Created" milestone
  showNotes: boolean;                  // Show notes/updates in timeline
  boardsConfig: TimelineBoardConfig[]; // Per-board timeline settings
  // NEW: per-board filters (boardId -> filter config). Only matching items become events.
  boardFilters?: Record<string, TimelineBoardFilter>;
}

// Per-field display formatting (admin-configured, cosmetic only — raw value/logic unchanged).
// Absent/empty => existing default rendering (auto date/currency detection) is used.
export type FieldFormatType = 'auto' | 'text' | 'number' | 'currency' | 'date' | 'phone';

export interface FieldFormatConfig {
  type?: FieldFormatType;             // how to interpret/format the value
  // date
  dateStyle?: string;                 // 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'MMM D, YYYY' | 'MMMM D, YYYY' | 'YYYY-MM-DD'
  includeTime?: boolean;              // append time to a date
  timeFormat?: '12h' | '24h';        // clock style when includeTime
  // number / currency
  decimals?: number;                 // fixed decimal places
  thousandsSeparator?: boolean;      // group thousands (1,234)
  currencySymbol?: string;           // default '$' for currency type
  // universal
  prefix?: string;                   // text prepended to the formatted value
  suffix?: string;                   // text appended to the formatted value
  placeholder?: string;              // shown when the value is empty
}

// ---- Data export (CSV / Excel / PDF) --------------------------------------
// Admin-configured per board. Export is OFF unless `enabled` is true. When it is on, every
// column the user can SEE is exportable except the ones listed in `excludedColumns`
// (a deny-list, so a newly added visible column is exportable by default). The server
// enforces this: a column that is not visible, or is excluded, is never written to a file.
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';
export const EXPORT_FORMATS: ReadonlyArray<ExportFormat> = ['csv', 'xlsx', 'pdf'];
export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
  csv: 'CSV',
  xlsx: 'Excel',
  pdf: 'PDF',
};

export interface BoardExportConfig {
  enabled: boolean;
  formats: ExportFormat[];          // which file types the user may choose (empty = none)
  excludedColumns: string[];        // visible columns that must NOT be exported
  maxRows?: number;                 // optional admin cap per export (server hard cap still applies)
}

// Normalize an export config read from a form or from Firestore. Unknown formats and
// non-string column ids are dropped; `maxRows` must be a positive integer. Returns
// undefined for anything that is not an object, so callers can store "nothing" instead
// of a half-formed config.
export function sanitizeExportConfig(raw: any): BoardExportConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const formats = Array.isArray(raw.formats)
    ? (raw.formats.filter((f: any) => (EXPORT_FORMATS as ReadonlyArray<string>).includes(f)) as ExportFormat[])
    : [];
  const excludedColumns = Array.isArray(raw.excludedColumns)
    ? Array.from(new Set(raw.excludedColumns.filter((c: any) => typeof c === 'string' && c.trim() !== '')))
    : [];
  const maxRowsNum = Number(raw.maxRows);
  const maxRows = Number.isInteger(maxRowsNum) && maxRowsNum > 0 ? maxRowsNum : undefined;
  return {
    enabled: raw.enabled === true,
    formats: Array.from(new Set(formats)),
    excludedColumns: excludedColumns as string[],
    ...(maxRows ? { maxRows } : {}),
  };
}

// Board configuration within a dashboard
export interface BoardConfig {
  boardId: string;
  boardName: string;
  boardSlug?: string;
  // Optional admin-set display overrides (cosmetic only — IDs/logic unchanged).
  // Empty/absent => fall back to the real Monday board/column name.
  boardLabel?: string;                     // custom display name for the board
  columnLabels?: Record<string, string>;   // { mondayColumnId: "Custom Name" } — visible columns only
  // Per-column display formatting { mondayColumnId: FieldFormatConfig } — visible columns only.
  columnFormats?: Record<string, FieldFormatConfig>;
  visibleColumns: string[];
  editableColumns?: string[];
  searchableColumns?: string[];
  sumColumns?: string[];
  // File-type columns where the end-user may add/delete files (synced to Monday).
  fileColumns?: string[];
  // Conditional visibility gates for file columns. A gated file column's files are hidden
  // (display) AND blocked (download) unless a sibling status column equals one of the
  // required values on that same item. E.g. hide the "Bill" file until "Bill Approved" =
  // "Approved". Absent/empty => file column always visible.
  // Shape: { [fileColumnId]: { gateColumnId, requiredValues } }.
  fileColumnGates?: Record<string, { gateColumnId: string; requiredValues: string[] }>;
  // When a user uploads a file to a given file column via the portal, automatically set a
  // status column on the same item to a value — no Monday automation needed. E.g. uploading
  // to "Bill" sets "Bill Approved" = "Pending". Shape: { [fileColumnId]: { statusColumnId, statusValue } }.
  fileUploadStatusActions?: Record<string, { statusColumnId: string; statusValue: string }>;
  // Data export (CSV / Excel / PDF). Absent or `enabled: false` => no export button, and the
  // export API refuses the board. See BoardExportConfig.
  exportConfig?: BoardExportConfig;
  filterConfig?: {
    filterType: string;
    filterColumnId: string;
    // For match_column_value (fixed admin-set value)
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
    // For match_conditions (grouped multi-condition security filter): AND across
    // groups, OR (default) within a group. See lib/utils/filter-rules.ts.
    groups?: Array<{
      logic?: 'and' | 'or';
      conditions: Array<{ columnId: string; operator: string; value: string; columnTitle?: string }>;
    }>;
  };
  cascadeFilterConfig?: {
    fromBoardSlug: string;
    viaColumnId: string;
  };
  // Admin-configured DISPLAY filter (not a security filter). The board shows only
  // items matching these rules — applied server-side. Reuses the timeline rule shape.
  displayFilter?: TimelineBoardFilter;
  showInSidebar?: boolean;
  isPrimaryBoard?: boolean;
  // Anchor board slug(s) — THIS board merges into those board(s)' patient-page tab(s) (grouped
  // by source) instead of rendering its own tab. Array = merge into MULTIPLE tabs. String is
  // still accepted for backward compatibility. Empty/absent = own tab.
  tabGroup?: string | string[];
  enabled: boolean;
  clientId?: string;    // which linked client this board belongs to (multi-client companies)
  clientName?: string;  // display name of the owning client
}

// Full Dashboard Configuration (stored in Firestore)
export interface DashboardConfig {
  id: string;
  name: string;
  description: string;
  userRole: string;
  subRole?: string | null;
  customSubRole?: string | null;
  boards: BoardConfig[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  // NEW: Updates and Timeline configurations
  updatesConfig?: UpdatesConfig;
  timelineConfig?: TimelineConfig;
}

// Form data used in DashboardFormModal
export interface DashboardFormData {
  name: string;
  description: string;
  userRole: string;
  subRole?: string | null;
  customSubRole?: string | null;
  selectedBoards: string[];
  boardConfigs: Record<string, string[]>;        // boardId -> visible columns
  editableColumns: Record<string, string[]>;     // boardId -> editable columns
  searchableColumns: Record<string, string[]>;   // boardId -> searchable columns
  sumColumns: Record<string, string[]>;          // boardId -> sum columns
  fileColumns: Record<string, string[]>;         // boardId -> file columns allowing add/delete
  // boardId -> { fileColumnId -> { gateColumnId, requiredValues } } conditional file visibility gates
  fileColumnGates: Record<string, Record<string, { gateColumnId: string; requiredValues: string[] }>>;
  // boardId -> { fileColumnId -> { statusColumnId, statusValue } } on-upload status actions
  fileUploadStatusActions: Record<string, Record<string, { statusColumnId: string; statusValue: string }>>;
  // boardId -> export settings (enabled, formats, columns excluded from export)
  exportConfigs: Record<string, BoardExportConfig>;
  boardLabels: Record<string, string>;                       // boardId -> custom board name
  columnLabels: Record<string, Record<string, string>>;      // boardId -> { colId: custom name }
  boardFilters: Record<string, {
    filterType: string;
    filterColumnId: string;
    relationColumnId?: string;
    linkedBoardId?: string;
    linkedBoardEmailColumnId?: string;
    isMirrorColumn?: boolean;
    mirrorRelationColumnId?: string;
    parentBoardColumnId?: string;
    finalBoardId?: string;
  }>;
  cascadeFilters: Record<string, { fromBoardSlug: string; viaColumnId: string }>;
  displayFilters?: Record<string, TimelineBoardFilter>;   // admin board display filters (show only matching rows)
  showInSidebar: Record<string, boolean>;
  // NEW: Updates configuration
  updatesConfig: UpdatesConfig;
  // NEW: Timeline configuration
  timelineConfig: {
    enabled: boolean;
    showCaseCreated: boolean;
    showNotes: boolean;
    includeBoards: Record<string, boolean>;      // boardId -> include in timeline
  };
}

// Default values for new dashboard forms
export const DEFAULT_UPDATES_CONFIG: UpdatesConfig = {
  enabled: false,
  visibilityMode: 'all',
  allowedTags: []
};

export const DEFAULT_TIMELINE_CONFIG = {
  enabled: false,
  showCaseCreated: true,
  showNotes: true,
  includeBoards: {} as Record<string, boolean>
};

// Keep only file-column gates that are fully configured (a gate column + at least one
// required value). Gates missing required values are treated as "no gate" and dropped.
export function sanitizeFileColumnGates(
  gates?: Record<string, { gateColumnId: string; requiredValues: string[] }>
): Record<string, { gateColumnId: string; requiredValues: string[] }> {
  const out: Record<string, { gateColumnId: string; requiredValues: string[] }> = {};
  if (!gates) return out;
  for (const [fileColId, gate] of Object.entries(gates)) {
    if (gate && gate.gateColumnId && Array.isArray(gate.requiredValues) && gate.requiredValues.length > 0) {
      out[fileColId] = { gateColumnId: gate.gateColumnId, requiredValues: gate.requiredValues };
    }
  }
  return out;
}

// Keep only fully-configured on-upload status actions (a status column + a value).
export function sanitizeFileUploadStatusActions(
  actions?: Record<string, { statusColumnId: string; statusValue: string }>
): Record<string, { statusColumnId: string; statusValue: string }> {
  const out: Record<string, { statusColumnId: string; statusValue: string }> = {};
  if (!actions) return out;
  for (const [fileColId, a] of Object.entries(actions)) {
    if (a && a.statusColumnId && a.statusValue) {
      out[fileColId] = { statusColumnId: a.statusColumnId, statusValue: a.statusValue };
    }
  }
  return out;
}

// Helper function to convert form data to DashboardConfig format
export function formDataToDashboardConfig(
  formData: DashboardFormData,
  clientBoards: MondayBoard[]
): Partial<DashboardConfig> {
  const boards: BoardConfig[] = formData.selectedBoards.map(boardId => {
    const board = clientBoards.find(b => b.id === boardId);
    const visible = formData.boardConfigs[boardId] || [];
    // Keep only non-empty labels for currently-visible columns (drop stale/blank entries)
    const rawColLabels = formData.columnLabels?.[boardId] || {};
    const columnLabels: Record<string, string> = {};
    for (const colId of visible) {
      const label = (rawColLabels[colId] || '').trim();
      if (label) columnLabels[colId] = label;
    }
    const boardLabel = (formData.boardLabels?.[boardId] || '').trim();
    return {
      boardId,
      boardName: board?.name || '',
      boardSlug: board?.boardSlug,
      ...(boardLabel ? { boardLabel } : {}),
      ...(Object.keys(columnLabels).length > 0 ? { columnLabels } : {}),
      visibleColumns: visible,
      editableColumns: formData.editableColumns[boardId] || [],
      searchableColumns: formData.searchableColumns[boardId] || [],
      sumColumns: formData.sumColumns[boardId] || [],
      fileColumns: formData.fileColumns[boardId] || [],
      ...(() => {
        const gates = sanitizeFileColumnGates(formData.fileColumnGates?.[boardId]);
        return Object.keys(gates).length > 0 ? { fileColumnGates: gates } : {};
      })(),
      ...(() => {
        const actions = sanitizeFileUploadStatusActions(formData.fileUploadStatusActions?.[boardId]);
        return Object.keys(actions).length > 0 ? { fileUploadStatusActions: actions } : {};
      })(),
      ...(() => {
        const exp = sanitizeExportConfig(formData.exportConfigs?.[boardId]);
        if (!exp) return {};
        // Excluded columns only make sense for columns the user can see.
        return { exportConfig: { ...exp, excludedColumns: exp.excludedColumns.filter(id => visible.includes(id)) } };
      })(),
      filterConfig: formData.boardFilters[boardId],
      cascadeFilterConfig: formData.cascadeFilters[boardId],
      showInSidebar: formData.showInSidebar[boardId] ?? true,
      enabled: true
    };
  });

  // Build timeline boards config
  const timelineBoardsConfig: TimelineBoardConfig[] = formData.selectedBoards.map(boardId => {
    const board = clientBoards.find(b => b.id === boardId);
    return {
      boardId,
      boardSlug: board?.boardSlug || '',
      boardName: board?.name || '',
      includeInTimeline: formData.timelineConfig.includeBoards[boardId] ?? false
    };
  });

  return {
    name: formData.name,
    description: formData.description,
    userRole: formData.userRole,
    subRole: formData.subRole || null,
    customSubRole: formData.customSubRole || null,
    boards,
    updatesConfig: formData.updatesConfig,
    timelineConfig: {
      enabled: formData.timelineConfig.enabled,
      showCaseCreated: formData.timelineConfig.showCaseCreated,
      showNotes: formData.timelineConfig.showNotes,
      boardsConfig: timelineBoardsConfig
    }
  };
}

// Helper function to convert DashboardConfig to form data format
export function dashboardConfigToFormData(
  config: DashboardConfig
): DashboardFormData {
  const selectedBoards = config.boards.map(b => b.boardId);
  const boardConfigs: Record<string, string[]> = {};
  const editableColumns: Record<string, string[]> = {};
  const searchableColumns: Record<string, string[]> = {};
  const sumColumns: Record<string, string[]> = {};
  const fileColumns: Record<string, string[]> = {};
  const fileColumnGates: Record<string, Record<string, { gateColumnId: string; requiredValues: string[] }>> = {};
  const fileUploadStatusActions: Record<string, Record<string, { statusColumnId: string; statusValue: string }>> = {};
  const exportConfigs: Record<string, BoardExportConfig> = {};
  const boardLabels: Record<string, string> = {};
  const columnLabels: Record<string, Record<string, string>> = {};
  const boardFilters: Record<string, any> = {};
  const cascadeFilters: Record<string, { fromBoardSlug: string; viaColumnId: string }> = {};
  const showInSidebar: Record<string, boolean> = {};
  const includeBoards: Record<string, boolean> = {};

  config.boards.forEach(board => {
    boardConfigs[board.boardId] = board.visibleColumns || [];
    if (board.boardLabel) boardLabels[board.boardId] = board.boardLabel;
    if (board.columnLabels) columnLabels[board.boardId] = { ...board.columnLabels };
    editableColumns[board.boardId] = board.editableColumns || [];
    searchableColumns[board.boardId] = board.searchableColumns || [];
    sumColumns[board.boardId] = board.sumColumns || [];
    fileColumns[board.boardId] = board.fileColumns || [];
    if (board.fileColumnGates && Object.keys(board.fileColumnGates).length > 0) {
      fileColumnGates[board.boardId] = board.fileColumnGates;
    }
    if (board.fileUploadStatusActions && Object.keys(board.fileUploadStatusActions).length > 0) {
      fileUploadStatusActions[board.boardId] = board.fileUploadStatusActions;
    }
    const exp = sanitizeExportConfig(board.exportConfig);
    if (exp) exportConfigs[board.boardId] = exp;
    showInSidebar[board.boardId] = board.showInSidebar ?? true;
    if (board.filterConfig) {
      boardFilters[board.boardId] = board.filterConfig;
    }
    if (board.cascadeFilterConfig) {
      cascadeFilters[board.boardId] = board.cascadeFilterConfig;
    }
  });

  // Extract timeline board settings
  if (config.timelineConfig?.boardsConfig) {
    config.timelineConfig.boardsConfig.forEach(tb => {
      includeBoards[tb.boardId] = tb.includeInTimeline;
    });
  }

  return {
    name: config.name,
    description: config.description,
    userRole: config.userRole,
    subRole: config.subRole || null,
    customSubRole: config.customSubRole || null,
    selectedBoards,
    boardConfigs,
    editableColumns,
    searchableColumns,
    sumColumns,
    fileColumns,
    fileColumnGates,
    fileUploadStatusActions,
    exportConfigs,
    boardLabels,
    columnLabels,
    boardFilters,
    cascadeFilters,
    showInSidebar,
    updatesConfig: config.updatesConfig || DEFAULT_UPDATES_CONFIG,
    timelineConfig: {
      enabled: config.timelineConfig?.enabled ?? false,
      showCaseCreated: config.timelineConfig?.showCaseCreated ?? true,
      showNotes: config.timelineConfig?.showNotes ?? true,
      includeBoards
    }
  };
}

// ---------------------------------------------------------------------------
// Dashboard widgets — single source of truth shared by the admin modal, the per-user
// settings pages, the stakeholder renderer and the widgets/data API.
// ---------------------------------------------------------------------------

export type WidgetFilterOperator = TimelineFilterRule['operator'];

export interface WidgetFilterRule {
  columnId: string;                 // Monday column id, or the '__updated_at__' sentinel
  operator: WidgetFilterOperator;
  value: string;
  columnTitle?: string;             // denormalized display name for summaries
}

export type WidgetType = 'count' | 'list' | 'pie_chart' | 'line_chart';
export type WidgetAggregation = 'count' | 'sum' | 'avg' | 'min' | 'max';
export type WidgetSize = 'small' | 'medium' | 'large';

// Admin-set default position on the free grid (12 columns). Users may override per user/company.
export interface WidgetLayout { x: number; y: number; w: number; h: number }

// Per-column presentation for list widgets. Column ORDER is the displayColumns array order and
// editability lives in editableColumns (one source of truth) — this holds cosmetics only.
export interface WidgetColumnConfig {
  label?: string;              // display rename
  format?: FieldFormatConfig;  // reuses the board-level formatter
}

export interface DashboardWidget {
  id: string;
  title: string;
  type: WidgetType;
  boardSlug: string;
  sourceColumnId: string;                       // '' allowed (modal default)
  displayColumns?: string[];
  columnConfigs?: Record<string, WidgetColumnConfig>;
  filterRule?: WidgetFilterRule;                // legacy single rule
  filterRules?: WidgetFilterRule[];
  filterLogic?: 'and' | 'or';
  maxItems?: number;
  editable?: boolean;
  editableColumns?: string[];
  fileColumns?: string[];
  patientLinkColumnId?: string;
  // Metric card (type 'count'). Default aggregation is 'count' (no column needed).
  aggregation?: WidgetAggregation;
  aggregateColumnId?: string;
  valueFormat?: FieldFormatConfig;
  // Pie chart value mode. Default 'count'; 'sum' sums aggregateColumnId per slice.
  valueMode?: 'count' | 'sum';
  // Metric card: users may click the card to see the rows behind the number. Served by the
  // widgets/data route as an audited list; `displayColumns` picks the columns shown (default:
  // the aggregated column).
  drillthrough?: boolean;
  size: WidgetSize;
  placement?: number;                           // slot 1..5 on slot-based dashboards
  icon: string;
  color: string;
  order: number;
  layout?: WidgetLayout;
}

export interface WidgetsConfig {
  enabled: boolean;
  widgets: DashboardWidget[];
}

// ---- widgets/data response contract ----
export type WidgetErrorCode =
  | 'unknown_widget'          // id not in the user's effective widgets config — never executed
  | 'invalid_widget_config'   // stored definition is not runnable
  | 'board_not_found'
  | 'column_not_found'
  | 'column_not_numeric'
  | 'column_not_visible'      // aggregate column is outside the board's visible columns
  | 'no_numeric_values';

export interface WidgetMetricResult {
  count: number;                 // rows after security + widget filters (kept for back-compat)
  value: number | null;          // aggregated value; equals count when aggregation is 'count'
  aggregation: WidgetAggregation;
  aggregateColumnId?: string;
  columnTitle?: string;
  numericCount: number;
  skipped: number;               // rows whose cell was not numeric
  truncated?: boolean;           // board fetch hit the page cap — value is a lower bound
  error?: WidgetErrorCode;
  clientId?: string;
}

export interface WidgetPieResult {
  data: { name: string; value: number }[];
  total: number;
  valueMode: 'count' | 'sum';
  aggregateColumnId?: string;
  skipped?: number;
  error?: WidgetErrorCode;
  clientId?: string;
}
