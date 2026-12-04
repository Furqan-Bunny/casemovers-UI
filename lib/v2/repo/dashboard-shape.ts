// Stored DashboardConfig (lib/types/dashboard.ts) <-> the builder's form data
// (components/admin/dashboard-form-modal.tsx). Same mapping as the portal's custom dashboards
// pages (app/dashboard/admin/custom-dashboards/page.tsx: handleEditDashboard / handleSave),
// plus server-side shape checks. Used for role dashboards and the law firm template.
import { sanitizeExportConfig, sanitizeFileColumnGates, sanitizeFileUploadStatusActions } from '@/lib/types/dashboard';
import { validateWidgetsConfig } from '@/lib/widgets/schema';
import { isMeaningfulFormat, serializeWidgetsConfig } from '@/lib/widgets/normalize';
import { bad } from '../guard';
import { capJson, isObj, str, strList, type LiveBoard } from './setup-common';

export const DASH_ROLES = ['medical_practice', 'internal_user', 'external_user', 'attorney', 'company_admin'];
const SUB_ROLES = ['provider', 'non-provider', 'other'];
const MAX_BOARDS = 30;
const MAX_COLS = 300;

const reduceBoards = <T>(boards: any[], fn: (b: any) => [string, T] | null) =>
  Object.fromEntries(boards.map(fn).filter(Boolean) as [string, T][]);

/** Stored config -> builder form data. */
export function configToForm(c: any): any {
  const boards: any[] = Array.isArray(c?.boards) ? c.boards.filter((b: any) => b?.boardId) : [];
  const includeBoards: Record<string, boolean> = {};
  for (const bc of c?.timelineConfig?.boardsConfig ?? []) if (bc?.boardId) includeBoards[bc.boardId] = !!bc.includeInTimeline;
  return {
    name: c?.name ?? c?.customName ?? '',
    description: c?.description ?? '',
    userRole: c?.userRole ?? '',
    subRole: c?.subRole || null,
    customSubRole: c?.customSubRole || null,
    selectedBoards: boards.map(b => String(b.boardId)),
    boardConfigs: reduceBoards(boards, b => [b.boardId, b.visibleColumns ?? []]),
    boardLabels: reduceBoards(boards, b => (b.boardLabel ? [b.boardId, b.boardLabel] : null)),
    columnLabels: reduceBoards(boards, b => (b.columnLabels ? [b.boardId, b.columnLabels] : null)),
    columnFormats: reduceBoards(boards, b => (b.columnFormats ? [b.boardId, b.columnFormats] : null)),
    editableColumns: reduceBoards(boards, b => [b.boardId, b.editableColumns ?? []]),
    searchableColumns: reduceBoards(boards, b => [b.boardId, b.searchableColumns ?? []]),
    sumColumns: reduceBoards(boards, b => [b.boardId, b.sumColumns ?? []]),
    fileColumns: reduceBoards(boards, b => [b.boardId, b.fileColumns ?? []]),
    fileColumnGates: reduceBoards(boards, b => (b.fileColumnGates && Object.keys(b.fileColumnGates).length ? [b.boardId, b.fileColumnGates] : null)),
    fileUploadStatusActions: reduceBoards(boards, b => (b.fileUploadStatusActions && Object.keys(b.fileUploadStatusActions).length ? [b.boardId, b.fileUploadStatusActions] : null)),
    exportConfigs: reduceBoards(boards, b => { const e = sanitizeExportConfig(b.exportConfig); return e ? [b.boardId, e] : null; }),
    boardFilters: reduceBoards(boards, b => (b.filterConfig ? [b.boardId, b.filterConfig] : null)),
    cascadeFilters: reduceBoards(boards, b => (b.cascadeFilterConfig ? [b.boardId, b.cascadeFilterConfig] : null)),
    displayFilters: reduceBoards(boards, b => (b.displayFilter ? [b.boardId, b.displayFilter] : null)),
    showInSidebar: reduceBoards(boards, b => [b.boardId, b.showInSidebar !== false]),
    isPrimaryBoard: reduceBoards(boards, b => [b.boardId, b.isPrimaryBoard === true]),
    tabGroups: reduceBoards(boards, b => [b.boardId, b.tabGroup || '']),
    updatesConfig: c?.updatesConfig || { enabled: false, visibilityMode: 'all', allowedTags: [] },
    timelineConfig: {
      enabled: c?.timelineConfig?.enabled || false,
      showCaseCreated: c?.timelineConfig?.showCaseCreated ?? true,
      showNotes: c?.timelineConfig?.showNotes ?? true,
      includeBoards: { ...includeBoards, ...(c?.timelineConfig?.includeBoards || {}) },
      cardMappings: c?.timelineConfig?.cardMappings || {},
      boardFilters: c?.timelineConfig?.boardFilters || {},
    },
    overviewConfigs: c?.overviewConfig ? { _global: c.overviewConfig } : {},
    widgetsConfig: c?.widgetsConfig || { enabled: false, widgets: [] },
  };
}

const map = (x: unknown, field: string): Record<string, any> => {
  if (x === undefined || x === null) return {};
  if (!isObj(x)) throw bad(`${field} is not valid.`);
  return x;
};
const colList = (x: unknown, field: string) => strList(x, MAX_COLS, 100, field);

/**
 * Builder form data -> the config fields that are stored (no id/timestamps).
 * `boards` are the practice's boards; selected boards must be among them when the practice has any.
 */
export function formToConfig(data: any, boards: LiveBoard[], opts: { template?: boolean } = {}): Record<string, any> {
  if (!isObj(data)) throw bad('Invalid dashboard.');
  capJson(data, 400_000, 'The dashboard');
  const name = str(data.name, 120, 'Name', { required: true });
  const description = str(data.description, 1000, 'Description');
  const userRole = opts.template ? (typeof data.userRole === 'string' && data.userRole ? data.userRole : 'attorney') : String(data.userRole ?? '');
  if (!DASH_ROLES.includes(userRole)) throw bad('Choose who the dashboard is for.');
  const subRole = data.subRole ? String(data.subRole) : null;
  if (subRole && !SUB_ROLES.includes(subRole)) throw bad('Unknown sub-role.');
  const customSubRole = subRole === 'other' ? str(data.customSubRole, 60, 'Custom sub-role', { required: true }) : null;

  const selected = strList(data.selectedBoards, MAX_BOARDS, 40, 'Boards');
  if (new Set(selected).size !== selected.length) throw bad('A board is selected twice.');
  if (boards.length) {
    const unknown = selected.filter(id => !boards.some(b => b.id === id));
    if (unknown.length) throw bad(`Board ${unknown[0]} is not selected for this practice.`);
  }

  const vis = map(data.boardConfigs, 'Visible columns');
  const editable = map(data.editableColumns, 'Editable columns');
  const searchable = map(data.searchableColumns, 'Searchable columns');
  const sums = map(data.sumColumns, 'Sum columns');
  const files = map(data.fileColumns, 'File columns');
  const filters = map(data.boardFilters, 'Row access');
  const cascades = map(data.cascadeFilters, 'Cascade filters');
  const displays = map(data.displayFilters, 'Display filters');
  const boardLabels = map(data.boardLabels, 'Board names');
  const colLabels = map(data.columnLabels, 'Column names');
  const colFormats = map(data.columnFormats, 'Column formats');
  const tabGroups = map(data.tabGroups, 'Tab groups');

  const out = selected.map(boardId => {
    const board = boards.find(b => b.id === boardId);
    const visible = colList(vis[boardId], 'Visible columns');
    const boardLabel = str(boardLabels[boardId], 120, 'Board name');
    const columnLabels: Record<string, string> = {};
    const rawLabels = map(colLabels[boardId], 'Column names');
    for (const c of visible) { const l = str(rawLabels[c], 120, 'Column name'); if (l) columnLabels[c] = l; }
    const columnFormats: Record<string, any> = {};
    const rawFormats = map(colFormats[boardId], 'Column formats');
    for (const c of visible) if (isMeaningfulFormat(rawFormats[c])) columnFormats[c] = rawFormats[c];
    const filterConfig = filters[boardId];
    const cascade = cascades[boardId];
    const display = displays[boardId];
    if (filterConfig !== undefined && !isObj(filterConfig)) throw bad('Row access is not valid.');
    if (cascade !== undefined && !isObj(cascade)) throw bad('Cascade filter is not valid.');
    if (display !== undefined && !isObj(display)) throw bad('Display filter is not valid.');
    const gates = sanitizeFileColumnGates(map(data.fileColumnGates, 'File gates')[boardId]);
    const actions = sanitizeFileUploadStatusActions(map(data.fileUploadStatusActions, 'Upload actions')[boardId]);
    const exp = sanitizeExportConfig(map(data.exportConfigs, 'Export settings')[boardId]);
    const tab = tabGroups[boardId];
    return {
      boardId,
      boardName: board?.name || '',
      boardSlug: board?.boardSlug || '',
      ...(boardLabel ? { boardLabel } : {}),
      ...(Object.keys(columnLabels).length ? { columnLabels } : {}),
      ...(Object.keys(columnFormats).length ? { columnFormats } : {}),
      visibleColumns: visible,
      editableColumns: colList(editable[boardId], 'Editable columns'),
      searchableColumns: colList(searchable[boardId], 'Searchable columns'),
      sumColumns: colList(sums[boardId], 'Sum columns'),
      fileColumns: colList(files[boardId], 'File columns'),
      ...(Object.keys(gates).length ? { fileColumnGates: gates } : {}),
      ...(Object.keys(actions).length ? { fileUploadStatusActions: actions } : {}),
      ...(exp ? { exportConfig: { ...exp, excludedColumns: exp.excludedColumns.filter(id => visible.includes(id)) } } : {}),
      ...(filterConfig && filterConfig.filterType && filterConfig.filterType !== 'none' ? { filterConfig } : {}),
      ...(cascade && cascade.fromBoardSlug && cascade.fromBoardSlug !== 'none' ? { cascadeFilterConfig: cascade } : {}),
      ...(display && Array.isArray(display.rules) && display.rules.some((r: any) => r?.columnId) ? { displayFilter: display } : {}),
      showInSidebar: map(data.showInSidebar, 'Sidebar')[boardId] !== false,
      isPrimaryBoard: map(data.isPrimaryBoard, 'Primary board')[boardId] === true,
      ...(typeof tab === 'string' && tab ? { tabGroup: str(tab, 120, 'Tab group') } : {}),
      enabled: true,
    };
  });

  const tl = map(data.timelineConfig, 'Timeline');
  const include = map(tl.includeBoards, 'Timeline boards');
  const timelineConfig = {
    enabled: tl.enabled === true,
    showCaseCreated: tl.showCaseCreated !== false,
    showNotes: tl.showNotes !== false,
    boardsConfig: selected.map(id => {
      const b = boards.find(x => x.id === id);
      return { boardId: id, boardSlug: b?.boardSlug || '', boardName: b?.name || '', includeInTimeline: include[id] === true };
    }),
    includeBoards: include,
    cardMappings: map(tl.cardMappings, 'Timeline cards'),
    boardFilters: map(tl.boardFilters, 'Timeline filters'),
  };
  const up = map(data.updatesConfig, 'Updates');
  const updatesConfig = {
    enabled: up.enabled === true,
    visibilityMode: up.visibilityMode === 'tagged_only' ? 'tagged_only' : 'all',
    allowedTags: strList(up.allowedTags, 50, 60, 'Update tags'),
  };

  const rawOverview = map(data.overviewConfigs, 'Overview')._global ?? null;
  let overviewConfig = rawOverview;
  if (rawOverview !== null) {
    if (!isObj(rawOverview)) throw bad('Overview is not valid.');
    if (Array.isArray(rawOverview.sections) && rawOverview.sections.length > 30) throw bad('Too many overview sections (max 30).');
    const columnTitles: Record<string, string> = {};
    for (const s of Array.isArray(rawOverview.sections) ? rawOverview.sections : []) {
      for (const key of Array.isArray(s?.columns) ? s.columns : []) {
        const [bid, cid] = String(key).split(':');
        const col = boards.find(b => b.id === bid)?.columns.find(c => c.id === cid);
        if (col) columnTitles[cid] = col.name;
      }
    }
    overviewConfig = { ...rawOverview, columnTitles };
  }

  // Same widget schema the portal enforces on save (ids, slugs, enums, caps).
  const serialized = serializeWidgetsConfig(isObj(data.widgetsConfig) ? (data.widgetsConfig as any) : { enabled: false, widgets: [] });
  const wv = validateWidgetsConfig(serialized);
  if (!wv.ok) throw bad(`Widgets: ${((wv as any).errors as string[]).slice(0, 2).join("; ")}`);

  return {
    name, description, userRole, subRole, customSubRole,
    boards: out, updatesConfig, timelineConfig, overviewConfig,
    widgetsConfig: wv.config ?? { enabled: false, widgets: [] },
  };
}
