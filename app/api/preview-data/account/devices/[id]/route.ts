import { route } from '@/lib/v2/guard';
import { removeDevice } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

export const DELETE = route('any', ({ viewer, params, meta }) => removeDevice(viewer, decodeURIComponent(params.id), meta));
