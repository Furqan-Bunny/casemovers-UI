import { route } from '@/lib/v2/guard';
import { inviteCompany } from '@/lib/v2/repo/companies';

export const dynamic = 'force-dynamic';

// Invite (create) an external company, optionally with its admin. Returns the admin's one-time temporary password.
export const POST = route(['admin', 'medical'], ({ viewer, body, meta }) => inviteCompany(viewer, body, meta));
