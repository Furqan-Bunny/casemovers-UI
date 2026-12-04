import { route } from '@/lib/v2/guard';
import { listNotifications } from '@/lib/v2/repo/notifications';

export const dynamic = 'force-dynamic';

export const GET = route('any', ({ viewer }) => listNotifications(viewer));
