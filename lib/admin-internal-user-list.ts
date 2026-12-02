/**
 * The internalUsers fields returned by GET /api/admin/internal-users (F-12, security rule 9).
 *
 * The route used to spread the whole Firestore document, which sent password hashes, temporary
 * passwords, password history and invitation tokens to the browser. Only the fields
 * the admin pages read are listed here (hooks/use-admin-all-users.ts,
 * hooks/use-admin-internal-users.ts, app/dashboard/admin/page.tsx,
 * components/admin/copy-dashboard-picker.tsx). Pure so it is unit-tested
 * (tests/admin-internal-user-list.test.ts).
 */
export function adminInternalUserListFields(id: string, data: Record<string, any>) {
  return {
    id,
    internalUserId: data.internalUserId || null,
    name: data.name || '',
    email: data.email || '',
    // Contact number shown in the directory (the invite stores the same number for 2FA).
    phone: data.phone || data.mfaPhone || null,
    role: data.role || null,
    clientId: data.clientId || null,
    invitedBy: data.invitedBy || null,
    documentsAccessed: data.documentsAccessed || 0,
    createdAt: data.createdAt || null,
    lastAccessAt: data.lastAccessAt || null,
    lastPortalAccessAt: data.lastPortalAccessAt || null,
    lastExtensionAccessAt: data.lastExtensionAccessAt || null,
    mfaEnabled: data.mfaEnabled === true,
  };
}
