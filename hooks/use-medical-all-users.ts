import { useState, useCallback } from 'react';
import { useAuth } from './use-auth';
import { getCsrfToken } from '@/lib/csrf';

interface ExternalUser {
  id: string;
  externalUserId: string;
  name: string;
  email: string;
  role: 'provider' | 'non-provider' | 'company_admin';
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  documentsAccessed: number;
  documents?: number;
  invitedBy?: string;
  companyId?: string;
  companyName?: string;
  customDashboardConfig?: any;
  assignedDashboardName?: string | null;
}

interface InternalUser {
  id: string;
  internalUserId: string;
  name: string;
  email: string;
  role: string;
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  invitedBy?: string;
  customDashboardConfig?: any;
  assignedDashboardName?: string | null;
}

interface ExternalCompany {
  id: string;
  companyId: string;
  companyName: string;
  companyDomain: string;
  adminEmail: string;
  adminName: string;
  status: 'pending' | 'active' | 'inactive';
  totalUsers: number;
  activeUsers: number;
  companyType: string;
  createdAt?: any;
  customDashboardConfig?: any;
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
  clients?: { clientId: string; clientName: string }[];
  lastLogin?: string;
  createdAt?: string;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  customDashboardConfig?: any;
}

export const useMedicalAllUsers = () => {
  const { user } = useAuth();
  const [externalUsers, setExternalUsers] = useState<ExternalUser[]>([]);
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
  const [companies, setCompanies] = useState<ExternalCompany[]>([]);
  const [attorneys, setAttorneys] = useState<Attorney[]>([]);
  const [lawFirms, setLawFirms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Helper to get auth token (may return null for session-based auth)
  const getAuthToken = useCallback(async () => {
    if (!user) return null;
    try {
      // Try to get Firebase token if available
      if (typeof user.getIdToken === 'function') {
        return await user.getIdToken();
      }
      return null;
    } catch (err) {
      console.error('Failed to get auth token:', err);
      return null;
    }
  }, [user]);

  // Helper to build headers (supports both token and session-based auth)
  const buildHeaders = useCallback((token: string | null): Record<string, string> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-csrf-token': getCsrfToken()
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }, []);

  // Fetch external users for this medical practice
  const fetchExternalUsers = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/external-users', {
        method: 'GET',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch external users');
      }

      const data = await response.json();

      // Transform data for frontend
      const transformedUsers = (data.externalUsers || []).map((user: any) => ({
        id: user.id,
        externalUserId: user.externalUserId || user.id,
        name: user.name,
        email: user.email,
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
        documentsAccessed: user.documentsAccessed || 0,
        documents: user.documents || 0,
        invitedBy: user.invitedBy,
        companyId: user.companyId,
        companyName: user.companyName,
        // Pass through so the User Directory can show which dashboard is assigned.
        customDashboardConfig: user.customDashboardConfig || null,
        assignedDashboardName: user.assignedDashboardName || null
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
  }, [getAuthToken]);

  // Fetch internal users for this medical practice
  const fetchInternalUsers = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/internal-users', {
        method: 'GET',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch internal users');
      }

      const data = await response.json();

      // Transform data for frontend
      const transformedUsers = (data.internalUsers || []).map((user: any) => ({
        id: user.id,
        internalUserId: user.internalUserId || user.id,
        name: user.name,
        email: user.email,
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
        invitedBy: user.invitedBy,
        // Pass through so the User Directory can show which dashboard is assigned.
        customDashboardConfig: user.customDashboardConfig || null,
        assignedDashboardName: user.assignedDashboardName || null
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
  }, [getAuthToken]);

  // Fetch companies for this medical practice
  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/external-companies', {
        method: 'GET',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch companies');
      }

      const data = await response.json();
      setCompanies(data.companies || []);
      return data.companies || [];
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to fetch companies:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [getAuthToken]);

  // Fetch attorneys for this medical practice
  const fetchAttorneys = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/attorneys', {
        method: 'GET',
        headers: buildHeaders(token),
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
        phone: attorney.phone,
        role: attorney.role || 'attorney',
        status: attorney.status,
        lawFirmName: attorney.lawFirmName,
        lawFirmId: attorney.lawFirmId,
        clients: attorney.clients || [],
        lastLogin: attorney.lastLogin?._seconds
          ? new Date(attorney.lastLogin._seconds * 1000).toLocaleDateString()
          : '-',
        createdAt: attorney.createdAt?._seconds
          ? new Date(attorney.createdAt._seconds * 1000).toLocaleDateString()
          : 'N/A',
        mfaEnabled: attorney.mfaEnabled || false,
        mfaPhone: attorney.mfaPhone,
        // Pass through so the User Directory can show which dashboard is assigned.
        customDashboardConfig: attorney.customDashboardConfig || null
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
  }, [getAuthToken]);

  // Fetch law firms for attorney invite modal
  const fetchLawFirms = useCallback(async () => {
    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/law-firms', {
        method: 'GET',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setLawFirms(data.lawFirms || []);
      }
    } catch (error) {
      console.error('Error fetching law firms:', error);
    }
  }, [getAuthToken]);

  // Invite external user
  const inviteExternalUser = useCallback(async (data: {
    name: string;
    email: string;
    role: 'provider' | 'non-provider';
    companyId?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/external-users', {
        method: 'POST',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite user');
      }

      const result = await response.json();
      await fetchExternalUsers();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Invite internal user
  const inviteInternalUser = useCallback(async (data: {
    name: string;
    email: string;
    role: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/internal-users', {
        method: 'POST',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite user');
      }

      const result = await response.json();
      await fetchInternalUsers();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Invite company
  const inviteCompany = useCallback(async (data: {
    companyName: string;
    companyDomain: string;
    companyType: string;
    adminName: string;
    adminEmail: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/external-companies', {
        method: 'POST',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite company');
      }

      const result = await response.json();
      await fetchCompanies();
      return { success: true, message: result.message };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchCompanies]);

  // Invite attorney
  const inviteAttorney = useCallback(async (data: {
    name: string;
    email: string;
    phone?: string;
    lawFirmId?: string;
    // Monday.com Contact Directory fields
    mondayItemId?: string;
    mondayBoardId?: string;
    portalIdColumnId?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/attorneys', {
        method: 'POST',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(data)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite attorney');
      }

      const result = await response.json();
      await fetchAttorneys();
      return { success: true, message: result.message, mondayUpdated: result.mondayUpdated || false, temporaryPassword: result.temporaryPassword, emailSent: result.emailSent };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchAttorneys]);

  // Revoke external user access
  const revokeAccess = useCallback(async (externalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/external-users?id=${externalUserId}&action=revoke`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      await fetchExternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Delete external user
  const deleteExternalUser = useCallback(async (externalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/external-users?id=${externalUserId}&action=delete`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      await fetchExternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Resend external user invitation
  const resendInvitation = useCallback(async (externalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/external-users', {
        method: 'PATCH',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify({
          externalUserId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      await fetchExternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Revoke internal user access
  const revokeInternalAccess = useCallback(async (internalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/internal-users?id=${internalUserId}&action=revoke`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      await fetchInternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Delete internal user
  const deleteInternalUser = useCallback(async (internalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/internal-users?id=${internalUserId}&action=delete`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      await fetchInternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Resend internal user invitation
  const resendInternalInvitation = useCallback(async (internalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/internal-users', {
        method: 'PATCH',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify({
          internalUserId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      await fetchInternalUsers();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Revoke company access
  const revokeCompanyAccess = useCallback(async (companyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/external-companies?id=${companyId}&action=revoke`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      await fetchCompanies();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchCompanies]);

  // Delete company
  const deleteCompany = useCallback(async (companyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/external-companies?id=${companyId}&action=delete`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete company');
      }

      await fetchCompanies();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchCompanies]);

  // Resend company invitation
  const resendCompanyInvitation = useCallback(async (companyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/external-companies', {
        method: 'PATCH',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify({
          companyId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      await fetchCompanies();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchCompanies]);

  // Revoke attorney access
  const revokeAttorneyAccess = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/attorneys?id=${attorneyId}&action=revoke`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      await fetchAttorneys();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchAttorneys]);

  // Delete attorney
  const deleteAttorney = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch(`/api/medical/attorneys?id=${attorneyId}&action=delete`, {
        method: 'DELETE',
        headers: buildHeaders(token),
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete attorney');
      }

      await fetchAttorneys();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchAttorneys]);

  // Resend attorney invitation
  const resendAttorneyInvitation = useCallback(async (attorneyId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      const response = await fetch('/api/medical/attorneys', {
        method: 'PATCH',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify({
          attorneyId,
          action: 'resend'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to resend invitation');
      }

      await fetchAttorneys();
      return { success: true };
    } catch (err: any) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchAttorneys]);

  return {
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    lawFirms,
    loading,
    error,
    fetchExternalUsers,
    fetchInternalUsers,
    fetchCompanies,
    fetchAttorneys,
    fetchLawFirms,
    inviteExternalUser,
    inviteInternalUser,
    inviteCompany,
    inviteAttorney,
    revokeAccess,
    deleteExternalUser,
    resendInvitation,
    revokeInternalAccess,
    deleteInternalUser,
    resendInternalInvitation,
    revokeCompanyAccess,
    deleteCompany,
    resendCompanyInvitation,
    revokeAttorneyAccess,
    deleteAttorney,
    resendAttorneyInvitation
  };
};
