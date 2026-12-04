import { route } from '@/lib/v2/guard';
import { linkedBoardColumns } from '@/lib/v2/repo/columns';

export const dynamic = 'force-dynamic';

// POST { clientId, boardIds[] } -> { columns: { [boardId]: { boardName, columns[] } } }.
// Same shape as the portal's /api/admin/monday/columns, which the dashboard builder calls for linked
// boards (board relations / mirrors). Read from boards + board_columns; scoped to the practice's boards.
export const POST = route(['admin', 'medical'], ({ viewer, body }) => linkedBoardColumns(viewer, body));
