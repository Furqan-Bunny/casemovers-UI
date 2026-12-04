import { route } from '@/lib/v2/guard';
import { deleteDashboard, setDashboardActive, updateDashboard } from '@/lib/v2/repo/dashboards';

export const dynamic = 'force-dynamic';

const id = (p: Record<string, string>) => decodeURIComponent(p.id);

// PUT { clientId, form } saves the builder; PATCH { clientId, active } toggles; DELETE ?client=<clientId>.
export const PUT = route(['admin', 'medical'], ({ viewer, body, params, meta }) => updateDashboard(viewer, id(params), body, meta));
export const PATCH = route(['admin', 'medical'], ({ viewer, body, params, meta }) => setDashboardActive(viewer, id(params), body, meta));
export const DELETE = route(['admin', 'medical'], ({ req, viewer, params, meta }) =>
  deleteDashboard(viewer, id(params), new URL(req.url).searchParams.get('client'), meta));
