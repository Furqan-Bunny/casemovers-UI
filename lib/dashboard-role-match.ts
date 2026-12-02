// Which of a client's role-based dashboard configs a portal user matches.
// Pure (no imports) so API routes, lib/effective-dashboard.ts and Node unit tests share one
// implementation — the same rules the sidebar resolver uses: active, role (external users match
// 'external_user'), and subRole, where a subRole-less config never matches a user who has a
// specific role.

export const isExternalRole = (role?: string | null) =>
  role === 'provider' || role === 'non-provider' || role === 'non_provider';

export function matchRoleConfigs(
  configs: any[] | null | undefined,
  userRole: string,
  actualRole: string | null | undefined,
  displayRole: string | null | undefined,
): any[] {
  const normalizedActual = actualRole ? String(actualRole).replace(/_/g, '-') : null;
  return (configs || []).filter((config: any) => {
    if (!config || config.isActive !== true) return false;
    const roleMatches = config.userRole === userRole ||
      (isExternalRole(userRole) && config.userRole === 'external_user') ||
      (userRole === 'company_admin' && config.userRole === 'external_user' && config.subRole === 'company_admin');
    if (!roleMatches) return false;
    if (config.subRole) {
      if (userRole === 'company_admin' && config.subRole === 'company_admin') return true;
      if (String(config.subRole).replace(/_/g, '-') !== normalizedActual) return false;
      if (config.subRole === 'other' && config.customSubRole) return displayRole === config.customSubRole;
      return true;
    }
    if (['internal_user', 'external_user'].includes(config.userRole) && actualRole) return false;
    return true;
  });
}
