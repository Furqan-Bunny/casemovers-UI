import { route } from '@/lib/v2/guard';
import { createDashboard } from '@/lib/v2/repo/dashboards';

export const dynamic = 'force-dynamic';

// POST { clientId, form } creates; POST { clientId, duplicateOf } copies an existing dashboard.
export const POST = route(['admin', 'medical'], ({ viewer, body, meta }) => createDashboard(viewer, body, meta));
