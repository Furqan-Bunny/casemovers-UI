/**
 * Export policy — pure rules (no database, no framework) for the CSV / Excel / PDF export.
 *
 * Which columns a user may export is derived from the SAME board config that decides what
 * they can see:  exportable = visible columns − columns the admin excluded from export.
 * Export itself is off unless the admin enabled it on that board. The server applies these
 * rules; the browser only uses them to draw the dialog.
 *
 * Kept free of `@/` imports so it can be unit-tested with plain `node --test`.
 */
import type { BoardExportConfig, ExportFormat } from '../types/dashboard';

/** Absolute cap on rows per export, regardless of admin settings. */
export const EXPORT_HARD_MAX_ROWS = 5000;
/** Absolute cap on columns per export. */
export const EXPORT_MAX_COLUMNS = 150;
/** Pseudo-column id for the Monday item name (always shown first in every board table). */
export const EXPORT_NAME_COLUMN_ID = 'name';

const KNOWN_FORMATS: ReadonlyArray<ExportFormat> = ['csv', 'xlsx', 'pdf'];
const SUBITEM_PREFIX = 'subitem__';

export interface ExportPolicy {
  enabled: boolean;
  formats: ExportFormat[];
  /** Ordered column ids (display order) the user may export. Never includes hidden columns. */
  exportableColumns: string[];
  /** Visible columns the admin blocked from export (shown disabled in the dialog). */
  excludedColumns: string[];
  maxRows: number;
}

/** What the browser receives alongside the board payload. */
export interface BoardExportMeta {
  enabled: boolean;
  formats: ExportFormat[];
  excludedColumns: string[];
  maxRows: number;
}

interface BoardConfigLike {
  visibleColumns?: string[] | null;
  exportConfig?: Partial<BoardExportConfig> | null;
}

const uniq = <T extends string>(ids: T[]): T[] => Array.from(new Set(ids));

/**
 * Resolve the export policy for one board.
 * @param boardConfig  the EFFECTIVE board config for this user (after custom/role merge)
 * @param boardColumnIds  every column id that exists on the Monday board (needed because an
 *                        empty `visibleColumns` means "all columns")
 */
export function resolveExportPolicy(boardConfig: BoardConfigLike | null | undefined, boardColumnIds: string[]): ExportPolicy {
  const cfg = boardConfig?.exportConfig;
  const formats = uniq(
    (Array.isArray(cfg?.formats) ? cfg!.formats! : []).filter((f): f is ExportFormat => KNOWN_FORMATS.includes(f as ExportFormat))
  );
  const enabled = cfg?.enabled === true && formats.length > 0;

  const existing = new Set(boardColumnIds.map(String));
  const visibleRaw = Array.isArray(boardConfig?.visibleColumns) ? boardConfig!.visibleColumns!.map(String) : [];
  // Empty visibleColumns = every board column (same rule the board routes apply).
  const visible = visibleRaw.length > 0
    ? uniq(visibleRaw.filter((id) => existing.has(id)))
    : uniq(boardColumnIds.map(String));

  const excludedSet = new Set((Array.isArray(cfg?.excludedColumns) ? cfg!.excludedColumns! : []).map(String));
  const exportableColumns = visible.filter((id) => !excludedSet.has(id) && !id.startsWith(SUBITEM_PREFIX));
  const excludedColumns = visible.filter((id) => excludedSet.has(id));

  const adminMax = Number(cfg?.maxRows);
  const maxRows = Number.isInteger(adminMax) && adminMax > 0 ? Math.min(adminMax, EXPORT_HARD_MAX_ROWS) : EXPORT_HARD_MAX_ROWS;

  return { enabled, formats, exportableColumns, excludedColumns, maxRows };
}

export function isExportFormatAllowed(policy: ExportPolicy, format: string): format is ExportFormat {
  return policy.enabled && policy.formats.includes(format as ExportFormat);
}

export type SelectColumnsResult =
  | { ok: true; columnIds: string[] }
  | { ok: false; rejected: string[] };

/**
 * Validate the columns a request asks for against the policy. Fails closed: ONE column the
 * user may not export rejects the whole request (the dialog never offers such a column, so a
 * request containing one is not an honest request). The item name pseudo-column is always
 * allowed. Output keeps the admin's display order, name first.
 */
export function selectExportColumns(policy: ExportPolicy, requested: string[]): SelectColumnsResult {
  if (!policy.enabled) return { ok: false, rejected: uniq(requested) };
  const wanted = new Set(requested.map(String));
  const allowed = new Set(policy.exportableColumns);
  const rejected = Array.from(wanted).filter((id) => id !== EXPORT_NAME_COLUMN_ID && !allowed.has(id));
  if (rejected.length > 0) return { ok: false, rejected };
  const ordered = policy.exportableColumns.filter((id) => wanted.has(id));
  if (wanted.has(EXPORT_NAME_COLUMN_ID)) ordered.unshift(EXPORT_NAME_COLUMN_ID);
  return { ok: true, columnIds: ordered };
}

/** The minimum the browser needs to draw the export dialog. */
export function clientExportMeta(policy: ExportPolicy): BoardExportMeta {
  return {
    enabled: policy.enabled,
    formats: policy.enabled ? policy.formats : [],
    excludedColumns: policy.enabled ? policy.excludedColumns : [],
    maxRows: policy.maxRows,
  };
}

// ---- Request parsing ---------------------------------------------------------

export interface ExportRequest {
  format: ExportFormat;
  itemIds: string[];
  columnIds: string[];
  clientId?: string;
}

export type ParseExportRequestResult =
  | { ok: true; value: ExportRequest }
  | { ok: false; error: string };

const ITEM_ID_RE = /^\d{1,20}$/;
const COLUMN_ID_RE = /^[A-Za-z0-9_\-]{1,100}$/;
const CLIENT_ID_RE = /^[A-Za-z0-9_\-]{1,120}$/;

/** Strictly parse a request body. Ids are digit-only (Monday) or `[A-Za-z0-9_-]` (columns). */
export function parseExportRequest(body: unknown): ParseExportRequestResult {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Request body must be an object.' };
  const b = body as Record<string, unknown>;

  const format = typeof b.format === 'string' ? b.format : '';
  if (!KNOWN_FORMATS.includes(format as ExportFormat)) return { ok: false, error: 'Unsupported export format.' };

  if (!Array.isArray(b.itemIds) || b.itemIds.length === 0) return { ok: false, error: 'Select at least one row to export.' };
  if (b.itemIds.length > EXPORT_HARD_MAX_ROWS) return { ok: false, error: `An export is limited to ${EXPORT_HARD_MAX_ROWS} rows.` };
  const itemIds: string[] = [];
  for (const raw of b.itemIds) {
    const id = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
    if (!ITEM_ID_RE.test(id)) return { ok: false, error: 'Invalid row id.' };
    itemIds.push(id);
  }

  if (!Array.isArray(b.columnIds) || b.columnIds.length === 0) return { ok: false, error: 'Select at least one field to export.' };
  if (b.columnIds.length > EXPORT_MAX_COLUMNS) return { ok: false, error: `An export is limited to ${EXPORT_MAX_COLUMNS} fields.` };
  const columnIds: string[] = [];
  for (const raw of b.columnIds) {
    if (typeof raw !== 'string' || !COLUMN_ID_RE.test(raw)) return { ok: false, error: 'Invalid field id.' };
    columnIds.push(raw);
  }

  let clientId: string | undefined;
  if (b.clientId !== undefined && b.clientId !== null && b.clientId !== '') {
    if (typeof b.clientId !== 'string' || !CLIENT_ID_RE.test(b.clientId)) return { ok: false, error: 'Invalid client id.' };
    clientId = b.clientId;
  }

  return { ok: true, value: { format: format as ExportFormat, itemIds: uniq(itemIds), columnIds: uniq(columnIds), clientId } };
}
