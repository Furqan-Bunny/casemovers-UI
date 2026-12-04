import { route } from '@/lib/v2/guard';
import { deleteAdmin, updateAdmin } from '@/lib/v2/repo/admins';

export const dynamic = 'force-dynamic';

export const PATCH = route(['admin'], ({ viewer, body, params, meta }) => updateAdmin(viewer, decodeURIComponent(params.id), body, meta));
export const DELETE = route(['admin'], ({ viewer, params, meta }) => deleteAdmin(viewer, decodeURIComponent(params.id), meta));
