import { route } from '@/lib/v2/guard';
import { deleteUser, updateUser, userActivity } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

const typeOf = (req: Request) => new URL(req.url).searchParams.get('type');

// Recent activity for the user drawer. ?type=internal|external|attorney
export const GET = route(['admin', 'medical'], ({ req, viewer, params }) => userActivity(viewer, typeOf(req), decodeURIComponent(params.id)));
// { type, action, ... } — revoke, restore, resend, reset_password, mfa, practices, role, mpa, extension, remove_custom, move_internal
export const PATCH = route(['admin', 'medical', 'company-admin'], ({ viewer, body, params, meta }) => updateUser(viewer, body?.type, decodeURIComponent(params.id), body, meta));
// ?type=internal|external|attorney — delete the user, or cancel a pending invitation
export const DELETE = route(['admin', 'medical', 'company-admin'], ({ req, viewer, params, meta }) => deleteUser(viewer, typeOf(req), decodeURIComponent(params.id), meta));
