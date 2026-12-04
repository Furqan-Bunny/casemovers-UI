// Item names of a linked board, for relation-column filter values in the dashboard builder (live mode).
import { q } from '@/lib/v2/db';
import { bad, clientScope, forbidden, route } from '@/lib/v2/guard';

export const dynamic = 'force-dynamic';

export const GET = route(['admin', 'medical'], async ({ req, viewer }) => {
  const u = new URL(req.url);
  const clientId = u.searchParams.get('clientId') || '';
  const boardId = u.searchParams.get('boardId') || '';
  if (!clientId || !/^\d{1,20}$/.test(boardId)) throw bad('clientId and boardId are required.');
  const scope = clientScope(viewer);
  if (scope && !scope.includes(clientId)) throw forbidden();
  const rows = await q<{ name: string }>(
    `SELECT DISTINCT item_name AS name FROM synced_board_items WHERE client_id = $1 AND board_id = $2 AND item_name IS NOT NULL ORDER BY 1 LIMIT 2000`,
    [clientId, boardId]);
  return { names: rows.map(r => r.name) };
});
