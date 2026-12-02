/**
 * Shared resolver for a stakeholder's EFFECTIVE dashboard board configs.
 *
 * The board view (stream endpoint) authorizes against the per-user / per-company
 * custom dashboard config merged over the client's role-based dashboardConfigs.
 * File routes used to read ONLY the role-based configs, so company-admin boards
 * (which live in the custom config) and their cascade filters were invisible —
 * causing valid file downloads to be denied.
 *
 * This helper reproduces the same role-based + custom merge so file access checks
 * see the exact same boards/filters the board view does.
 */
import { adminDb } from '@/lib/firebase-admin';
import { getExternalUserDocByUid } from '@/lib/external-user-lookup';
import { resolveDashboardTemplate } from '@/lib/dashboard-templates';

// Get a user's custom dashboard config (per-user overrides / per-company config).
// Mirrors the resolution used by the board stream endpoint. A template-linked config resolves
// to the template's content.
export async function getUserCustomConfig(
  userRole: string,
  userId: string,
  clientId?: string,
  companyId?: string
): Promise<any | null> {
  return resolveDashboardTemplate(await readUserCustomConfig(userRole, userId, clientId, companyId));
}

async function readUserCustomConfig(
  userRole: string,
  userId: string,
  clientId?: string,
  companyId?: string
): Promise<any | null> {
  try {
    let userDoc: any;

    if (userRole === 'attorney') {
      userDoc = await adminDb.collection('attorneys').doc(userId).get();
    } else if (userRole === 'medical_practice') {
      if (clientId) {
        userDoc = await adminDb.collection('clients').doc(clientId).get();
      }
    } else if (userRole === 'internal_user') {
      userDoc = await adminDb.collection('internalUsers').doc(userId).get();
    } else if (userRole === 'company_admin') {
      let resolvedCompanyId = companyId;
      if (!resolvedCompanyId && userId) {
        const extUserDoc = await getExternalUserDocByUid(userId);
        if (extUserDoc?.exists) {
          resolvedCompanyId = extUserDoc.data()?.companyId;
        }
      }
      if (resolvedCompanyId) {
        const companySnapshot = await adminDb.collection('externalCompanies')
          .where('companyId', '==', resolvedCompanyId)
          .limit(1)
          .get();
        if (!companySnapshot.empty) {
          userDoc = companySnapshot.docs[0];
        }
      }
    } else if (userRole === 'provider' || userRole === 'non_provider' || userRole === 'non-provider') {
      const extDoc = await getExternalUserDocByUid(userId);
      if (extDoc?.exists) {
        const extData = extDoc.data();
        // 1) The external user's OWN per-user custom config takes precedence.
        if (extData?.customDashboardConfig?.enabled) {
          return extData.customDashboardConfig;
        }
        // 2) Otherwise inherit the parent COMPANY's custom dashboard config, so external
        //    users under a company have the SAME boards/access as that company.
        const parentCompanyId = companyId || extData?.companyId;
        if (parentCompanyId) {
          const companySnapshot = await adminDb.collection('externalCompanies')
            .where('companyId', '==', parentCompanyId)
            .limit(1)
            .get();
          if (!companySnapshot.empty) {
            const companyData = companySnapshot.docs[0].data();
            if (companyData?.customDashboardConfig?.enabled) {
              return companyData.customDashboardConfig;
            }
          }
        }
      }
      return null;
    }

    if (userDoc?.exists) {
      const userData = userDoc.data();
      if (userData?.customDashboardConfig?.enabled) {
        return userData.customDashboardConfig;
      }
    }

    return null;
  } catch (error) {
    console.error('[resolve-dashboards] Error fetching custom config:', error);
    return null;
  }
}

interface SessionLike {
  userRole: string;
  userId: string;
  clientId?: string;
  companyId?: string;
}

/**
 * Build the EFFECTIVE dashboards (role-based + custom merge) for access checks.
 * Returns an array shaped like `[{ boards: [...] }]` so it drops straight into
 * getAuthorizedBoardIds / verifyPatientAccess.
 */
export async function resolveEffectiveUserDashboards(
  clientData: any,
  session: SessionLike
): Promise<any[]> {
  const { userRole, userId, clientId, companyId } = session;
  const dashboardConfigs = clientData?.dashboardConfigs || [];

  // Role-based dashboards (same matcher the file routes already used).
  const roleDashboards = dashboardConfigs.filter((config: any) => {
    if (config.isActive !== true) return false;
    return config.userRole === userRole ||
      ((userRole === 'provider' || userRole === 'non_provider' || userRole === 'non-provider') && config.userRole === 'external_user') ||
      (userRole === 'company_admin' && config.userRole === 'external_user' && config.subRole === 'company_admin');
  });

  const roleBoards: any[] = roleDashboards.flatMap((d: any) => d.boards || []);

  // Custom (per-user / per-company) config.
  const customConfig = await getUserCustomConfig(userRole, userId, clientId, companyId);
  if (!customConfig?.boards?.length) {
    return roleDashboards;
  }

  // Custom boards overlay role-based, preserving security filters / cascade / file
  // columns from the role-based board when the custom board doesn't override them
  // (same precedence the stream endpoint applies).
  const mergedBoards = customConfig.boards
    .filter((b: any) => b.enabled !== false)
    .map((customBoard: any) => {
      const roleBoard = roleBoards.find((rb: any) => rb.boardSlug === customBoard.boardSlug);
      if (!roleBoard) return customBoard;
      return {
        ...customBoard,
        boardId: customBoard.boardId || roleBoard.boardId,
        filterConfig: customBoard.filterConfig || roleBoard.filterConfig,
        cascadeFilterConfig: customBoard.cascadeFilterConfig || roleBoard.cascadeFilterConfig,
        fileColumns: (customBoard.fileColumns?.length ? customBoard.fileColumns : roleBoard.fileColumns) || [],
        fileColumnGates: (customBoard.fileColumnGates && Object.keys(customBoard.fileColumnGates).length
          ? customBoard.fileColumnGates
          : roleBoard.fileColumnGates) || undefined,
        fileUploadStatusActions: (customBoard.fileUploadStatusActions && Object.keys(customBoard.fileUploadStatusActions).length
          ? customBoard.fileUploadStatusActions
          : roleBoard.fileUploadStatusActions) || undefined,
        // Export settings: the custom board's own setting wins when it has one; otherwise the role board's.
        exportConfig: customBoard.exportConfig ?? roleBoard.exportConfig,
      };
    });

  // Keep any role-based boards not present in the custom config (union — never
  // less permissive at board level than before; row-level still gates each item).
  const customSlugs = new Set(mergedBoards.map((b: any) => b.boardSlug));
  const extraRoleBoards = roleBoards.filter((rb: any) => !customSlugs.has(rb.boardSlug));

  // Surface the effective widgets config (per-user/company custom, else role-based) so
  // access checks can honour file-upload permissions set on dashboard WIDGETS too.
  const effectiveWidgetsConfig = customConfig.widgetsConfig?.enabled
    ? customConfig.widgetsConfig
    : (roleDashboards.find((d: any) => d.widgetsConfig?.enabled)?.widgetsConfig || null);

  return [{ boards: [...mergedBoards, ...extraRoleBoards], widgetsConfig: effectiveWidgetsConfig }];
}
