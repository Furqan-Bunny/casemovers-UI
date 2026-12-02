/**
 * Every dashboard a portal user sees, as listed in the admin user directory.
 *
 * Mirrors app/api/stakeholder/dashboard-config/route.ts: a user's own custom dashboard wins,
 * then (for a company's members) the company's dashboard, otherwise every active role-based
 * dashboard that matches them. Attorneys and company admins get role-based dashboards from
 * every practice they are linked to, which is how one user ends up with several.
 *
 * Pure functions only, so the directory routes can share them. Items carry names and admin
 * edit links, never board data.
 */

export interface DashboardListItem {
  name: string;
  /** own = the user's or company's own custom dashboard; company = inherited from the company; role = the practice's role-based dashboard */
  source: 'own' | 'company' | 'role';
  /** Where an admin edits it. */
  href: string | null;
  /** The practice a role-based dashboard comes from. */
  clientName?: string | null;
  boardCount: number;
}

const enabledBoardCount = (cfg: any): number =>
  Array.isArray(cfg?.boards) ? cfg.boards.filter((b: any) => b?.enabled).length : 0;

/** The user's (or company's) own custom dashboard. */
export function ownDashboardItem(cfg: any, href: string | null, overrideName?: string | null): DashboardListItem {
  const name =
    overrideName ||
    cfg?.customName ||
    cfg?.name ||
    (cfg?.copiedFromName ? `Copied from ${cfg.copiedFromName}` : cfg?.isIndependent ? 'Independent copy' : 'Custom dashboard');
  return { name, source: 'own', href, boardCount: enabledBoardCount(cfg) };
}

/** A company's dashboard as its members see it. `resolvedCfg` is the template-resolved config. */
export function companyDashboardItem(companyName: string | null | undefined, resolvedCfg: any, href: string | null): DashboardListItem {
  return { name: `${companyName || 'Company'} (Company)`, source: 'company', href, boardCount: enabledBoardCount(resolvedCfg) };
}

/** Role-based dashboards from one practice. */
export function roleDashboardItems(configs: any[], clientDocId: string | null | undefined, clientName: string | null | undefined): DashboardListItem[] {
  return (configs || []).map((c: any) => ({
    name: c?.name || 'Role-based dashboard',
    source: 'role' as const,
    href: clientDocId && c?.id
      ? `/dashboard/admin/custom-dashboards?client=${encodeURIComponent(clientDocId)}&edit=${encodeURIComponent(c.id)}`
      : null,
    clientName: clientName || null,
    boardCount: Array.isArray(c?.boards) ? c.boards.length : 0,
  }));
}

/** Role-based configs a company admin gets from one practice (multi-practice runtime rule). */
export function companyAdminRoleConfigs(configs: any[]): any[] {
  return (configs || []).filter((c: any) =>
    c?.isActive === true &&
    (c.userRole === 'company_admin' || (c.userRole === 'external_user' && c.subRole === 'company_admin'))
  );
}

/** Role-based configs an attorney gets from one practice. */
export function attorneyRoleConfigs(configs: any[]): any[] {
  return (configs || []).filter((c: any) => c?.isActive === true && c.userRole === 'attorney');
}
