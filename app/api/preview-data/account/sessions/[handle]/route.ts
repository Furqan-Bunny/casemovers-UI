import { route } from '@/lib/v2/guard';
import { revokeSession } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// handle = last 6 characters of one of the viewer's own session ids (full ids never reach the browser)
export const DELETE = route('any', ({ viewer, params, meta }) => revokeSession(viewer, String(params.handle || ''), meta));
