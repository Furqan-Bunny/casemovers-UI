import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './use-auth';
import { auth } from '@/lib/firebase';

interface InternalUser {
  id: string;
  internalUserId: string;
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

interface InviteInternalUserData {
  name: string;
  email: string;
  role: 'provider' | 'non-provider';
  clientId: string;
}

export const useAdminInternalUsers = () => {
  const { user } = useAuth();
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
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

  // Fetch internal users
  const fetchInternalUsers = useCallback(async (filters?: {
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

  // Invite internal user
  const inviteInternalUser = useCallback(async (userData: InviteInternalUserData) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

      const response = await fetch('/api/admin/internal-users/invite', {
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
        throw new Error(errorData.error || 'Failed to invite internal user');
      }

      const data = await response.json();

      // Refresh the list after successful invitation
      await fetchInternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error('Failed to invite internal user:', err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchInternalUsers]);

  // Revoke internal user access
  const revokeAccess = useCallback(async (internalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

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
  }, [getCSRFToken, fetchInternalUsers]);

  // Permanently delete internal user
  const deleteInternalUser = useCallback(async (internalUserId: string, clientId: string) => {
    setLoading(true);
    setError(null);

    try {
      const csrfToken = getCSRFToken();
      if (!csrfToken) {
        console.log('No CSRF token available, skipping auth header');
      }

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
  }, [getCSRFToken, fetchInternalUsers]);

  // Update internal user (restore access, resend invitation)
  const updateInternalUser = useCallback(async (
    internalUserId: string,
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
        internalUserId,
        clientId,
        action
      };

      const response = await fetch('/api/admin/internal-users', {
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
      await fetchInternalUsers();

      return { success: true, message: data.message };
    } catch (err: any) {
      setError(err.message);
      console.error(`Failed to ${action} user:`, err);
      return { success: false, error: err.message };
    } finally {
      setLoading(false);
    }
  }, [getCSRFToken, fetchInternalUsers]);

  // Log activity
  const logActivity = useCallback(async (
    action: string,
    description: string,
    metadata?: any
  ) => {
    try {
      const csrfToken = getCSRFToken();

      await fetch('/api/admin/internal-users/activity', {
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

  // Fetch internal users and clients on mount
  useEffect(() => {
    // Only run once when component mounts
    fetchClients();
    fetchInternalUsers();
  }, []); // Empty dependency array to run only once

  return {
    internalUsers,
    clients,
    loading,
    error,
    fetchInternalUsers,
    fetchClients,
    inviteInternalUser,
    revokeAccess,
    deleteInternalUser,
    updateInternalUser,
    logActivity,
    restoreAccess: (internalUserId: string, clientId: string) =>
      updateInternalUser(internalUserId, clientId, 'restore'),
    resendInvitation: (internalUserId: string, clientId: string) =>
      updateInternalUser(internalUserId, clientId, 'resend')
  };
};
