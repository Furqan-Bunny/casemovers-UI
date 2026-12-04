import { route } from '@/lib/v2/guard';
import { saveApiKey } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

// Write-only: the key is stored encrypted and never returned.
export const PUT = route(['admin'], ({ viewer, body, params, meta }) => saveApiKey(viewer, decodeURIComponent(params.clientId), body, meta));
