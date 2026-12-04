import { route } from '@/lib/v2/guard';
import { createReport, loadAllReports } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

// GET: admin report tracking (all practices). POST { clientId, report } creates; POST { clientId, duplicateOf } copies.
export const GET = route(['admin'], ({ viewer }) => loadAllReports(viewer).then(rows => ({ rows })));
export const POST = route(['admin', 'medical'], ({ viewer, body, meta }) => createReport(viewer, body, meta));
