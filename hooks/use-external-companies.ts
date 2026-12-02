import { useState, useEffect } from 'react';
import { useAuth } from './use-auth';
import { csrfHeaders } from '@/lib/csrf';

export interface ExternalCompany {
  id: string;
  companyId: string;
  companyName: string;
  companyDomain: string;
  companyType: string;
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  status: string;
  totalUsers: number;
  activeUsers: number;
  createdAt: any;
  lastActivityAt: any;
  mfaEnabled?: boolean;
  mfaPhone?: string;
}

export interface CompanyDetails extends ExternalCompany {
  adminUserId: string | null;
  activatedAt: any;
  invitedBy: string;
  users: Array<{
    id: string;
    userId: string;
    externalUserId: string;
    name: string;
    email: string;
    role: string;
    status: string;
    isCompanyAdmin: boolean;
    lastLogin: any;
    loginCount: number;
    documentsAccessed: number;
    createdAt: any;
    firstLoginAt: any;
  }>;
}

export interface InviteCompanyData {
  companyName: string;
  companyDomain: string;
  companyType: 'law_firm' | 'insurance' | 'medical_group' | 'other';
  adminName: string;
  adminEmail: string;
  adminPhone?: string;
  mondayItemId?: string;
  mondayBoardId?: string;
  portalIdColumnId?: string;
}

export function useExternalCompanies() {
  const { user } = useAuth();
  const [companies, setCompanies] = useState<ExternalCompany[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch companies
  const fetchCompanies = async (filters?: { status?: string; search?: string }) => {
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
        `/api/medical/external-companies?${params.toString()}`,
        {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch companies');
      }

      setCompanies(data.companies || []);
    } catch (err: any) {
      console.error('Error fetching companies:', err);
      setError(err.message || 'Failed to fetch companies');
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  };

  // Fetch single company details
  const fetchCompanyDetails = async (companyId: string): Promise<CompanyDetails | null> => {
    if (!user) return null;

    try {
      const response = await fetch(`/api/medical/external-companies/${companyId}`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch company details');
      }

      return data.company;
    } catch (err: any) {
      console.error('Error fetching company details:', err);
      return null;
    }
  };

  // Invite company
  const inviteCompany = async (companyData: InviteCompanyData) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const response = await fetch('/api/medical/external-companies/invite', {
        method: 'POST',
        credentials: 'include',
        headers: csrfHeaders({
          'Content-Type': 'application/json'
        }),
        body: JSON.stringify(companyData)
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to invite company' };
      }

      // Refresh companies list after successful invite
      await fetchCompanies();

      return {
        success: true,
        message: data.message,
        company: data.company,
        emailSent: data.emailSent,
        temporaryPassword: data.temporaryPassword,
        mondayUpdated: data.mondayUpdated
      };
    } catch (err: any) {
      console.error('Error inviting company:', err);
      return { success: false, error: err.message || 'Failed to invite company' };
    }
  };

  // Revoke company access
  const revokeCompanyAccess = async (companyId: string) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const response = await fetch(`/api/medical/external-companies?id=${companyId}&action=revoke`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrfHeaders({
          'Content-Type': 'application/json'
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to revoke company access' };
      }

      // Refresh companies list after successful revoke
      await fetchCompanies();

      return { success: true, message: data.message };
    } catch (err: any) {
      console.error('Error revoking company access:', err);
      return { success: false, error: err.message || 'Failed to revoke company access' };
    }
  };

  // Delete company
  const deleteCompany = async (companyId: string) => {
    if (!user) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const response = await fetch(`/api/medical/external-companies?id=${companyId}&action=delete`, {
        method: 'DELETE',
        credentials: 'include',
        headers: csrfHeaders({
          'Content-Type': 'application/json'
        })
      });

      const data = await response.json();

      if (!response.ok) {
        return { success: false, error: data.error || 'Failed to delete company' };
      }

      // Refresh companies list after successful deletion
      await fetchCompanies();

      return { success: true, message: data.message };
    } catch (err: any) {
      console.error('Error deleting company:', err);
      return { success: false, error: err.message || 'Failed to delete company' };
    }
  };

  // Initial load
  useEffect(() => {
    if (user) {
      fetchCompanies();
    }
  }, [user]);

  return {
    companies,
    loading,
    error,
    fetchCompanies,
    fetchCompanyDetails,
    inviteCompany,
    revokeCompanyAccess,
    deleteCompany
  };
}
