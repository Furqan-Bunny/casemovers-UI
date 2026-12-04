import { route } from '@/lib/v2/guard';
import { getSecurityPolicy, saveSecurityPolicy } from '@/lib/v2/repo/settings';

export const dynamic = 'force-dynamic';

// Admin security policy (system_settings.admin_security_policy). Admin only; every field is range-checked.
export const GET = route(['admin'], ({ viewer }) => getSecurityPolicy(viewer));
export const PUT = route(['admin'], ({ viewer, body, meta }) => saveSecurityPolicy(viewer, body, meta));
