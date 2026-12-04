import { route } from '@/lib/v2/guard';
import { deleteFile, downloadUrl } from '@/lib/v2/repo/files';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

// GET: a presigned download URL (5 minutes). ?inline=1 opens it in the browser instead of downloading.
export const GET = route([...ROLES], ({ req, viewer, params, meta }) =>
  downloadUrl(viewer, decodeURIComponent(params.fileId), new URL(req.url).searchParams.get('inline') === '1', meta));
export const DELETE = route([...ROLES], ({ viewer, params, meta }) => deleteFile(viewer, decodeURIComponent(params.fileId), meta));
