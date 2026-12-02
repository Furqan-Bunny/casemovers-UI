/**
 * What a company admin may store as a user's own `customDashboardConfig`
 * (PUT /api/company-admin/users/[userId]).
 *
 * A stored config decides which boards a user's dashboards read, with which row filters, and
 * from which practice: a board's `clientId` selects the Monday.com key the board routes use.
 * Nothing on this route limits a config to the company's own boards, so a company admin could
 * give a user another practice's board with no filter (F-07). Until a narrowing rule exists,
 * company admins may only clear a user's own config, after which the user inherits the
 * company's dashboard. Dashboards are assigned by CaseMovers admins.
 *
 * Pure: no imports, unit-tested with `node --test`.
 */

export type CompanyAdminConfigDecision =
  | { ok: true; stored: null | { enabled: false } }
  | { ok: false; error: string };

export function companyAdminDashboardConfigToStore(input: unknown): CompanyAdminConfigDecision {
  if (input === null || input === undefined) return { ok: true, stored: null };
  if (typeof input === 'object' && !Array.isArray(input) && (input as any).enabled === false) {
    // Only the switch is kept; boards or filters sent alongside it are not stored.
    return { ok: true, stored: { enabled: false } };
  }
  return { ok: false, error: 'Dashboard settings for users are managed by CaseMovers administrators.' };
}
