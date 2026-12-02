/**
 * Sum comma-separated numeric values in a column cell.
 * Returns the original value unchanged if the column isn't in sumColumns
 * or if the value doesn't contain multiple numeric parts.
 */
export function sumCommaValues(value: string, columnId: string, sumColumns: string[]): string {
  if (!sumColumns.includes(columnId)) return value;
  if (!value || !value.includes(',')) return value;

  const parts = value.split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v));
  if (parts.length <= 1) return value;

  const sum = parts.reduce((a, b) => a + b, 0);
  return sum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
