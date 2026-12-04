import { route } from '@/lib/v2/guard';
import { downloadVersion } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

// The parsed JSON of one version (the gzip never leaves the server).
export const GET = route(['admin'], ({ viewer, params, meta }) => downloadVersion(viewer, decodeURIComponent(params.id), Number(params.version), meta));
