// Shared admin page/permission catalog.
//
// A newly created admin can be granted access to a subset of admin pages. The
// super_admin (env-based primary admin) always has full access ('all'). This
// file is the single source of truth used by:
//   - the Manage Admins form (which pages to grant)
//   - the sidebar (which nav items to render)
//   - AdminGuard (which page a given admin may open)
//   - middleware (which /api/admin/* writes a given admin may perform)
//
// It must stay framework-free (no next/react/node imports) so it can run in the
// Edge middleware runtime as well as the browser.

export type AdminPermKey =
  | 'dashboard'
  | 'users'
  | 'clients'
  | 'monday'
  | 'custom_dashboards'
  | 'custom_reports'
  | 'intake_forms'
  | 'submit_case'
  | 'extension_configs'
  | 'activity_logs'
  | 'settings';

export interface AdminPageItem {
  key: AdminPermKey;
  label: string;
  href: string;
}

export interface AdminPageGroup {
  // A group is either a standalone page (href set, no children) or a parent
  // with children (submenu). `key` on a parent is only used for labelling.
  label: string;
  href?: string;
  key?: AdminPermKey;
  children?: AdminPageItem[];
}

// Catalog in sidebar order. `manage_admins` is intentionally NOT here — it is
// reserved for the super_admin and is never assignable.
export const ADMIN_PAGE_CATALOG: AdminPageGroup[] = [
  { label: 'Dashboard', key: 'dashboard', href: '/dashboard/admin' },
  {
    label: 'User Management',
    children: [
      { key: 'users', label: 'All Users', href: '/dashboard/admin/users' },
      { key: 'clients', label: 'Clients', href: '/dashboard/admin/clients' },
    ],
  },
  {
    label: 'Monday.com',
    children: [
      { key: 'monday', label: 'Configuration', href: '/dashboard/admin/monday' },
    ],
  },
  {
    label: 'Stakeholder Setup',
    children: [
      { key: 'custom_dashboards', label: 'Custom Dashboards', href: '/dashboard/admin/custom-dashboards' },
      { key: 'custom_reports', label: 'Custom Reports', href: '/dashboard/admin/custom-reports' },
      { key: 'intake_forms', label: 'Intake Forms', href: '/dashboard/admin/intake-forms' },
      { key: 'submit_case', label: 'Submit Case Setup', href: '/dashboard/admin/submit-case' },
      { key: 'extension_configs', label: 'Extension Configs', href: '/dashboard/admin/extension-configs' },
    ],
  },
  { label: 'Activity Logs', key: 'activity_logs', href: '/dashboard/admin/logs' },
  { label: 'Settings', key: 'settings', href: '/dashboard/admin/settings' },
];

// Flat list of every assignable permission key, in catalog order.
export const ALL_ADMIN_PERM_KEYS: AdminPermKey[] = ADMIN_PAGE_CATALOG.flatMap(g =>
  g.children ? g.children.map(c => c.key) : g.key ? [g.key] : []
);

// Every assignable page (flat), in catalog order — handy for the guard/redirect.
export const ADMIN_PAGE_ITEMS: AdminPageItem[] = ADMIN_PAGE_CATALOG.flatMap(g =>
  g.children ? g.children : g.key && g.href ? [{ key: g.key, label: g.label, href: g.href }] : []
);

// True if the permission set grants a given key. `['all']` grants everything.
export function hasAdminPerm(permissions: string[] | undefined | null, key: AdminPermKey): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.includes('all') || permissions.includes(key);
}

// Keep only valid keys; drop unknowns. Returns [] for empty/invalid input.
export function sanitizeAdminPerms(input: unknown): string[] {
  if (input === 'all') return ['all'];
  if (!Array.isArray(input)) return [];
  if (input.includes('all')) return ['all'];
  const set = new Set<string>();
  for (const v of input) {
    if (typeof v === 'string' && (ALL_ADMIN_PERM_KEYS as string[]).includes(v)) set.add(v);
  }
  return ALL_ADMIN_PERM_KEYS.filter(k => set.has(k));
}

// Map a /dashboard/admin/... pathname to the permission key that gates it.
// Returns null for pages that every admin may open (profile) — and 'dashboard'
// for the admin home. Order matters: most specific prefixes first.
const PAGE_PATH_RULES: { prefix: string; key: AdminPermKey }[] = [
  { prefix: '/dashboard/admin/users', key: 'users' },
  { prefix: '/dashboard/admin/external-users', key: 'users' },
  { prefix: '/dashboard/admin/internal-users', key: 'users' },
  { prefix: '/dashboard/admin/external-companies', key: 'users' },
  { prefix: '/dashboard/admin/attorneys', key: 'users' },
  { prefix: '/dashboard/admin/entity', key: 'users' },
  { prefix: '/dashboard/admin/clients', key: 'clients' },
  { prefix: '/dashboard/admin/monday', key: 'monday' },
  { prefix: '/dashboard/admin/boards', key: 'monday' },
  { prefix: '/dashboard/admin/custom-dashboards', key: 'custom_dashboards' },
  { prefix: '/dashboard/admin/custom-reports', key: 'custom_reports' },
  { prefix: '/dashboard/admin/intake-forms', key: 'intake_forms' },
  { prefix: '/dashboard/admin/submit-case', key: 'submit_case' },
  { prefix: '/dashboard/admin/extension-configs', key: 'extension_configs' },
  { prefix: '/dashboard/admin/logs', key: 'activity_logs' },
  { prefix: '/dashboard/admin/settings', key: 'settings' },
  { prefix: '/dashboard/admin/patients', key: 'dashboard' },
];

// Pages any authenticated admin may open regardless of granted permissions.
const PAGE_ALWAYS_ALLOWED = ['/dashboard/admin/profile'];

// manage-admins is super_admin-only; callers handle that separately.
export const ADMIN_MANAGE_PATH = '/dashboard/admin/manage-admins';

export function pageRequiredPerm(pathname: string): AdminPermKey | null {
  if (PAGE_ALWAYS_ALLOWED.some(p => pathname === p || pathname.startsWith(p + '/'))) return null;
  for (const rule of PAGE_PATH_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(rule.prefix + '/')) return rule.key;
  }
  // Admin home ("/dashboard/admin" exactly) is gated by 'dashboard'.
  if (pathname === '/dashboard/admin') return 'dashboard';
  return null;
}

// First page (in catalog order) the given permissions allow — used to land a
// restricted admin somewhere useful instead of an empty/forbidden page.
export function firstAllowedAdminPath(permissions: string[] | undefined | null): string | null {
  if (permissions && permissions.includes('all')) return '/dashboard/admin';
  for (const item of ADMIN_PAGE_ITEMS) {
    if (hasAdminPerm(permissions, item.key)) return item.href;
  }
  return null;
}

// ---- API enforcement (used by middleware) -------------------------------
// mode 'all'  → gate every method (read + write)
// mode 'write'→ gate only mutating methods; GET stays open because the endpoint
//               is a shared data source other admin pages legitimately read.
// Anything NOT listed here is allowed for any authenticated admin (shared infra
// like /api/admin/monday/boards, /profile, /manage, /impersonate, etc.).
export const ADMIN_API_PERM_RULES: { prefix: string; key: AdminPermKey; mode: 'all' | 'write' }[] = [
  { prefix: '/api/admin/users', key: 'users', mode: 'all' },
  { prefix: '/api/admin/external-users', key: 'users', mode: 'all' },
  { prefix: '/api/admin/internal-users', key: 'users', mode: 'all' },
  { prefix: '/api/admin/external-companies', key: 'users', mode: 'all' },
  { prefix: '/api/admin/attorneys', key: 'users', mode: 'all' },
  { prefix: '/api/admin/custom-reports', key: 'custom_reports', mode: 'all' },
  { prefix: '/api/admin/submit-case', key: 'submit_case', mode: 'all' },
  { prefix: '/api/admin/extension-configs', key: 'extension_configs', mode: 'all' },
  { prefix: '/api/admin/dashboard-configs', key: 'custom_dashboards', mode: 'all' },
  { prefix: '/api/admin/dashboard-sync-group', key: 'custom_dashboards', mode: 'all' },
  { prefix: '/api/admin/logs', key: 'activity_logs', mode: 'all' },
  // Write-only gating (GET shared with other pages):
  { prefix: '/api/admin/clients', key: 'clients', mode: 'write' },
  { prefix: '/api/admin/law-firms', key: 'clients', mode: 'write' },
  // Monday config surfaces (the shared read endpoints — boards/columns/directories
  // — are deliberately NOT listed so dashboard/report builders keep working):
  { prefix: '/api/admin/monday-activity', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/field-mappings', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/api-key', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/oauth-apps', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/configuration', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/webhook-logs', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/sync-data', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/test-mapping', key: 'monday', mode: 'all' },
  { prefix: '/api/admin/monday/field-mappings', key: 'monday', mode: 'all' },
];

// Server-side check against a stored `admins/{email}` record (handlers re-check
// what middleware checked from the cookie). Fails closed: no record, an inactive
// admin or an empty permission list = deny. super_admin always passes.
export function adminRecordHasPerm(
  record: { role?: unknown; permissions?: unknown; isActive?: unknown } | null | undefined,
  key: AdminPermKey
): boolean {
  if (!record || record.isActive === false) return false;
  if (record.role === 'super_admin') return true;
  return hasAdminPerm(sanitizeAdminPerms(record.permissions), key);
}

// Returns the permission key required to make `method` request to `path`, or
// null if the route is not permission-gated.
export function apiRequiredPerm(path: string, method: string): AdminPermKey | null {
  for (const rule of ADMIN_API_PERM_RULES) {
    if (path === rule.prefix || path.startsWith(rule.prefix + '/')) {
      if (rule.mode === 'write' && method === 'GET') return null;
      return rule.key;
    }
  }
  return null;
}
