/**
 * Status of an existing portal user as the admin user lists show it. A 'pending' user whose
 * invitation token lapsed before they ever logged in is 'expired'; a 'pending' user who has
 * already onboarded is really 'active' (stale field). Mirrors admin/external-users/all.
 */
export function effectiveInviteStatus(data: any): string {
  const status = String(data?.status || '');
  if (status !== 'pending') return status;
  const hasOnboarded = Boolean(
    data.passwordHash || data.firstLoginAt || data.lastPortalAccessAt || (data.loginCount && data.loginCount > 0)
  );
  if (hasOnboarded) return 'active';
  if (data.tokenExpiresAt) {
    const expiry = data.tokenExpiresAt.toDate ? data.tokenExpiresAt.toDate() : new Date(data.tokenExpiresAt);
    if (expiry < new Date()) return 'expired';
  }
  return 'pending';
}

/** Payload describing an already-existing user, returned with "already exists" errors so
 * the invite forms can offer to resend that user's invitation instead. */
export function existingUserPayload(type: 'external' | 'attorney', doc: FirebaseFirestore.DocumentSnapshot, clientId?: string) {
  const data: any = doc.data() || {};
  return {
    type,
    id: doc.id,
    name: data.name || '',
    email: data.email || '',
    status: effectiveInviteStatus(data),
    clientId: clientId || data.clientId || null,
  };
}
