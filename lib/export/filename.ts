/** Safe download file names: `<board>_<yyyy-mm-dd>_<hhmm>.<ext>` — ASCII only, no path characters. */

const EXT: Record<string, string> = { csv: 'csv', xlsx: 'xlsx', pdf: 'pdf' };

export function slugForFilename(label: string, fallback = 'export'): string {
  const slug = String(label || '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || fallback;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function buildExportFilename(label: string, format: string, date: Date = new Date()): string {
  const ext = EXT[format] || 'txt';
  const stamp = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}_${pad2(date.getHours())}${pad2(date.getMinutes())}`;
  return `${slugForFilename(label)}_${stamp}.${ext}`;
}

export const EXPORT_CONTENT_TYPES: Record<string, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};
