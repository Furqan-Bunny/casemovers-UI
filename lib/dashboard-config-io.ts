// Dashboard Configuration export/import (JSON) — shared by the role-based
// custom-dashboards page and the per-user settings page.
//
// IMPORTANT — no PHI: a dashboard config only holds structural metadata (board
// ids, column ids, labels, formats, filter rules, display toggles). It never
// contains patient data. That's why these files are safe to hand to an AI for
// comparison/audit. Keep it that way — do not add row/value data to exports.

import { sanitizeExportConfig, type BoardConfig } from '@/lib/types/dashboard';
import { validateWidgetsConfig } from '@/lib/widgets/schema';

// Bump when the exported shape changes in a non-backward-compatible way.
export const DASHBOARD_EXPORT_VERSION = 1;

export type ExportKind = 'role-dashboard' | 'user-dashboard';
export type ExportMode = 'full' | 'clean';

// Normalized board metadata used to (a) render clean exports with human names
// instead of ids and (b) validate that imported boards/columns still exist.
// columns maps a Monday columnId -> its display title.
export interface BoardInfo {
  name: string;
  clientName?: string;
  columns: Record<string, string>;
}
export type BoardInfoLookup = Record<string, BoardInfo>;

// The stored-shape config payload common to both surfaces.
export interface DashboardConfigBundle {
  name?: string;
  description?: string;
  userRole?: string;
  subRole?: string | null;
  customSubRole?: string | null;
  enabled?: boolean;
  boards: BoardConfig[];
  updatesConfig?: any;
  timelineConfig?: any;
  overviewConfig?: any;
  widgetsConfig?: any;
}

export interface ExportEnvelope {
  _casemover: {
    type: 'dashboard-config';
    kind: ExportKind;
    mode: ExportMode;
    version: number;
    exportedAt: string;
    // Human note carried in the file so whoever (or whatever) opens it knows
    // what it is and that it holds no PHI.
    note: string;
    source?: Record<string, any>;
  };
  config: any;
}

export interface ImportResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  // Present when ok === true. Stored-shape bundle ready to load into the editor.
  config?: DashboardConfigBundle;
}

function slug(s: string): string {
  return (s || 'dashboard')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'dashboard';
}

export function exportFilename(kind: ExportKind, name: string, mode: ExportMode): string {
  const prefix = kind === 'user-dashboard' ? 'user-dashboard' : 'dashboard';
  const suffix = mode === 'clean' ? '.ai' : '';
  return `${prefix}-${slug(name)}${suffix}.json`;
}

// ---- Export -------------------------------------------------------------

// A "clean" board: ids replaced with titles/labels, internal ids dropped.
// Not importable — meant for AI diffing / human review only.
function toCleanBoard(b: BoardConfig, info?: BoardInfo) {
  const title = (id: string) => info?.columns?.[id] || id;
  const label = (id: string) => (b.columnLabels?.[id] || '').trim() || title(id);
  const out: Record<string, any> = {
    board: (b.boardLabel || '').trim() || b.boardName,
    visibleColumns: (b.visibleColumns || []).map(label),
  };
  if (b.clientName) out.client = b.clientName;
  if (b.editableColumns?.length) out.editableColumns = b.editableColumns.map(title);
  if (b.searchableColumns?.length) out.searchableColumns = b.searchableColumns.map(title);
  if (b.sumColumns?.length) out.summedColumns = b.sumColumns.map(title);
  if (b.fileColumns?.length) out.fileColumns = b.fileColumns.map(title);
  if (b.exportConfig?.enabled) {
    // Export settings, with excluded columns shown by name like every other column list.
    out.export = {
      formats: b.exportConfig.formats || [],
      excludedColumns: (b.exportConfig.excludedColumns || []).map(title),
      ...(b.exportConfig.maxRows ? { maxRows: b.exportConfig.maxRows } : {}),
    };
  }
  if (b.isPrimaryBoard) out.primary = true;
  out.inSidebar = b.showInSidebar !== false;
  if (b.tabGroup && (Array.isArray(b.tabGroup) ? b.tabGroup.length : true)) out.tabGroup = b.tabGroup;
  if (b.filterConfig?.filterType === 'match_conditions' && (b.filterConfig.groups || []).length) {
    // Grouped multi-condition security filter: summarize as readable groups (AND across
    // groups, ANY/ALL within) so an AI-review copy shows the actual scope.
    out.filter = {
      type: 'match_conditions',
      groups: (b.filterConfig.groups || []).map((g: any) => ({
        match: (g.logic || 'or') === 'and' ? 'ALL' : 'ANY',
        conditions: (g.conditions || [])
          .filter((c: any) => c.columnId)
          .map((c: any) => `${c.columnTitle || title(c.columnId)} ${c.operator}${c.value ? ' ' + c.value : ''}`),
      })),
    };
  } else if (b.filterConfig && b.filterConfig.filterType && b.filterConfig.filterType !== 'none') {
    out.filter = { type: b.filterConfig.filterType, column: title(b.filterConfig.filterColumnId) };
  }
  if (b.displayFilter && (b.displayFilter.rules || []).some((r: any) => r.columnId)) {
    out.displayFilter = {
      logic: b.displayFilter.logic || 'and',
      rules: (b.displayFilter.rules || [])
        .filter((r: any) => r.columnId)
        .map((r: any) => ({ column: r.columnTitle || title(r.columnId), operator: r.operator, value: r.value })),
    };
  }
  return out;
}

function toCleanConfig(bundle: DashboardConfigBundle, boardInfo?: BoardInfoLookup) {
  return {
    name: bundle.name,
    role: bundle.userRole,
    subRole: bundle.subRole || undefined,
    widgetsEnabled: bundle.widgetsConfig?.enabled === true,
    timelineEnabled: bundle.timelineConfig?.enabled === true,
    updatesEnabled: bundle.updatesConfig?.enabled === true,
    overviewEnabled: bundle.overviewConfig?.enabled === true,
    boardCount: (bundle.boards || []).length,
    boards: (bundle.boards || []).map(b => toCleanBoard(b, boardInfo?.[b.boardId])),
  };
}

// Drop undefined values so the JSON stays tidy.
function prune<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

export interface BuildExportOptions {
  kind: ExportKind;
  mode: ExportMode;
  boardInfo?: BoardInfoLookup;
  source?: Record<string, any>;
  exportedAt?: string;
}

export function buildExportEnvelope(
  bundle: DashboardConfigBundle,
  opts: BuildExportOptions
): ExportEnvelope {
  const mode = opts.mode;
  const config = mode === 'clean'
    ? toCleanConfig(bundle, opts.boardInfo)
    : prune({
        name: bundle.name,
        description: bundle.description,
        userRole: bundle.userRole,
        subRole: bundle.subRole ?? null,
        customSubRole: bundle.customSubRole ?? null,
        boards: bundle.boards || [],
        updatesConfig: bundle.updatesConfig,
        timelineConfig: bundle.timelineConfig,
        overviewConfig: bundle.overviewConfig,
        widgetsConfig: bundle.widgetsConfig,
      });

  return {
    _casemover: {
      type: 'dashboard-config',
      kind: opts.kind,
      mode,
      version: DASHBOARD_EXPORT_VERSION,
      exportedAt: opts.exportedAt || new Date().toISOString(),
      note: mode === 'clean'
        ? 'CaseMover dashboard config (AI-review copy — human-readable, NOT importable). Contains no patient data (PHI).'
        : 'CaseMover dashboard config (full — importable). Contains layout/structure only, no patient data (PHI).',
      ...(opts.source ? { source: opts.source } : {}),
    },
    config,
  };
}

// ---- Import -------------------------------------------------------------

// Accepts either a full export envelope ({_casemover, config}) or a bare
// stored-shape object with a `boards` array. Validates that referenced boards
// and columns still exist for this client/user; drops what doesn't (with
// warnings) rather than silently importing broken references.
export function validateImport(parsed: any, available: BoardInfoLookup): ImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errors: ['File is not valid JSON.'], warnings };
  }

  // Reject clean/AI exports up front — they have names instead of ids.
  const meta = parsed._casemover;
  if (meta && meta.mode === 'clean') {
    return {
      ok: false,
      errors: ['This is an AI-review (clean) export and cannot be imported. Use a full export instead.'],
      warnings,
    };
  }
  if (meta && meta.type && meta.type !== 'dashboard-config') {
    return { ok: false, errors: [`Unexpected file type "${meta.type}".`], warnings };
  }

  const raw = meta ? parsed.config : parsed;
  if (!raw || !Array.isArray(raw.boards)) {
    return { ok: false, errors: ['No "boards" array found in the file.'], warnings };
  }

  const keptBoards: BoardConfig[] = [];
  for (const b of raw.boards) {
    if (!b || !b.boardId) {
      warnings.push('Skipped a board with no boardId.');
      continue;
    }
    const info = available[b.boardId];
    if (!info) {
      warnings.push(`Board "${b.boardName || b.boardId}" is not available for this client — skipped.`);
      continue;
    }

    const validCol = (id: string) => Object.prototype.hasOwnProperty.call(info.columns, id);
    const filterCols = (ids: string[] | undefined, listName: string): string[] => {
      const arr = Array.isArray(ids) ? ids : [];
      const kept = arr.filter(validCol);
      const dropped = arr.length - kept.length;
      if (dropped > 0) {
        warnings.push(`"${info.name}": ${dropped} ${listName} column(s) no longer exist on the board — dropped.`);
      }
      return kept;
    };

    const visibleColumns = filterCols(b.visibleColumns, 'visible');
    const board: BoardConfig = {
      ...b,
      boardName: info.name || b.boardName,
      visibleColumns,
      editableColumns: filterCols(b.editableColumns, 'editable'),
      searchableColumns: filterCols(b.searchableColumns, 'searchable'),
      ...(b.sumColumns ? { sumColumns: filterCols(b.sumColumns, 'summed') } : {}),
      ...(b.fileColumns ? { fileColumns: filterCols(b.fileColumns, 'file') } : {}),
    };
    // Export settings: re-sanitize (the file is untrusted) and keep only excluded columns that
    // still exist on the board. A value the sanitizer rejects drops the key entirely.
    if (b.exportConfig !== undefined) {
      const exp = sanitizeExportConfig(b.exportConfig);
      if (exp) {
        board.exportConfig = { ...exp, excludedColumns: filterCols(exp.excludedColumns, 'export-excluded') };
      } else {
        delete board.exportConfig;
      }
    }
    keptBoards.push(board);
  }

  if (keptBoards.length === 0) {
    return {
      ok: false,
      errors: ['None of the boards in this file are available for the selected client/user.'],
      warnings,
    };
  }

  // Widgets: schema-validate, drop widgets whose board was not kept, and prune column
  // references that no longer exist on the board (warnings, not errors).
  let widgetsConfig: any = raw.widgetsConfig ?? null;
  if (widgetsConfig) {
    const wv = validateWidgetsConfig(widgetsConfig);
    if (wv.ok === false) {
      warnings.push(`Widgets were not imported (invalid configuration): ${wv.errors.slice(0, 3).join('; ')}`);
      widgetsConfig = null;
    } else if (wv.config) {
      const columnsBySlug: Record<string, Record<string, string>> = {};
      for (const b of keptBoards) {
        if (b.boardSlug) columnsBySlug[b.boardSlug] = available[b.boardId]?.columns || {};
      }
      const keptWidgets: any[] = [];
      for (const w of wv.config.widgets as any[]) {
        const cols = columnsBySlug[w.boardSlug];
        if (!cols) {
          warnings.push(`Widget "${w.title}" references board "${w.boardSlug}" which is not available — dropped.`);
          continue;
        }
        const has = (id: string) => id === '__updated_at__' || Object.prototype.hasOwnProperty.call(cols, id);
        const pruneIds = (ids: string[] | undefined, what: string): string[] | undefined => {
          if (!Array.isArray(ids)) return ids;
          const kept = ids.filter(has);
          if (kept.length !== ids.length) warnings.push(`Widget "${w.title}": ${ids.length - kept.length} ${what} column(s) no longer exist — dropped.`);
          return kept;
        };
        const pruned: any = {
          ...w,
          displayColumns: pruneIds(w.displayColumns, 'display'),
          editableColumns: pruneIds(w.editableColumns, 'editable'),
          fileColumns: pruneIds(w.fileColumns, 'file'),
        };
        if (w.columnConfigs) {
          pruned.columnConfigs = Object.fromEntries(Object.entries(w.columnConfigs).filter(([id]) => has(id)));
        }
        if (Array.isArray(w.filterRules)) {
          pruned.filterRules = w.filterRules.filter((r: any) => has(r.columnId));
          if (pruned.filterRules.length !== w.filterRules.length) warnings.push(`Widget "${w.title}": filter rules on missing columns were dropped.`);
        }
        for (const key of ['sourceColumnId', 'patientLinkColumnId'] as const) {
          if (w[key] && !has(w[key])) { pruned[key] = ''; warnings.push(`Widget "${w.title}": ${key} no longer exists — cleared.`); }
        }
        if (w.aggregateColumnId && !has(w.aggregateColumnId)) {
          pruned.aggregateColumnId = '';
          pruned.aggregation = 'count';
          if (pruned.valueMode === 'sum') pruned.valueMode = 'count';
          warnings.push(`Widget "${w.title}": aggregated column no longer exists — reset to Count.`);
        }
        for (const key of Object.keys(pruned)) if (pruned[key] === undefined) delete pruned[key];
        keptWidgets.push(pruned);
      }
      widgetsConfig = { ...wv.config, widgets: keptWidgets };
    }
  }

  const config: DashboardConfigBundle = {
    name: raw.name,
    description: raw.description,
    userRole: raw.userRole,
    subRole: raw.subRole ?? null,
    customSubRole: raw.customSubRole ?? null,
    enabled: true,
    boards: keptBoards,
    updatesConfig: raw.updatesConfig,
    timelineConfig: raw.timelineConfig,
    overviewConfig: raw.overviewConfig,
    widgetsConfig,
  };

  return { ok: true, errors, warnings, config };
}

// ---- Browser download helper -------------------------------------------

export function downloadJson(filename: string, data: any): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
