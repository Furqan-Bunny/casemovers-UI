import { route } from '@/lib/v2/guard';
import { setMfa } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// { enabled, phone? } -> stores mfa_enabled / mfa_phone. No SMS is sent from the new UI.
export const PUT = route('any', ({ viewer, body, meta }) => setMfa(viewer, body, meta));
