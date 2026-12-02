/**
 * Minimal .xlsx writer built on jszip (already a dependency) — no spreadsheet library.
 *
 * An .xlsx file is a zip of SpreadsheetML XML parts. We write one sheet: a bold, frozen header
 * row with an autofilter, text cells as inline strings (an inline string can never become a
 * formula, so `=1+1` stays text), and numbers as numbers only for columns flagged numeric.
 */
import JSZip from 'jszip';

export interface XlsxColumn {
  title: string;
  /** 'number' writes clean numeric values as numbers; everything else is text. */
  kind?: 'text' | 'number';
}

export interface XlsxOptions {
  sheetName: string;
  columns: XlsxColumn[];
  rows: string[][];
}

const XML_INVALID_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF￾￿]/g;
const CLEAN_NUMBER_RE = /^-?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\d+(\.\d+)?$/;

export function xmlEscape(s: string): string {
  return String(s)
    .replace(XML_INVALID_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Excel sheet names: max 31 chars, none of `[]:*?/\`, not empty. */
export function sanitizeSheetName(name: string): string {
  const cleaned = String(name || '').replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31).trim();
  return cleaned || 'Export';
}

/** 0 → A, 25 → Z, 26 → AA … */
export function columnLetters(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellXml(ref: string, value: string, kind: XlsxColumn['kind'], styleId: number): string {
  const s = styleId ? ` s="${styleId}"` : '';
  if (kind === 'number' && value !== '' && CLEAN_NUMBER_RE.test(value)) {
    const num = Number(value.replace(/,/g, ''));
    if (Number.isFinite(num)) return `<c r="${ref}"${s}><v>${num}</v></c>`;
  }
  if (value === '') return `<c r="${ref}"${s}/>`;
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function sheetXml(opts: XlsxOptions): string {
  const colCount = opts.columns.length;
  const lastCol = columnLetters(Math.max(colCount - 1, 0));
  const lastRow = opts.rows.length + 1;

  // Column widths from content (characters), clamped to a readable range.
  const widths = opts.columns.map((c, i) => {
    let max = String(c.title || '').length;
    for (const row of opts.rows) {
      const len = String(row[i] ?? '').split('\n').reduce((m, line) => Math.max(m, line.length), 0);
      if (len > max) max = len;
      if (max >= 60) break;
    }
    return Math.min(Math.max(max + 2, 8), 60);
  });
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');

  const headerCells = opts.columns.map((c, i) => cellXml(`${columnLetters(i)}1`, String(c.title || ''), 'text', 1)).join('');
  const bodyRows = opts.rows
    .map((row, r) => {
      const rowNum = r + 2;
      const cells = opts.columns.map((c, i) => cellXml(`${columnLetters(i)}${rowNum}`, String(row[i] ?? ''), c.kind, 0)).join('');
      return `<row r="${rowNum}">${cells}</row>`;
    })
    .join('');

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` + // devlog:allow OOXML XML namespace identifier, not a network address
    `<dimension ref="A1:${lastCol}${lastRow}"/>` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"/>` +
    `<cols>${cols}</cols>` +
    `<sheetData><row r="1">${headerCells}</row>${bodyRows}</sheetData>` +
    `<autoFilter ref="A1:${lastCol}${lastRow}"/>` +
    `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>` +
    `</worksheet>`
  );
}

const CONTENT_TYPES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` + // devlog:allow OOXML XML namespace identifier, not a network address
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
  `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
  `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
  `</Types>`;

const ROOT_RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` + // devlog:allow OOXML XML namespace identifier, not a network address
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` + // devlog:allow OOXML XML namespace identifier, not a network address
  `</Relationships>`;

const WORKBOOK_RELS =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` + // devlog:allow OOXML XML namespace identifier, not a network address
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` + // devlog:allow OOXML XML namespace identifier, not a network address
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` + // devlog:allow OOXML XML namespace identifier, not a network address
  `</Relationships>`;

// Style 0: default. Style 1: bold header.
const STYLES =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` + // devlog:allow OOXML XML namespace identifier, not a network address
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="2">` +
  `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
  `</cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

function workbookXml(sheetName: string): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` + // devlog:allow OOXML XML namespace identifier, not a network address
    `<bookViews><workbookView/></bookViews>` +
    `<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`
  );
}

/** Build the .xlsx bytes. */
export async function buildXlsx(opts: XlsxOptions): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('xl/workbook.xml', workbookXml(sanitizeSheetName(opts.sheetName)));
  zip.file('xl/_rels/workbook.xml.rels', WORKBOOK_RELS);
  zip.file('xl/styles.xml', STYLES);
  zip.file('xl/worksheets/sheet1.xml', sheetXml(opts));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
