import { adminDb } from '@/lib/firebase-admin';

/**
 * Company admins' sessions carry a snapshot of their practices (`availableClients`)
 * taken at login. After a practice is added to / removed from their company, rewrite
 * that snapshot on their ACTIVE sessions from the (already updated) externalUsers doc,
 * so the change applies immediately — a removed practice stops being accessible
 * without waiting for the session to expire, and an added one appears without
 * signing in again.
 *
 * Only `availableClients` is touched, and only with the same value a fresh login
 * would produce. Other members (providers / non-providers) read the company's
 * practices live, so their sessions need no update.
 *
 * Returns the number of sessions updated. Best-effort: never throws.
 */
export async function refreshCompanyAdminSessionClients(companyId: string): Promise<number> {
  try {
    const admins = await adminDb.collection('externalUsers')
      .where('companyId', '==', companyId)
      .where('role', '==', 'company_admin')
      .get();

    let updated = 0;
    for (const adminDoc of admins.docs) {
      const userData = adminDoc.data();
      const clients: any[] = Array.isArray(userData.clients) ? userData.clients : [];
      const availableClients = clients
        .filter((c: any) => c?.clientId)
        .map((c: any) => ({
          clientId: c.clientId,
          clientName: c.clientName,
          ...(c.assignedAt ? { assignedAt: c.assignedAt } : {}),
        }));

      // Sessions store both the externalUsers doc id and the Firebase uid.
      const queries = [
        adminDb.collection('externalUserSessions').where('externalUserId', '==', adminDoc.id).get(),
      ];
      if (userData.userId) {
        queries.push(adminDb.collection('externalUserSessions').where('userId', '==', userData.userId).get());
      }
      const refs = new Map<string, FirebaseFirestore.DocumentReference>();
      for (const snap of await Promise.all(queries)) {
        for (const d of snap.docs) {
          const s = d.data();
          // Only this admin's active company-admin sessions. 2FA logins don't store
          // companyId on the session, so accept a missing one; never another company's.
          if (s?.isActive === true && s.role === 'company_admin' && (!s.companyId || s.companyId === companyId)) {
            refs.set(d.id, d.ref);
          }
        }
      }
      if (refs.size === 0) continue;

      const batch = adminDb.batch();
      refs.forEach(ref => batch.update(ref, { availableClients, clientsRefreshedAt: new Date() }));
      await batch.commit();
      updated += refs.size;
    }
    return updated;
  } catch (err) {
    console.error('[company-session-clients] refresh failed:', err);
    return 0;
  }
}
