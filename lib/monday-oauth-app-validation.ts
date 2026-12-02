/**
 * Validation rules for a practice's Monday.com OAuth app (see monday-oauth-apps.ts).
 *
 * Pure (no server imports) so the admin form and the admin API route apply the SAME
 * rules: the form shows them next to the field, the route enforces them.
 *
 * The URL rules are a security control, not a formatting nicety: the token exchange
 * POSTs the app's client secret to `tokenUrl`, so it must only ever be a Monday host.
 */

export type OAuthAppField =
  | 'appId'
  | 'name'
  | 'clientId'
  | 'clientSecret'
  | 'redirectUris'
  | 'scopes'
  | 'authUrl'
  | 'tokenUrl';

export type OAuthAppFieldErrors = Partial<Record<OAuthAppField, string>>;

export interface OAuthAppFields {
  appId?: string;
  name?: string;
  /** Monday's OAuth Client ID (not the CaseMovers client). */
  clientId?: string;
  clientSecret?: string;
  redirectUris?: string[];
  scopes?: string[];
  authUrl?: string;
  tokenUrl?: string;
}

export const OAUTH_APP_LIMITS = {
  nameMax: 80,
  redirectUrisMax: 10,
  redirectUriMaxLength: 500,
  scopesMax: 40,
} as const;

/** True for an https URL on monday.com or one of its subdomains, with no embedded credentials. */
export function isMondayOAuthUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return host === 'monday.com' || host.endsWith('.monday.com');
}

/**
 * The redirect addresses the CaseMovers extension actually signs in from:
 *  - Chrome's identity URL, chrome.identity.getRedirectURL() = https://<32 a-p>.chromiumapp.org/…
 *  - the hosted callback page in the extension's OAUTH_CONFIG.REDIRECT_URI.
 * Anything else could hand an authorization code (redeemed here with the practice's
 * secret) to a site we do not control, so it is refused (F-33).
 */
const CHROMIUM_REDIRECT_HOST = /^[a-p]{32}\.chromiumapp\.org$/;
const CASEMOVERS_CALLBACK_HOSTS = new Set(['casemovers.com', 'www.casemovers.com']);
const CASEMOVERS_CALLBACK_PATH = '/chrome-extension/oauth/callback.html';

/** Why a redirect URL is not acceptable, or null when it is. */
export function redirectUriProblem(value: string): string | null {
  if (value.length > OAUTH_APP_LIMITS.redirectUriMaxLength) return 'is too long';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return 'is not a full URL (it should start with https://)';
  }
  if (url.protocol !== 'https:') return 'must start with https://';
  if (url.username || url.password) return 'must not contain a username or password';
  if (url.hash) return 'must not contain a # fragment';
  if (url.port) return 'must not contain a port';
  const host = url.hostname.toLowerCase();
  if (CHROMIUM_REDIRECT_HOST.test(host)) return null;
  if (CASEMOVERS_CALLBACK_HOSTS.has(host) && url.pathname === CASEMOVERS_CALLBACK_PATH) return null;
  return 'is not an extension sign-in address (https://<extension id>.chromiumapp.org/ or the CaseMovers callback page)';
}

/** A CaseMovers client id that is safe to use as a Firestore document id. */
export function isSafeDocId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

/**
 * True only when `redirectUri` is exactly one of the app's stored redirect URLs.
 * An app with no stored list allows nothing (fail closed): the portal must never
 * redeem a code for an address nobody registered.
 */
export function isRegisteredRedirect(registered: unknown, redirectUri: unknown): boolean {
  if (typeof redirectUri !== 'string' || !redirectUri) return false;
  if (!Array.isArray(registered) || registered.length === 0) return false;
  return registered.some((uri) => typeof uri === 'string' && uri === redirectUri);
}

/** Split a free-text list on commas, spaces and new lines. */
export function splitList(text: string): string[] {
  return text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
}

/**
 * @param requireSecret  true for a new app; an existing app may omit the secret to keep it
 */
export function validateOAuthApp(
  fields: OAuthAppFields,
  { requireSecret }: { requireSecret: boolean }
): OAuthAppFieldErrors {
  const errors: OAuthAppFieldErrors = {};
  const appId = (fields.appId || '').trim();
  const clientId = (fields.clientId || '').trim();
  const clientSecret = (fields.clientSecret || '').trim();
  const name = (fields.name || '').trim();

  if (!appId) errors.appId = 'Enter the App ID.';
  else if (!/^\d{1,20}$/.test(appId)) errors.appId = 'The App ID is a number (digits only).';

  if (!clientId) errors.clientId = 'Enter the Client ID.';
  else if (!/^[A-Za-z0-9_-]{8,128}$/.test(clientId)) {
    errors.clientId = 'That does not look like a Client ID (letters and numbers, no spaces).';
  }

  if (!clientSecret) {
    if (requireSecret) errors.clientSecret = 'Enter the Client Secret.';
  } else if (/\s/.test(clientSecret)) {
    errors.clientSecret = 'The Client Secret must not contain spaces.';
  } else if (clientSecret.length < 8 || clientSecret.length > 256) {
    errors.clientSecret = 'That does not look like a Client Secret.';
  } else if (clientSecret === clientId) {
    errors.clientSecret = 'The Client Secret must be different from the Client ID.';
  }

  if (name.length > OAUTH_APP_LIMITS.nameMax) {
    errors.name = `Keep the name under ${OAUTH_APP_LIMITS.nameMax} characters.`;
  }

  const redirectUris = fields.redirectUris || [];
  if (redirectUris.length > OAUTH_APP_LIMITS.redirectUrisMax) {
    errors.redirectUris = `At most ${OAUTH_APP_LIMITS.redirectUrisMax} redirect URLs.`;
  } else {
    for (const uri of redirectUris) {
      const problem = redirectUriProblem(uri);
      if (problem) {
        errors.redirectUris = `“${uri.length > 60 ? uri.slice(0, 57) + '…' : uri}” ${problem}.`;
        break;
      }
    }
  }

  const scopes = fields.scopes || [];
  if (scopes.length > OAUTH_APP_LIMITS.scopesMax) {
    errors.scopes = `At most ${OAUTH_APP_LIMITS.scopesMax} scopes.`;
  } else {
    const bad = scopes.find((s) => !/^[a-z_]+:[a-z_]+$/.test(s));
    if (bad) errors.scopes = `“${bad.slice(0, 40)}” is not a Monday scope (they look like boards:read).`;
  }

  for (const key of ['authUrl', 'tokenUrl'] as const) {
    const value = (fields[key] || '').trim();
    if (value && !isMondayOAuthUrl(value)) {
      errors[key] = 'This must be an https:// address on monday.com.';
    }
  }

  return errors;
}
