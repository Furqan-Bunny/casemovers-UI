/**
 * PDF table writer built on pdf-lib (pure JS, no native binaries, no browser).
 *
 * Landscape Letter, Helvetica. The header row repeats on every page, cells wrap, long cells
 * are cut with an ellipsis, and every page carries a confidentiality line, who exported it
 * and when, and "Page x of y".
 */
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';

export interface PdfTableOptions {
  title: string;
  /** One line under the title, e.g. "12 rows, 8 fields". */
  subtitle?: string;
  headers: string[];
  rows: string[][];
  /** Who ran the export (shown in the footer). */
  exportedBy?: string;
  exportedAt?: Date;
  footerNote?: string;
}

// Letter landscape
const PAGE_W = 792;
const PAGE_H = 612;
const MARGIN = 36;
const BODY_SIZE = 8;
const HEADER_SIZE = 8;
const TITLE_SIZE = 14;
const LINE_H = BODY_SIZE * 1.3;
const CELL_PAD_X = 4;
const CELL_PAD_Y = 3;
const MAX_LINES_PER_CELL = 6;
const MIN_COL_W = 40;
const MAX_COL_W = 220;
const FOOTER_H = 24;

const INK = rgb(0.1, 0.21, 0.36); // #1A365D brand navy
const RULE = rgb(0.8, 0.82, 0.84);
const HEADER_FILL = rgb(0.93, 0.95, 0.97);
const ZEBRA_FILL = rgb(0.975, 0.98, 0.985);
const MUTED = rgb(0.4, 0.45, 0.5);

/**
 * pdf-lib's standard fonts are WinAnsi-encoded: any character outside that set throws.
 * Keep printable ASCII and Latin-1, map the common typographic marks, replace the rest.
 */
export function toWinAnsi(s: string): string {
  let out = '';
  for (const ch of String(s ?? '')) {
    const code = ch.codePointAt(0)!;
    if (code === 0x0a) { out += '\n'; continue; }
    if (code === 0x09) { out += ' '; continue; }
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) { out += ch; continue; }
    switch (ch) {
      case '–': case '—': case '‘': case '’': case '“': case '”':
      case '…': case '€': case '•': case '™': case '˜':
        out += ch; break;
      default:
        if (code >= 0xd800 && code <= 0xdfff) break; // stray surrogate half
        out += code > 0xff ? '?' : '';
    }
  }
  return out;
}

/**
 * Greedy word wrap. Stops once `maxLines` lines exist: a cell only ever shows the first
 * MAX_LINES_PER_CELL lines, and wrapping a very long cell to the end made every row cost
 * time in proportion to its full text (thousands of rows x long notes ran out the budget).
 * The lines returned are the same as the first `maxLines` of a full wrap.
 */
export function wrapLine(
  text: string,
  font: Pick<PDFFont, 'widthOfTextAtSize'>,
  size: number,
  maxWidth: number,
  maxLines = Infinity,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const width = (t: string) => font.widthOfTextAtSize(t, size);
  const full = () => lines.length >= maxLines;

  const pushWordHard = (word: string) => {
    // Break a single over-long token by characters.
    let chunk = '';
    for (const ch of word) {
      if (width(chunk + ch) > maxWidth && chunk) {
        lines.push(chunk);
        if (full()) return;
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) current = chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (width(candidate) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = '';
      if (full()) return lines;
      if (width(word) <= maxWidth) current = word;
      else pushWordHard(word);
      if (full()) return lines;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

export function wrapCell(text: string, font: Pick<PDFFont, 'widthOfTextAtSize'>, size: number, maxWidth: number): string[] {
  const paragraphs = toWinAnsi(text).split('\n');
  // One line more than a cell shows is enough to know it must end with an ellipsis.
  const lines: string[] = [];
  for (const p of paragraphs) {
    lines.push(...wrapLine(p, font, size, maxWidth, MAX_LINES_PER_CELL + 1 - lines.length));
    if (lines.length > MAX_LINES_PER_CELL) break;
  }
  if (lines.length <= MAX_LINES_PER_CELL) return lines;
  const kept = lines.slice(0, MAX_LINES_PER_CELL);
  let last = kept[MAX_LINES_PER_CELL - 1];
  while (last.length > 0 && font.widthOfTextAtSize(last + '…', size) > maxWidth) last = last.slice(0, -1);
  kept[MAX_LINES_PER_CELL - 1] = last + '…';
  return kept;
}

function computeColumnWidths(headers: string[], rows: string[][], font: PDFFont, bold: PDFFont, available: number): number[] {
  const n = headers.length;
  if (n === 0) return [];
  const natural = headers.map((h, i) => {
    let w = bold.widthOfTextAtSize(toWinAnsi(h), HEADER_SIZE);
    const sample = rows.length > 400 ? rows.slice(0, 400) : rows;
    for (const row of sample) {
      const cell = toWinAnsi(String(row[i] ?? ''));
      for (const line of cell.split('\n')) {
        const lw = font.widthOfTextAtSize(line, BODY_SIZE);
        if (lw > w) w = lw;
        if (w >= MAX_COL_W) break;
      }
    }
    return Math.min(Math.max(w + CELL_PAD_X * 2, MIN_COL_W), MAX_COL_W);
  });
  const total = natural.reduce((a, b) => a + b, 0);
  if (total <= available) {
    // Spread the spare width in proportion so the table fills the page.
    const extra = available - total;
    return natural.map((w) => w + (extra * w) / total);
  }
  // Shrink proportionally, but never below the minimum.
  const scale = available / total;
  const scaled = natural.map((w) => Math.max(w * scale, MIN_COL_W));
  const scaledTotal = scaled.reduce((a, b) => a + b, 0);
  return scaled.map((w) => (w * available) / scaledTotal);
}

function formatStamp(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ampm}`;
}

export async function buildPdf(opts: PdfTableOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(opts.title));
  doc.setProducer('CaseMovers');
  doc.setCreator('CaseMovers');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const available = PAGE_W - MARGIN * 2;
  const widths = computeColumnWidths(opts.headers, opts.rows, font, bold, available);
  const headerLines = opts.headers.map((h, i) => wrapCell(h, bold, HEADER_SIZE, widths[i] - CELL_PAD_X * 2));
  const headerH = Math.max(...headerLines.map((l) => l.length), 1) * LINE_H + CELL_PAD_Y * 2;

  const pages: PDFPage[] = [];
  let page: PDFPage | null = null;
  let y = 0;

  const drawHeaderRow = (p: PDFPage, top: number) => {
    p.drawRectangle({ x: MARGIN, y: top - headerH, width: available, height: headerH, color: HEADER_FILL });
    let x = MARGIN;
    opts.headers.forEach((_, i) => {
      headerLines[i].forEach((line, li) => {
        p.drawText(line, { x: x + CELL_PAD_X, y: top - CELL_PAD_Y - (li + 1) * LINE_H + 2.5, size: HEADER_SIZE, font: bold, color: INK });
      });
      x += widths[i];
    });
    p.drawLine({ start: { x: MARGIN, y: top - headerH }, end: { x: MARGIN + available, y: top - headerH }, thickness: 0.8, color: INK });
    return top - headerH;
  };

  const newPage = (first: boolean) => {
    const p = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(p);
    let top = PAGE_H - MARGIN;
    if (first) {
      p.drawText(toWinAnsi(opts.title), { x: MARGIN, y: top - TITLE_SIZE, size: TITLE_SIZE, font: bold, color: INK });
      top -= TITLE_SIZE + 6;
      if (opts.subtitle) {
        p.drawText(toWinAnsi(opts.subtitle), { x: MARGIN, y: top - 9, size: 9, font, color: MUTED });
        top -= 9 + 10;
      } else {
        top -= 6;
      }
    }
    page = p;
    y = drawHeaderRow(p, top);
  };

  newPage(true);

  opts.rows.forEach((row, r) => {
    const cellLines = row.map((cell, i) => wrapCell(String(cell ?? ''), font, BODY_SIZE, widths[i] - CELL_PAD_X * 2));
    const rowH = Math.max(...cellLines.map((l) => l.length), 1) * LINE_H + CELL_PAD_Y * 2;
    if (y - rowH < MARGIN + FOOTER_H) newPage(false);
    const p = page!;
    if (r % 2 === 1) p.drawRectangle({ x: MARGIN, y: y - rowH, width: available, height: rowH, color: ZEBRA_FILL });
    let x = MARGIN;
    cellLines.forEach((lines, i) => {
      lines.forEach((line, li) => {
        p.drawText(line, { x: x + CELL_PAD_X, y: y - CELL_PAD_Y - (li + 1) * LINE_H + 2.5, size: BODY_SIZE, font, color: rgb(0.13, 0.13, 0.13) });
      });
      x += widths[i];
    });
    p.drawLine({ start: { x: MARGIN, y: y - rowH }, end: { x: MARGIN + available, y: y - rowH }, thickness: 0.4, color: RULE });
    y -= rowH;
  });

  if (opts.rows.length === 0) {
    page!.drawText('No rows to export.', { x: MARGIN + CELL_PAD_X, y: y - LINE_H - CELL_PAD_Y, size: BODY_SIZE, font, color: MUTED });
  }

  // Footers (page totals are known only now).
  const stamp = formatStamp(opts.exportedAt ?? new Date());
  const who = opts.exportedBy ? ` by ${toWinAnsi(opts.exportedBy)}` : '';
  const left = toWinAnsi(opts.footerNote ?? 'Confidential. Contains protected health information.');
  const mid = `Exported from CaseMovers${who} on ${stamp}`;
  pages.forEach((p, i) => {
    const label = `Page ${i + 1} of ${pages.length}`;
    const fy = MARGIN - 6;
    p.drawLine({ start: { x: MARGIN, y: fy + 12 }, end: { x: MARGIN + available, y: fy + 12 }, thickness: 0.4, color: RULE });
    p.drawText(left, { x: MARGIN, y: fy, size: 7, font, color: MUTED });
    const midW = font.widthOfTextAtSize(mid, 7);
    p.drawText(mid, { x: MARGIN + (available - midW) / 2, y: fy, size: 7, font, color: MUTED });
    const lw = font.widthOfTextAtSize(label, 7);
    p.drawText(label, { x: MARGIN + available - lw, y: fy, size: 7, font, color: MUTED });
  });

  return doc.save({ useObjectStreams: true });
}
