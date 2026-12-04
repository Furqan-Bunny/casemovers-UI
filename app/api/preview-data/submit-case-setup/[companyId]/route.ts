import { route } from '@/lib/v2/guard';
import { saveRouting } from '@/lib/v2/repo/submit-case-setup';

export const dynamic = 'force-dynamic';

// PATCH { pageEnabled, routing } saves a company's Submit case page switch and routing.
export const PATCH = route(['admin'], ({ viewer, body, params, meta }) => saveRouting(viewer, decodeURIComponent(params.companyId), body, meta));
