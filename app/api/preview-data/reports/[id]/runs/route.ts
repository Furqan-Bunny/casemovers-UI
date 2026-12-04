import { route } from '@/lib/v2/guard';
import { runReport } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

// POST runs the report on the AWS data, records a manual "Run now" (status 'downloaded') with the real
// row count, and returns the result.
export const POST = route(['admin', 'medical'], ({ viewer, body, params, meta }) => runReport(viewer, decodeURIComponent(params.id), body, meta));
