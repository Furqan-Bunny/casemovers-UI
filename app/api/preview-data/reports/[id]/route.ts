import { route } from '@/lib/v2/guard';
import { deleteReport, setReportActive, updateReport } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

const id = (p: Record<string, string>) => decodeURIComponent(p.id);

// PUT { report } saves the builder; PATCH { active } toggles; DELETE removes (run history is kept).
export const PUT = route(['admin', 'medical'], ({ viewer, body, params, meta }) => updateReport(viewer, id(params), body, meta));
export const PATCH = route(['admin', 'medical'], ({ viewer, body, params, meta }) => setReportActive(viewer, id(params), body, meta));
export const DELETE = route(['admin', 'medical'], ({ viewer, params, meta }) => deleteReport(viewer, id(params), meta));
