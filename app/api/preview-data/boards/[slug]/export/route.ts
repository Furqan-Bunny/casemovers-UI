import { route } from '@/lib/v2/guard';
import { exportBoard } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export const POST = route([...ROLES], ({ viewer, body, params, meta }) => exportBoard(viewer, decodeURIComponent(params.slug), body, meta));
