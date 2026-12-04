import { route } from '@/lib/v2/guard';
import { setClientMfa } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

// { phone: '+1…' } turns 2FA on (or changes the number); { phone: null } turns it off.
export const PUT = route(['admin'], ({ viewer, body, params, meta }) => setClientMfa(viewer, decodeURIComponent(params.id), body, meta));
