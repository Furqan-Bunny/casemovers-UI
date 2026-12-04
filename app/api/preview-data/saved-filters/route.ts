import { route } from '@/lib/v2/guard';
import { createSavedFilter, listSavedFilters } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export const GET = route([...ROLES], async ({ req, viewer }) => ({ filters: await listSavedFilters(viewer, new URL(req.url).searchParams.get('board') || '') }));
export const POST = route([...ROLES], ({ viewer, body, meta }) => createSavedFilter(viewer, body, meta));
