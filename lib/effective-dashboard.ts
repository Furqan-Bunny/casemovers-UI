/**
 * Which dashboard a portal user actually gets, explained for the admin.
 *
 * The runtime decides this in app/api/stakeholder/dashboard-config/route.ts
 * (getUserCustomConfig, then the client's role-based configs). Admins could not see
 * that decision anywhere: a user's settings page said "Role-based" for an external
 * user who in fact got their company's dashboard, and nothing linked to the dashboard
 * to edit. This mirrors the runtime order, read-only, and says where to edit it.
 */
import { adminDb } from '@/lib/firebase-admin';
import { resolveDashboardTemplate, LAW_FIRM_TEMPLATE_NAME, LAW_FIRM_TEMPLATE_HREF } from '@/lib/dashboard-templates';
import { matchRoleConfigs, isExternalRole } from '@/lib/dashboard-role-match';

export type EffectiveDashboardSource = 'own' | 'company' | 'role' | 'none';

export interface EffectiveDashboard {
  source: EffectiveDashboardSource;
  /** What the dashboard is called. */
  name: string | null;
  boardNames: string[];
  /** Where an admin edits it (a page in the admin app), or null when it is this user's own page. */
  editHref: string | null;
  /** For source 'company'. */
  company?: { docId: string; name: string };
  /** For source 'role': every active role config that matches (all are shown together). */
  roleConfigs?: { id: string; name: string; clientDocId: string }[];
  /** A config saved on this record that the runtime never reads (company admins). */
  unusedOwnConfig?: boolean;
}

const boardNamesOf = (cfg: any): string[] =>
  (cfg?.boards || []).map((b: any) => b.boardLabel || b.boardName || b.name || String(b.boardId || '')).filter(Boolean);

const customNameOf = (cfg: any, fallback: string): string => cfg?.customName || cfg?.name || fallback;

// The matcher lives in lib/dashboard-role-match.ts (pure, unit-tested) so API routes can share
// it without importing firebase-admin. Re-exported here for existing callers.
export { matchRoleConfigs };

async function companyByCompanyId(companyId: string): Promise<{ docId: string; data: any } | null> {
  const snap = await adminDb.collection('externalCompanies').where('companyId', '==', companyId).limit(1).get();
  return snap.empty ? null : { docId: snap.docs[0].id, data: snap.docs[0].data() };
}

async function roleDashboard(clientDocId: string | null, userRole: string, actualRole: string | null, displayRole: string | null): Promise<EffectiveDashboard | null> {
  if (!clientDocId) return null;
  const clientDoc = await adminDb.collection('clients').doc(clientDocId).get();
  if (!clientDoc.exists) return null;
  const matches = matchRoleConfigs(clientDoc.data()?.dashboardConfigs || [], userRole, actualRole, displayRole);
  if (matches.length === 0) return null;
  return {
    source: 'role',
    name: matches.map((m: any) => m.name).filter(Boolean).join(' + ') || 'Role-based dashboard',
    boardNames: matches.flatMap(boardNamesOf),
    editHref: `/dashboard/admin/custom-dashboards?client=${encodeURIComponent(clientDocId)}&edit=${encodeURIComponent(matches[0].id)}`,
    roleConfigs: matches.map((m: any) => ({ id: m.id, name: m.name, clientDocId })),
  };
}

// A company's dashboard as the runtime sees it: a template-linked company shows the template's
// boards, under the template's name, edited on the template's settings page.
async function companyDashboard(company: { docId: string; data: any }): Promise<EffectiveDashboard | null> {
  const stored = company.data?.customDashboardConfig;
  if (!stored?.enabled) return null;
  const cfg = await resolveDashboardTemplate(stored);
  if (!cfg) return null;
  const linked = !!stored.templateId;
  return {
    source: 'company',
    name: linked ? LAW_FIRM_TEMPLATE_NAME : customNameOf(cfg, `${company.data.companyName || 'Company'} dashboard`),
    boardNames: boardNamesOf(cfg),
    editHref: linked ? LAW_FIRM_TEMPLATE_HREF : `/dashboard/admin/users/${company.docId}/settings?type=company`,
    company: { docId: company.docId, name: company.data.companyName || 'Company' },
  };
}

const NONE: EffectiveDashboard = { source: 'none', name: null, boardNames: [], editHref: null };

export async function resolveEffectiveDashboard(userType: string, userId: string): Promise<EffectiveDashboard> {
  if (userType === 'external') {
    const doc = await adminDb.collection('externalUsers').doc(userId).get();
    if (!doc.exists) return NONE;
    const d = doc.data() || {};

    if (d.role === 'company_admin') {
      // Company admins only ever get the company's config.
      const company = d.companyId ? await companyByCompanyId(d.companyId) : null;
      const unusedOwnConfig = d.customDashboardConfig?.enabled === true;
      const fromCompany = company ? await companyDashboard(company) : null;
      if (fromCompany) return { ...fromCompany, unusedOwnConfig };
      const role = await roleDashboard(d.clientId || null, 'company_admin', 'company_admin', null);
      return { ...(role || NONE), unusedOwnConfig };
    }

    if (d.customDashboardConfig?.enabled) {
      return {
        source: 'own',
        name: customNameOf(d.customDashboardConfig, 'Custom dashboard'),
        boardNames: boardNamesOf(d.customDashboardConfig),
        editHref: null,
      };
    }
    if (d.companyId) {
      const company = await companyByCompanyId(d.companyId);
      const fromCompany = company ? await companyDashboard(company) : null;
      if (fromCompany) return fromCompany;
    }
    // Same actualRole the session derives: the role, or 'other' for a custom displayRole.
    const dr = d.displayRole || null;
    const actualRole = dr && !isExternalRole(dr) ? 'other' : (d.role || null);
    return (await roleDashboard(d.clientId || null, d.role || 'provider', actualRole, dr)) || NONE;
  }

  if (userType === 'company') {
    const doc = await adminDb.collection('externalCompanies').doc(userId).get();
    if (!doc.exists) return NONE;
    const d = doc.data() || {};
    if (d.customDashboardConfig?.templateId) {
      const linked = await companyDashboard({ docId: doc.id, data: d });
      if (linked) return linked;
    } else if (d.customDashboardConfig?.enabled) {
      return { source: 'own', name: customNameOf(d.customDashboardConfig, 'Company dashboard'), boardNames: boardNamesOf(d.customDashboardConfig), editHref: null };
    }
    return (await roleDashboard(d.clientId || null, 'company_admin', 'company_admin', null)) || NONE;
  }

  if (userType === 'attorney') {
    const doc = await adminDb.collection('attorneys').doc(userId).get();
    if (!doc.exists) return NONE;
    const d = doc.data() || {};
    if (d.customDashboardConfig?.enabled) {
      return { source: 'own', name: customNameOf(d.customDashboardConfig, 'Custom dashboard'), boardNames: boardNamesOf(d.customDashboardConfig), editHref: null };
    }
    const firstClient = (d.clients || [])[0]?.clientId || d.clientId || null;
    return (await roleDashboard(firstClient, 'attorney', null, null)) || NONE;
  }

  if (userType === 'internal') {
    const doc = await adminDb.collection('internalUsers').doc(userId).get();
    if (!doc.exists) return NONE;
    const d = doc.data() || {};
    if (d.customDashboardConfig?.enabled) {
      return { source: 'own', name: customNameOf(d.customDashboardConfig, 'Custom dashboard'), boardNames: boardNamesOf(d.customDashboardConfig), editHref: null };
    }
    const userRole = d.isMedicalPracticeAdmin === true ? 'medical_practice' : 'internal_user';
    return (await roleDashboard(d.clientId || null, userRole, d.role || null, d.displayRole || null)) || NONE;
  }

  return NONE;
}
