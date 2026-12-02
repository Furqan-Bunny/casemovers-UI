/**
 * Which extension configs a signed-in extension user receives.
 *
 * Two sources, merged (rules in lib/extension-assignment-rules.ts):
 *   - per company: a config flagged `assignedToCompany` goes to the practice's own
 *     extension users (its internal users and its practice login), never to external
 *     users of linked companies;
 *   - per internal user, stored on `internalUsers/{id}`:
 *   extensionAccess          false = may not use the Chrome extension (missing = allowed,
 *                            so existing users keep working)
 *   extensionConfigIds       configs from the user's own practice the user is given
 *   extensionDefaultConfigId which of them to select first (optional)
 * plus observability fields written by the extension (extensionLastSeenAt,
 * extensionLastSelectedConfigId, extensionLastAppliedVersions).
 *
 * Only internal users get per-user assignments; the shared practice login gets its
 * practice's company-wide configs. Whoever receives a config has their account re-read
 * here (revoked / inactive / extension access off = nothing), so a deactivation applies
 * on the next poll rather than when the 24h token expires. Everyone else resolves to
 * `assigned: false`: the extension then uses the configurations bundled with it.
 */
import crypto from 'crypto';
import { adminDb } from './firebase-admin';
import {
  getExtensionConfigsByIds,
  listCompanyAssignedConfigs,
  migrateLegacyExtensionConfig,
  type ExtensionConfigRecord,
} from './extension-config';
import {
  accountBlockedReason,
  membershipClientIds,
  mergeAssignedConfigs,
  pickDefaultConfigId,
  receivesCompanyConfigs,
  type MembershipUser,
} from './extension-assignment-rules';

export type ExtensionAssignmentReason =
  | 'not_internal_user'
  | 'user_not_found'
  | 'account_inactive'
  | 'extension_access_disabled'
  | 'no_configs';

export interface ExtensionAssignment {
  assigned: boolean;
  reason?: ExtensionAssignmentReason;
  internalUserId?: string;
  clientId?: string;
  defaultConfigId?: string | null;
  configs: ExtensionConfigRecord[];
}

/** Whether an internal user doc may use the Chrome extension. */
export function hasExtensionAccess(data: any): boolean {
  return accountBlockedReason(data) === null;
}

/** Normalize a stored id list: strings only, de-duplicated, order kept. */
export function normalizeConfigIds(value: any): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim())));
}

/**
 * Resolve the configs for an authenticated extension user. `user` is the object
 * `withAuth` attaches (role + internalUserId come from the signed JWT).
 */
export async function resolveExtensionAssignment(
  user: (MembershipUser & { internalUserId?: string }) | undefined
): Promise<ExtensionAssignment> {
  if (!user || !receivesCompanyConfigs(user)) {
    return { assigned: false, reason: 'not_internal_user', configs: [] };
  }

  // ---- Per-user part (internal users only). Access checks here block company configs too.
  let base: { internalUserId?: string; clientId?: string } = { clientId: user.clientId };
  let directIds: string[] = [];
  let preferredDefault: string | null = null;
  let ownClientId: string | undefined;

  if (user.role === 'internal') {
    if (!user.internalUserId) {
      return { assigned: false, reason: 'user_not_found', configs: [] };
    }
    const userDoc = await adminDb.collection('internalUsers').doc(user.internalUserId).get();
    if (!userDoc.exists) {
      return { assigned: false, reason: 'user_not_found', configs: [] };
    }
    const data = userDoc.data() || {};
    ownClientId = data.clientId;
    base = { internalUserId: userDoc.id, clientId: data.clientId };

    const blocked = accountBlockedReason(data);
    if (blocked) {
      return { ...base, assigned: false, reason: blocked, configs: [] };
    }
    directIds = normalizeConfigIds(data.extensionConfigIds);
    preferredDefault = typeof data.extensionDefaultConfigId === 'string' ? data.extensionDefaultConfigId : null;
  } else {
    // Practice login: re-check the practice itself (a deactivated practice gets nothing).
    if (!user.clientId) {
      return { ...base, assigned: false, reason: 'no_configs', configs: [] };
    }
    const clientDoc = await adminDb.collection('clients').doc(user.clientId).get();
    const blocked = accountBlockedReason(clientDoc.exists ? clientDoc.data() : null);
    if (blocked) {
      return { ...base, assigned: false, reason: blocked, configs: [] };
    }
  }

  const clientIds = membershipClientIds(user, ownClientId);
  if (directIds.length === 0 && clientIds.length === 0) {
    return { ...base, assigned: false, reason: 'no_configs', configs: [] };
  }

  let records = await getExtensionConfigsByIds(directIds);
  let company = await listCompanyAssignedConfigs(clientIds);

  // Pre-versioning configs have no sha256 yet; migrate them so they can be served.
  const legacyIds = Array.from(new Set([
    ...Array.from(records.values()).filter((r) => r.legacy).map((r) => r.id),
    ...company.filter((r) => r.legacy).map((r) => r.id),
  ]));
  if (legacyIds.length > 0) {
    await Promise.all(legacyIds.map((id) => migrateLegacyExtensionConfig(id)));
    records = await getExtensionConfigsByIds(directIds);
    company = await listCompanyAssignedConfigs(clientIds);
  }

  // A directly assigned config from another practice can never be served, even if an id
  // was stored by mistake. Company configs are already limited to the user's companies.
  const direct = directIds
    .map((id) => records.get(id))
    .filter((r): r is ExtensionConfigRecord => !!r && r.clientId === ownClientId && !!r.sha256);

  const configs = mergeAssignedConfigs(direct, company.filter((r) => !!r.sha256), clientIds);
  if (configs.length === 0) {
    return { ...base, assigned: false, reason: 'no_configs', configs: [] };
  }

  return { ...base, assigned: true, defaultConfigId: pickDefaultConfigId(configs, preferredDefault), configs };
}

/**
 * Strong ETag over everything the extension acts on: the set, each member's version
 * and hash, and the default. Any change to any of these produces a new tag.
 */
export function assignmentEtag(assignment: ExtensionAssignment): string {
  const basis = JSON.stringify({
    a: assignment.assigned,
    r: assignment.reason || null,
    d: assignment.defaultConfigId || null,
    c: assignment.configs.map((c) => [c.id, c.version, c.sha256, c.name, c.extensionMinVersion || null]),
  });
  return `"${crypto.createHash('sha256').update(basis).digest('hex').slice(0, 32)}"`;
}

/** The public (extension-facing) shape of one assigned config. */
export function publicConfigEntry(c: ExtensionConfigRecord) {
  return {
    configId: c.id,
    name: c.name,
    description: c.description || '',
    version: c.version || 1,
    sha256: c.sha256,
    sizeBytes: c.sizeBytes || null,
    configIdentifier: c.configIdentifier || null,
    extensionMinVersion: c.extensionMinVersion || null,
    updatedAt: c.updatedAt || null,
  };
}

/** Internal users of a client that hold `configId`, for "Used by N" and the assign dialog. */
export async function usersWithConfig(clientId: string, configId: string) {
  // Single-field query (no composite index needed); config ids are unique, the clientId
  // filter is a guard.
  const snap = await adminDb
    .collection('internalUsers')
    .where('extensionConfigIds', 'array-contains', configId)
    .get();
  return snap.docs
    .filter((d) => d.data().clientId === clientId)
    .map((d) => ({ id: d.id, name: d.data().name || '', email: d.data().email || '' }));
}
