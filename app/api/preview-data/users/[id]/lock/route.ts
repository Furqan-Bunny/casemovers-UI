import { bad, route } from '@/lib/v2/guard';
import { parseAccountKind, setLock } from '@/lib/v2/repo/locks';

export const dynamic = 'force-dynamic';

// { type: admin|practice|internal|external|attorney, lock: boolean, reason? } — lock or unlock an account.
// Admins: any account. Practices: their own internal staff only (checked in setLock).
export const POST = route(['admin', 'medical'], ({ viewer, body, params, meta }) => {
  if (typeof body?.lock !== 'boolean') throw bad('Say whether to lock or unlock.');
  return setLock(viewer, parseAccountKind(body.type), decodeURIComponent(params.id), body.lock, body.reason, meta);
});
