/**
 * Which board configuration a portal user gets for ONE board — shared by the board stream
 * route and the data-export route, so an export can never see a column (or a row filter)
 * different from the one the user's table was built with.
 *
 * Extracted verbatim from app/api/stakeholder/boards/[boardSlug]/stream/route.ts. Order:
 *   1. role-based dashboard configs on the client that match role / subRole / displayRole
 *   2. the user's custom config (own doc, company doc, or a linked template), which overrides
 *      the role board but inherits its security filters when it does not set its own
 *   3. medical_practice fallback to the client's selectedBoards
 */
import { adminDb } from '@/lib/firebase-admin';
import { getExternalUserDocByUid } from '@/lib/external-user-lookup';
import { resolveDashboardTemplate } from '@/lib/dashboard-templates';
import type { SessionResult } from '@/lib/session-auth';

export interface StakeholderIdentity {
  /** 'attorney' | 'medical_practice' | 'internal_user' | 'provider' | 'non_provider' | 'non-provider' | 'company_admin' */
  userRole: string;
  /** Sub-role used to match role-based configs (internal/external users). */
  actualRole?: string;
  /** Custom display role (external users invited as 'other'). */
  displayRole?: string;
  userId: string;
  email?: string;
  clientId: string;
  companyId?: string;
  availableClients?: Array<{ clientId: string; clientName?: string }>;
  isImpersonation: boolean;
  readOnly: boolean;
}

/**
 * Map a result of the shared session helpers (lib/session-auth.ts) onto the identity the
 * stakeholder board routes work with. Returns null for sessions that have no board tables
 * (admin sessions) or that are missing a tenant.
 */
export function stakeholderIdentityFromSession(session: SessionResult): StakeholderIdentity | null {
  if (!session?.valid || !session.clientId) return null;
  const base = {
    email: session.email,
    clientId: String(session.clientId),
    isImpersonation: session.isImpersonation === true,
    readOnly: session.readOnly === true,
  };

  switch (session.sessionType) {
    case 'practice':
      return { ...base, userRole: 'medical_practice', userId: String(session.userId || '') };
    case 'internal':
      return {
        ...base,
        // Promoted Medical Practice Admins act as the practice (full board access).
        userRole: session.isMedicalPracticeAdmin ? 'medical_practice' : 'internal_user',
        actualRole: session.role,
        userId: String(session.userId || ''),
      };
    case 'attorney':
      return {
        ...base,
        userRole: 'attorney',
        userId: String(session.attorneyId || session.userId || ''),
        availableClients: session.availableClients || [],
      };
    case 'external': {
      // A non-standard displayRole means the user was invited as 'other' (custom role).
      const displayRole = session.displayRole;
      let actualRole = session.role;
      if (displayRole && displayRole !== 'provider' && displayRole !== 'non-provider' && displayRole !== 'non_provider') {
        actualRole = 'other';
      }
      return {
        ...base,
        userRole: session.role,
        actualRole,
        displayRole: displayRole || session.role,
        userId: String(session.externalUserId || session.userId || ''),
        companyId: session.companyId,
        availableClients: session.role === 'company_admin' ? (session.availableClients || []) : undefined,
      };
    }
    default:
      return null;
  }
}

// ---- Custom (per-user / per-company / template) config -------------------------------

/** The user's custom dashboard config; a template-linked config resolves to the template's content. */
export async function getUserCustomConfig(userRole: string, userId: string, clientId?: string, companyId?: string) {
  return resolveDashboardTemplate(await readUserCustomConfig(userRole, userId, clientId, companyId));
}

async function readUserCustomConfig(userRole: string, userId: string, clientId?: string, companyId?: string) {
  try {
    let userDoc;

    if (userRole === 'attorney') {
      userDoc = await adminDb.collection('attorneys').doc(userId).get();
    } else if (userRole === 'medical_practice') {
      // A promoted internal user (isMedicalPracticeAdmin) logs in as 'medical_practice' but their
      // per-user custom config lives on the internalUsers doc (keyed by userId), not the client.
      // Prefer that; fall back to the client's config for real practice logins.
      const internalDoc = await adminDb.collection('internalUsers').doc(userId).get();
      if (internalDoc.exists && internalDoc.data()?.customDashboardConfig?.enabled) {
        userDoc = internalDoc;
      } else if (clientId) {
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
              // Tag as inherited so the caller uses the company's board filters AS-IS and does
              // NOT layer this external user's role-based (e.g. match_user_email) filter on top.
              // An inheriting external user must see the SAME data as the company.
              return { ...companyData.customDashboardConfig, _inheritedFromCompany: true };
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
    console.error('Error fetching user custom config:', error);
    return null;
  }
}

// ---- Role-based config matching -----------------------------------------------------

/**
 * The client's active role-based dashboard configs this user matches. External users
 * (provider / non-provider) also match 'external_user' configs. For roles with sub-types the
 * subRole must match (and for 'other', the customSubRole must equal the user's displayRole);
 * a config without a subRole never matches an internal/external user who has a specific role.
 */
export function matchRoleDashboards(dashboardConfigs: any[], userRole: string, actualRole?: string, displayRole?: string): any[] {
  const normalizedActualRole = actualRole?.replace(/_/g, '-');
  return (dashboardConfigs || []).filter((config: any) => {
    if (config.isActive !== true) return false;
    const roleMatches = config.userRole === userRole ||
      ((userRole === 'provider' || userRole === 'non_provider' || userRole === 'non-provider') && config.userRole === 'external_user');
    if (!roleMatches) return false;

    if (config.subRole) {
      const normalizedSubRole = config.subRole.replace(/_/g, '-');
      if (normalizedSubRole !== normalizedActualRole) return false;
      if (config.subRole === 'other' && config.customSubRole) {
        return displayRole === config.customSubRole;
      }
    } else if (['internal_user', 'external_user'].includes(config.userRole) && actualRole) {
      return false; // Config without subRole should not match users who have a specific role
    }
    return true;
  });
}

// ---- One board, fully resolved --------------------------------------------------------

export interface ResolvedBoardConfig {
  /** The effective board config (custom over role, with inherited security filters). */
  boardConfig: any;
  boardId: string;
  /** Dashboards used for cascade / access checks (shape `[{ boards: [...] }]`). */
  userDashboards: any[];
  roleBasedBoard: any | null;
  source: 'custom' | 'role' | 'practice-fallback';
}

export async function resolveUserBoardConfig(params: {
  clientData: any;
  clientId: string;
  boardSlug: string;
  identity: Pick<StakeholderIdentity, 'userRole' | 'actualRole' | 'displayRole' | 'userId' | 'companyId'>;
}): Promise<ResolvedBoardConfig | null> {
  const { clientData, clientId, boardSlug, identity } = params;
  const { userRole, actualRole, displayRole } = identity;
  const dashboardConfigs = clientData?.dashboardConfigs || [];

  let boardConfig: any = null;
  let boardId: string | null = null;
  let source: ResolvedBoardConfig['source'] = 'role';

  let userDashboards: any[] = matchRoleDashboards(dashboardConfigs, userRole, actualRole, displayRole);

  // Find the board from role-based config
  let roleBasedBoard: any = null;
  for (const dashboard of userDashboards) {
    const board = dashboard.boards?.find((b: any) => b.boardSlug === boardSlug);
    if (board) {
      roleBasedBoard = board;
      boardId = board.boardId;
      break;
    }
  }

  // Check for user's custom dashboard config (per-user overrides)
  const customConfig = await getUserCustomConfig(userRole, identity.userId || '', clientId, identity.companyId);

  if (customConfig) {
    let customBoard = customConfig.boards?.find((b: any) => b.boardSlug === boardSlug && b.enabled !== false);

    if (!customBoard && boardSlug === 'case-management') {
      customBoard = customConfig.boards?.find((b: any) => b.enabled !== false);
    }

    if (customBoard) {
      const inheritedFromCompany = (customConfig as any)._inheritedFromCompany === true;
      if (roleBasedBoard && !inheritedFromCompany) {
        boardConfig = {
          ...customBoard,
          boardId: roleBasedBoard.boardId,
          // Preserve security filters and display settings from role-based config when custom config doesn't override them
          filterConfig: customBoard.filterConfig || roleBasedBoard.filterConfig,
          cascadeFilterConfig: customBoard.cascadeFilterConfig || roleBasedBoard.cascadeFilterConfig,
          displayFilter: customBoard.displayFilter || roleBasedBoard.displayFilter,
          visibleColumns: customBoard.visibleColumns?.length > 0 ? customBoard.visibleColumns : roleBasedBoard.visibleColumns,
          // Rename overrides: custom wins per-board / per-column, fall back to role-based (global)
          boardLabel: customBoard.boardLabel || roleBasedBoard.boardLabel,
          columnLabels: { ...(roleBasedBoard.columnLabels || {}), ...(customBoard.columnLabels || {}) },
          // Export settings: the custom board's own setting wins when it has one; otherwise the
          // role board's. (A custom board that never had export configured inherits the role's.)
          exportConfig: customBoard.exportConfig ?? roleBasedBoard.exportConfig,
        };
        boardId = roleBasedBoard.boardId;
      } else {
        // Company-inherited config (or no role-based board): use the company/custom board AS-IS
        // so an inheriting external user sees the SAME data as the company. Critically, do NOT
        // layer the external_user role-based security filter (e.g. match_user_email) on top,
        // which would wrongly narrow the board to that one user's own patients (0 results).
        boardConfig = { ...customBoard };
        boardId = roleBasedBoard?.boardId || customBoard.boardId;
        if (boardId) boardConfig.boardId = boardId;
      }
      userDashboards = [{ boards: customConfig.boards }];
      source = 'custom';
      console.log(`[BoardConfig] Using custom config for user, board: ${customBoard.boardName}, boardId: ${boardId}, inherited: ${inheritedFromCompany}, hasFilter: ${!!boardConfig.filterConfig}`);
    } else if (roleBasedBoard) {
      boardConfig = roleBasedBoard;
    }
  } else if (roleBasedBoard) {
    boardConfig = roleBasedBoard;
  }

  // Fallback for medical_practice: use selectedBoards directly
  if (!boardConfig && userRole === 'medical_practice') {
    const selectedBoards = clientData?.mondayConfig?.selectedBoards || [];
    const selectedBoard = selectedBoards.find((b: any) => b.boardSlug === boardSlug);
    if (selectedBoard) {
      boardConfig = {
        boardId: selectedBoard.boardId,
        boardName: selectedBoard.boardName,
        boardSlug: selectedBoard.boardSlug,
        visibleColumns: [],
        editableColumns: [],
        enabled: true
      };
      boardId = selectedBoard.boardId;
      source = 'practice-fallback';
    }
  }

  if (!boardConfig || !boardId) return null;
  return { boardConfig, boardId: String(boardId), userDashboards, roleBasedBoard, source };
}
