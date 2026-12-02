import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './use-auth';
import { auth } from '@/lib/firebase';
import { getCsrfToken } from '@/lib/csrf';

interface InternalUser {
  id: string;
  internalUserId: string;
  name: string;
  email: string;
  phone?: string;
  role: 'provider' | 'non-provider';
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  documentsAccessed: number;
  invitedBy?: string;
  clientId: string;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  customDashboardConfig?: any;
  assignedDashboardName?: string | null;
}

interface InviteInternalUserData {
  name: string;
  email: string;
  role: 'provider' | 'non-provider';
}

export const useMedicalInternalUsers = () => {
  const { user } = useAuth();
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get auth token (may return null for session-based auth)
  const getAuthToken = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    try {
      return await currentUser.getIdToken();
    } catch (error) {
      console.error('Failed to get auth token:', error);
      return null;
    }
  }, []);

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

  // Fetch internal users
  const fetchInternalUsers = useCallback(async (filters?: {
    status?: string;
    role?: string;
    search?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.role) queryParams.append('role', filters.role);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/medical/internal-users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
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
      const transformedUsers = data.internalUsers.map((user: any) => ({
        id: user.id,
        internalUserId: user.internalUserId,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        clientId: user.clientId,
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
        invitedBy: user.invitedBy,
        mfaEnabled: user.mfaEnabled || false,
        mfaPhone: user.mfaPhone,
        // Pass through so the User Directory can show which dashboard is assigned
        // (Custom / Copied from X / role-based dashboard name).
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

  // Invite internal user
  const inviteInternalUser = useCallback(async (userData: InviteInternalUserData) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const response = await fetch('/api/medical/internal-users/invite', {
        method: 'POST',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(userData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite internal user');
      }

      const data = await response.json();

      // Refresh the list after successful invitation
      await fetchInternalUsers();

      return { success: true, message: data.message, temporaryPassword: data.temporaryPassword, emailSent: data.emailSent };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to invite internal user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Revoke internal user access
  const revokeAccess = useCallback(async (internalUserId: string) => {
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

      const data = await response.json();

      // Refresh the list after successful revocation
      await fetchInternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to revoke access:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Permanently delete internal user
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

      const data = await response.json();

      // Refresh the list after successful deletion
      await fetchInternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to delete user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Update internal user (restore access, resend invitation)
  const updateInternalUser = useCallback(async (
    internalUserId: string,
    action: 'restore' | 'resend'
  ) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();

      const body: any = {
        internalUserId,
        action
      };

      const response = await fetch('/api/medical/internal-users', {
        method: 'PATCH',
        headers: buildHeaders(token),
        credentials: 'include',
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `Failed to ${action} user`);
      }

      const data = await response.json();

      // Refresh the list after successful update
      await fetchInternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error(`Failed to ${action} user:`, err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchInternalUsers]);

  // Fetch internal users on mount
  useEffect(() => {
    fetchInternalUsers();
  }, []);

  return {
    internalUsers,
    loading,
    error,
    fetchInternalUsers,
    inviteInternalUser,
    revokeAccess,
    deleteInternalUser,
    updateInternalUser,
    restoreAccess: (internalUserId: string) =>
      updateInternalUser(internalUserId, 'restore'),
    resendInvitation: (internalUserId: string) =>
      updateInternalUser(internalUserId, 'resend')
  };
};
