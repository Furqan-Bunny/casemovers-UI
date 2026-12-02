/**
 * Who an extension token is allowed to become in the portal.
 *
 * /api/extension/auth/portal-login turns an extension token into a portal session.
 * The request body also carries `email`, `isAdmin` and `user`, but those are written by
 * whoever sends the request, so they must never decide whose session is created or
 * whether it is an admin one. Everything here is read from the token's own claims,
 * which the server signed at sign-in.
 *
 * Pure (no server imports) so it can be unit tested.
 */

export interface PortalLoginIdentity {
  /** The signed-in user's email, from the token. */
  email: string;
  /** True only for a token the portal issued to a super admin. */
  isAdmin: boolean;
}

/** Returns null when the token carries no usable identity. */
export function identityFromExtensionToken(decoded: unknown): PortalLoginIdentity | null {
  if (!decoded || typeof decoded !== 'object') return null;
  const claims = decoded as Record<string, unknown>;

  const email = typeof claims.email === 'string' ? claims.email.trim() : '';
  if (!email) return null;

  return { email, isAdmin: claims.role === 'super_admin' };
}
