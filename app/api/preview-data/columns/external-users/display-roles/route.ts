import { route } from '@/lib/v2/guard';
import { displayRoles } from '@/lib/v2/repo/columns';

export const dynamic = 'force-dynamic';

// GET ?clientId= -> { displayRoles } (custom external-user roles of the practice), the shape the
// dashboard builder's "Other" sub-role picker expects from /api/admin/external-users/display-roles.
export const GET = route(['admin', 'medical'], ({ req, viewer }) => displayRoles(viewer, new URL(req.url).searchParams.get('clientId')));
