import { route } from '@/lib/v2/guard';
import { refreshBoards } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

export const POST = route(['admin'], ({ viewer, params, meta }) => refreshBoards(viewer, decodeURIComponent(params.clientId), meta));
