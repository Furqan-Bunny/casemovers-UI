/**
 * Admin client responses without key material (rule 9, minimum necessary).
 *
 * A client document holds the practice's Monday API key (`mondayConfig.apiKey`,
 * encrypted), each OAuth app's client secret (`mondayConfig.oauthApps[].clientSecret`,
 * encrypted) and possibly a legacy `mondayIntegration.apiKey`. Ciphertext is still
 * key material: none of it is sent to a browser. The UI only needs to know a key
 * is on file, so each is replaced by a boolean (`hasApiKey`, `hasSecret`).
 *
 * Pure (no server imports) so it can be unit tested.
 */

type AnyRecord = Record<string, any>;

function isRecord(value: unknown): value is AnyRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Copy of a `mondayConfig` with `apiKey` and every `oauthApps[].clientSecret` removed. */
export function sanitizeMondayConfig(config: unknown): AnyRecord | null {
  if (!isRecord(config)) return null;
  const { apiKey, oauthApps, ...rest } = config;
  const out: AnyRecord = { ...rest, hasApiKey: !!apiKey };
  if (Array.isArray(oauthApps)) {
    out.oauthApps = oauthApps.filter(isRecord).map((app) => {
      const { clientSecret, ...publicFields } = app;
      return { ...publicFields, hasSecret: !!clientSecret };
    });
  }
  return out;
}

/** Copy of a legacy `mondayIntegration` block with its `apiKey` removed. */
export function sanitizeMondayIntegration(integration: unknown): AnyRecord | null {
  if (!isRecord(integration)) return null;
  const { apiKey, ...rest } = integration;
  return { ...rest, hasApiKey: !!apiKey };
}

/**
 * The fields the admin client-details modal shows, and nothing else. Explicit on
 * purpose: a new field on the client document (a hash, a token) must not reach
 * the browser just because it was added.
 */
export function clientDetailsResponse(id: string, data: unknown): AnyRecord {
  const d: AnyRecord = isRecord(data) ? data : {};
  return {
    id,
    name: d.name,
    practiceName: d.practiceName,
    email: d.email,
    type: d.type,
    status: d.status,
    phone: d.phone,
    address: d.address,
    createdAt: d.createdAt,
    invitedBy: d.invitedBy,
    firstLoginAt: d.firstLoginAt,
    lastLogin: d.lastLogin,
    loginCount: d.loginCount,
    mondayConfig: sanitizeMondayConfig(d.mondayConfig),
    mondayIntegration: sanitizeMondayIntegration(d.mondayIntegration),
  };
}
