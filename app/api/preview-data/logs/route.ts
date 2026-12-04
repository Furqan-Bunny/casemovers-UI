import { route } from '@/lib/v2/guard';
import { parseFilters, queryLogs } from '@/lib/v2/repo/logs';

export const dynamic = 'force-dynamic';

// GET /api/preview-data/logs?from&to&user&category&practice&result&search&source&page&pageSize&hourly=1
export const GET = route(['admin', 'medical'], ({ req, viewer }) => {
  const sp = new URL(req.url).searchParams;
  return queryLogs(viewer, { ...parseFilters(sp), hourly: sp.get('hourly') === '1' });
});
