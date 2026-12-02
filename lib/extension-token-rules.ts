/**
 * Pure rules for refusing a signed extension JWT whose account was disabled, removed or
 * had its password changed after the token was issued (worklist F-14 / F-43).
 *
 * The extension's 24-hour JWT carries ids, not state, so the account document is read
 * again on each request (lib/extension-token-revocation.ts does the lookup and a short
 * cache). Pure so the decision is unit-tested (tests/extension-token-rules.test.ts).
 */

/** Where the account behind a token is stored. */
export type AccountLookup =
  | { kind: 'doc'; collection: string; id: string }
  | { kind: 'byUserId'; collections: string[]; userId: string };

export interface TokenClaims {
  uid?: unknown;
  email?: unknown;
  role?: unknown;
  internalUserId?: unknown;
  externalUserId?: unknown;
  clientId?: unknown;
  iat?: unknown;
}

/** The account fields the decision reads. Timestamps already converted to ms. */
export interface AccountState {
  status?: string;
  isActive?: boolean;
  extensionAccess?: boolean;
  passwordChangedAtMs?: number | null;
  tokensRevokedAtMs?: number | null;
  revokedAtMs?: number | null;
}

export type TokenRevokedReason =
  | 'account_not_found'
  | 'account_inactive'
  | 'extension_access_disabled'
  | 'token_predates_credential_change'
  | 'token_missing_iat';

const BLOCKED_STATUSES = new Set(['revoked', 'expired', 'inactive', 'disabled', 'suspended', 'deactivated']);

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Firestore Timestamp | Date | ISO string | ms number → ms, or null. */
export function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof (value as any).toMillis === 'function') {
    const ms = (value as any).toMillis();
    return typeof ms === 'number' && isFinite(ms) ? ms : null;
  }
  if (value instanceof Date) return isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === 'number') return isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const ms = Date.parse(value);
    return isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * The decision-relevant fields of a stored account document. `isActive` is only
 * meaningful on `admins` (the admin login requires it); user and practice documents
 * use `status`, so a stray `isActive` there is ignored rather than locking a user out.
 */
export function accountStateFromDoc(
  data: Record<string, any> | null | undefined,
  collection?: string
): AccountState | null {
  if (!data) return null;
  return {
    status: typeof data.status === 'string' ? data.status : undefined,
    isActive: collection === 'admins' && typeof data.isActive === 'boolean' ? data.isActive : undefined,
    extensionAccess: typeof data.extensionAccess === 'boolean' ? data.extensionAccess : undefined,
    passwordChangedAtMs: toMillis(data.passwordChangedAt),
    tokensRevokedAtMs: toMillis(data.tokensRevokedAt),
    revokedAtMs: toMillis(data.revokedAt),
  };
}

/**
 * Which account a token belongs to, from the ids the login routes put in it
 * (extension/auth/login, /sso). null = a principal with no portal account document
 * (e.g. a plain Firebase `users` profile): nothing to re-check, so it is allowed as
 * before.
 */
export function accountLookupForToken(claims: TokenClaims): AccountLookup | null {
  const role = str(claims.role);
  const internalUserId = str(claims.internalUserId);
  const externalUserId = str(claims.externalUserId);
  const clientId = str(claims.clientId);
  const uid = str(claims.uid);
  const email = str(claims.email);

  if (role === 'super_admin') return email ? { kind: 'doc', collection: 'admins', id: email } : null;
  if (internalUserId) return { kind: 'doc', collection: 'internalUsers', id: internalUserId };
  if (externalUserId) return { kind: 'doc', collection: 'externalUsers', id: externalUserId };
  if (role === 'internal') return uid ? { kind: 'byUserId', collections: ['internalUsers'], userId: uid } : null;
  // SSO tokens for external users and attorneys carry only the Firebase uid.
  if (role === 'external_user') {
    return uid ? { kind: 'byUserId', collections: ['externalUsers', 'attorneys'], userId: uid } : null;
  }
  if (role === 'medical_practice' && clientId) return { kind: 'doc', collection: 'clients', id: clientId };
  return null;
}

/**
 * Why the token must be refused, or null when it may be used. `account` null means the
 * lookup found no document: the account was deleted, so the token is refused.
 *
 * Cut-off: the latest of passwordChangedAt, tokensRevokedAt and revokedAt (written by every
 * lock/revoke route), so a lock followed by an unlock does not revive older tokens. JWT
 * `iat` is whole seconds, so a token issued in the same second as the change is kept
 * (otherwise a token minted right after a password change would be refused).
 */
export function tokenRevokedReason(account: AccountState | null, iat: unknown): TokenRevokedReason | null {
  if (!account) return 'account_not_found';
  if (BLOCKED_STATUSES.has(String(account.status || '').toLowerCase())) return 'account_inactive';
  if (account.isActive === false) return 'account_inactive';
  if (account.extensionAccess === false) return 'extension_access_disabled';

  const cutoffMs = Math.max(
    account.passwordChangedAtMs || 0,
    account.tokensRevokedAtMs || 0,
    account.revokedAtMs || 0
  );
  if (cutoffMs > 0) {
    if (typeof iat !== 'number' || !isFinite(iat)) return 'token_missing_iat';
    if (iat < Math.floor(cutoffMs / 1000)) return 'token_predates_credential_change';
  }
  return null;
}
