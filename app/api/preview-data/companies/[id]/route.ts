import { route } from '@/lib/v2/guard';
import { deleteCompany, updateCompany } from '@/lib/v2/repo/companies';

export const dynamic = 'force-dynamic';

// { action, ... } — suspend, activate, revoke, restore, resend, mfa, practices, submit_case, set_admin
export const PATCH = route(['admin', 'medical'], ({ viewer, body, params, meta }) => updateCompany(viewer, decodeURIComponent(params.id), body, meta));
export const DELETE = route(['admin', 'medical'], ({ viewer, params, meta }) => deleteCompany(viewer, decodeURIComponent(params.id), meta));
