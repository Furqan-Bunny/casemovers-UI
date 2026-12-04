import { route } from '@/lib/v2/guard';
import { restoreVersion } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

// { version } -> republished as a new version with restored_from
export const POST = route(['admin'], ({ viewer, body, params, meta }) => restoreVersion(viewer, decodeURIComponent(params.id), body, meta));
