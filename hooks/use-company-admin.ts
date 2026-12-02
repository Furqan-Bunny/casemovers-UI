import { useState, useEffect } from 'react';
import { useAuth } from './use-auth';
import { csrfHeaders } from '@/lib/csrf';

export interface CompanyUser {
  id: string;
  userId: string;
  externalUserId: string;
  name: string;
  email: string;
  role: 'attorney' | 'provider' | 'non-provider';
  customRoleLabel?: string | null;
  status: string;
  isCompanyAdmin: boolean;
  lastLogin: any;
  loginCount: number;
  documentsAccessed: number;
  createdAt: any;
  firstLoginAt: any;
}

export interface AddUserData {
  name: string;
  email: string;
  role: 'attorney' | 'provider' | 'non-provider' | 'other';
  customRole?: string;
  mondayItemId?: string;
  mondayBoardId?: string;
  portalIdColumnId?: string;
  // Which linked practice the picked contact belongs to (multi-client companies). The invite
  // creates the user + writes the portal ID under THIS client, not the session default.
  clientId?: string;
  // Every practice this same person appears in — the invite stamps the portal ID on ALL of them.
  occurrences?: Array<{ clientId?: string; clientName?: string; boardId?: string; mondayItemId?: string; portalIdColumnId?: string | null }>;
}

export interface MondayContact {
  mondayItemId: string;
  contactName: string;
  email: string;
  phone: string;
  role: string;
  company: string;
  contactType: string;
  portalId: string;
  // Owning practice + board (multi-client merge).
  clientId?: string;
  clientName?: string;
  boardId?: string;
  portalIdColumnId?: string;
  // Same person across multiple linked practices (deduped by email).
  occurrences?: Array<{ clientId?: string; clientName?: string; boardId?: string; mondayItemId?: string; portalIdColumnId?: string | null }>;
}

export interface CompanyInfo {
  companyName: string;
  totalUsers: number;
}

export function useCompanyAdmin() {
  const { user } = useAuth();
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mondayContacts, setMondayContacts] = useState<MondayContact[]>([]);
  const [loadingMondayContacts, setLoadingMondayContacts] = useState(false);
  const [mondayBoardInfo, setMondayBoardInfo] = useState<{
    boardId: string;
    portalIdColumnId: string;
  } | null>(null);

  // Fetch company users
  const fetchUsers = async (filters?: { status?: string; search?: string }) => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // Build query params
      const params = new URLSearchParams();
      if (filters?.status && filters.status !== 'all') {
        params.append('status', filters.status);
      }
      if (filters?.search) {
        params.append('search', filters.search);
      }

      const response = await fetch(
        `/api/company-admin/users?${params.toString()}`,
        {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch users');
      }

      setUsers(data.users || []);
      setCompanyInfo(data.company || null);
    } catch (err: any) {
      console.error('Error fetching users:', err);
      setError(err.message || 'Failed to fetch users');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Monday.com Contact Directory contacts for this company's client
  const fetchMondayContacts = async () => {
    setLoadingMondayContacts(true);
    try {
      const response = await fetch('/api/company-admin/monday/contact-directory', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setMondayContacts(data.contacts || []);
        if (data.boardId) {
          setMondayBoardInfo({
            boardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          });
        }
      } else {
        setMondayContacts([]);
      }
    } catch (error) {
      console.error('Failed to fetch Monday contacts:', error);
      setMondayContacts([]);
    } finally {
      setLoadingMondayContacts(false);
    }
  };

  // Add user to company
  const addUser = async (userData: AddUserData) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const response = await fetch('/api/company-admin/users/invite', {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(userData)
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to add user' };
      }

      // Refresh users list after successful addition
      await fetchUsers();

      return {
        success: true,
        message: data.message,
        user: data.user,
        emailSent: data.emailSent,
        temporaryPassword: data.temporaryPassword
      };
    } catch (err: any) {
      console.error('Error adding user:', err);
      return { success: false, error: err.message || 'Failed to add user' };
    }
  };

  // Revoke user access
  const revokeUserAccess = async (userId: string) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      // Use existing external users API to revoke
      const response = await fetch(`/api/medical/external-users?id=${userId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' })
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to revoke access' };
      }

      // Refresh users list
      await fetchUsers();

      return { success: true, message: data.message || 'Access revoked successfully' };
    } catch (err: any) {
      console.error('Error revoking access:', err);
      return { success: false, error: err.message || 'Failed to revoke access' };
    }
  };

  // Restore user access
  const restoreUserAccess = async (userId: string) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      // Use existing external users API to restore
      const response = await fetch('/api/medical/external-users', {
        method: 'PATCH',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          externalUserId: userId,
          action: 'restore'
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to restore access' };
      }

      // Refresh users list
      await fetchUsers();

      return { success: true, message: data.message || 'Access restored successfully' };
    } catch (err: any) {
      console.error('Error restoring access:', err);
      return { success: false, error: err.message || 'Failed to restore access' };
    }
  };

  // Delete user permanently
  const deleteUser = async (userId: string) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const response = await fetch(`/api/company-admin/users/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' })
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to delete user' };
      }

      // Refresh users list
      await fetchUsers();

      return { success: true, message: data.message || 'User deleted successfully' };
    } catch (err: any) {
      console.error('Error deleting user:', err);
      return { success: false, error: err.message || 'Failed to delete user' };
    }
  };

  // Initial load
  useEffect(() => {
    if (user) {
      fetchUsers();
    }
  }, [user]);

  return {
    users,
    companyInfo,
    loading,
    error,
    fetchUsers,
    addUser,
    revokeUserAccess,
    restoreUserAccess,
    deleteUser,
    mondayContacts,
    loadingMondayContacts,
    mondayBoardInfo,
    fetchMondayContacts
  };
}
