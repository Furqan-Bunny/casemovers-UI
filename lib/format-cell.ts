import { applyFieldFormat } from './format-field';
import type { FieldFormatConfig } from './types/dashboard';

// Wraps a board table cell's display value with admin-configured formatting. Board pages'
// getColumnValue() can return either a plain string OR JSX (e.g. file download links); we only
// format strings and pass non-string (JSX) values through untouched. Empty strings ('-') route
// to the configured "Empty shows" placeholder inside applyFieldFormat.
export function formatCellDisplay(value: any, cfg?: FieldFormatConfig): any {
  if (typeof value !== 'string') return value;
  return cfg ? applyFieldFormat(value, cfg) : value;
}
