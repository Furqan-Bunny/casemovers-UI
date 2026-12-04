import { route } from '@/lib/v2/guard';
import { reportResult } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

// GET runs a saved report on the AWS data and returns every row (result dialog, CSV). Nothing is recorded.
export const GET = route(['admin', 'medical'], ({ viewer, params }) => reportResult(viewer, decodeURIComponent(params.id)));
