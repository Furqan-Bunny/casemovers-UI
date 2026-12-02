import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './use-auth';
import { auth } from '@/lib/firebase';

interface ExternalUser {
  id: string;
  externalUserId: string;
  name: string;
  email: string;
  role: 'provider' | 'non-provider';
  status: 'pending' | 'active' | 'revoked' | 'expired';
  invitedDate: string;
  lastAccess: string;
  documentsAccessed: number;
  invitedBy?: string;
  clientId: string;
  clientName?: string;
}

interface Client {
  id: string;
  name: string;
  email?: string;
}

interface InviteExternalUserData {
  name: string;
  email: string;
  role: 'provider' | 'non-provider' | 'other';
  customRole?: string;
  clientId: string;
  // Monday.com Contact Directory fields
  mondayItemId?: string;
  mondayBoardId?: string;
  portalIdColumnId?: string;
}

export const useAdminExternalUsers = () => {
  const { user } = useAuth();
  const [externalUsers, setExternalUsers] = useState<ExternalUser[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get CSRF token for admin requests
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

  // Fetch all clients (medical practices)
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
        credentials: 'include' // Important for cookies
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch clients');
      }

      const data = await response.json();
      const fetchedClients = data.clients || [];

      console.log('Fetched clients:', fetchedClients);
      setClients(fetchedClients);
      return fetchedClients;
    } catch (err: any) {
      console.error('Failed to fetch clients:', err);
      return [];
    }
  }, [getCSRFToken]);

  // Fetch external users
  const fetchExternalUsers = useCallback(async (filters?: {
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

      const response = await fetch(`/api/admin/external-users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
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
        role: user.role,
        status: user.status,
        clientId: user.clientId,
        clientName: user.clientName || 'Unknown Practice',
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
        invitedBy: user.invitedBy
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

  // Invite external user
  const inviteExternalUser = useCallback(async (userData: InviteExternalUserData) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch('/api/admin/external-users/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify(userData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to invite external user');
      }

      const data = await response.json();

      // Refresh the list after successful invitation
      await fetchExternalUsers();

      return { success: true, message: data.message, mondayUpdated: data.mondayUpdated || false };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to invite external user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchExternalUsers]);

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
      await fetchExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to revoke access:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchExternalUsers]);

  // Permanently delete external user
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
      await fetchExternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to delete user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchExternalUsers]);

  // Update external user (restore access, resend invitation)
  const updateExternalUser = useCallback(async (
    externalUserId: string,
    clientId: string,
    action: 'restore' | 'resend'
  ) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const body: any = {
        externalUserId,
        clientId,
        action
      };

      const response = await fetch('/api/admin/external-users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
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
  }, [getCSRFToken, fetchExternalUsers]);

  // Log activity
  const logActivity = useCallback(async (
    action: string,
    description: string,
    metadata?: any
  ) => {
    try {
      const csrfToken = getCSRFToken();

      await fetch('/api/admin/external-users/activity', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(csrfToken && { 'x-csrf-token': csrfToken })
        },
        credentials: 'include',
        body: JSON.stringify({
          action,
          description,
          metadata
        })
      });
    } catch (err) {
      console.error('Failed to log activity:', err);
    }
  }, [getCSRFToken]);

  // Fetch external users and clients on mount
  useEffect(() => {
    // Only run once when component mounts
    fetchClients();
    fetchExternalUsers();
  }, []); // Empty dependency array to run only once

  return {
    externalUsers,
    clients,
    loading,
    error,
    fetchExternalUsers,
    fetchClients,
    inviteExternalUser,
    revokeAccess,
    deleteExternalUser,
    updateExternalUser,
    logActivity,
    restoreAccess: (externalUserId: string, clientId: string) =>
      updateExternalUser(externalUserId, clientId, 'restore'),
    resendInvitation: (externalUserId: string, clientId: string) =>
      updateExternalUser(externalUserId, clientId, 'resend')
  };
};