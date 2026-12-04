import { route } from '@/lib/v2/guard';
import { loadAccount, updateProfile } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

export const GET = route('any', ({ viewer }) => loadAccount(viewer));
// { name?, phone?, location?, department?, area?, bar? } on the viewer's own row
export const PATCH = route('any', ({ viewer, body, meta }) => updateProfile(viewer, body, meta));
