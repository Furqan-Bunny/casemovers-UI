import { route } from '@/lib/v2/guard';
import { inviteUser } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

// Invite an internal user, external user or attorney. Returns the one-time temporary password.
export const POST = route(['admin', 'medical', 'company-admin'], ({ viewer, body, meta }) => inviteUser(viewer, body, meta));
