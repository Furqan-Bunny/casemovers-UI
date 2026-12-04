import { route } from '@/lib/v2/guard';
import { listUpdates, postUpdate } from '@/lib/v2/repo/updates';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export const GET = route([...ROLES], ({ req, viewer, meta }) => listUpdates(viewer, new URL(req.url).searchParams.get('itemId') || '', meta));
// { itemId, body } posts an update; { parentId, body } replies to one.
export const POST = route([...ROLES], ({ viewer, body, meta }) => postUpdate(viewer, body, meta));
