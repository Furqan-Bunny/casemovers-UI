/**
 * Per-client Monday.com OAuth app credentials.
 *
 * Stored at `clients/{clientId}.mondayConfig.oauthApps[]`, keyed by `appId`.
 * The extension already matches its local environments by Monday appId
 * (getEnvironmentByAppId / _restoreEnvsAndRouting), so appId is the join key
 * here too — no translation layer.
 *
 * WHY THIS EXISTS: the extension runs per-user Monday OAuth, and the token
 * exchange needs the app's client_secret. Shipping that secret inside the
 * bundled config files is not an option (they live in git), so every end user
 * was being prompted for a Client ID + Secret they don't have. With the secret
 * stored here, the extension holds only non-secret fields and posts the
 * authorization code to /api/extension/monday-auth, which redeems it.
 *
 * `clientSecret` is encrypted at rest with the same AES-256-CBC helper and
 * ENCRYPTION_KEY used for `mondayConfig.apiKey`, and is NEVER returned to a
 * client. Only `getOAuthAppWithSecret` decrypts it, and only server-side.
 *
 * Distinct from `mondayConfig.apiKey`, which is the "guest account" model
 * (one shared account key proxied through /api/extension/monday/proxy).
 */

import { adminDb } from './firebase-admin';
import { encryptApiKey, decryptApiKey } from './decrypt-api-key';
import { isMondayOAuthUrl, isSafeDocId } from './monday-oauth-app-validation';

export const DEFAULT_AUTH_URL = 'https://auth.monday.com/oauth2/authorize';
export const DEFAULT_TOKEN_URL = 'https://auth.monday.com/oauth2/token';

/** What the extension is allowed to see. Deliberately has no clientSecret. */
export interface MondayOAuthAppPublic {
  appId: string;
  name: string;
  clientId: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  redirectUris: string[];
  isDefault: boolean;
  /** True when a secret is on file, so the extension can skip its credential prompt. */
  hasSecret: boolean;
}

/** Raw Firestore shape. `clientSecret` is the encrypted ciphertext. */
interface StoredOAuthApp {
  appId?: string;
  name?: string;
  clientId?: string;
  clientSecret?: string;
  authUrl?: string;
  tokenUrl?: string;
  scopes?: string[];
  redirectUris?: string[];
  isDefault?: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export interface OAuthAppInput {
  appId: string;
  name?: string;
  clientId: string;
  /** Plaintext. Omit to leave an existing secret untouched. */
  clientSecret?: string;
  authUrl?: string;
  tokenUrl?: string;
  scopes?: string[];
  redirectUris?: string[];
  isDefault?: boolean;
}

/**
 * Every clientId this user may act for. Mirrors the allow-set in
 * /api/extension/monday/proxy so both routes agree on tenancy.
 */
export function allowedClientIds(user?: {
  clientId?: string;
  clientIds?: string[];
  clients?: Array<{ clientId: string }>;
}): Set<string> {
  return new Set<string>([
    ...(user?.clientId ? [user.clientId] : []),
    ...(Array.isArray(user?.clientIds) ? user!.clientIds! : []),
    ...(Array.isArray(user?.clients) ? user!.clients!.map((c) => c.clientId) : []),
  ]);
}

/**
 * Pick which client's credentials to use. A multi-client user may name one
 * explicitly, but only from their allowed set — without this check, a user of
 * client A could redeem codes using client B's secret.
 */
export function resolveClientId(
  user: Parameters<typeof allowedClientIds>[0],
  requested?: string | null
): { clientId: string } | { error: string; status: number } {
  const allowed = allowedClientIds(user);
  const want = requested ? String(requested) : '';

  if (want) {
    if (!allowed.has(want)) {
      return { error: 'Access denied: client not permitted for this user', status: 403 };
    }
    return { clientId: want };
  }

  const fallback = user?.clientId || (allowed.size > 0 ? Array.from(allowed)[0] : '');
  if (!fallback) {
    return { error: 'No client associated with this user', status: 403 };
  }
  return { clientId: fallback };
}

async function readApps(clientId: string): Promise<StoredOAuthApp[]> {
  if (!isSafeDocId(clientId)) return [];
  const doc = await adminDb.collection('clients').doc(clientId).get();
  if (!doc.exists) return [];
  const apps = doc.data()?.mondayConfig?.oauthApps;
  return Array.isArray(apps) ? (apps as StoredOAuthApp[]) : [];
}

function toPublic(app: StoredOAuthApp): MondayOAuthAppPublic {
  return {
    appId: String(app.appId || ''),
    name: app.name || `Monday App ${app.appId || ''}`.trim(),
    clientId: app.clientId || '',
    authUrl: app.authUrl || DEFAULT_AUTH_URL,
    tokenUrl: app.tokenUrl || DEFAULT_TOKEN_URL,
    scopes: Array.isArray(app.scopes) && app.scopes.length > 0 ? app.scopes : [],
    redirectUris: Array.isArray(app.redirectUris) ? app.redirectUris : [],
    isDefault: app.isDefault === true,
    hasSecret: !!app.clientSecret,
  };
}

/** Non-secret view of a client's OAuth apps. Safe to hand to the extension. */
export async function listOAuthApps(clientId: string): Promise<MondayOAuthAppPublic[]> {
  const apps = await readApps(clientId);
  return apps.filter((a) => a && a.appId).map(toPublic);
}

/**
 * One app WITH its decrypted secret. Server-side only — never serialize the
 * result to a response. Returns null when the app or its secret is absent so
 * callers can fall back rather than throw.
 */
export async function getOAuthAppWithSecret(
  clientId: string,
  appId: string
): Promise<{
  appId: string;
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
  redirectUris: string[];
} | null> {
  const apps = await readApps(clientId);
  const app = apps.find((a) => a && String(a.appId) === String(appId));
  if (!app || !app.clientId || !app.clientSecret) return null;

  let secret: string;
  try {
    secret = decryptApiKey(app.clientSecret);
  } catch (e) {
    console.error('[monday-oauth-apps] Failed to decrypt client secret for app', appId, e);
    return null;
  }

  return {
    appId: String(app.appId),
    clientId: app.clientId,
    clientSecret: secret,
    // The exchange POSTs the secret here, so a stored value that is not a Monday
    // address is ignored rather than trusted (the admin route also refuses to save one).
    tokenUrl: app.tokenUrl && isMondayOAuthUrl(app.tokenUrl) ? app.tokenUrl : DEFAULT_TOKEN_URL,
    redirectUris: Array.isArray(app.redirectUris) ? app.redirectUris : [],
  };
}

/**
 * Create or replace one app by appId. An omitted `clientSecret` preserves the
 * stored one, so an admin can rename an app or edit its redirect URLs without
 * re-entering the secret.
 */
export async function upsertOAuthApp(
  clientId: string,
  input: OAuthAppInput,
  actorEmail: string,
  options: { createOnly?: boolean } = {}
): Promise<{ success: boolean; error?: string; conflict?: boolean }> {
  if (!input?.appId) return { success: false, error: 'appId is required' };
  if (!input?.clientId) return { success: false, error: 'clientId is required' };
  if (!isSafeDocId(clientId)) return { success: false, error: 'Client not found' };

  const ref = adminDb.collection('clients').doc(clientId);

  // Read-modify-write of the whole array inside a transaction, so two admins
  // saving at once cannot drop each other's app (or secret).
  return adminDb.runTransaction(async (tx): Promise<{ success: boolean; error?: string; conflict?: boolean }> => {
    const doc = await tx.get(ref);
    if (!doc.exists) return { success: false, error: 'Client not found' };

    const apps = Array.isArray(doc.data()?.mondayConfig?.oauthApps)
      ? ([...doc.data()!.mondayConfig.oauthApps] as StoredOAuthApp[])
      : [];

    const idx = apps.findIndex((a) => a && String(a.appId) === String(input.appId));
    const existing = idx >= 0 ? apps[idx] : undefined;

    // "Add" must never silently replace an app that is already there (and its secret).
    if (existing && options.createOnly) {
      return {
        success: false,
        conflict: true,
        error: `Monday app ${input.appId} is already set up for this practice. Edit it instead.`,
      };
    }

    if (!existing && !input.clientSecret) {
      return { success: false, error: 'clientSecret is required for a new app' };
    }

    const next: StoredOAuthApp = {
      ...existing,
      appId: String(input.appId),
      name: input.name ?? existing?.name,
      clientId: input.clientId,
      clientSecret: input.clientSecret
        ? encryptApiKey(input.clientSecret)
        : existing?.clientSecret,
      authUrl: input.authUrl ?? existing?.authUrl ?? DEFAULT_AUTH_URL,
      tokenUrl: input.tokenUrl ?? existing?.tokenUrl ?? DEFAULT_TOKEN_URL,
      scopes: input.scopes ?? existing?.scopes ?? [],
      redirectUris: input.redirectUris ?? existing?.redirectUris ?? [],
      isDefault: input.isDefault ?? existing?.isDefault ?? false,
      updatedAt: new Date(),
      updatedBy: actorEmail,
    };

    // Firestore rejects `undefined` values (e.g. a new app saved without a name, or
    // without optional fields), so drop them rather than fail the whole save.
    for (const key of Object.keys(next) as (keyof StoredOAuthApp)[]) {
      if (next[key] === undefined) delete next[key];
    }

    if (idx >= 0) apps[idx] = next;
    else apps.push(next);

    // Exactly one default per client.
    if (next.isDefault) {
      for (const app of apps) {
        if (app !== next) app.isDefault = false;
      }
    }

    tx.update(ref, {
      'mondayConfig.oauthApps': apps,
      'mondayConfig.oauthAppsUpdatedAt': new Date(),
      'mondayConfig.oauthAppsUpdatedBy': actorEmail,
      updatedAt: new Date(),
    });

    return { success: true };
  });
}

export async function deleteOAuthApp(
  clientId: string,
  appId: string,
  actorEmail: string
): Promise<{ success: boolean; error?: string }> {
  if (!isSafeDocId(clientId)) return { success: false, error: 'Client not found' };
  const ref = adminDb.collection('clients').doc(clientId);

  return adminDb.runTransaction(async (tx): Promise<{ success: boolean; error?: string }> => {
    const doc = await tx.get(ref);
    if (!doc.exists) return { success: false, error: 'Client not found' };

    const apps = Array.isArray(doc.data()?.mondayConfig?.oauthApps)
      ? (doc.data()!.mondayConfig.oauthApps as StoredOAuthApp[])
      : [];

    const remaining = apps.filter((a) => a && String(a.appId) !== String(appId));
    if (remaining.length === apps.length) {
      return { success: false, error: 'App not found' };
    }

    tx.update(ref, {
      'mondayConfig.oauthApps': remaining,
      'mondayConfig.oauthAppsUpdatedAt': new Date(),
      'mondayConfig.oauthAppsUpdatedBy': actorEmail,
      updatedAt: new Date(),
    });

    return { success: true };
  });
}
