import { route } from '@/lib/v2/guard';
import { saveSubmitForm } from '@/lib/v2/repo/submit-case-setup';

export const dynamic = 'force-dynamic';

// PUT { enabled, template, fields } saves the company's Submit case form for one practice.
export const PUT = route(['admin'], ({ viewer, body, params, meta }) =>
  saveSubmitForm(viewer, decodeURIComponent(params.companyId), decodeURIComponent(params.clientId), body, meta));
