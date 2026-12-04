import { route } from '@/lib/v2/guard';
import { updateNotificationPrefs } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// { prefs: { weekly: {email, app}, ... } } -> extra.notificationPrefs on the viewer's own row
export const PUT = route('any', ({ viewer, body, meta }) => updateNotificationPrefs(viewer, body, meta));
