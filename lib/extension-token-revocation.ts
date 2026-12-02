/**
 * Re-check the account behind a signed extension JWT (worklist F-14 / F-43).
 *
 * Used by withAuth (every /api/extension/* bearer route), extension/auth/verify and
 * extension/auth/portal-login. Rules live in lib/extension-token-rules.ts.
 *
 * Cost: one document read per account (a `where userId ==` query only for SSO tokens
 * that carry no document id), cached in memory for CACHE_TTL_MS per server instance,
 * so a revoke, lock or password change takes effect within that time.
 *
 * Lookup errors fail closed: the extension routes behind this all read Firestore
 * themselves, so if Firestore cannot be reached they would fail anyway, and refusing
 * cannot let a revoked token through. Errors are not cached.
 */
import { adminDb } from './firebase-admin';
import {
  accountLookupForToken,
  accountStateFromDoc,
  tokenRevokedReason,
  type AccountLookup,
  type AccountState,
  type TokenClaims,
  type TokenRevokedReason,
} from './extension-token-rules';

const CACHE_TTL_MS = 30 * 1000;
const CACHE_MAX = 5000;
const cache = new Map<string, { at: number; account: AccountState | null }>();

function cacheKey(lookup: AccountLookup): string {
  return lookup.kind === 'doc'
    ? `doc:${lookup.collection}/${lookup.id}`
    : `uid:${lookup.collections.join(',')}/${lookup.userId}`;
}

async function loadAccount(lookup: AccountLookup): Promise<AccountState | null> {
  if (lookup.kind === 'doc') {
    // A document id cannot contain '/'; anything else is not an account we know.
    if (!lookup.id || lookup.id.includes('/')) return null;
    const doc = await adminDb.collection(lookup.collection).doc(lookup.id).get();
    return doc.exists ? accountStateFromDoc(doc.data(), lookup.collection) : null;
  }
  for (const collection of lookup.collections) {
    const snap = await adminDb.collection(collection).where('userId', '==', lookup.userId).limit(1).get();
    if (!snap.empty) return accountStateFromDoc(snap.docs[0].data(), collection);
  }
  return null;
}

/**
 * Why this verified token must be refused, or null when it may be used.
 * `decoded` is the payload returned by jwt.verify.
 */
export async function extensionTokenRevokedReason(
  decoded: TokenClaims
): Promise<TokenRevokedReason | 'lookup_failed' | null> {
  const lookup = accountLookupForToken(decoded);
  if (!lookup) return null;

  const key = cacheKey(lookup);
  const now = Date.now();
  const hit = cache.get(key);
  let account: AccountState | null;
  if (hit && now - hit.at < CACHE_TTL_MS) {
    account = hit.account;
  } else {
    try {
      account = await loadAccount(lookup);
    } catch {
      console.error('[extension-token] account lookup failed');
      return 'lookup_failed';
    }
    if (cache.size >= CACHE_MAX) {
      for (const [k, v] of Array.from(cache.entries())) {
        if (now - v.at >= CACHE_TTL_MS) cache.delete(k);
      }
      if (cache.size >= CACHE_MAX) cache.clear();
    }
    cache.set(key, { at: now, account });
  }

  return tokenRevokedReason(account, decoded.iat);
}
