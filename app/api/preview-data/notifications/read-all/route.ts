import { route } from '@/lib/v2/guard';
import { markAllRead } from '@/lib/v2/repo/notifications';

export const dynamic = 'force-dynamic';

// Body: {}
export const POST = route('any', ({ viewer, meta }) => markAllRead(viewer, meta));
