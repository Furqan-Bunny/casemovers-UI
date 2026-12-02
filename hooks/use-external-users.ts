import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './use-auth';
import { auth } from '@/lib/firebase';
import { csrfHeaders } from '@/lib/csrf';

interface ExternalUser {
  id: string;
  externalUserId: string;
  name: string;
  email: string;
  phone?: string;
  role: 'provider' | 'non-provider';
  displayRole?: string;
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  documentsAccessed: number;
  invitedBy?: string;
  mfaEnabled?: boolean;
  mfaPhone?: string;
  companyName?: string;
  customDashboardConfig?: any;
  assignedDashboardName?: string | null;
}

interface InviteExternalUserData {
  name: string;
  email: string;
  phone?: string;
  role: 'provider' | 'non-provider' | 'other';
  customRole?: string;
  companyId?: string;
  // Monday.com Contact Directory fields
  mondayItemId?: string;
  mondayBoardId?: string;
  portalIdColumnId?: string;
}

export const useExternalUsers = () => {
  const { user } = useAuth();
  const [externalUsers, setExternalUsers] = useState<ExternalUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get auth token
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

  // Fetch external users
  const fetchExternalUsers = useCallback(async (filters?: {
    status?: string;
    role?: string;
    search?: string;
  }) => {
    setLoading(true);
    setError(null);

    try {
      // Medical sessions are cookie-based (promoted internal admins and admin
      // read-only preview have NO Firebase auth user), so a Firebase ID token may
      // be absent. The API authorizes via the session cookie (verifyMedicalSession),
      // so send credentials and only attach the Bearer token when one exists.
      const token = await getAuthToken();

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.role) queryParams.append('role', filters.role);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/medical/external-users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          ...csrfHeaders(),
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          'Content-Type': 'application/json'
        }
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
        phone: user.phone,
        role: user.role,
        displayRole: user.displayRole || null,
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
        invitedBy: user.invitedBy,
        mfaEnabled: user.mfaEnabled || false,
        mfaPhone: user.mfaPhone,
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

  // Invite external user
  const inviteExternalUser = useCallback(async (userData: InviteExternalUserData) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const response = await fetch('/api/medical/external-users/invite', {
        method: 'POST',
        headers: {
          ...csrfHeaders(),
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(userData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite external user');
      }

      const data = await response.json();

      // Refresh the list after successful invitation
      await fetchExternalUsers();

      return { success: true, message: data.message, mondayUpdated: data.mondayUpdated || false, temporaryPassword: data.temporaryPassword, emailSent: data.emailSent };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to invite external user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Revoke external user access
  const revokeAccess = useCallback(async (externalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const response = await fetch(`/api/medical/external-users?id=${externalUserId}&action=revoke`, {
        method: 'DELETE',
        headers: {
          ...csrfHeaders(),
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to revoke access');
      }

      const data = await response.json();

      // Refresh the list after successful revocation
      await fetchExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to revoke access:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Permanently delete external user
  const deleteExternalUser = useCallback(async (externalUserId: string) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const response = await fetch(`/api/medical/external-users?id=${externalUserId}&action=delete`, {
        method: 'DELETE',
        headers: {
          ...csrfHeaders(),
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      const data = await response.json();

      // Refresh the list after successful deletion
      await fetchExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to delete user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Update external user (restore access, resend invitation)
  const updateExternalUser = useCallback(async (
    externalUserId: string,
    action: 'restore' | 'resend'
  ) => {
    setLoading(true);
    setError(null);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('No authentication token available');
      }

      const body: any = {
        externalUserId,
        action
      };

      const response = await fetch('/api/medical/external-users', {
        method: 'PATCH',
        headers: {
          ...csrfHeaders(),
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `Failed to ${action} user`);
      }

      const data = await response.json();

      // Refresh the list after successful update
      await fetchExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error(`Failed to ${action} user:`, err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getAuthToken, fetchExternalUsers]);

  // Log activity
  const logActivity = useCallback(async (
    action: string,
    description: string,
    metadata?: any
  ) => {
    try {
      const token = await getAuthToken();
      if (!token) return;

      await fetch('/api/medical/external-users/activity', {
        method: 'POST',
        headers: {
          ...csrfHeaders(),
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          action,
          description,
          metadata
        })
      });
    } catch (err) {
      console.error('Failed to log activity:', err);
    }
  }, [getAuthToken]);

  // Fetch external users on mount
  useEffect(() => {
    if (user) {
      fetchExternalUsers();
    }
  }, [user]);

  return {
    externalUsers,
    loading,
    error,
    fetchExternalUsers,
    inviteExternalUser,
    revokeAccess,
    deleteExternalUser,
    updateExternalUser,
    logActivity,
    restoreAccess: (externalUserId: string) =>
      updateExternalUser(externalUserId, 'restore'),
    resendInvitation: (externalUserId: string) =>
      updateExternalUser(externalUserId, 'resend')
  };
};