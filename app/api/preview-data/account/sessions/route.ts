import { route } from '@/lib/v2/guard';
import { listSessions, revokeOtherSessions } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

export const GET = route('any', ({ viewer }) => listSessions(viewer));
// Sign out every other session of the viewer (this one stays).
export const DELETE = route('any', ({ viewer, meta }) => revokeOtherSessions(viewer, meta));
