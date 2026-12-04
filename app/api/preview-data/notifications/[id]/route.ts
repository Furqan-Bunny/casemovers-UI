import { route } from '@/lib/v2/guard';
import { markRead } from '@/lib/v2/repo/notifications';

export const dynamic = 'force-dynamic';

// Mark one of the viewer's own notifications as read. Body: {}
export const PATCH = route('any', ({ viewer, params, meta }) => markRead(viewer, decodeURIComponent(params.id), meta));
