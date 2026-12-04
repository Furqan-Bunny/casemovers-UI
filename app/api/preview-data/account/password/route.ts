import { route } from '@/lib/v2/guard';
import { changePassword } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// { current, next } -> verifies current, rejects the last 5, ends the viewer's other sessions
export const POST = route('any', ({ viewer, body, meta }) => changePassword(viewer, body, meta));
