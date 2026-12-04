import { route } from '@/lib/v2/guard';
import { publishVersion } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

// { json: string, notes?, minExt? } -> new version (latest + 1)
export const POST = route(['admin'], ({ viewer, body, params, meta }) => publishVersion(viewer, decodeURIComponent(params.id), body, meta));
