import { route } from '@/lib/v2/guard';
import { bulkUsers } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

// { action, targets: [{ id, type, name }], ... } — mfa_on, mfa_off, revoke, resend, practice_add, practice_remove, assign_dashboard
export const POST = route(['admin', 'medical'], ({ viewer, body, meta }) => bulkUsers(viewer, body, meta));
