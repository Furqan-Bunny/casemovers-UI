/**
 * CSV writer (RFC 4180, CRLF, UTF-8 with BOM so Excel opens it correctly).
 *
 * Every cell that a spreadsheet could read as a formula is neutralized (finding F-23):
 * a leading `=`, `+`, `@`, tab or carriage return, or a leading `-` that is not just a
 * negative number, gets a `'` prefix — Excel then shows it as text.
 *
 * Pure: no imports.
 */

const UTF8_BOM = '﻿';
const PLAIN_NUMBER_RE = /^-?\d[\d,]*(\.\d+)?$/;

export function neutralizeFormula(value: string): string {
  if (!value) return value;
  const first = value[0];
  if (first === '=' || first === '+' || first === '@' || first === '\t' || first === '\r') return `'${value}`;
  if (first === '-' && !PLAIN_NUMBER_RE.test(value)) return `'${value}`;
  return value;
}

export function csvEscape(value: string | null | undefined): string {
  const s = neutralizeFormula(value == null ? '' : String(value));
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Build a complete CSV document. Header names are neutralized like cells: they come from
 * Monday column titles (any board editor can rename one) or admin labels.
 */
export function buildCsv(headers: string[], rows: string[][]): string {
  const headerLine = headers.map((h) => csvEscape(h)).join(',');
  const lines = rows.map((row) => headers.map((_, i) => csvEscape(row[i])).join(','));
  return UTF8_BOM + [headerLine, ...lines].join('\r\n') + '\r\n';
}
