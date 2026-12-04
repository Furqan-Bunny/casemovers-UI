import { route } from '@/lib/v2/guard';
import { deleteUpdate } from '@/lib/v2/repo/updates';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

// Only the author can delete their own update or reply.
export const DELETE = route([...ROLES], ({ viewer, params, meta }) => deleteUpdate(viewer, decodeURIComponent(params.id), meta));
