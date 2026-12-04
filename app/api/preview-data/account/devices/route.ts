import { route } from '@/lib/v2/guard';
import { removeDevice } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// Forget all of the viewer's trusted devices.
export const DELETE = route('any', ({ viewer, meta }) => removeDevice(viewer, null, meta));
