import { route } from '@/lib/v2/guard';
import { setCompanyTemplate } from '@/lib/v2/repo/templates';

export const dynamic = 'force-dynamic';

// PATCH { mode: 'link' | 'detach' } links a company to the template or gives it its own copy.
export const PATCH = route(['admin'], ({ viewer, body, params, meta }) =>
  setCompanyTemplate(viewer, decodeURIComponent(params.id), decodeURIComponent(params.companyId), body, meta));
