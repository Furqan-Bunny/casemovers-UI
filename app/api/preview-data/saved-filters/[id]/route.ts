import { route } from '@/lib/v2/guard';
import { deleteSavedFilter, updateSavedFilter } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export const PATCH = route([...ROLES], async ({ viewer, body, params, meta }) => ({ filter: await updateSavedFilter(viewer, decodeURIComponent(params.id), body, meta) }));
export const DELETE = route([...ROLES], ({ viewer, params, meta }) => deleteSavedFilter(viewer, decodeURIComponent(params.id), meta));
