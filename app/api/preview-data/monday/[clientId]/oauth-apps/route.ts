import { route } from '@/lib/v2/guard';
import { saveOAuthApp } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

export const POST = route(['admin'], ({ viewer, body, params, meta }) => saveOAuthApp(viewer, decodeURIComponent(params.clientId), null, body, meta));
