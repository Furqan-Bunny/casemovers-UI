import { useState, useCallback } from 'react';
import type { ExistingUser } from '@/components/admin/existing-user-resend';
import type { DashboardListItem } from '@/lib/user-dashboard-list';

// Epoch ms of a Firestore timestamp as the API serializes it ({ _seconds } or an ISO string).
// Used to sort by recency; the display strings below only have day precision.
function toEpochMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts._seconds === 'number') return ts._seconds * 1000;
  const ms = new Date(ts).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

interface ExternalUser {
  id: string;
  externalUserId: string;
  name: string;
  email: string;
  phone?: string;
  role: 'provider' | 'non-provider' | 'company_admin';
  displayRole?: string; // Custom role text when role is 'other'
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  lastPortalAccess: string;
  lastExtensionAccess: string;
  documentsAccessed: number;
  invitedBy?: string;
  clientId: string;
  clientName?: string;
  linkedPractices?: { clientId: string; clientName: string }[];
  companyId?: string;
  companyName?: string;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  hasCustomDashboard?: boolean;
  copiedFromName?: string | null;
  assignedDashboardName?: string | null;
  /** Where an admin edits the dashboard shown in the Dashboard column. */
  dashboardHref?: string | null;
  /** A company admin's own saved config, which the portal never uses (they get the company's). */
  ownDashboardUnused?: boolean;
  /** Every dashboard the user sees, in runtime order. */
  dashboards?: DashboardListItem[];
  /** The company's Firestore doc id (for links to the company page). */
  companyDocId?: string | null;
  /** Last access as epoch ms (0 when never), for sorting. */
  lastAccessTs?: number;
}

interface InternalUser {
  id: string;
  internalUserId: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  lastPortalAccess: string;
  lastExtensionAccess: string;
  invitedBy?: string;
  clientId: string;
  clientName?: string;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  hasCustomDashboard?: boolean;
  copiedFromName?: string | null;
  assignedDashboardName?: string | null;
  /** Where an admin edits the dashboard shown in the Dashboard column. */
  dashboardHref?: string | null;
  dashboards?: DashboardListItem[];
}

interface ExternalCompany {
  id: string;
  companyId: string;
  companyName: string;
  companyDomain: string;
  adminEmail: string | null; // null when the company has no admin yet
  adminName: string | null;
  adminPhone?: string;
  status: 'pending' | 'active' | 'inactive' | 'revoked';
  totalUsers: number;
  activeUsers: number;
  companyType: string;
  clientId: string;
  clientDocId: string; // The actual stored clientId (document ID) in externalCompanies
  clientName?: string;
  clients?: { clientId: string; clientName: string; assignedAt?: any }[];
  createdAt?: any;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  hasCustomDashboard?: boolean;
  copiedFromName?: string | null;
  assignedDashboardName?: string | null;
  /** Where an admin edits the dashboard shown in the Dashboard column. */
  dashboardHref?: string | null;
  dashboards?: DashboardListItem[];
}

interface Client {
  id: string;
  clientId: string;
  clientName: string;
  practiceName: string;
}

interface Attorney {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: 'pending' | 'active' | 'revoked';
  lawFirmName?: string;
  lawFirmId?: string;
  clientName?: string;
  clientId?: string;
  clients?: { clientId: string; clientName: string }[];
  lastLogin?: any;
  lastPortalAccess?: string;
  lastExtensionAccess?: string;
  createdAt?: any;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  hasCustomDashboard?: boolean;
  copiedFromName?: string | null;
  isIndependentDashboard?: boolean;
  customDashboardName?: string | null;
  assignedDashboardName?: string | null;
  /** Where an admin edits the dashboard shown in the Dashboard column. */
  dashboardHref?: string | null;
  dashboards?: DashboardListItem[];
  /** Last access as epoch ms (0 when never), for sorting. */
  lastAccessTs?: number;
}

export const useAdminAllUsers = () => {
  const [externalUsers, setExternalUsers] = useState<ExternalUser[]>([]);
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
  const [companies, setCompanies] = useState<ExternalCompany[]>([]);
  const [attorneys, setAttorneys] = useState<Attorney[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get CSRF token from cookies
  const getCSRFToken = useCallback(() => {
    // Get csrf token from document cookies
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'csrf-token') {
        return decodeURIComponent(value);
      }
    }
    return null;
  }, []);

  // Fetch all clients
  const fetchClients = useCallback(async () => {
    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch('/api/admin/clients', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        throw new Error('Failed to fetch clients');
      }

      const data = await response.json();
      setClients(data.clients || []);
      return data.clients || [];
    } catch (err: any) {
      console.error('Failed to fetch clients:', err);
      return [];
    }
  }, [getCSRFToken]);

  // Fetch all external users across all clients
  const fetchAllExternalUsers = useCallback(async (filters?: {
    status?: string;
    role?: string;
    clientId?: string;
    search?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.role) queryParams.append('role', filters.role);
      if (filters?.clientId) queryParams.append('clientId', filters.clientId);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/admin/external-users/all${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch external users');
      }

      const data = await response.json();

      // Transform data for frontend
      const transformedUsers = data.externalUsers.map((user: any) => ({
        id: user.id,
        externalUserId: user.externalUserId,
        name: user.name,
        email: user.email,
        phone: user.phone || user.mfaPhone || null,
        role: user.role,
        displayRole: user.displayRole || null, // Custom role text
        status: user.status,
        invitedDate: user.createdAt?._seconds
          ? new Date(user.createdAt._seconds * 1000).toLocaleDateString()
          : user.createdAt
          ? new Date(user.createdAt).toLocaleDateString()
          : 'N/A',
        lastAccess: user.lastAccessAt?._seconds
          ? new Date(user.lastAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastAccessAt
          ? new Date(user.lastAccessAt).toLocaleDateString()
          : '-',
        lastPortalAccess: user.lastPortalAccessAt?._seconds
          ? new Date(user.lastPortalAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastPortalAccessAt
          ? new Date(user.lastPortalAccessAt).toLocaleDateString()
          : user.lastAccessAt?._seconds
          ? new Date(user.lastAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastAccessAt
          ? new Date(user.lastAccessAt).toLocaleDateString()
          : '-',
        lastExtensionAccess: user.lastExtensionAccessAt?._seconds
          ? new Date(user.lastExtensionAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastExtensionAccessAt
          ? new Date(user.lastExtensionAccessAt).toLocaleDateString()
          : '-',
        documentsAccessed: user.documentsAccessed || 0,
        invitedBy: user.invitedBy,
        clientId: user.clientId,
        clientDocId: user.clientDocId || user.clientId, // The actual stored clientId in externalUsers
        clientName: user.clientName,
        linkedPractices: user.linkedPractices || [], // Every practice the user is connected to
        companyId: user.companyId,
        companyName: user.companyName,
        mfaEnabled: user.mfaEnabled || false,
        mfaPhone: user.mfaPhone || null,
        hasCustomDashboard: user.hasCustomDashboard || false,
        copiedFromName: user.copiedFromName || null,
        // Preserve these so the directory badge can show an independent copy's custom name
        // (e.g. "QA Independent Dashboard") instead of a generic "Custom".
        isIndependentDashboard: user.isIndependentDashboard || false,
        customDashboardName: user.customDashboardName || null,
        ownDashboardUnused: user.ownDashboardUnused || false,
        assignedDashboardName: user.assignedDashboardName || null,
        dashboardHref: user.dashboardHref || null,
        dashboards: Array.isArray(user.dashboards) ? user.dashboards : [],
        companyDocId: user.companyDocId || null,
        lastAccessTs: toEpochMs(user.lastAccessAt)
      }));

      setExternalUsers(transformedUsers);
      return transformedUsers;
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to fetch external users:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken]);

  // Fetch all internal users across all clients
  const fetchAllInternalUsers = useCallback(async (filters?: {
    status?: string;
    role?: string;
    clientId?: string;
    search?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.role) queryParams.append('role', filters.role);
      if (filters?.clientId) queryParams.append('clientId', filters.clientId);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/admin/internal-users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch internal users');
      }

      const data = await response.json();

      // Transform data for frontend
      const transformedUsers = data.internalUsers.map((user: any) => ({
        id: user.id,
        internalUserId: user.internalUserId,
        name: user.name,
        email: user.email,
        phone: user.phone || user.mfaPhone || null,
        role: user.role,
        status: user.status,
        invitedDate: user.createdAt?._seconds
          ? new Date(user.createdAt._seconds * 1000).toLocaleDateString()
          : user.createdAt
          ? new Date(user.createdAt).toLocaleDateString()
          : 'N/A',
        lastAccess: user.lastAccessAt?._seconds
          ? new Date(user.lastAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastAccessAt
          ? new Date(user.lastAccessAt).toLocaleDateString()
          : '-',
        lastPortalAccess: user.lastPortalAccessAt?._seconds
          ? new Date(user.lastPortalAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastPortalAccessAt
          ? new Date(user.lastPortalAccessAt).toLocaleDateString()
          : user.lastAccessAt?._seconds
          ? new Date(user.lastAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastAccessAt
          ? new Date(user.lastAccessAt).toLocaleDateString()
          : '-',
        lastExtensionAccess: user.lastExtensionAccessAt?._seconds
          ? new Date(user.lastExtensionAccessAt._seconds * 1000).toLocaleDateString()
          : user.lastExtensionAccessAt
          ? new Date(user.lastExtensionAccessAt).toLocaleDateString()
          : '-',
        invitedBy: user.invitedBy,
        clientId: user.clientId,
        clientName: user.clientName,
        mfaEnabled: user.mfaEnabled || false,
        mfaPhone: user.mfaPhone || null,
        hasCustomDashboard: user.hasCustomDashboard || false,
        copiedFromName: user.copiedFromName || null,
        // Preserve so the directory badge shows an independent copy's custom name, not "Custom".
        isIndependentDashboard: user.isIndependentDashboard || false,
        customDashboardName: user.customDashboardName || null,
        assignedDashboardName: user.assignedDashboardName || null,
        dashboardHref: user.dashboardHref || null,
        dashboards: Array.isArray(user.dashboards) ? user.dashboards : []
      }));

      setInternalUsers(transformedUsers);
      return transformedUsers;
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to fetch internal users:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken]);

  // Fetch all external companies across all clients
  const fetchAllExternalCompanies = useCallback(async (filters?: {
    status?: string;
    clientId?: string;
    search?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.clientId) queryParams.append('clientId', filters.clientId);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/admin/external-companies/all${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch external companies');
      }

      const data = await response.json();
      setCompanies(data.companies || []);
      return data.companies || [];
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to fetch external companies:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken]);

  // Fetch all attorneys
  const fetchAllAttorneys = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/attorneys', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch attorneys');
      }

      const data = await response.json();

      // Transform data for frontend
      const transformedAttorneys = (data.attorneys || []).map((attorney: any) => ({
        id: attorney.id,
        name: attorney.name,
        email: attorney.email,
        phone: attorney.phone || attorney.mfaPhone || null,
        role: attorney.role || 'attorney',
        status: attorney.status,
        lawFirmName: attorney.lawFirmName,
        lawFirmId: attorney.lawFirmId,
        clientName: attorney.clientName,
        clientId: attorney.clientId,
        clients: attorney.clients || [],
        lastLogin: attorney.lastLogin?._seconds
          ? new Date(attorney.lastLogin._seconds * 1000).toLocaleDateString()
          : '-',
        lastPortalAccess: attorney.lastPortalAccessAt?._seconds
          ? new Date(attorney.lastPortalAccessAt._seconds * 1000).toLocaleDateString()
          : attorney.lastPortalAccessAt
          ? new Date(attorney.lastPortalAccessAt).toLocaleDateString()
          : attorney.lastLogin?._seconds
          ? new Date(attorney.lastLogin._seconds * 1000).toLocaleDateString()
          : '-',
        lastExtensionAccess: attorney.lastExtensionAccessAt?._seconds
          ? new Date(attorney.lastExtensionAccessAt._seconds * 1000).toLocaleDateString()
          : attorney.lastExtensionAccessAt
          ? new Date(attorney.lastExtensionAccessAt).toLocaleDateString()
          : '-',
        createdAt: attorney.createdAt?._seconds
          ? new Date(attorney.createdAt._seconds * 1000).toLocaleDateString()
          : 'N/A',
        mfaEnabled: attorney.mfaEnabled || false,
        mfaPhone: attorney.mfaPhone || null,
        hasCustomDashboard: attorney.hasCustomDashboard || false,
        copiedFromName: attorney.copiedFromName || null,
        isIndependentDashboard: attorney.isIndependentDashboard || false,
        customDashboardName: attorney.customDashboardName || null,
        assignedDashboardName: attorney.assignedDashboardName || null,
        dashboardHref: attorney.dashboardHref || null,
        dashboards: Array.isArray(attorney.dashboards) ? attorney.dashboards : [],
        lastAccessTs: toEpochMs(attorney.lastLogin)
      }));

      setAttorneys(transformedAttorneys);
      return transformedAttorneys;
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to fetch attorneys:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken]);

  // Revoke external user access
  const revokeAccess = useCallback(async (externalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch(`/api/admin/external-users?id=${externalUserId}&clientId=${clientId}&action=revoke`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      const data = await response.json();

      // Refresh the list after successful revocation
      await fetchAllExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to revoke access:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalUsers]);

  // Delete external user
  const deleteExternalUser = useCallback(async (externalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch(`/api/admin/external-users?id=${externalUserId}&clientId=${clientId}&action=delete`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      const data = await response.json();

      // Refresh the list after successful deletion
      await fetchAllExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to delete user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalUsers]);

  // Resend invitation
  const resendInvitation = useCallback(async (externalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch('/api/admin/external-users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify({
          externalUserId,
          clientId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      const data = await response.json();

      // Refresh the list after successful resend
      await fetchAllExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to resend invitation:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalUsers]);

  // Invite external user
  const inviteExternalUser = useCallback(async (data: {
    name: string;
    email: string;
    phone?: string;
    role: 'provider' | 'non-provider' | 'other';
    customRole?: string;
    clientId: string;
    companyId?: string | null;
    // Monday.com Contact Directory fields
    mondayItemId?: string;
    mondayBoardId?: string;
    portalIdColumnId?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/external-users/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        // The email already belongs to a portal user — hand it back so the form can
        // offer to resend that user's invitation instead of failing outright.
        if (errorData.existingUser) {
          setError(errorData.error);
          return { success: false, error: errorData.error as string, existingUser: errorData.existingUser as ExistingUser };
        }
        throw new Error(errorData.error || 'Failed to invite user');
      }

      const result = await response.json();
      await fetchAllExternalUsers();
      return { success: true, message: result.message, mondayUpdated: result.mondayUpdated || false, temporaryPassword: result.temporaryPassword, emailSent: result.emailSent };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalUsers]);

  // Invite internal user
  const inviteInternalUser = useCallback(async (data: {
    name: string;
    email: string;
    phone?: string;
    role: string;
    clientId: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/internal-users/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite user');
      }

      const result = await response.json();
      await fetchAllInternalUsers();
      return { success: true, message: result.message, temporaryPassword: result.temporaryPassword, emailSent: result.emailSent };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllInternalUsers]);

  // Invite external company
  const inviteExternalCompany = useCallback(async (data: {
    companyName: string;
    companyDomain: string;
    companyType: string;
    adminName: string;
    adminEmail: string;
    adminPhone?: string;
    clientIds: string[];
    mondayItemId?: string;
    mondayBoardId?: string;
    portalIdColumnId?: string;
    // The directory item picked for each practice (one per selected practice).
    mondaySelections?: Array<{ clientId: string; mondayItemId: string; mondayBoardId: string; portalIdColumnId: string }>;
    customDashboardConfig?: any;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/external-companies/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite company');
      }

      const result = await response.json();
      await fetchAllExternalCompanies();
      return { success: true, message: result.message, mondayUpdated: result.mondayUpdated, mondaySync: result.mondaySync as any[] | undefined, temporaryPassword: result.temporaryPassword, emailSent: result.emailSent };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalCompanies]);

  // Invite attorney
  const inviteAttorney = useCallback(async (data: {
    name: string;
    email: string;
    phone?: string;
    lawFirmId?: string;
    clientIds: string[];
    // Monday.com Contact Directory fields
    mondayItemId?: string;
    mondayBoardId?: string;
    portalIdColumnId?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/attorneys/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        // The email already belongs to a portal user — hand it back so the form can
        // offer to resend that user's invitation instead of failing outright.
        if (errorData.existingUser) {
          setError(errorData.error);
          return { success: false, error: errorData.error as string, existingUser: errorData.existingUser as ExistingUser };
        }
        throw new Error(errorData.error || 'Failed to invite attorney');
      }

      const result = await response.json();
      await fetchAllAttorneys();
      return { success: true, message: result.message, mondayUpdated: result.mondayUpdated || false, temporaryPassword: result.temporaryPassword, emailSent: result.emailSent };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllAttorneys]);

  // Revoke attorney access
  const revokeAttorneyAccess = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/attorneys?id=${attorneyId}&action=revoke`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke attorney access');
      }

      const result = await response.json();
      await fetchAllAttorneys();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllAttorneys]);

  // Resend attorney invitation
  const resendAttorneyInvitation = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/attorneys/invite', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify({ attorneyId, action: 'resend' })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      const result = await response.json();
      await fetchAllAttorneys();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllAttorneys]);

  // Delete attorney
  const deleteAttorney = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/attorneys?id=${attorneyId}&action=delete`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete attorney');
      }

      const result = await response.json();
      await fetchAllAttorneys();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllAttorneys]);

  // Resend internal user invitation
  const resendInternalUserInvitation = useCallback(async (internalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/internal-users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify({
          internalUserId,
          clientId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      const result = await response.json();
      await fetchAllInternalUsers();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllInternalUsers]);

  // Revoke internal user access
  const revokeInternalUserAccess = useCallback(async (internalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/internal-users?id=${internalUserId}&clientId=${clientId}&action=revoke`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      const result = await response.json();
      await fetchAllInternalUsers();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllInternalUsers]);

  // Delete internal user
  const deleteInternalUser = useCallback(async (internalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/internal-users?id=${internalUserId}&clientId=${clientId}&action=delete`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      const result = await response.json();
      await fetchAllInternalUsers();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllInternalUsers]);

  // Resend company invitation
  const resendCompanyInvitation = useCallback(async (companyId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch('/api/admin/external-companies', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify({
          companyId,
          clientId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      const result = await response.json();
      await fetchAllExternalCompanies();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalCompanies]);

  // Revoke company access
  const revokeCompanyAccess = useCallback(async (companyId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/external-companies?id=${companyId}&clientId=${clientId}&action=revoke`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke company access');
      }

      const result = await response.json();
      await fetchAllExternalCompanies();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalCompanies]);

  // Delete company
  const deleteCompany = useCallback(async (companyId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/external-companies?id=${companyId}&clientId=${clientId}&action=delete`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete company');
      }

      const result = await response.json();
      await fetchAllExternalCompanies();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchAllExternalCompanies]);

  return {
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    clients,
    loading,
    error,
    // Exposed so callers can optimistically patch rows (e.g. after bulk dashboard assign)
    // without waiting for a full refetch round-trip.
    setExternalUsers,
    setInternalUsers,
    setCompanies,
    setAttorneys,
    fetchClients,
    fetchAllExternalUsers,
    fetchAllInternalUsers,
    fetchAllExternalCompanies,
    fetchAllAttorneys,
    revokeAccess,
    deleteExternalUser,
    resendInvitation,
    inviteExternalUser,
    inviteInternalUser,
    inviteExternalCompany,
    inviteAttorney,
    revokeAttorneyAccess,
    resendAttorneyInvitation,
    deleteAttorney,
    revokeInternalUserAccess,
    resendInternalUserInvitation,
    deleteInternalUser,
    revokeCompanyAccess,
    resendCompanyInvitation,
    deleteCompany
  };
};
