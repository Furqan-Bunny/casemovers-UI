import { route } from '@/lib/v2/guard';
import { deleteOAuthApp, saveOAuthApp } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

export const PATCH = route(['admin'], ({ viewer, body, params, meta }) => saveOAuthApp(viewer, decodeURIComponent(params.clientId), decodeURIComponent(params.appId), body, meta));
export const DELETE = route(['admin'], ({ viewer, params, meta }) => deleteOAuthApp(viewer, decodeURIComponent(params.clientId), decodeURIComponent(params.appId), meta));
