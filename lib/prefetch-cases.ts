/**
 * Frontend pre-fetch for attorney dashboard cases.
 * Starts fetching as soon as attorney layout mounts, so data is ready
 * in sessionStorage when the dashboard page renders.
 * Deduplicates requests - only one in-flight fetch at a time.
 */

const CACHE_KEY = 'attorney_dashboard_cases';
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

let fetchPromise: Promise<void> | null = null;

export function prefetchAttorneyCases() {
  if (typeof window === 'undefined') return;

  // Check if already cached and fresh
  try {
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      const { timestamp } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_TTL) return; // Still fresh
    }
  } catch {}

  // Deduplicate - only one fetch at a time
  if (fetchPromise) return;

  fetchPromise = fetch('/api/stakeholder/boards/case-management?mergeAll=true', {
    credentials: 'include'
  })
    .then(res => res.ok ? res.json() : null)
    .then(data => {
      if (data) {
        const items = data.board?.items || [];
        const total = data.board?.totalItems || 0;
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({
            items,
            total,
            timestamp: Date.now()
          }));
        } catch {}
      }
    })
    .catch(() => {})
    .finally(() => { fetchPromise = null; });
}
