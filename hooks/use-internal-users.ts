import { useState, useCallback } from 'react';
import { useAuth } from './use-auth';
import { auth } from '@/lib/firebase';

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
}

export const useInternalUsers = () => {
  const { user } = useAuth();
  const [internalUsers, setInternalUsers] = useState<InternalUser[]>([]);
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
      if (!token) {
        throw new Error('Not authenticated');
      }

      const queryParams = new URLSearchParams();
      if (filters?.status) queryParams.append('status', filters.status);
      if (filters?.role) queryParams.append('role', filters.role);
      if (filters?.search) queryParams.append('search', filters.search);

      const response = await fetch(`/api/medical/internal-users${queryParams.toString() ? `?${queryParams.toString()}` : ''}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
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
  }, [getAuthToken]);

  return {
    internalUsers,
    loading,
    error,
    fetchInternalUsers
  };
};
