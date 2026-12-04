// State model for the per-user dashboard editor. Sample boards in mock mode; in live mode the page registers the
// practice's real Monday boards (setBoardRegistry) and converts custom_dashboard_config with fromPortalConfig / toPortalConfig.

import { SETTINGS_BOARDS, type SBoard, type SColumn } from '../../_mock/users';

export type Op =
  | 'equals' | 'not_equals' | 'contains' | 'not_contains'
  | 'is_today' | 'this_week' | 'this_month' | 'in_past' | 'in_future' | 'before' | 'after'
  | 'greater_than' | 'less_than' | 'is_empty' | 'is_not_empty' | 'is_checked' | 'is_unchecked';

export const OP_LABEL: Record<Op, string> = {
  equals: 'Equals', not_equals: 'Not equals', contains: 'Contains', not_contains: 'Not contains',
  is_today: 'Is today', this_week: 'This week', this_month: 'This month', in_past: 'In the past', in_future: 'In the future',
  before: 'Before', after: 'After', greater_than: 'Greater than', less_than: 'Less than',
  is_empty: 'Is empty', is_not_empty: 'Is not empty', is_checked: 'Is checked', is_unchecked: 'Is unchecked',
};
export const OP_GROUPS: { label: string; ops: Op[] }[] = [
  { label: 'Text', ops: ['equals', 'not_equals', 'contains', 'not_contains'] },
  { label: 'Date', ops: ['is_today', 'this_week', 'this_month', 'in_past', 'in_future', 'before', 'after'] },
  { label: 'Number', ops: ['greater_than', 'less_than'] },
  { label: 'Status / text', ops: ['is_empty', 'is_not_empty'] },
  { label: 'Checkbox', ops: ['is_checked', 'is_unchecked'] },
];
export const NO_VALUE: Op[] = ['is_today', 'this_week', 'this_month', 'in_past', 'in_future', 'is_empty', 'is_not_empty', 'is_checked', 'is_unchecked'];

export interface Rule { id: string; column: string; op: Op; value: string }
export interface RuleSet { logic: 'and' | 'or'; rules: Rule[] }

export interface ColFormat {
  type: 'auto' | 'text' | 'number' | 'currency' | 'date' | 'phone';
  dateStyle?: string;
  time?: boolean;
  hour12?: boolean;
  symbol?: string;
  decimals?: number;
  thousands?: boolean;
  prefix?: string;
  suffix?: string;
  empty?: string;
}

export interface ColCfg {
  id: string;
  visible: boolean;
  editable: boolean;
  sum: boolean;
  file: boolean;
  searchable: boolean;
  exportable: boolean;
  label: string;
  format?: ColFormat;
}

export type SecOp = 'is' | 'is_not' | 'contains' | 'not_contains' | 'is_empty' | 'is_not_empty' | 'is_checked' | 'is_unchecked';
export const SEC_OP_LABEL: Record<SecOp, string> = {
  is: 'is', is_not: 'is not', contains: 'contains', not_contains: "doesn't contain", is_empty: 'is empty', is_not_empty: 'is not empty', is_checked: 'is checked', is_unchecked: 'is unchecked',
};
export interface SecGroup { id: string; mode: 'any' | 'all'; conditions: { id: string; column: string; op: SecOp; value: string }[] }
export type SecType = 'none' | 'match_user_email' | 'match_item_via_relation' | 'match_column_value' | 'match_conditions';
export interface Security {
  type: SecType;
  column: string;
  value: string;
  relationColumn: string;
  parentRelation: string;
  matchColumn: string;
  groups: SecGroup[];
}

export interface BoardState {
  id: string;
  enabled: boolean;
  expanded: boolean;
  sidebar: boolean;
  primary: boolean;
  label: string;
  tabGroup: string[];
  columns: ColCfg[]; // every column of the board; array order = display order
  gates: Record<string, { statusCol: string; values: string[] }>;
  uploadActions: Record<string, { statusCol: string; value: string }>;
  export: { enabled: boolean; formats: ('csv' | 'xlsx' | 'pdf')[]; maxRows: string };
  security: Security;
  cascade: { from: string; via: string };
  display: RuleSet;
}

export interface Widget {
  id: string;
  title: string;
  type: 'count' | 'list' | 'pie_chart' | 'line_chart';
  board: string;
  column: string;
  aggregation: 'count' | 'sum' | 'avg' | 'min' | 'max';
  valueMode: 'count' | 'sum';
  aggColumn: string;
  format?: ColFormat;
  drill: boolean;
  display: string[];
  size: 'small' | 'medium' | 'large';
  slot: number;
  maxItems: string;
  inlineEdit: boolean;
  editable: string[];
  fileCols: string[];
  patientLink: string;
  filters: RuleSet;
  icon: string;
  color: string;
  expanded: boolean;
}

export interface OverviewSection {
  id: string;
  title: string;
  icon: string;
  color: string;
  expanded: boolean;
  fields: string[]; // boardId:columnId
  labels: Record<string, string>;
  filters: Record<string, RuleSet>;
}

export interface TimelineMap { date: string; status: string; charges: string; category: string; bills: string; records: string }

export interface SettingsState {
  mode: 'default' | 'custom' | 'copy' | 'template';
  copiedFrom?: { id: string; name: string };
  independent: boolean;
  customName: string;
  boards: BoardState[];
  updates: { enabled: boolean; mode: 'all' | 'tagged'; tags: string[] };
  timeline: {
    enabled: boolean;
    caseCreated: boolean;
    notes: boolean;
    include: Record<string, boolean>;
    mapping: Record<string, TimelineMap>;
    custom: Record<string, { id: string; label: string; column: string }[]>;
    filters: Record<string, RuleSet>;
  };
  overview: { enabled: boolean; sections: OverviewSection[] };
  widgets: { enabled: boolean; items: Widget[] };
}

export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 8)}`;
export const emptyRules = (): RuleSet => ({ logic: 'and', rules: [] });
/** Live mode: the practice's real boards. Ids are board slugs; boardId is the Monday board id saved in the config. */
export type RegBoard = SBoard & { boardId?: string };
let REGISTRY: RegBoard[] | null = null;
export function setBoardRegistry(boards: RegBoard[] | null) {
  REGISTRY = boards;
}
export const boardList = (): RegBoard[] => REGISTRY ?? SETTINGS_BOARDS;
const EMPTY_BOARD: RegBoard = { id: '', name: 'Unknown board', practice: '', columns: [{ id: 'name', title: 'Name', type: 'name' }] };
export const boardMeta = (id: string): RegBoard => boardList().find(b => b.id === id) || boardList()[0] || EMPTY_BOARD;
export const colMeta = (boardId: string, colId: string): SColumn | undefined => boardMeta(boardId).columns.find(c => c.id === colId);

export const SUMMABLE = ['numbers', 'mirror', 'formula', 'rating'];
export const NOT_EDITABLE = ['name', 'item_id', 'mirror', 'formula', 'board_relation', 'auto_number', 'creation_log', 'last_updated', 'subtasks'];

export function newBoard(id: string, visible: string[] = [], opts: Partial<BoardState> = {}): BoardState {
  const meta = boardMeta(id);
  const order = [...visible, ...meta.columns.map(c => c.id).filter(c => !visible.includes(c))];
  return {
    id,
    enabled: true,
    expanded: false,
    sidebar: true,
    primary: false,
    label: '',
    tabGroup: [],
    columns: order.filter(cid => meta.columns.some(x => x.id === cid)).map(cid => {
      const c = meta.columns.find(x => x.id === cid)!;
      const vis = visible.includes(cid);
      return { id: cid, visible: vis, editable: false, sum: false, file: false, searchable: vis && ['name', 'text', 'email'].includes(c.type), exportable: true, label: '' };
    }),
    gates: {},
    uploadActions: {},
    export: { enabled: false, formats: ['csv', 'xlsx'], maxRows: '' },
    security: { type: 'none', column: '', value: '', relationColumn: '', parentRelation: '', matchColumn: '', groups: [] },
    cascade: { from: '', via: '' },
    display: emptyRules(),
    ...opts,
  };
}

function withFlags(b: BoardState, flags: Partial<Record<'editable' | 'sum' | 'file', string[]>>, labels: Record<string, string> = {}): BoardState {
  return {
    ...b,
    columns: b.columns.map(c => ({
      ...c,
      editable: !!flags.editable?.includes(c.id),
      sum: !!flags.sum?.includes(c.id),
      file: !!flags.file?.includes(c.id),
      label: labels[c.id] || c.label,
    })),
  };
}

/** A realistic starting dashboard for users with a custom config. */
export function sampleBoards(variant: 'full' | 'lite' = 'full'): BoardState[] {
  const patients = withFlags(
    newBoard('patients', ['name', 'status', 'doi', 'attorney', 'firm', 'charges', 'records'], {
      primary: true,
      export: { enabled: true, formats: ['csv', 'xlsx'], maxRows: '' },
      security: { type: 'match_item_via_relation', column: '', value: '', relationColumn: 'law_firm_link', parentRelation: '', matchColumn: 'portal_id', groups: [] },
    }),
    { editable: ['status'], sum: ['charges'], file: ['records'] },
    { doi: 'DOI' }
  );
  patients.gates = { records: { statusCol: 'status', values: ['Records requested', 'Bills sent', 'Settled'] } };
  patients.columns = patients.columns.map(c => (c.id === 'charges' ? { ...c, format: { type: 'currency', symbol: '$', decimals: 0, thousands: true } } : c));
  const appts = withFlags(
    newBoard('appointments', ['name', 'date', 'type', 'provider', 'status', 'charges'], {
      sidebar: variant === 'full',
      tabGroup: ['patients'],
      cascade: { from: 'patients', via: 'patient' },
      display: { logic: 'and', rules: [{ id: 'r1', column: 'status', op: 'not_equals', value: 'Cancelled' }] },
    }),
    { editable: ['status'], sum: ['charges'] }
  );
  const billing = withFlags(
    newBoard('billing', ['name', 'patient', 'billed', 'paid', 'status', 'bill'], {
      security: { type: 'match_user_email', column: 'attorney_email', value: '', relationColumn: '', parentRelation: '', matchColumn: '', groups: [] },
    }),
    { sum: ['billed', 'paid'], file: ['bill'] }
  );
  billing.uploadActions = { bill: { statusCol: 'status', value: 'Pending' } };
  return variant === 'full' ? [patients, appts, billing] : [patients, billing];
}

export function sampleState(mode: SettingsState['mode'], boards: BoardState[]): SettingsState {
  const has = (id: string) => boards.some(b => b.id === id);
  return {
    mode,
    independent: false,
    customName: '',
    boards,
    updates: { enabled: true, mode: 'tagged', tags: ['@public', '@attorney'] },
    timeline: {
      enabled: true,
      caseCreated: true,
      notes: true,
      include: has('appointments') ? { appointments: true } : {},
      mapping: has('appointments') ? { appointments: { date: 'date', status: 'status', charges: 'charges', category: 'type', bills: 'bill_file', records: '' } } : {},
      custom: has('appointments') ? { appointments: [{ id: 'cf1', label: 'Provider', column: 'provider' }] } : {},
      filters: has('appointments') ? { appointments: { logic: 'and', rules: [{ id: 'tf1', column: 'status', op: 'not_equals', value: 'Cancelled' }] } } : {},
    },
    overview: {
      enabled: boards.length > 0,
      sections: boards.length
        ? [
            { id: 'sec-1', title: 'Case', icon: 'briefcase', color: 'blue', expanded: false, fields: ['patients:status', 'patients:doi', 'patients:attorney', 'patients:firm'], labels: {}, filters: {} },
            {
              id: 'sec-2',
              title: 'Money',
              icon: 'dollar',
              color: 'teal',
              expanded: false,
              fields: ['patients:charges', ...(has('billing') ? ['billing:paid'] : [])],
              labels: { 'patients:charges': 'Total billed' },
              filters: {},
            },
          ]
        : [],
    },
    widgets: {
      enabled: boards.length > 0,
      items: boards.length
        ? [
            { ...newWidget(0), title: 'Active cases', type: 'count', board: 'patients', column: 'status', drill: true, display: ['name', 'status', 'doi'], filters: { logic: 'and', rules: [{ id: 'wf1', column: 'status', op: 'not_equals', value: 'Settled' }] } },
            { ...newWidget(1), title: 'Total charges', type: 'count', board: 'patients', column: 'charges', aggregation: 'sum', aggColumn: 'charges', format: { type: 'currency', symbol: '$', decimals: 0, thousands: true }, color: 'teal', icon: 'dollar' },
            { ...newWidget(2), title: 'Cases by status', type: 'pie_chart', board: 'patients', column: 'status', size: 'medium', slot: 3, color: 'purple', icon: 'chart' },
          ]
        : [],
    },
  };
}

export function newWidget(i: number): Widget {
  return {
    id: uid('w'),
    title: '',
    type: 'count',
    board: '',
    column: '',
    aggregation: 'count',
    valueMode: 'count',
    aggColumn: '',
    drill: false,
    display: [],
    size: 'small',
    slot: 2,
    maxItems: '10',
    inlineEdit: false,
    editable: [],
    fileCols: [],
    patientLink: '',
    filters: emptyRules(),
    icon: 'hash',
    color: ['blue', 'teal', 'purple', 'amber', 'green', 'red', 'orange', 'indigo'][i % 8],
    expanded: false,
  };
}

/** Converts editor state into the form shape DashboardLivePreview reads. */
export function toPreviewForm(s: SettingsState, role: { userRole: string; subRole?: string }) {
  const on = s.boards.filter(b => b.enabled);
  const map = <T,>(f: (b: BoardState) => T) => Object.fromEntries(on.map(b => [b.id, f(b)]));
  const vis = (b: BoardState) => b.columns.filter(c => c.visible);
  return {
    userRole: role.userRole,
    subRole: role.subRole,
    selectedBoards: on.map(b => b.id),
    boardLabels: map(b => b.label),
    columnLabels: map(b => Object.fromEntries(vis(b).filter(c => c.label).map(c => [c.id, c.label]))),
    boardConfigs: map(b => vis(b).map(c => c.id)),
    editableColumns: map(b => vis(b).filter(c => c.editable).map(c => c.id)),
    sumColumns: map(b => vis(b).filter(c => c.sum).map(c => c.id)),
    fileColumns: map(b => vis(b).filter(c => c.file).map(c => c.id)),
    searchableColumns: map(b => vis(b).filter(c => c.searchable).map(c => c.id)),
    exportConfigs: map(b => ({ enabled: b.export.enabled, formats: b.export.formats })),
    boardFilters: map(b => ({ filterType: b.security.type, filterColumnId: b.security.column, relationColumnId: b.security.relationColumn })),
    cascadeFilters: map(b => (b.cascade.from ? { fromBoardSlug: b.cascade.from } : {})),
    displayFilters: map(b => ({ rules: b.display.rules.filter(r => r.column) })),
    showInSidebar: map(b => b.sidebar),
    isPrimaryBoard: map(b => b.primary),
    tabGroups: Object.fromEntries(on.filter(b => b.tabGroup.length).map(b => [b.id, b.tabGroup[0]])),
    updatesConfig: { enabled: s.updates.enabled, visibilityMode: s.updates.mode === 'tagged' ? 'tagged_only' : 'all', allowedTags: s.updates.tags },
    timelineConfig: { enabled: s.timeline.enabled, showCaseCreated: s.timeline.caseCreated, showNotes: s.timeline.notes, includeBoards: s.timeline.include, boardFilters: s.timeline.filters },
    overviewConfigs: {
      _global: {
        enabled: s.overview.enabled,
        sections: s.overview.sections.map((x, i) => ({ id: x.id, title: x.title, color: x.color, order: i, columns: x.fields })),
        columnLabelsByKey: Object.assign({}, ...s.overview.sections.map(x => x.labels)),
      },
    },
    widgetsConfig: {
      enabled: s.widgets.enabled,
      widgets: s.widgets.items.map((w, i) => ({
        id: w.id,
        title: w.title || `Widget ${i + 1}`,
        type: w.type,
        boardSlug: w.board,
        sourceColumnId: w.column,
        aggregation: w.aggregation,
        drillthrough: w.drill,
        displayColumns: w.display,
        size: w.size,
        placement: w.slot,
        order: i,
        color: w.color,
      })),
    },
  };
}

/** Saved JSON (what Save would write). `clean` drops ids and empty values for an AI review copy. */
export function toSavedConfig(s: SettingsState, clean = false) {
  const boards = s.boards.map(b => {
    const vis = b.columns.filter(c => c.visible);
    const base: any = {
      boardId: b.id,
      boardName: boardMeta(b.id).name,
      boardLabel: b.label || undefined,
      enabled: b.enabled,
      showInSidebar: b.sidebar,
      isPrimaryBoard: b.primary,
      tabGroup: b.tabGroup.length ? b.tabGroup : undefined,
      visibleColumns: vis.map(c => c.id),
      columnLabels: Object.fromEntries(vis.filter(c => c.label).map(c => [c.id, c.label])),
      columnFormats: Object.fromEntries(vis.filter(c => c.format && c.format.type !== 'auto').map(c => [c.id, c.format])),
      editableColumns: vis.filter(c => c.editable).map(c => c.id),
      searchableColumns: vis.filter(c => c.searchable).map(c => c.id),
      sumColumns: vis.filter(c => c.sum).map(c => c.id),
      fileColumns: vis.filter(c => c.file).map(c => c.id),
      fileColumnGates: Object.fromEntries(Object.entries(b.gates).filter(([, g]) => g.statusCol && g.values.length)),
      fileUploadStatusActions: Object.fromEntries(Object.entries(b.uploadActions).filter(([, a]) => a.statusCol && a.value)),
      exportConfig: { enabled: b.export.enabled, formats: b.export.formats, maxRows: b.export.maxRows ? Number(b.export.maxRows) : undefined, excludedColumns: vis.filter(c => !c.exportable).map(c => c.id) },
      filterConfig: b.security.type === 'none' ? undefined : b.security,
      cascadeFilterConfig: b.cascade.from ? b.cascade : undefined,
      displayFilter: b.display.rules.some(r => r.column) ? b.display : undefined,
    };
    return clean ? JSON.parse(JSON.stringify(base)) : base;
  });
  return {
    enabled: s.mode !== 'default',
    ...(s.mode === 'copy' && s.copiedFrom && !s.independent ? { copiedFromName: s.copiedFrom.name, copiedFromUserId: s.copiedFrom.id } : {}),
    ...(s.independent ? { isIndependent: true } : {}),
    customName: s.customName || undefined,
    boards: s.mode === 'default' ? [] : boards,
    updatesConfig: s.updates,
    timelineConfig: s.timeline,
    overviewConfig: s.overview,
    widgetsConfig: s.widgets,
  };
}

/* ---------------- Live mode: custom_dashboard_config (portal shape) <-> editor state ---------------- */

type J = Record<string, any>;
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const SIZE_IN: Record<string, Widget['size']> = { sm: 'small', small: 'small', md: 'medium', medium: 'medium', lg: 'large', large: 'large' };
const slugOf = (boardId: string) => boardList().find(b => b.boardId === boardId || b.id === boardId)?.id;
const boardIdOf = (slug: string) => boardList().find(b => b.id === slug)?.boardId ?? slug;
/** 'boardId:col' (portal) -> 'slug:col' (editor) and back. */
const fieldIn = (f: string) => { const [b, ...c] = String(f).split(':'); return `${slugOf(b) ?? b}:${c.join(':')}`; };
const fieldOut = (f: string) => { const [b, ...c] = String(f).split(':'); return `${boardIdOf(b)}:${c.join(':')}`; };
const rules = (v: any): RuleSet => (v && Array.isArray(v.rules) ? { logic: v.logic === 'or' ? 'or' : 'and', rules: v.rules } : emptyRules());

function boardIn(jb: J): BoardState | null {
  const slug = slugOf(String(jb.boardId ?? '')) ?? (jb.boardSlug && boardList().some(b => b.id === jb.boardSlug) ? jb.boardSlug : null);
  if (!slug) return null;
  const has = (k: string, id: string) => arr(jb[k]).includes(id);
  const nb = newBoard(slug, arr(jb.visibleColumns).filter((c: string) => boardMeta(slug).columns.some(m => m.id === c)));
  const fc = jb.filterConfig && typeof jb.filterConfig === 'object' ? jb.filterConfig : null;
  // Portal filterConfig is {filterType, filterColumnId, ...}; the editor's is the Security shape.
  const security = fc?.type ? { ...nb.security, ...fc } : fc?.filterType
    ? { ...nb.security, type: (fc.filterType === 'email' ? 'match_user_email' : fc.filterType === 'relation' ? 'match_item_via_relation' : fc.filterType === 'value' ? 'match_column_value' : 'none') as Security['type'], column: fc.filterColumnId || '', relationColumn: fc.relationColumnId || '', value: fc.filterValue || '' }
    : nb.security;
  return {
    ...nb,
    label: jb.boardLabel && jb.boardLabel !== boardMeta(slug).name ? jb.boardLabel : '',
    sidebar: jb.showInSidebar !== false,
    primary: !!jb.isPrimaryBoard,
    enabled: jb.enabled !== false,
    tabGroup: arr(jb.tabGroup).map((x: string) => slugOf(x) ?? x),
    columns: nb.columns.map(c => ({
      ...c,
      editable: has('editableColumns', c.id), sum: has('sumColumns', c.id), file: has('fileColumns', c.id), searchable: has('searchableColumns', c.id),
      exportable: !arr(jb.exportConfig?.excludedColumns).includes(c.id),
      label: (jb.columnLabels?.[c.id] && jb.columnLabels[c.id] !== boardMeta(slug).columns.find(m => m.id === c.id)?.title ? jb.columnLabels[c.id] : '') || '',
      format: jb.columnFormats?.[c.id],
    })),
    gates: jb.fileColumnGates && typeof jb.fileColumnGates === 'object' ? jb.fileColumnGates : {},
    uploadActions: jb.fileUploadStatusActions && typeof jb.fileUploadStatusActions === 'object' ? jb.fileUploadStatusActions : {},
    export: jb.exportConfig ? { enabled: !!jb.exportConfig.enabled, formats: arr(jb.exportConfig.formats), maxRows: jb.exportConfig.maxRows ? String(jb.exportConfig.maxRows) : '' } : nb.export,
    security,
    cascade: jb.cascadeFilterConfig?.from ? { from: slugOf(jb.cascadeFilterConfig.from) ?? jb.cascadeFilterConfig.from, via: jb.cascadeFilterConfig.via || '' } : jb.cascadeFilterConfig?.fromBoardSlug ? { from: jb.cascadeFilterConfig.fromBoardSlug, via: jb.cascadeFilterConfig.viaColumnId || '' } : nb.cascade,
    display: rules(jb.displayFilter),
  };
}

/** Saved portal config (or null) -> editor state. `copiedFrom` comes back as {id, name}. */
export function fromPortalConfig(cfg: J | null | undefined): SettingsState {
  const base = sampleState('default', []);
  if (!cfg || typeof cfg !== 'object') return { ...base, overview: { enabled: false, sections: [] }, widgets: { enabled: false, items: [] } };
  if (cfg.templateId) return { ...base, mode: 'template' };
  const boards = arr(cfg.boards).map(boardIn).filter(Boolean) as BoardState[];
  const u = cfg.updatesConfig || {};
  const t = cfg.timelineConfig || {};
  const tb = arr(t.boardsConfig);
  const o = cfg.overviewConfig || {};
  const w = cfg.widgetsConfig || {};
  const linked = !!cfg.copiedFromUserId && !cfg.isIndependent;
  return {
    mode: !cfg.enabled ? 'default' : linked ? 'copy' : 'custom',
    copiedFrom: cfg.copiedFromUserId ? { id: cfg.copiedFromUserId, name: cfg.copiedFromName || 'another user' } : undefined,
    independent: !!cfg.isIndependent,
    customName: cfg.customName || '',
    boards,
    updates: { enabled: u.enabled !== false, mode: u.visibilityMode === 'tagged_only' || u.mode === 'tagged' ? 'tagged' : 'all', tags: arr(u.allowedTags ?? u.tags) },
    timeline: {
      enabled: t.enabled !== false,
      caseCreated: (t.showCaseCreated ?? t.caseCreated) !== false,
      notes: (t.showNotes ?? t.notes) !== false,
      include: t.include ?? Object.fromEntries(tb.map((x: J) => [slugOf(x.boardId) ?? x.boardSlug, x.includeInTimeline !== false])),
      mapping: t.mapping ?? Object.fromEntries(tb.filter((x: J) => x.mapping).map((x: J) => [slugOf(x.boardId) ?? x.boardSlug, x.mapping])),
      custom: t.custom ?? Object.fromEntries(tb.filter((x: J) => x.customFields).map((x: J) => [slugOf(x.boardId) ?? x.boardSlug, x.customFields])),
      filters: t.filters ?? Object.fromEntries(tb.filter((x: J) => x.filter).map((x: J) => [slugOf(x.boardId) ?? x.boardSlug, rules(x.filter)])),
    },
    overview: {
      enabled: o.enabled !== false && arr(o.sections).length > 0,
      sections: arr(o.sections).sort((a: J, b: J) => (a.order ?? 0) - (b.order ?? 0)).map((x: J, i: number) => ({
        id: x.id || `sec-${i + 1}`, title: x.title || 'Section', icon: x.icon || 'briefcase', color: x.color || 'blue', expanded: false,
        fields: arr(x.fields ?? x.columns).map(fieldIn), labels: Object.fromEntries(Object.entries(x.labels ?? {}).map(([k, v]) => [fieldIn(k), v as string])),
        filters: Object.fromEntries(Object.entries(x.filters ?? {}).map(([k, v]) => [fieldIn(k), rules(v)])),
      })),
    },
    widgets: {
      enabled: w.enabled !== false && arr(w.widgets ?? w.items).length > 0,
      items: arr(w.widgets ?? w.items).sort((a: J, b: J) => (a.order ?? 0) - (b.order ?? 0)).map((x: J, i: number) => ({
        ...newWidget(i),
        id: x.id || uid('w'),
        title: x.title || '',
        type: ['count', 'list', 'pie_chart', 'line_chart'].includes(x.type) ? x.type : 'count',
        board: x.boardSlug ?? x.board ?? '',
        column: x.sourceColumnId ?? x.column ?? '',
        aggregation: x.aggregation || 'count',
        valueMode: x.valueMode || (x.aggregation === 'sum' ? 'sum' : 'count'),
        aggColumn: x.aggregateColumnId ?? x.aggColumn ?? '',
        format: x.format ?? (x.valueFormat === 'currency' ? { type: 'currency', symbol: '$', decimals: 0, thousands: true } : undefined),
        drill: !!(x.drillthrough ?? x.drill),
        display: arr(x.displayColumns ?? x.display),
        size: SIZE_IN[x.size] || 'small',
        slot: Number(x.placement ?? x.slot ?? 2) || 2,
        maxItems: String(x.maxItems ?? '10'),
        inlineEdit: !!x.inlineEdit,
        editable: arr(x.editableColumns ?? x.editable),
        fileCols: arr(x.fileColumns ?? x.fileCols),
        patientLink: x.patientLinkColumnId ?? x.patientLink ?? '',
        filters: rules(x.filters),
        icon: x.icon || 'hash',
        color: x.color || newWidget(i).color,
        expanded: false,
      })),
    },
  };
}

/** Editor state -> portal custom_dashboard_config (null = use the role default). */
export function toPortalConfig(s: SettingsState, ctx: { companyDocId?: string; clientId?: string; clientName?: string } = {}): J | null {
  if (s.mode === 'default') return null;
  if (s.mode === 'template') return { enabled: true, templateId: 'lawFirm', companyDocId: ctx.companyDocId, boards: [] };
  const saved = toSavedConfig(s);
  const boards = saved.boards.map((b: J, i: number) => {
    const slug = s.boards[i].id;
    return {
      ...b,
      boardId: boardIdOf(slug),
      boardSlug: slug,
      boardLabel: b.boardLabel || boardMeta(slug).name,
      tabGroup: b.tabGroup ? b.tabGroup.map(boardIdOf) : undefined,
      cascadeFilterConfig: b.cascadeFilterConfig ? { ...b.cascadeFilterConfig, fromBoardSlug: b.cascadeFilterConfig.from } : undefined,
      ...(ctx.clientId ? { clientId: ctx.clientId, clientName: ctx.clientName } : {}),
    };
  });
  return JSON.parse(JSON.stringify({
    enabled: true,
    ...(s.mode === 'copy' && s.copiedFrom && !s.independent ? { copiedFromName: s.copiedFrom.name, copiedFromUserId: s.copiedFrom.id } : {}),
    ...(s.independent ? { isIndependent: true } : {}),
    customName: s.customName || undefined,
    boards,
    updatesConfig: { enabled: s.updates.enabled, visibilityMode: s.updates.mode === 'tagged' ? 'tagged_only' : 'all', allowedTags: s.updates.tags },
    timelineConfig: {
      enabled: s.timeline.enabled, showCaseCreated: s.timeline.caseCreated, showNotes: s.timeline.notes,
      boardsConfig: s.boards.filter(b => s.timeline.include[b.id] !== undefined || s.timeline.mapping[b.id]).map(b => ({
        boardId: boardIdOf(b.id), boardSlug: b.id, boardName: boardMeta(b.id).name, includeInTimeline: !!s.timeline.include[b.id],
        mapping: s.timeline.mapping[b.id], customFields: s.timeline.custom[b.id], filter: s.timeline.filters[b.id],
      })),
    },
    overviewConfig: {
      enabled: s.overview.enabled,
      sections: s.overview.sections.map((x, i) => ({
        id: x.id, title: x.title, icon: x.icon, color: x.color, order: i, columns: x.fields.map(fieldOut),
        labels: Object.fromEntries(Object.entries(x.labels).map(([k, v]) => [fieldOut(k), v])),
        filters: Object.fromEntries(Object.entries(x.filters).map(([k, v]) => [fieldOut(k), v])),
      })),
    },
    widgetsConfig: {
      enabled: s.widgets.enabled,
      widgets: s.widgets.items.map((w, i) => ({
        id: w.id, title: w.title || `Widget ${i + 1}`, type: w.type, boardSlug: w.board, sourceColumnId: w.column, aggregation: w.aggregation, valueMode: w.valueMode,
        aggregateColumnId: w.aggColumn || undefined, format: w.format, drillthrough: w.drill, displayColumns: w.display, size: w.size, placement: w.slot,
        maxItems: Number(w.maxItems) || undefined, inlineEdit: w.inlineEdit, editableColumns: w.editable, fileColumns: w.fileCols,
        patientLinkColumnId: w.patientLink || undefined, filters: w.filters, icon: w.icon, color: w.color, order: i,
      })),
    },
  }));
}
