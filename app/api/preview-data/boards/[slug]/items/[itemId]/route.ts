import { route } from '@/lib/v2/guard';
import { updateItem } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export const PATCH = route([...ROLES], ({ viewer, body, params, meta }) =>
  updateItem(viewer, decodeURIComponent(params.slug), decodeURIComponent(params.itemId), body, meta));
