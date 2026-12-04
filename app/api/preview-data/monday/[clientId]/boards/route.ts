import { route } from '@/lib/v2/guard';
import { saveBoards } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

// { selected: { [boardId]: purposeLabel } }
export const PUT = route(['admin'], ({ viewer, body, params, meta }) => saveBoards(viewer, decodeURIComponent(params.clientId), body, meta));
