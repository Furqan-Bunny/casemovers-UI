/**
 * Pure rules for which extension configs a signed-in user receives (no database access,
 * so they are unit-testable; lib/extension-assignments.ts does the lookups).
 *
 * A user receives:
 *   1. the configs assigned to them directly (internal users only), then
 *   2. the configs their practice assigned to the whole company (`assignedToCompany`).
 *      Only the practice's own people get these: its internal users and its shared
 *      practice login. External users (law firms, linked companies) never do, even
 *      when they are linked to the practice.
 * With neither, the answer is `assigned: false` and the extension falls back to the
 * configurations bundled with it.
 */

export interface MembershipUser {
  role?: string;
  clientId?: string;
  clientIds?: string[];
  clients?: Array<{ clientId: string; clientName?: string }>;
  externalUserId?: string;
}

/** Statuses that block extension configs (internal users and practice logins). */
const BLOCKED_STATUSES = new Set(['revoked', 'expired', 'inactive', 'disabled', 'suspended', 'deactivated']);

/**
 * Whether the user may receive company-wide configs at all: internal users and the
 * practice login. Anyone carrying an external-user id is external, whatever the role.
 */
export function receivesCompanyConfigs(user: MembershipUser | undefined): boolean {
  if (!user || user.externalUserId) return false;
  return user.role === 'internal' || user.role === 'medical_practice';
}

/**
 * Why the stored account (an `internalUsers` or `clients` document, read fresh from
 * the database) may not receive configs, or null when it may. Fails closed on a
 * missing document.
 */
export function accountBlockedReason(
  data: { status?: unknown; isActive?: unknown; extensionAccess?: unknown } | null | undefined
): 'user_not_found' | 'account_inactive' | 'extension_access_disabled' | null {
  if (!data) return 'user_not_found';
  if (BLOCKED_STATUSES.has(String(data.status || '').toLowerCase())) return 'account_inactive';
  if (data.isActive === false) return 'account_inactive';
  if (data.extensionAccess === false) return 'extension_access_disabled';
  return null;
}

function cleanId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Every company (client) whose company-wide configs the user receives, own practice
 * first, de-duplicated. `ownClientId` is the stored internal-user practice and wins
 * over the token's claim. A practice login gets its own practice only. External
 * users, super admins and anyone else get none.
 */
export function membershipClientIds(user: MembershipUser | undefined, ownClientId?: string): string[] {
  if (!user || !receivesCompanyConfigs(user)) return [];
  if (user.role === 'medical_practice') {
    const own = cleanId(user.clientId);
    return own ? [own] : [];
  }
  const ids = [
    cleanId(ownClientId),
    cleanId(user.clientId),
    ...(Array.isArray(user.clientIds) ? user.clientIds.map(cleanId) : []),
    ...(Array.isArray(user.clients) ? user.clients.map((c) => cleanId(c?.clientId)) : []),
  ].filter(Boolean);
  return Array.from(new Set(ids));
}

/**
 * Direct assignments first (in the order the admin gave them), then company-wide
 * configs not already in the list (own company first, then by name). No duplicates.
 */
export function mergeAssignedConfigs<T extends { id: string; clientId: string; name?: string }>(
  direct: T[],
  company: T[],
  clientOrder: string[] = []
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const c of direct) {
    if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  const rank = (clientId: string) => {
    const i = clientOrder.indexOf(clientId);
    return i === -1 ? clientOrder.length : i;
  };
  const rest = company
    .filter((c) => c && !seen.has(c.id))
    .sort((a, b) => rank(a.clientId) - rank(b.clientId) || String(a.name || '').localeCompare(String(b.name || '')));
  for (const c of rest) {
    if (!seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  return out;
}

/** The config selected first: the admin's choice when it is in the set, else the first. */
export function pickDefaultConfigId(configs: Array<{ id: string }>, preferred?: string | null): string | null {
  if (configs.length === 0) return null;
  return preferred && configs.some((c) => c.id === preferred) ? preferred : configs[0].id;
}
