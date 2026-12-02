// Build a condensed page list for a pager: first & last pages, the current page ±`delta`,
// and an ellipsis token ('…') wherever pages are skipped. Prevents the cramped/overflowing
// "every page number" pager on boards with many pages.
//   getPaginationRange(6, 20) -> [1, '…', 5, 6, 7, '…', 20]
export function getPaginationRange(
  current: number,
  total: number,
  delta = 1
): (number | '…')[] {
  if (total <= 1) return total === 1 ? [1] : [];

  const pages: number[] = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || (i >= current - delta && i <= current + delta)) {
      pages.push(i);
    }
  }

  const out: (number | '…')[] = [];
  let prev: number | undefined;
  for (const p of pages) {
    if (prev !== undefined) {
      if (p - prev === 2) out.push(prev + 1);       // single gap -> show the number
      else if (p - prev > 2) out.push('…');         // bigger gap -> ellipsis
    }
    out.push(p);
    prev = p;
  }
  return out;
}
