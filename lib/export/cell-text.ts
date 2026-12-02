/**
 * Turn Monday.com column values into plain text for export — the same text the board table
 * shows (checkbox → Yes/No, relations → linked names, files → file names, mirrors →
 * display value), never the raw JSON or the internal "v" checkmark.
 *
 * Pure: no `@/` imports. The admin display formatter is injected (`formatValue`) so this
 * module stays testable under plain `node --test`.
 */

export interface ColumnValueLike {
  id: string;
  type?: string;
  text?: string | null;
  value?: string | null;
  display_value?: string | null;
  linked_items?: Array<{ id?: string; name?: string }> | null;
  _gated?: boolean;
}

export interface ItemLike {
  id: string;
  name?: string;
  column_values?: ColumnValueLike[];
  /** Resolved mirror-of-file columns (attached by the board routes): { [colId]: [{ name }] } */
  _mirrorFiles?: Record<string, Array<{ name?: string }>>;
}

export interface ExportColumn {
  id: string;
  title: string;
  type?: string;
}

export interface RowTextOptions {
  /** Columns whose comma-separated numbers are summed for display (board `sumColumns`). */
  sumColumns?: string[];
  /** Admin per-column display formats (board `columnFormats`). */
  columnFormats?: Record<string, any>;
  /** Injected formatter (lib/format-field applyFieldFormat). Applied to non-empty text only. */
  formatValue?: (raw: string, cfg: any) => string;
}

const EMPTY = '';
const GATED_PLACEHOLDER_ASSET_ID = '__gated__';
const FILE_MIRROR_URL_RE = /monday\.com\/protected_static/i;

function parseJson(value: string | null | undefined): any | undefined {
  if (!value || value === 'null') return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** Remove characters that have no place in a cell (C0 controls except tab/newline). */
export function cleanCellText(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim();
}

function isCheckboxChecked(cv: ColumnValueLike): boolean {
  const parsed = parseJson(cv.value);
  if (parsed && typeof parsed === 'object') {
    if (parsed.checked === true || parsed.checked === 'true') return true;
    if (parsed.checked === false || parsed.checked === 'false') return false;
  }
  return cv.text === 'v' || cv.text === 'V';
}

function fileNames(cv: ColumnValueLike): string {
  if (cv._gated) return EMPTY;
  const parsed = parseJson(cv.value);
  const files: any[] = Array.isArray(parsed?.files) ? parsed.files : [];
  const names = files
    .filter((f) => f && f.assetId !== GATED_PLACEHOLDER_ASSET_ID && !f.gatedPlaceholder)
    .map((f) => String(f.name || '').trim())
    .filter(Boolean);
  return names.join('; ');
}

/** Sum "1,200, 300" style cells for sum columns (mirrors lib/utils/sum-columns). */
function sumCommaValues(value: string): string {
  if (!value || !value.includes(',')) return value;
  const parts = value.split(',').map((v) => parseFloat(v.trim())).filter((v) => !isNaN(v));
  if (parts.length <= 1) return value;
  const sum = parts.reduce((a, b) => a + b, 0);
  return sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Plain text for one column value. `columnType` is the board column's type (the cell's own
 * `type` is used when the column type is unknown).
 */
export function columnValueToText(cv: ColumnValueLike | undefined | null, columnType?: string, item?: ItemLike): string {
  if (!cv) return EMPTY;
  const type = columnType || cv.type || '';

  if (type === 'file' || cv.type === 'file') return cleanCellText(fileNames(cv));
  if (type === 'checkbox') return isCheckboxChecked(cv) ? 'Yes' : 'No';

  if ((type === 'board_relation' || type === 'dependency') && Array.isArray(cv.linked_items) && cv.linked_items.length > 0) {
    return cleanCellText(cv.linked_items.map((li) => String(li?.name || '').trim()).filter(Boolean).join(', '));
  }

  // Mirror of a file column: the board routes resolve the files onto item._mirrorFiles.
  const mirrorFiles = item?._mirrorFiles?.[cv.id];
  if (Array.isArray(mirrorFiles) && mirrorFiles.length > 0) {
    return cleanCellText(mirrorFiles.map((f) => String(f?.name || '').trim()).filter(Boolean).join('; '));
  }

  let raw = EMPTY;
  if (cv.display_value && cv.display_value !== 'null') raw = String(cv.display_value);
  else if (cv.text && cv.text !== 'null') raw = String(cv.text);
  else {
    const parsed = parseJson(cv.value);
    if (typeof parsed === 'string') raw = parsed;
    else if (parsed && typeof parsed === 'object') {
      if (typeof parsed.text === 'string') raw = parsed.text;
      else if (typeof parsed.label === 'string') raw = parsed.label;
      else if (typeof parsed.url === 'string') raw = parsed.url;
    }
  }

  // An unresolved file-mirror shows as a raw Monday asset URL — never export that.
  if ((type === 'mirror' || type === 'lookup') && FILE_MIRROR_URL_RE.test(raw)) return EMPTY;
  return cleanCellText(raw);
}

/** One export row: a text value per column, in column order. `name` is the item name. */
export function itemRowValues(item: ItemLike, columns: ExportColumn[], opts: RowTextOptions = {}): string[] {
  const byId = new Map<string, ColumnValueLike>();
  for (const cv of item.column_values || []) byId.set(String(cv.id), cv);
  const sumSet = new Set(opts.sumColumns || []);

  return columns.map((col) => {
    if (col.id === 'name') return cleanCellText(String(item.name ?? ''));
    let text = columnValueToText(byId.get(col.id), col.type, item);
    if (text && sumSet.has(col.id)) text = sumCommaValues(text);
    const cfg = opts.columnFormats?.[col.id];
    if (text && cfg && opts.formatValue) {
      const formatted = opts.formatValue(text, cfg);
      text = formatted == null ? text : String(formatted);
    }
    return text;
  });
}
