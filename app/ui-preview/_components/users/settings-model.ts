// State model for the per-user dashboard editor (design preview). Local state only.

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
export const boardMeta = (id: string): SBoard => SETTINGS_BOARDS.find(b => b.id === id) || SETTINGS_BOARDS[0];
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
    columns: order.map(cid => {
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
