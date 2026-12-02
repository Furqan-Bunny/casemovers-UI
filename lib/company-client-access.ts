import { adminDb } from './firebase-admin';

/**
 * Company-inherited providers / non-providers do NOT carry `availableClients` in their
 * stakeholder session (only company_admins do). But when their external company runs a
 * custom dashboard config, they inherit access to every client linked to that company.
 *
 * This authorizes a requested clientId against the user's company's linked clients —
 * mirroring the board/stream route (boards/[boardSlug]/stream/route.ts) — so opening a
 * patient / events / updates from a company board (e.g. OneTree Health Appointments)
 * isn't wrongly rejected with "Access denied: invalid client".
 *
 * Returns every client linked to the user's company. It does NOT require the COMPANY to have
 * customDashboardConfig.enabled — a user's multi-client access can also come from their OWN
 * per-user custom config (boards from several linked practices). Clientid-level authorization
 * is deliberately permissive here; the real gate is row-level (verifyPatientAccess), which
 * still hides any patient not visible through an authorized, security-filtered board.
 */
export async function getUserCompanyLinkedClientIds(
  userId: string | undefined,
  companyId?: string | null
): Promise<string[]> {
  try {
    let cId = companyId || null;

    // Fall back to the external user doc if the session didn't carry companyId.
    if (!cId && userId) {
      const extUserDoc = await adminDb.collection('externalUsers').doc(userId).get();
      cId = extUserDoc.exists ? (extUserDoc.data()?.companyId ?? null) : null;
    }
    if (!cId) return [];

    const companySnap = await adminDb.collection('externalCompanies')
      .where('companyId', '==', cId)
      .limit(1)
      .get();
    if (companySnap.empty) return [];

    const companyData = companySnap.docs[0].data();

    const linkedClientIds = new Set<string>([
      ...(Array.isArray(companyData?.clients) ? companyData.clients.map((c: any) => String(c.clientId)) : []),
      ...(companyData?.clientId ? [String(companyData.clientId)] : []),
    ]);

    return Array.from(linkedClientIds);
  } catch {
    return [];
  }
}

/**
 * All clients linked to a company, as {clientId, clientName} — NOT gated by
 * customDashboardConfig (unlike getUserCompanyLinkedClientIds). Used by the
 * extension's multi-client feature so a company user (e.g. a law firm linked to
 * Sport Ortho + OneTree) can load and merge data from every linked client.
 */
export async function getCompanyClients(
  companyId?: string | null
): Promise<Array<{ clientId: string; clientName: string }>> {
  if (!companyId) return [];
  try {
    const snap = await adminDb.collection('externalCompanies')
      .where('companyId', '==', companyId)
      .limit(1)
      .get();
    if (snap.empty) return [];

    const data = snap.docs[0].data();
    const list: Array<{ clientId: string; clientName: string }> = Array.isArray(data?.clients)
      ? data.clients.map((c: any) => ({ clientId: String(c.clientId), clientName: String(c.clientName || '') }))
      : [];

    // Include the legacy single clientId if not already present.
    if (data?.clientId && !list.some((c) => c.clientId === String(data.clientId))) {
      list.push({ clientId: String(data.clientId), clientName: String(data.clientName || '') });
    }
    return list;
  } catch {
    return [];
  }
}

export async function isClientLinkedToUserCompany(
  userId: string | undefined,
  companyId: string | undefined | null,
  requestedClientId: string
): Promise<boolean> {
  const linked = await getUserCompanyLinkedClientIds(userId, companyId);
  return linked.includes(String(requestedClientId));
}
