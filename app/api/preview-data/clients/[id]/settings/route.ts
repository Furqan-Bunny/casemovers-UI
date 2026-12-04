import { route } from '@/lib/v2/guard';
import { saveClientSettings } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

export const PUT = route(['admin'], ({ viewer, body, params, meta }) => saveClientSettings(viewer, decodeURIComponent(params.id), body, meta));
