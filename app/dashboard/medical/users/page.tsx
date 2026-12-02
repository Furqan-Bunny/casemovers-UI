'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { useAuth } from '@/hooks/use-auth';
import { useExternalUsers } from '@/hooks/use-external-users';
import { useMedicalInternalUsers } from '@/hooks/use-medical-internal-users';
import { useExternalCompanies } from '@/hooks/use-external-companies';
import { useMedicalAllUsers } from '@/hooks/use-medical-all-users';
import { getCsrfToken } from '@/lib/csrf';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Users,
  UserPlus,
  Building2,
  Mail,
  Shield,
  Search,
  MoreVertical,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Eye,
  Edit,
  Trash2,
  UserCheck,
  UserX,
  Clock,
  Activity,
  TrendingUp,
  Briefcase,
  Send,
  Filter,
  Download,
  RefreshCw,
  Globe,
  ShieldAlert,
  AlertCircle,
  Scale,
  Settings,
  Smartphone,
  Phone,
  Plus,
  Copy,
  KeyRound,
  Check
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { Loader } from '@/components/ui/loader';
export default function UserManagementPage() {
  const router = useRouter();
  const { user } = useAuth();
  const {
    externalUsers,
    loading: usersLoading,
    error: usersError,
    fetchExternalUsers,
    inviteExternalUser,
    revokeAccess,
    deleteExternalUser,
    restoreAccess,
    resendInvitation
  } = useExternalUsers();

  const {
    internalUsers,
    loading: internalUsersLoading,
    error: internalUsersError,
    fetchInternalUsers,
    inviteInternalUser,
    revokeAccess: revokeInternalAccess,
    deleteInternalUser
  } = useMedicalInternalUsers();

  const {
    companies,
    loading: companiesLoading,
    error: companiesError,
    fetchCompanies,
    inviteCompany,
    revokeCompanyAccess,
    deleteCompany
  } = useExternalCompanies();

  // Attorney hooks from the new medical all users hook
  const {
    attorneys,
    lawFirms,
    loading: attorneysLoading,
    fetchAttorneys,
    fetchLawFirms,
    inviteAttorney,
    revokeAttorneyAccess,
    deleteAttorney,
    resendAttorneyInvitation
  } = useMedicalAllUsers();

  const [selectedTab, setSelectedTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  // Filter the directory by company/law-firm (replaces the old role filter).
  const [selectedCompany, setSelectedCompany] = useState<string>('all');
  // Pagination: one current-page per tab (reset when filters/tab change).
  const PAGE_SIZE = 10;
  const [externalPage, setExternalPage] = useState(1);
  const [internalPage, setInternalPage] = useState(1);
  const [companiesPage, setCompaniesPage] = useState(1);
  const [invitationsPage, setInvitationsPage] = useState(1);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Modal states
  const [isExternalUserModalOpen, setIsExternalUserModalOpen] = useState(false);
  const [isInternalUserModalOpen, setIsInternalUserModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isAttorneyModalOpen, setIsAttorneyModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // External User Form
  const [externalUserForm, setExternalUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'provider' as 'provider' | 'non-provider' | 'other',
    customRole: '',
    companyId: '',
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });

  // Active companies for external user dropdown
  const [activeCompanies, setActiveCompanies] = useState<any[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(false);

  // Monday Contact Directory state
  const [mondayContacts, setMondayContacts] = useState<any[]>([]);
  const [loadingMondayContacts, setLoadingMondayContacts] = useState(false);
  const [selectedMondayContact, setSelectedMondayContact] = useState<string>('');
  const [mondayContactBoardsDebug, setMondayContactBoardsDebug] = useState<string[]>([]);

  // Internal User Form
  const [internalUserForm, setInternalUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'provider' as 'provider' | 'non-provider'
  });

  // Company Form
  const [companyForm, setCompanyForm] = useState({
    companyName: '',
    companyDomain: '',
    companyType: 'law_firm' as 'law_firm' | 'insurance' | 'medical_group' | 'other',
    customCompanyType: '',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });

  // Monday Company Directory state
  const [mondayCompanies, setMondayCompanies] = useState<any[]>([]);
  const [loadingMondayCompanies, setLoadingMondayCompanies] = useState(false);
  const [selectedMondayCompany, setSelectedMondayCompany] = useState<string>('');
  const [mondayBoardsDebug, setMondayBoardsDebug] = useState<string[]>([]);

  // Attorney Form
  const [attorneyForm, setAttorneyForm] = useState({
    name: '',
    email: '',
    phone: '',
    lawFirmId: '',
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });

  // Monday.com Attorney Contact Directory state
  const [mondayAttorneyContacts, setMondayAttorneyContacts] = useState<any[]>([]);
  const [loadingMondayAttorneyContacts, setLoadingMondayAttorneyContacts] = useState(false);
  const [selectedMondayAttorney, setSelectedMondayAttorney] = useState('');

  // 2FA Modal State
  const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
  const [selected2FAUser, setSelected2FAUser] = useState<{
    id: string;
    name: string;
    email: string;
    phone?: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    mfaEnabled?: boolean;
  } | null>(null);
  const [mfaPhoneInput, setMfaPhoneInput] = useState('');
  const [is2FASubmitting, setIs2FASubmitting] = useState(false);

  // Bulk selection state
  const [selectedUsers, setSelectedUsers] = useState<Array<{
    userId: string;
    email: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    phone?: string;
    mfaEnabled?: boolean;
  }>>([]);
  const [isBulkActionLoading, setIsBulkActionLoading] = useState(false);
  const [bulkResultsModal, setBulkResultsModal] = useState<{
    open: boolean;
    action: 'enable' | 'disable';
    success: Array<{ email: string }>;
    skipped: Array<{ email: string; reason: string }>;
    failed: Array<{ email: string; reason: string }>;
  } | null>(null);

  // Credentials modal state — shows the temp password to the admin so it can be
  // shared manually (e.g. when the invitee's email has a proxy and never arrives).
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    temporaryPassword: string;
    emailSent: boolean;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const loading = usersLoading || internalUsersLoading || companiesLoading || attorneysLoading;

  // Calculate stats from real data
  const stats = {
    totalUsers: externalUsers.length + internalUsers.length + attorneys.length + companies.reduce((sum, c) => sum + (c.totalUsers || 0), 0),
    activeUsers: externalUsers.filter(u => u.status === 'active').length + internalUsers.filter(u => u.status === 'active').length + attorneys.filter(a => a.status === 'active').length,
    companies: companies.length,
    pendingInvites: externalUsers.filter(u => u.status === 'pending').length + internalUsers.filter(u => u.status === 'pending').length + attorneys.filter(a => a.status === 'pending').length + companies.filter(c => c.status === 'pending').length
  };

  // Get pending invitations (both users and companies)
  const pendingUsers = externalUsers.filter(u => u.status === 'pending').map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    invitedDate: u.invitedDate,
    status: u.status,
    type: 'External User'
  }));

  const pendingCompanies = companies.filter(c => c.status === 'pending').map(c => ({
    id: c.id,
    name: c.companyName,
    email: c.adminEmail,
    invitedDate: c.createdAt?._seconds
      ? new Date(c.createdAt._seconds * 1000).toLocaleDateString()
      : 'N/A',
    status: c.status,
    type: 'Company'
  }));

  const pendingAttorneys = attorneys.filter(a => a.status === 'pending').map(a => ({
    id: a.id,
    name: a.name,
    email: a.email,
    invitedDate: a.createdAt || 'N/A',
    status: a.status,
    type: 'Attorney'
  }));

  const allInvitations = [...pendingUsers, ...pendingAttorneys, ...pendingCompanies];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="h-3 w-3 mr-1" />Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800"><Clock className="h-3 w-3 mr-1" />Pending</Badge>;
      case 'expired':
        return <Badge className="bg-orange-100 text-orange-800"><AlertTriangle className="h-3 w-3 mr-1" />Expired</Badge>;
      case 'inactive':
        return <Badge className="bg-red-100 text-red-800"><XCircle className="h-3 w-3 mr-1" />Inactive</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const filteredExternalUsers = externalUsers.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || user.status === selectedStatus;
    const matchesRole = selectedRole === 'all' || user.role === selectedRole;
    const matchesCompany = selectedCompany === 'all' || user.companyName === selectedCompany;
    return matchesSearch && matchesStatus && matchesRole && matchesCompany;
  });

  const filteredInternalUsers = internalUsers.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || user.status === selectedStatus;
    const matchesRole = selectedRole === 'all' || user.role === selectedRole;
    // Internal users have no company, so any specific company selection excludes them.
    const matchesCompany = selectedCompany === 'all';
    return matchesSearch && matchesStatus && matchesRole && matchesCompany;
  });

  const filteredCompanies = companies.filter(company => {
    const matchesSearch = company.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (company.adminEmail || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || company.status === selectedStatus;
    const matchesCompany = selectedCompany === 'all' || company.companyName === selectedCompany;
    return matchesSearch && matchesStatus && matchesCompany;
  });

  const filteredAttorneys = attorneys.filter(attorney => {
    const matchesSearch = attorney.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      attorney.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (attorney.lawFirmName && attorney.lawFirmName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus = selectedStatus === 'all' || attorney.status === selectedStatus;
    const matchesCompany = selectedCompany === 'all' || attorney.lawFirmName === selectedCompany;
    return matchesSearch && matchesStatus && matchesCompany;
  });

  // Combined external users and attorneys for the External Users tab
  // Attorneys only appear when the role filter is "all" or "attorney" (mirrors admin)
  const combinedExternalUsers = [
    ...filteredExternalUsers.map(u => ({ ...u, userType: 'external' as const })),
    ...((selectedRole === 'all' || selectedRole === 'attorney')
      ? filteredAttorneys.map(a => ({ ...a, userType: 'attorney' as const }))
      : [])
  ];

  // Debug logging
  console.log('Medical Users Page Debug:', {
    externalUsersCount: externalUsers.length,
    filteredExternalUsersCount: filteredExternalUsers.length,
    attorneysCount: attorneys.length,
    filteredAttorneysCount: filteredAttorneys.length,
    combinedCount: combinedExternalUsers.length,
    loading: loading,
    usersLoading,
    internalUsersLoading,
    companiesLoading,
    attorneysLoading
  });

  const filteredInvitations = allInvitations.filter(invite =>
    invite.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (invite.email || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Reset every tab's pagination to page 1 whenever the filters or active tab change.
  useEffect(() => {
    setExternalPage(1);
    setInternalPage(1);
    setCompaniesPage(1);
    setInvitationsPage(1);
  }, [searchQuery, selectedStatus, selectedCompany, selectedTab]);

  // Reusable pagination footer. Renders nothing when everything fits on one page.
  const PaginationFooter = ({ page, setPage, total }: { page: number; setPage: (p: number) => void; total: number }) => {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (total <= PAGE_SIZE) return null;
    const from = (page - 1) * PAGE_SIZE + 1;
    const to = Math.min(page * PAGE_SIZE, total);
    return (
      <div className="flex items-center justify-between px-4 py-3 border-t bg-white">
        <span className="text-sm text-gray-500">
          Showing <span className="font-medium text-gray-700">{from}</span>–
          <span className="font-medium text-gray-700">{to}</span> of{' '}
          <span className="font-medium text-gray-700">{total}</span>
        </span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}>
            Previous
          </Button>
          <span className="text-sm text-gray-600">
            Page {page} of {totalPages}
          </span>
          <Button variant="outline" size="sm" onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>
            Next
          </Button>
        </div>
      </div>
    );
  };

  // Handle refresh
  const handleRefresh = () => {
    fetchExternalUsers();
    fetchInternalUsers();
    fetchCompanies();
    fetchAttorneys();
  };

  // Fetch attorneys on mount
  useEffect(() => {
    if (user) {
      fetchAttorneys();
      fetchLawFirms();
    }
  }, [user]);

  // Fetch Monday companies when company modal opens
  useEffect(() => {
    if (isCompanyModalOpen) {
      fetchMondayCompanies();
    }
  }, [isCompanyModalOpen]);

  // Handle actions
  const handleResend = async (id: string) => {
    const result = await resendInvitation(id);
    if (result.success) {
      setSuccessMessage('Invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm('Are you sure you want to revoke access?')) return;
    const result = await revokeAccess(id);
    if (result.success) {
      setSuccessMessage('Access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this user?')) return;
    const result = await deleteExternalUser(id);
    if (result.success) {
      setSuccessMessage('User deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Internal user handlers
  const handleInternalRevoke = async (id: string) => {
    if (!confirm('Are you sure you want to revoke access for this internal user?')) return;
    const result = await revokeInternalAccess(id);
    if (result.success) {
      setSuccessMessage('Internal user access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleInternalDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this internal user?')) return;
    const result = await deleteInternalUser(id);
    if (result.success) {
      setSuccessMessage('Internal user deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Company handlers
  const handleCompanyRevoke = async (id: string) => {
    if (!confirm('Are you sure you want to revoke access for this company?')) return;
    const result = await revokeCompanyAccess(id);
    if (result.success) {
      setSuccessMessage('Company access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke company access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleCompanyDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this company?')) return;
    const result = await deleteCompany(id);
    if (result.success) {
      setSuccessMessage('Company deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete company');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Attorney handlers
  const handleAttorneyRevoke = async (id: string) => {
    if (!confirm('Are you sure you want to revoke access for this attorney?')) return;
    const result = await revokeAttorneyAccess(id);
    if (result.success) {
      setSuccessMessage('Attorney access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke attorney access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleAttorneyDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently remove this attorney?')) return;
    const result = await deleteAttorney(id);
    if (result.success) {
      setSuccessMessage('Attorney removed successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to remove attorney');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleAttorneyResend = async (id: string) => {
    const result = await resendAttorneyInvitation(id);
    if (result.success) {
      setSuccessMessage('Attorney invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Fetch attorney contacts from Monday.com Contact Directory (filtered by type=attorney)
  const fetchMondayAttorneyContacts = async () => {
    setLoadingMondayAttorneyContacts(true);
    try {
      const response = await fetch(`/api/medical/monday/contact-directory?type=attorney`, {
        credentials: 'include'
      });

      const data = await response.json();
      console.log('Monday attorney contacts response:', data);
      if (data._debug) {
        console.log('Debug - Type column detected:', data._debug.detectedTypeColumn);
        console.log('Debug - All columns:', data._debug.allColumns);
        console.log('Debug - Contact type samples:', data._debug.contactTypeSamples);
        console.log('Debug - Before type filter:', data._debug.totalBeforeTypeFilter, 'After:', data._debug.totalAfterTypeFilter);
      }
      if (response.ok) {
        setMondayAttorneyContacts(data.contacts || []);
        if (data.boardId && data.portalIdColumnId) {
          setAttorneyForm(prev => ({
            ...prev,
            mondayBoardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          }));
        }
      } else {
        setMondayAttorneyContacts([]);
      }
    } catch (error) {
      console.error('Failed to fetch Monday attorney contacts:', error);
      setMondayAttorneyContacts([]);
    } finally {
      setLoadingMondayAttorneyContacts(false);
    }
  };

  // Handle Monday.com attorney contact selection
  const handleMondayAttorneySelect = (contactId: string) => {
    setSelectedMondayAttorney(contactId);

    if (contactId === '' || contactId === 'manual') {
      setAttorneyForm(prev => ({
        ...prev,
        name: '',
        email: '',
        phone: '',
        mondayItemId: ''
      }));
      return;
    }

    const contact = mondayAttorneyContacts.find(c => c.mondayItemId === contactId);
    if (contact) {
      setAttorneyForm(prev => ({
        ...prev,
        name: contact.contactName || '',
        email: contact.email || '',
        phone: contact.phone || '',
        mondayItemId: contact.mondayItemId
      }));
    }
  };

  // Handle invite attorney
  const handleInviteAttorney = async () => {
    if (!attorneyForm.name || !attorneyForm.email) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIsSubmitting(true);
    const result = await inviteAttorney({
      name: attorneyForm.name,
      email: attorneyForm.email,
      phone: attorneyForm.phone || undefined,
      lawFirmId: attorneyForm.lawFirmId || undefined,
      mondayItemId: attorneyForm.mondayItemId || undefined,
      mondayBoardId: attorneyForm.mondayBoardId || undefined,
      portalIdColumnId: attorneyForm.portalIdColumnId || undefined
    });
    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`Attorney invited successfully!${mondayMsg}`);
      setIsAttorneyModalOpen(false);
      // Show the temp password to the admin so it can be shared manually.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: attorneyForm.name,
          email: attorneyForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setAttorneyForm({ name: '', email: '', phone: '', lawFirmId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
      setMondayAttorneyContacts([]);
      setSelectedMondayAttorney('');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite attorney');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Navigate to user settings
  const handleUserSettings = (userId: string, userType: string) => {
    router.push(`/dashboard/medical/users/${userId}/settings?type=${userType}`);
  };

  // Handle opening 2FA modal
  const handleOpen2FAModal = (userInfo: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    mfaEnabled?: boolean;
  }) => {
    setSelected2FAUser(userInfo);
    setMfaPhoneInput(userInfo.phone || '');
    setIs2FAModalOpen(true);
  };

  // Handle 2FA enable/disable
  const handleEnable2FA = async (action: 'enable' | 'disable' | 'update') => {
    if (!selected2FAUser) return;

    if (action !== 'disable' && !mfaPhoneInput) {
      setErrorMessage('Phone number is required to enable 2FA');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIs2FASubmitting(true);

    try {
      // Try to get token if available (Firebase auth), otherwise use session-based auth
      let headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-csrf-token': getCsrfToken()
      };

      if (user && typeof user.getIdToken === 'function') {
        const token = await user.getIdToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      }

      const response = await fetch('/api/medical/users/enable-mfa', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          userId: selected2FAUser.id,
          userType: selected2FAUser.userType,
          phoneNumber: mfaPhoneInput,
          action: action === 'update' ? 'enable' : action
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update 2FA settings');
      }

      setSuccessMessage(`2FA ${action === 'disable' ? 'disabled' : 'enabled'} successfully for ${selected2FAUser.name}`);
      setTimeout(() => setSuccessMessage(''), 5000);
      setIs2FAModalOpen(false);
      setSelected2FAUser(null);
      setMfaPhoneInput('');

      // Refresh data
      handleRefresh();

    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update 2FA settings');
      setTimeout(() => setErrorMessage(''), 5000);
    } finally {
      setIs2FASubmitting(false);
    }
  };

  // Bulk selection handlers
  const toggleUserSelection = (userInfo: {
    userId: string;
    email: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    phone?: string;
    mfaEnabled?: boolean;
  }) => {
    setSelectedUsers(prev => {
      const exists = prev.find(u => u.userId === userInfo.userId && u.userType === userInfo.userType);
      if (exists) {
        return prev.filter(u => !(u.userId === userInfo.userId && u.userType === userInfo.userType));
      }
      return [...prev, userInfo];
    });
  };

  const isUserSelected = (userId: string, userType: string) => {
    return selectedUsers.some(u => u.userId === userId && u.userType === userType);
  };

  const clearSelection = () => {
    setSelectedUsers([]);
  };

  const selectAllInTab = (tab: string) => {
    let usersToSelect: Array<{
      userId: string;
      email: string;
      userType: 'external' | 'internal' | 'attorney' | 'company_admin';
      phone?: string;
      mfaEnabled?: boolean;
    }> = [];

    if (tab === 'external-users') {
      const activeExternal = filteredExternalUsers.filter(u => u.status === 'active').map(u => ({
        userId: u.id,
        email: u.email,
        userType: 'external' as const,
        phone: u.phone || u.mfaPhone,
        mfaEnabled: u.mfaEnabled
      }));
      const activeAttorneys = filteredAttorneys.filter(a => a.status === 'active').map(a => ({
        userId: a.id,
        email: a.email,
        userType: 'attorney' as const,
        phone: a.phone || a.mfaPhone,
        mfaEnabled: a.mfaEnabled
      }));
      usersToSelect = [...activeExternal, ...activeAttorneys];
    } else if (tab === 'internal-users') {
      usersToSelect = filteredInternalUsers.filter(u => u.status === 'active').map(u => ({
        userId: u.id,
        email: u.email,
        userType: 'internal' as const,
        phone: u.phone || u.mfaPhone,
        mfaEnabled: u.mfaEnabled
      }));
    } else if (tab === 'companies') {
      usersToSelect = filteredCompanies.filter(c => c.status === 'active').map(c => ({
        userId: c.id,
        email: c.adminEmail,
        userType: 'company_admin' as const,
        phone: c.adminPhone || c.mfaPhone,
        mfaEnabled: c.mfaEnabled
      }));
    }

    setSelectedUsers(usersToSelect);
  };

  const handleBulkMFA = async (action: 'enable' | 'disable') => {
    if (selectedUsers.length === 0) return;

    setIsBulkActionLoading(true);

    try {
      // Try to get token if available (Firebase auth), otherwise use session-based auth
      let headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-csrf-token': getCsrfToken()
      };

      if (user && typeof user.getIdToken === 'function') {
        const token = await user.getIdToken();
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        }
      }

      const response = await fetch('/api/medical/users/bulk-enable-mfa', {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          users: selectedUsers,
          action
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Bulk operation failed');
      }

      const { results } = data;

      if (results.skipped.length > 0 || results.failed.length > 0) {
        setBulkResultsModal({
          open: true,
          action,
          success: results.success,
          skipped: results.skipped,
          failed: results.failed
        });
      } else {
        setSuccessMessage(`2FA ${action === 'enable' ? 'enabled' : 'disabled'} successfully for ${results.success.length} user(s).`);
        setTimeout(() => setSuccessMessage(''), 7000);
      }

      setSelectedUsers([]);
      handleRefresh();

    } catch (err: any) {
      setErrorMessage(err.message || 'Bulk operation failed');
      setTimeout(() => setErrorMessage(''), 5000);
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  // Fetch active companies for dropdown
  const fetchActiveCompanies = async () => {
    try {
      setLoadingCompanies(true);
      // Practice admins (promoted internal users) authenticate via a cookie session and have
      // no Firebase ID token — so don't bail when the token is absent; the route accepts the
      // cookie session via credentials: 'include'. Attach the bearer token only if we have one.
      let token: string | null = null;
      try { token = (await (user as any)?.getIdToken?.()) || null; } catch { /* cookie-session user */ }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/medical/external-companies?status=active', {
        headers,
        credentials: 'include',
      });

      if (res.ok) {
        const data = await res.json();
        setActiveCompanies(data.companies || []);
      }
    } catch (error) {
      console.error('Failed to fetch companies:', error);
      setActiveCompanies([]);
    } finally {
      setLoadingCompanies(false);
    }
  };

  // Fetch Monday contacts from Contact Directory
  const fetchMondayContacts = async () => {
    setLoadingMondayContacts(true);
    try {
      const response = await fetch(`/api/medical/monday/contact-directory`, {
        credentials: 'include'
      });
      const data = await response.json();
      console.log('Monday contact directory response:', data);

      if (response.ok && data.success) {
        setMondayContacts(data.contacts || []);
        setMondayContactBoardsDebug(data.availableBoards || []);
        // Store board info for later use when inviting
        if (data.boardId) {
          setExternalUserForm(prev => ({
            ...prev,
            mondayBoardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          }));
        }
      } else {
        console.error('Monday API error:', data.error || data.message);
        setMondayContacts([]);
        setMondayContactBoardsDebug(data.availableBoards || []);
      }
    } catch (error) {
      console.error('Error fetching Monday contacts:', error);
      setMondayContacts([]);
      setMondayContactBoardsDebug([]);
    } finally {
      setLoadingMondayContacts(false);
    }
  };

  // Handle Monday contact selection
  const handleMondayContactSelect = (mondayItemId: string) => {
    setSelectedMondayContact(mondayItemId);

    if (mondayItemId === 'manual') {
      // Clear form for manual entry
      setExternalUserForm(prev => ({
        ...prev,
        name: '',
        email: '',
        phone: '',
        mondayItemId: ''
      }));
      return;
    }

    const contact = mondayContacts.find(c => c.mondayItemId === mondayItemId);
    if (contact) {
      // Auto-select the External Company from the contact's company (matched by name against
      // this practice's companies), so linking is pre-filled instead of manual.
      const contactCompany = String((contact as any).company || '').trim().toLowerCase();
      const emailDomain = String(contact.email || '').split('@')[1]?.trim().toLowerCase() || '';
      let matchedCompanyId = '';
      // 1) Match by the contact's linked company name.
      if (contactCompany) {
        const match = activeCompanies.find((c: any) => String(c.companyName || '').trim().toLowerCase() === contactCompany);
        if (match) matchedCompanyId = match.companyId;
      }
      // 2) Fallback: match by the contact's email domain (e.g. adam@poncelaw.com → Ponce Law).
      if (!matchedCompanyId && emailDomain) {
        const match = activeCompanies.find((c: any) => String(c.companyDomain || '').trim().toLowerCase() === emailDomain);
        if (match) matchedCompanyId = match.companyId;
      }

      // Auto-fill form with Monday data
      setExternalUserForm(prev => ({
        ...prev,
        name: contact.contactName || '',
        email: contact.email || '',
        phone: contact.phone || '',
        companyId: matchedCompanyId,
        mondayItemId: contact.mondayItemId
      }));
    }
  };

  // Reset the Invite External User form + picked contact (used on Cancel / close so a stale
  // selection doesn't carry over to the next open).
  const resetExternalUserForm = () => {
    setExternalUserForm({ name: '', email: '', phone: '', role: 'provider', customRole: '', companyId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
    setActiveCompanies([]);
    setMondayContacts([]);
    setSelectedMondayContact('');
    setErrorMessage('');
  };

  // Fetch companies and contacts when external user modal opens
  useEffect(() => {
    if (isExternalUserModalOpen && user) {
      fetchActiveCompanies();
      fetchMondayContacts();
    }
  }, [isExternalUserModalOpen, user]);

  // Fetch attorney contacts when attorney modal opens
  useEffect(() => {
    if (isAttorneyModalOpen && user) {
      fetchMondayAttorneyContacts();
    }
  }, [isAttorneyModalOpen, user]);

  // Handle invite external user
  const handleInviteExternalUser = async () => {
    if (!externalUserForm.name || !externalUserForm.email) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Validate custom role when "other" is selected
    if (externalUserForm.role === 'other' && !externalUserForm.customRole.trim()) {
      setErrorMessage('Please specify the role');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIsSubmitting(true);
    const result = await inviteExternalUser({
      name: externalUserForm.name,
      email: externalUserForm.email,
      phone: externalUserForm.phone || undefined,
      role: externalUserForm.role,
      customRole: externalUserForm.role === 'other' ? externalUserForm.customRole.trim() : undefined,
      companyId: externalUserForm.companyId || undefined,
      mondayItemId: externalUserForm.mondayItemId || undefined,
      mondayBoardId: externalUserForm.mondayBoardId || undefined,
      portalIdColumnId: externalUserForm.portalIdColumnId || undefined
    });
    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`External user invited successfully!${mondayMsg}`);
      setIsExternalUserModalOpen(false);
      // Show the temp password to the admin so it can be shared manually.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: externalUserForm.name,
          email: externalUserForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setExternalUserForm({ name: '', email: '', phone: '', role: 'provider', customRole: '', companyId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
      setActiveCompanies([]);
      setMondayContacts([]);
      setSelectedMondayContact('');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle invite internal user
  const handleInviteInternalUser = async () => {
    if (!internalUserForm.name || !internalUserForm.email) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIsSubmitting(true);
    const result = await inviteInternalUser(internalUserForm);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('Internal user invited successfully!');
      setIsInternalUserModalOpen(false);
      // Show the temp password to the admin so it can be shared manually.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: internalUserForm.name,
          email: internalUserForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setInternalUserForm({ name: '', email: '', phone: '', role: 'provider' });
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Fetch companies from Monday.com Company Directory
  const fetchMondayCompanies = async () => {
    setLoadingMondayCompanies(true);
    try {
      const response = await fetch(`/api/medical/monday/company-directory`, {
        credentials: 'include'
      });
      const data = await response.json();
      console.log('Monday company directory response:', data);

      if (response.ok && data.success) {
        setMondayCompanies(data.companies || []);
        // Show available boards if Company Directory not found
        setMondayBoardsDebug(data.availableBoards || []);
        // Store board info for later use when inviting
        if (data.boardId) {
          setCompanyForm(prev => ({
            ...prev,
            mondayBoardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          }));
        }
      } else {
        console.error('Monday API error:', data.error || data.message);
        setMondayCompanies([]);
        setMondayBoardsDebug(data.availableBoards || []);
      }
    } catch (error) {
      console.error('Error fetching Monday companies:', error);
      setMondayCompanies([]);
      setMondayBoardsDebug([]);
    } finally {
      setLoadingMondayCompanies(false);
    }
  };

  // Handle Monday company selection
  const handleMondayCompanySelect = (mondayItemId: string) => {
    setSelectedMondayCompany(mondayItemId);

    if (mondayItemId === 'manual') {
      // Clear form for manual entry
      setCompanyForm(prev => ({
        ...prev,
        companyName: '',
        companyDomain: '',
        adminName: '',
        adminEmail: '',
        adminPhone: '',
        mondayItemId: ''
      }));
      return;
    }

    const company = mondayCompanies.find(c => c.mondayItemId === mondayItemId);
    if (company) {
      // Auto-fill form with Monday data
      setCompanyForm(prev => ({
        ...prev,
        companyName: company.companyName || '',
        companyDomain: company.domain || '',
        adminName: company.adminName || '',
        adminEmail: company.adminEmail || '',
        adminPhone: company.adminPhone || '',
        mondayItemId: company.mondayItemId,
        companyType: company.companyType?.toLowerCase().includes('law') ? 'law_firm' : 'other',
        customCompanyType: company.companyType?.toLowerCase().includes('law') ? '' : (company.companyType || '')
      }));
    }
  };

  // Handle invite external company
  const handleInviteCompany = async () => {
    // Validation
    if (!companyForm.companyName || !companyForm.companyDomain || !companyForm.adminName || !companyForm.adminEmail) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(companyForm.adminEmail)) {
      setErrorMessage('Please enter a valid email address');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Domain validation
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.[a-zA-Z]{2,}$/;
    if (!domainRegex.test(companyForm.companyDomain)) {
      setErrorMessage('Please enter a valid domain (e.g., example.com)');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Validate custom company type when "other" is selected
    if (companyForm.companyType === 'other' && !companyForm.customCompanyType.trim()) {
      setErrorMessage('Please specify the company type');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Warn (but allow) if the admin email domain doesn't match the company domain
    const emailDomain = companyForm.adminEmail.split('@')[1]?.toLowerCase();
    if (emailDomain !== companyForm.companyDomain.toLowerCase()) {
      const proceed = window.confirm(
        `The admin email domain (@${emailDomain}) does not match the company domain (@${companyForm.companyDomain}).\n\nDo you still want to send this invitation?`
      );
      if (!proceed) return;
    }

    // Prepare payload - use customCompanyType if 'other' is selected
    const payload = {
      ...companyForm,
      companyType: (companyForm.companyType === 'other' ? companyForm.customCompanyType.trim() : companyForm.companyType) as any
    };

    setIsSubmitting(true);
    const result = await inviteCompany(payload);
    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`Company invited successfully!${mondayMsg}`);
      setIsCompanyModalOpen(false);
      // Show the temp password to the admin so it can be shared manually.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: companyForm.adminName,
          email: companyForm.adminEmail,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setCompanyForm({ companyName: '', companyDomain: '', companyType: 'law_firm', customCompanyType: '', adminName: '', adminEmail: '', adminPhone: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
      setSelectedMondayCompany('');
      setMondayCompanies([]);
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite company');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Get button label and action based on selected tab
  const getAddButtonConfig = () => {
    switch (selectedTab) {
      case 'external-users':
        return [
          { label: 'Add External User', icon: UserPlus, action: () => setIsExternalUserModalOpen(true) },
          { label: 'Add Attorney', icon: Scale, action: () => setIsAttorneyModalOpen(true) }
        ];
      case 'internal-users':
        return [{ label: 'Add Internal User', icon: UserCheck, action: () => setIsInternalUserModalOpen(true) }];
      case 'companies':
        return [{ label: 'Add Company', icon: Building2, action: () => setIsCompanyModalOpen(true) }];
      default:
        return null;
    }
  };

  const addButtonConfigs = getAddButtonConfig();

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />

      <div className="flex-1 flex flex-col">
        <Header />

        <main className="flex-1 p-4 md:p-6">
          {/* Page Header */}
          <div className="mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">User Management</h1>
                <p className="text-gray-600">Manage all users, external partners, and companies with access to your portal</p>
              </div>
            </div>
          </div>

          {/* Success/Error Messages */}
          {successMessage && (
            <Alert className="mb-4 bg-green-50 border-green-200">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">{successMessage}</AlertDescription>
            </Alert>
          )}

          {errorMessage && !isExternalUserModalOpen && (
            <Alert className="mb-4 bg-red-50 border-red-200">
              <XCircle className="h-4 w-4 text-red-600" />
              <AlertDescription className="text-red-800">{errorMessage}</AlertDescription>
            </Alert>
          )}

          {/* Stats Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card className="hover:shadow-lg transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Total Users</CardTitle>
                <Users className="h-5 w-5 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.totalUsers}</div>
                <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                  <TrendingUp className="h-3 w-3" />
                  +12% from last month
                </p>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Active Users</CardTitle>
                <UserCheck className="h-5 w-5 text-green-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.activeUsers}</div>
                <p className="text-xs text-gray-500 mt-1">Currently active</p>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Companies</CardTitle>
                <Building2 className="h-5 w-5 text-purple-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.companies}</div>
                <p className="text-xs text-gray-500 mt-1">External partners</p>
              </CardContent>
            </Card>

            <Card className="hover:shadow-lg transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Pending Invites</CardTitle>
                <Clock className="h-5 w-5 text-yellow-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.pendingInvites}</div>
                <p className="text-xs text-gray-500 mt-1">Awaiting response</p>
              </CardContent>
            </Card>
          </div>

          {/* Main Content with Tabs */}
          <Card className="shadow-lg">
            <CardHeader className="border-b bg-white">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                  <CardTitle className="text-xl">User Directory</CardTitle>
                  <CardDescription className="mt-1">View and manage all users, companies, and invitations</CardDescription>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1 lg:w-64">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search users, companies..."
                      className="pl-10"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <Button variant="outline" size="icon">
                    <Filter className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" onClick={handleRefresh}>
                    {loading ? <Loader className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              {/* Secondary Filters */}
              <div className="flex gap-2 mt-4">
                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="revoked">Revoked</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={selectedCompany} onValueChange={setSelectedCompany}>
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Company" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Companies</SelectItem>
                    {companies
                      .filter((c) => c.companyName)
                      .slice()
                      .sort((a, b) => a.companyName.localeCompare(b.companyName))
                      .map((c) => (
                        <SelectItem key={c.companyId || c.companyName} value={c.companyName}>
                          {c.companyName}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-6">
              <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
                  <TabsList className="grid w-full grid-cols-5 lg:w-auto lg:inline-grid">
                    <TabsTrigger value="overview" className="gap-2">
                      <Activity className="h-4 w-4" />
                      Overview
                    </TabsTrigger>
                    <TabsTrigger value="external-users" className="gap-2">
                      <Users className="h-4 w-4" />
                      External Users
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{externalUsers.length + attorneys.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="internal-users" className="gap-2">
                      <UserCheck className="h-4 w-4" />
                      Internal Users
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{internalUsers.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="companies" className="gap-2">
                      <Building2 className="h-4 w-4" />
                      Companies
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{companies.length}</Badge>
                    </TabsTrigger>
                    <TabsTrigger value="invitations" className="gap-2">
                      <Mail className="h-4 w-4" />
                      Invitations
                      <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-xs">{stats.pendingInvites}</Badge>
                    </TabsTrigger>
                  </TabsList>
                  {addButtonConfigs && addButtonConfigs.length > 0 && (
                    <div className="flex gap-2 w-full lg:w-auto">
                      {addButtonConfigs.map((config, idx) => (
                        <Button key={idx} onClick={config.action} className="gap-2 flex-1 lg:flex-none">
                          <config.icon className="h-4 w-4" />
                          {config.label}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Overview Tab */}
                <TabsContent value="overview" className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Recent Activity */}
                    <Card className="border-2">
                      <CardHeader className="bg-gradient-to-r from-blue-50 to-purple-50">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Activity className="h-5 w-5 text-blue-600" />
                          Recent Activity
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-6">
                        {loading ? (
                          <div className="flex items-center justify-center py-8">
                            <Loader className="h-6 w-6 text-gray-400" />
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {externalUsers
                              .filter(u => u.lastAccess && u.lastAccess !== '-')
                              .sort((a, b) => {
                                const dateA = new Date(a.lastAccess).getTime();
                                const dateB = new Date(b.lastAccess).getTime();
                                return dateB - dateA;
                              })
                              .slice(0, 5)
                              .map((user, index) => (
                                <div key={user.id} className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                                  <div className={`w-2 h-2 rounded-full mt-2 ${
                                    user.status === 'active' ? 'bg-green-500' :
                                    user.status === 'pending' ? 'bg-yellow-500' : 'bg-gray-400'
                                  }`} />
                                  <div className="flex-1">
                                    <p className="text-sm font-medium text-gray-900">{user.name}</p>
                                    <p className="text-xs text-gray-500">
                                      {user.status === 'active'
                                        ? `Accessed ${user.documentsAccessed} documents`
                                        : user.status === 'pending'
                                        ? 'Invitation pending'
                                        : 'Access revoked'}
                                    </p>
                                    <p className="text-xs text-gray-400 mt-1">
                                      Last access: {user.lastAccess}
                                    </p>
                                  </div>
                                  {getStatusBadge(user.status)}
                                </div>
                              ))}

                            {externalUsers.filter(u => u.lastAccess && u.lastAccess !== '-').length === 0 && (
                              <div className="text-center py-8 text-gray-500">
                                <Activity className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                                <p className="text-sm">No recent activity</p>
                              </div>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>

                    {/* Quick Stats */}
                    <Card className="border-2">
                      <CardHeader className="bg-gradient-to-r from-green-50 to-teal-50">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <TrendingUp className="h-5 w-5 text-green-600" />
                          User Analytics
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-6">
                        {loading ? (
                          <div className="flex items-center justify-center py-8">
                            <Loader className="h-6 w-6 text-gray-400" />
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">Active Users Now</span>
                              <span className="text-2xl font-bold text-green-600">
                                {externalUsers.filter(u => u.status === 'active').length}
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">Pending Invitations</span>
                              <span className="text-2xl font-bold text-yellow-600">
                                {stats.pendingInvites}
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">External Companies</span>
                              <span className="text-2xl font-bold text-purple-600">
                                {companies.filter(c => c.status === 'active').length}
                              </span>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  {/* User Distribution by Status */}
                  <Card className="border-2">
                    <CardHeader className="bg-gradient-to-r from-orange-50 to-red-50">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <Users className="h-5 w-5 text-orange-600" />
                        User Status Distribution
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6">
                      {loading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader className="h-6 w-6 text-gray-400" />
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          <div className="p-4 rounded-lg bg-green-50 border border-green-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-green-700">Active</span>
                              <CheckCircle className="h-4 w-4 text-green-600" />
                            </div>
                            <p className="text-3xl font-bold text-green-900">
                              {externalUsers.filter(u => u.status === 'active').length}
                            </p>
                            <p className="text-xs text-green-600 mt-1">
                              {((externalUsers.filter(u => u.status === 'active').length / (externalUsers.length || 1)) * 100).toFixed(0)}% of total
                            </p>
                          </div>

                          <div className="p-4 rounded-lg bg-yellow-50 border border-yellow-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-yellow-700">Pending</span>
                              <Clock className="h-4 w-4 text-yellow-600" />
                            </div>
                            <p className="text-3xl font-bold text-yellow-900">
                              {externalUsers.filter(u => u.status === 'pending').length}
                            </p>
                            <p className="text-xs text-yellow-600 mt-1">
                              {((externalUsers.filter(u => u.status === 'pending').length / (externalUsers.length || 1)) * 100).toFixed(0)}% of total
                            </p>
                          </div>

                          <div className="p-4 rounded-lg bg-gray-50 border border-gray-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-gray-700">Expired</span>
                              <AlertTriangle className="h-4 w-4 text-gray-600" />
                            </div>
                            <p className="text-3xl font-bold text-gray-900">
                              {externalUsers.filter(u => u.status === 'expired').length}
                            </p>
                            <p className="text-xs text-gray-600 mt-1">
                              {((externalUsers.filter(u => u.status === 'expired').length / (externalUsers.length || 1)) * 100).toFixed(0)}% of total
                            </p>
                          </div>

                          <div className="p-4 rounded-lg bg-red-50 border border-red-200">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-red-700">Revoked</span>
                              <XCircle className="h-4 w-4 text-red-600" />
                            </div>
                            <p className="text-3xl font-bold text-red-900">
                              {externalUsers.filter(u => u.status === 'revoked').length}
                            </p>
                            <p className="text-xs text-red-600 mt-1">
                              {((externalUsers.filter(u => u.status === 'revoked').length / (externalUsers.length || 1)) * 100).toFixed(0)}% of total
                            </p>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Top Active Users */}
                  <Card className="border-2">
                    <CardHeader className="bg-gradient-to-r from-indigo-50 to-blue-50">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <UserCheck className="h-5 w-5 text-indigo-600" />
                        Most Active Users
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-6">
                      {loading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader className="h-6 w-6 text-gray-400" />
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {externalUsers
                            .filter(u => u.status === 'active' && u.documentsAccessed > 0)
                            .sort((a, b) => (b.documentsAccessed || 0) - (a.documentsAccessed || 0))
                            .slice(0, 5)
                            .map((user, index) => (
                              <div key={user.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                                <div className="flex-shrink-0">
                                  <div className="h-10 w-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white font-semibold">
                                    {user.name.charAt(0)}
                                  </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-gray-900 truncate">{user.name}</p>
                                  <p className="text-xs text-gray-500 truncate">{user.email}</p>
                                </div>
                                <div className="flex-shrink-0 text-right">
                                  <p className="text-lg font-bold text-indigo-600">{user.documentsAccessed}</p>
                                  <p className="text-xs text-gray-500">documents</p>
                                </div>
                                <div className="flex-shrink-0">
                                  <Badge className="bg-indigo-100 text-indigo-800">#{index + 1}</Badge>
                                </div>
                              </div>
                            ))}

                          {externalUsers.filter(u => u.status === 'active' && u.documentsAccessed > 0).length === 0 && (
                            <div className="text-center py-8 text-gray-500">
                              <UserCheck className="h-8 w-8 mx-auto mb-2 text-gray-400" />
                              <p className="text-sm">No active users yet</p>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>

                {/* External Users Tab - Combined External Users + Attorneys */}
                <TabsContent value="external-users" className="space-y-4">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader className="h-8 w-8 text-gray-400 mr-2" />
                      <span className="text-gray-600">Loading users...</span>
                    </div>
                  ) : combinedExternalUsers.length === 0 ? (
                    <div className="text-center py-12">
                      <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No external users found</h3>
                      <p className="text-gray-600">External users and attorneys will appear here once invited</p>
                    </div>
                  ) : (
                  <div className="rounded-lg border overflow-x-auto subtle-scroll">
                    <table className="w-full">
                      <thead className="bg-gray-50 sticky top-0 z-10">
                        <tr>
                          <th className="px-4 py-3 text-left">
                            <Checkbox
                              checked={combinedExternalUsers.filter(u => u.status === 'active').length > 0 &&
                                combinedExternalUsers.filter(u => u.status === 'active').every(u => isUserSelected(u.id, u.userType))}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  selectAllInTab('external-users');
                                } else {
                                  clearSelection();
                                }
                              }}
                            />
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company / Law Firm</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Access</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {combinedExternalUsers.slice((externalPage - 1) * PAGE_SIZE, externalPage * PAGE_SIZE).map((user: any, index) => (
                          <tr key={user.id || index} className={`hover:bg-blue-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                            <td className="px-4 py-4 whitespace-nowrap">
                              {user.status === 'active' ? (
                                <Checkbox
                                  checked={isUserSelected(user.id, user.userType)}
                                  onCheckedChange={() => toggleUserSelection({
                                    userId: user.id,
                                    email: user.email,
                                    userType: user.userType,
                                    phone: user.phone || user.mfaPhone,
                                    mfaEnabled: user.mfaEnabled
                                  })}
                                />
                              ) : (
                                <Checkbox
                                  disabled
                                  className="opacity-40 cursor-not-allowed"
                                  title={`Cannot select ${user.status} users`}
                                />
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="flex items-center">
                                <div className="flex-shrink-0 h-10 w-10">
                                  <div className={`h-10 w-10 rounded-full flex items-center justify-center text-white font-semibold ${
                                    user.userType === 'attorney'
                                      ? 'bg-gradient-to-br from-amber-500 to-orange-500'
                                      : 'bg-gradient-to-br from-blue-500 to-purple-500'
                                  }`}>
                                    {user.userType === 'attorney' ? (
                                      <Scale className="h-5 w-5" />
                                    ) : (
                                      (user.name || 'U').charAt(0)
                                    )}
                                  </div>
                                </div>
                                <div className="ml-4">
                                  <button
                                    type="button"
                                    onClick={() => window.open(`/dashboard/medical/entity/${user.userType === 'attorney' ? 'attorney' : 'external'}/${user.id}`, '_blank', 'noopener,noreferrer')}
                                    className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                  >
                                    {user.name || 'Unknown'}
                                  </button>
                                  <div className="text-xs text-gray-500">{user.email || '-'}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {user.userType === 'attorney' ? (user.lawFirmName || 'Solo Practice') : (user.companyName || '-')}
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Badge variant="outline" className={`capitalize ${
                                user.userType === 'attorney' ? 'bg-amber-50 text-amber-700 border-amber-200' : ''
                              }`}>
                                {user.userType === 'attorney'
                                  ? 'Attorney'
                                  : user.displayRole || (user.role === 'provider' ? 'Provider'
                                  : user.role === 'non-provider' || user.role === 'non_provider' ? 'Non-Provider'
                                  : 'Company Admin')}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {getStatusBadge(user.status)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {user.mfaEnabled ? (
                                <Badge className="bg-green-100 text-green-800 gap-1">
                                  <Shield className="h-3 w-3" />
                                  Enabled
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-gray-500 gap-1">
                                  <ShieldAlert className="h-3 w-3" />
                                  Disabled
                                </Badge>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {user.customDashboardConfig?.customName ? (
                                <Badge className="bg-emerald-100 text-emerald-800" title={`Independent dashboard: ${user.customDashboardConfig.customName}`}>{user.customDashboardConfig.customName}</Badge>
                              ) : user.customDashboardConfig?.isIndependent ? (
                                <Badge className="bg-emerald-100 text-emerald-800">Independent</Badge>
                              ) : user.customDashboardConfig?.copiedFromName ? (
                                <Badge className="bg-purple-100 text-purple-800" title={`Copied from ${user.customDashboardConfig.copiedFromName}`}>Copied from {user.customDashboardConfig.copiedFromName}</Badge>
                              ) : user.customDashboardConfig?.enabled ? (
                                <Badge className="bg-purple-100 text-purple-800">Custom</Badge>
                              ) : user.assignedDashboardName ? (
                                <Badge className="bg-blue-100 text-blue-800">{user.assignedDashboardName}</Badge>
                              ) : (
                                <Badge variant="outline" className="text-gray-400">Not Assigned</Badge>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                              {user.userType === 'attorney' ? (user.lastLogin || '-') : (user.lastAccess || '-')}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="gap-2"
                                    onClick={() => handleUserSettings(user.id, user.userType)}
                                  >
                                    <Settings className="h-4 w-4" />
                                    User Settings
                                  </DropdownMenuItem>
                                  {user.status === 'active' && (
                                    <DropdownMenuItem
                                      className="gap-2"
                                      onClick={() => handleOpen2FAModal({
                                        id: user.id,
                                        name: user.name,
                                        email: user.email,
                                        phone: user.phone || user.mfaPhone,
                                        userType: user.userType,
                                        mfaEnabled: user.mfaEnabled
                                      })}
                                    >
                                      <Smartphone className="h-4 w-4" />
                                      {user.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  {user.status === 'pending' && (
                                    <DropdownMenuItem
                                      className="gap-2"
                                      onClick={() => user.userType === 'attorney' ? handleAttorneyResend(user.id) : handleResend(user.id)}
                                    >
                                      <Send className="h-4 w-4" />
                                      Resend Invite
                                    </DropdownMenuItem>
                                  )}
                                  {user.status === 'active' && (
                                    <DropdownMenuItem
                                      className="gap-2 text-orange-600"
                                      onClick={() => user.userType === 'attorney' ? handleAttorneyRevoke(user.id) : handleRevoke(user.id)}
                                    >
                                      <UserX className="h-4 w-4" />
                                      Revoke Access
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuItem
                                    className="gap-2 text-red-600"
                                    onClick={() => user.userType === 'attorney' ? handleAttorneyDelete(user.id) : handleDelete(user.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Delete Permanently
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <PaginationFooter page={externalPage} setPage={setExternalPage} total={combinedExternalUsers.length} />
                  </div>
                  )}
                </TabsContent>

                {/* Internal Users Tab */}
                <TabsContent value="internal-users" className="space-y-4">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader className="h-8 w-8 text-gray-400 mr-2" />
                      <span className="text-gray-600">Loading users...</span>
                    </div>
                  ) : filteredInternalUsers.length === 0 ? (
                    <div className="text-center py-12">
                      <UserCheck className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No internal users found</h3>
                      <p className="text-gray-600">Internal users will appear here once invited</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border overflow-x-auto subtle-scroll">
                      <table className="w-full">
                        <thead className="bg-gray-50 sticky top-0 z-10">
                          <tr>
                            <th className="px-4 py-3 text-left">
                              <Checkbox
                                checked={filteredInternalUsers.filter(u => u.status === 'active').length > 0 &&
                                  filteredInternalUsers.filter(u => u.status === 'active').every(u => isUserSelected(u.id, 'internal'))}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    selectAllInTab('internal-users');
                                  } else {
                                    clearSelection();
                                  }
                                }}
                              />
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">User</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Access</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {filteredInternalUsers.slice((internalPage - 1) * PAGE_SIZE, internalPage * PAGE_SIZE).map((user, index) => (
                            <tr key={user.id} className={`hover:bg-green-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                              <td className="px-4 py-4 whitespace-nowrap">
                                {user.status === 'active' ? (
                                  <Checkbox
                                    checked={isUserSelected(user.id, 'internal')}
                                    onCheckedChange={() => toggleUserSelection({
                                      userId: user.id,
                                      email: user.email,
                                      userType: 'internal',
                                      phone: user.phone || user.mfaPhone,
                                      mfaEnabled: user.mfaEnabled
                                    })}
                                  />
                                ) : (
                                  <Checkbox
                                    disabled
                                    className="opacity-40 cursor-not-allowed"
                                    title={`Cannot select ${user.status} users`}
                                  />
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center">
                                  <div className="flex-shrink-0 h-10 w-10">
                                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-green-500 to-teal-500 flex items-center justify-center text-white font-semibold">
                                      {user.name.charAt(0)}
                                    </div>
                                  </div>
                                  <div className="ml-4">
                                    <button
                                      type="button"
                                      onClick={() => window.open(`/dashboard/medical/entity/internal/${user.id}`, '_blank', 'noopener,noreferrer')}
                                      className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                    >
                                      {user.name}
                                    </button>
                                    <div className="text-xs text-gray-500">{user.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <Badge variant="outline" className="capitalize bg-green-50 text-green-700 border-green-200">
                                  {user.role}
                                </Badge>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {getStatusBadge(user.status)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {user.mfaEnabled ? (
                                  <Badge className="bg-green-100 text-green-800 gap-1">
                                    <Shield className="h-3 w-3" />
                                    Enabled
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-gray-500 gap-1">
                                    <ShieldAlert className="h-3 w-3" />
                                    Disabled
                                  </Badge>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {(user as any).customDashboardConfig?.customName ? (
                                  <Badge className="bg-emerald-100 text-emerald-800" title={`Independent dashboard: ${(user as any).customDashboardConfig.customName}`}>{(user as any).customDashboardConfig.customName}</Badge>
                                ) : (user as any).customDashboardConfig?.isIndependent ? (
                                  <Badge className="bg-emerald-100 text-emerald-800">Independent</Badge>
                                ) : (user as any).customDashboardConfig?.copiedFromName ? (
                                  <Badge className="bg-purple-100 text-purple-800" title={`Copied from ${(user as any).customDashboardConfig.copiedFromName}`}>Copied from {(user as any).customDashboardConfig.copiedFromName}</Badge>
                                ) : (user as any).customDashboardConfig?.enabled ? (
                                  <Badge className="bg-purple-100 text-purple-800">Custom</Badge>
                                ) : (user as any).assignedDashboardName ? (
                                  <Badge className="bg-blue-100 text-blue-800">{(user as any).assignedDashboardName}</Badge>
                                ) : (
                                  <Badge variant="outline" className="text-gray-400">Not Assigned</Badge>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {user.lastAccess}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right">
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="sm">
                                      <MoreVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-48">
                                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="gap-2"
                                      onClick={() => handleUserSettings(user.id, 'internal')}
                                    >
                                      <Settings className="h-4 w-4" />
                                      User Settings
                                    </DropdownMenuItem>
                                    {user.status === 'active' && (
                                      <DropdownMenuItem
                                        className="gap-2"
                                        onClick={() => handleOpen2FAModal({
                                          id: user.id,
                                          name: user.name,
                                          email: user.email,
                                          phone: user.phone || user.mfaPhone,
                                          userType: 'internal',
                                          mfaEnabled: user.mfaEnabled
                                        })}
                                      >
                                        <Smartphone className="h-4 w-4" />
                                        {user.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuSeparator />
                                    {user.status === 'active' && (
                                      <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleInternalRevoke(user.id)}>
                                        <UserX className="h-4 w-4" />
                                        Revoke Access
                                      </DropdownMenuItem>
                                    )}
                                    <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleInternalDelete(user.id)}>
                                      <Trash2 className="h-4 w-4" />
                                      Delete Permanently
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <PaginationFooter page={internalPage} setPage={setInternalPage} total={filteredInternalUsers.length} />
                    </div>
                  )}
                </TabsContent>

                {/* Companies Tab */}
                <TabsContent value="companies" className="space-y-4">
                  {companiesLoading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader className="h-8 w-8 text-gray-400 mr-2" />
                      <span className="text-gray-600">Loading companies...</span>
                    </div>
                  ) : filteredCompanies.length === 0 ? (
                    <div className="text-center py-12">
                      <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No companies found</h3>
                      <p className="text-gray-600">Invite external companies to give them access to your portal</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border overflow-hidden">
                      <div className="overflow-x-auto subtle-scroll">
                        <table className="w-full">
                          <thead className="bg-gray-50 sticky top-0 z-10">
                            <tr>
                              <th className="px-4 py-3 text-left">
                                <Checkbox
                                  checked={filteredCompanies.filter(c => c.status === 'active').length > 0 &&
                                    filteredCompanies.filter(c => c.status === 'active').every(c => isUserSelected(c.id, 'company_admin'))}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      selectAllInTab('companies');
                                    } else {
                                      clearSelection();
                                    }
                                  }}
                                />
                              </th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Users</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Active Users</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Joined</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {filteredCompanies.slice((companiesPage - 1) * PAGE_SIZE, companiesPage * PAGE_SIZE).map((company, index) => (
                              <tr key={company.id} className={`hover:bg-purple-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                <td className="px-4 py-4 whitespace-nowrap">
                                  {company.status === 'active' ? (
                                    <Checkbox
                                      checked={isUserSelected(company.id, 'company_admin')}
                                      onCheckedChange={() => toggleUserSelection({
                                        userId: company.id,
                                        email: company.adminEmail,
                                        userType: 'company_admin',
                                        phone: company.adminPhone || company.mfaPhone,
                                        mfaEnabled: company.mfaEnabled
                                      })}
                                    />
                                  ) : (
                                    <Checkbox
                                      disabled
                                      className="opacity-40 cursor-not-allowed"
                                      title={`Cannot select ${company.status} users`}
                                    />
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="flex items-center">
                                    <div className="flex-shrink-0 h-10 w-10">
                                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-semibold">
                                        <Building2 className="h-5 w-5" />
                                      </div>
                                    </div>
                                    <div className="ml-4">
                                      <button
                                        type="button"
                                        onClick={() => window.open(`/dashboard/medical/entity/company/${company.id}`, '_blank', 'noopener,noreferrer')}
                                        className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                      >
                                        {company.companyName}
                                      </button>
                                      <div className="text-xs text-gray-500">{company.adminEmail}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <Badge variant="outline" className="text-xs capitalize">
                                    {company.companyType || 'N/A'}
                                  </Badge>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  {getStatusBadge(company.status)}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  {company.mfaEnabled ? (
                                    <Badge className="bg-green-100 text-green-800 gap-1">
                                      <Shield className="h-3 w-3" />
                                      Enabled
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-gray-500 gap-1">
                                      <ShieldAlert className="h-3 w-3" />
                                      Disabled
                                    </Badge>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  {(company as any).customDashboardConfig?.customName ? (
                                    <Badge className="bg-emerald-100 text-emerald-800" title={`Independent dashboard: ${(company as any).customDashboardConfig.customName}`}>{(company as any).customDashboardConfig.customName}</Badge>
                                  ) : (company as any).customDashboardConfig?.isIndependent ? (
                                    <Badge className="bg-emerald-100 text-emerald-800">Independent</Badge>
                                  ) : (company as any).customDashboardConfig?.copiedFromName ? (
                                    <Badge className="bg-purple-100 text-purple-800" title={`Copied from ${(company as any).customDashboardConfig.copiedFromName}`}>Copied from {(company as any).customDashboardConfig.copiedFromName}</Badge>
                                  ) : (company as any).customDashboardConfig?.enabled ? (
                                    <Badge className="bg-purple-100 text-purple-800">Custom</Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-gray-500">Default</Badge>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900">{company.totalUsers || 0}</div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900">{company.activeUsers || 0}</div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                  {company.createdAt?._seconds
                                    ? new Date(company.createdAt._seconds * 1000).toLocaleDateString()
                                    : 'N/A'}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-right">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="sm">
                                        <MoreVertical className="h-4 w-4" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-48">
                                      <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        className="gap-2"
                                        onClick={() => router.push(`/dashboard/medical/users/${company.id}/settings?type=company`)}
                                      >
                                        <Settings className="h-4 w-4" />
                                        Company Settings
                                      </DropdownMenuItem>
                                      {company.status === 'active' && (
                                        <DropdownMenuItem
                                          className="gap-2"
                                          onClick={() => handleOpen2FAModal({
                                            id: company.id,
                                            name: company.adminName || company.companyName,
                                            email: company.adminEmail,
                                            phone: company.adminPhone || company.mfaPhone,
                                            userType: 'company_admin',
                                            mfaEnabled: company.mfaEnabled
                                          })}
                                        >
                                          <Smartphone className="h-4 w-4" />
                                          {company.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuSeparator />
                                      {company.status === 'active' && (
                                        <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleCompanyRevoke(company.id)}>
                                          <UserX className="h-4 w-4" />
                                          Revoke Access
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleCompanyDelete(company.id)}>
                                        <Trash2 className="h-4 w-4" />
                                        Delete Permanently
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationFooter page={companiesPage} setPage={setCompaniesPage} total={filteredCompanies.length} />
                    </div>
                  )}
                </TabsContent>

                {/* Invitations Tab */}
                <TabsContent value="invitations" className="space-y-4">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader className="h-8 w-8 text-gray-400 mr-2" />
                      <span className="text-gray-600">Loading invitations...</span>
                    </div>
                  ) : filteredInvitations.length === 0 ? (
                    <div className="text-center py-12">
                      <Mail className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No pending invitations</h3>
                      <p className="text-gray-600">All invitations have been accepted or expired</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border overflow-x-auto subtle-scroll">
                      <table className="w-full">
                        <thead className="bg-gray-50 sticky top-0 z-10">
                          <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Invited Date</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {filteredInvitations.slice((invitationsPage - 1) * PAGE_SIZE, invitationsPage * PAGE_SIZE).map((invite, index) => (
                            <tr key={invite.id} className={`hover:bg-yellow-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm font-medium text-gray-900">{invite.name}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="text-sm text-gray-500">{invite.email}</div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <Badge variant="outline">{invite.type}</Badge>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                {invite.invitedDate}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {getStatusBadge(invite.status)}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-right">
                                <div className="flex gap-2">
                                  {invite.type === 'External User' && (
                                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleResend(invite.id)}>
                                      <Send className="h-3 w-3" />
                                      Resend
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="gap-1 text-red-600"
                                    onClick={() =>
                                      invite.type === 'Attorney'
                                        ? handleAttorneyDelete(invite.id)
                                        : invite.type === 'Company'
                                          ? handleCompanyDelete(invite.id)
                                          : handleDelete(invite.id)
                                    }
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Cancel
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <PaginationFooter page={invitationsPage} setPage={setInvitationsPage} total={filteredInvitations.length} />
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Security Notice */}
          <Alert className="mt-6 border-blue-200 bg-blue-50">
            <Shield className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-blue-800">
              All user activities are monitored and logged for HIPAA compliance.
            </AlertDescription>
          </Alert>
        </main>
      </div>

      {/* External User Invite Modal */}
      <Dialog open={isExternalUserModalOpen} onOpenChange={(open) => { setIsExternalUserModalOpen(open); if (open) setErrorMessage(''); else resetExternalUserForm(); }}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Invite External User</DialogTitle>
            <DialogDescription>
              Send an invitation to grant external access to your portal
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {/* In-modal error (e.g. "a user with this email already exists") — the page-level
                alert sits behind the dialog, so surface it here where the admin can see it. */}
            {errorMessage && (
              <Alert className="bg-red-50 border-red-200">
                <XCircle className="h-4 w-4 text-red-600" />
                <AlertDescription className="text-red-800">{errorMessage}</AlertDescription>
              </Alert>
            )}
            {/* Monday Contact Directory Selection */}
            <div className="grid gap-2">
              <Label>Select from Contact Directory</Label>
              {loadingMondayContacts ? (
                <div className="flex items-center gap-2 p-3 border rounded-md bg-gray-50">
                  <Loader className="h-4 w-4" />
                  <span className="text-sm text-gray-500">Loading contacts from Monday.com...</span>
                </div>
              ) : mondayContacts.length > 0 ? (
                <Select
                  value={selectedMondayContact}
                  onValueChange={handleMondayContactSelect}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a contact or enter manually" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">
                      <div className="flex items-center gap-2 text-blue-600">
                        <UserPlus className="h-4 w-4" />
                        Enter contact details manually
                      </div>
                    </SelectItem>
                    {mondayContacts.map((contact) => (
                      <SelectItem key={contact.mondayItemId} value={contact.mondayItemId}>
                        <div className="flex flex-col">
                          <span className="font-medium">{contact.contactName}</span>
                          {contact.email && (
                            <span className="text-xs text-gray-500">{contact.email}</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="p-3 border rounded-md bg-yellow-50 text-yellow-700 text-sm">
                  <p>No "Contact Directory" board found. Please enter details manually.</p>
                  {mondayContactBoardsDebug.length > 0 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs">Available boards ({mondayContactBoardsDebug.length})</summary>
                      <ul className="mt-1 text-xs list-disc pl-4 max-h-32 overflow-y-auto">
                        {mondayContactBoardsDebug.map((name, i) => (
                          <li key={i}>{name}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-500">
                {mondayContacts.length > 0
                  ? externalUserForm.portalIdColumnId
                    ? 'Select a contact from Monday.com to auto-fill details'
                    : 'Select a contact (Note: CaseMoversPortalID column not found in board)'
                  : 'Enter contact details manually below'
                }
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="ext-email">Email Address *</Label>
              <Input
                id="ext-email"
                type="email"
                placeholder="user@example.com"
                value={externalUserForm.email}
                onChange={(e) => setExternalUserForm({...externalUserForm, email: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ext-name">Full Name *</Label>
              <Input
                id="ext-name"
                placeholder="John Doe"
                value={externalUserForm.name}
                onChange={(e) => setExternalUserForm({...externalUserForm, name: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ext-phone">Phone Number (for 2FA)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="ext-phone"
                  type="tel"
                  placeholder="+1234567890"
                  className="pl-10"
                  value={externalUserForm.phone}
                  onChange={(e) => setExternalUserForm({...externalUserForm, phone: e.target.value})}
                />
              </div>
              <p className="text-xs text-gray-500">Optional - Required for 2FA authentication</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ext-role">Role *</Label>
              <Select
                value={externalUserForm.role}
                onValueChange={(value: 'provider' | 'non-provider' | 'other') => setExternalUserForm({...externalUserForm, role: value, customRole: value === 'other' ? externalUserForm.customRole : ''})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="provider">Provider</SelectItem>
                  <SelectItem value="non-provider">Non-Provider</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {externalUserForm.role === 'other' && (
              <div className="grid gap-2">
                <Label htmlFor="ext-customRole">Specify Role *</Label>
                <Input
                  id="ext-customRole"
                  placeholder="Enter custom role"
                  value={externalUserForm.customRole}
                  onChange={(e) => setExternalUserForm({...externalUserForm, customRole: e.target.value})}
                />
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="ext-company">External Company (Optional)</Label>
              <Select
                value={externalUserForm.companyId || "none"}
                onValueChange={(value) => setExternalUserForm({...externalUserForm, companyId: value === "none" ? "" : value})}
                disabled={loadingCompanies}
              >
                <SelectTrigger>
                  <SelectValue placeholder={
                    loadingCompanies
                      ? "Loading companies..."
                      : activeCompanies.length === 0
                        ? "No companies available"
                        : "Select company (optional)"
                  } />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Direct user)</SelectItem>
                  {activeCompanies.map((company) => (
                    <SelectItem key={company.id} value={company.companyId}>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        {company.companyName}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Link this user to an external company or leave blank for direct access</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsExternalUserModalOpen(false); resetExternalUserForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleInviteExternalUser} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invitation
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Internal User Invite Modal */}
      <Dialog open={isInternalUserModalOpen} onOpenChange={setIsInternalUserModalOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Invite Internal User</DialogTitle>
            <DialogDescription>
              Send an invitation to a team member to join your practice portal
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="internal-email">Email Address *</Label>
              <Input
                id="internal-email"
                type="email"
                placeholder="user@yourpractice.com"
                value={internalUserForm.email}
                onChange={(e) => setInternalUserForm({...internalUserForm, email: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="internal-name">Full Name *</Label>
              <Input
                id="internal-name"
                placeholder="John Doe"
                value={internalUserForm.name}
                onChange={(e) => setInternalUserForm({...internalUserForm, name: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="internal-phone">Phone Number (for 2FA)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="internal-phone"
                  type="tel"
                  placeholder="+1234567890"
                  className="pl-10"
                  value={internalUserForm.phone}
                  onChange={(e) => setInternalUserForm({...internalUserForm, phone: e.target.value})}
                />
              </div>
              <p className="text-xs text-gray-500">Optional - Required for 2FA authentication</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="internal-role">Role *</Label>
              <Select
                value={internalUserForm.role}
                onValueChange={(value: 'provider' | 'non-provider') => setInternalUserForm({...internalUserForm, role: value})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="provider">Provider</SelectItem>
                  <SelectItem value="non-provider">Non-Provider</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsInternalUserModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleInviteInternalUser} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invitation
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* External Company Invite Modal */}
      <Dialog open={isCompanyModalOpen} onOpenChange={setIsCompanyModalOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invite External Company</DialogTitle>
            <DialogDescription>
              Send an invitation to an external organization to grant them access to your portal
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {/* Monday Company Directory Selection */}
            <div className="grid gap-2">
              <Label>Select from Company Directory</Label>
              {loadingMondayCompanies ? (
                <div className="flex items-center gap-2 p-3 border rounded-md bg-gray-50">
                  <Loader className="h-4 w-4" />
                  <span className="text-sm text-gray-500">Loading companies from Monday.com...</span>
                </div>
              ) : mondayCompanies.length > 0 ? (
                <Select
                  value={selectedMondayCompany}
                  onValueChange={handleMondayCompanySelect}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a company or enter manually" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">
                      <div className="flex items-center gap-2 text-blue-600">
                        <Plus className="h-4 w-4" />
                        Enter company details manually
                      </div>
                    </SelectItem>
                    {mondayCompanies.map((company) => (
                      <SelectItem key={company.mondayItemId} value={company.mondayItemId}>
                        <div className="flex flex-col">
                          <span className="font-medium">{company.companyName}</span>
                          {company.domain && (
                            <span className="text-xs text-gray-500">{company.domain}</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="p-3 border rounded-md bg-yellow-50 text-yellow-700 text-sm">
                  <p>No "Company Directory" board found. Please enter details manually.</p>
                  {mondayBoardsDebug.length > 0 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs">Available boards ({mondayBoardsDebug.length})</summary>
                      <ul className="mt-1 text-xs list-disc pl-4 max-h-32 overflow-y-auto">
                        {mondayBoardsDebug.map((name, i) => (
                          <li key={i}>{name}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-500">
                {mondayCompanies.length > 0
                  ? companyForm.portalIdColumnId
                    ? 'Select a company from Monday.com to auto-fill details'
                    : 'Select a company (Note: CaseMoversPortalID column not found in board)'
                  : 'Enter company details manually below'
                }
              </p>
            </div>

            {/* Company Information */}
            <div className="border-t pt-4">
              <h4 className="text-sm font-semibold mb-3 flex items-center">
                <Building2 className="h-4 w-4 mr-2" />
                Company Information
              </h4>
            </div>

            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="companyName">Company Name <span className="text-red-500">*</span></Label>
                <Input
                  id="companyName"
                  placeholder="Acme Law Firm"
                  value={companyForm.companyName}
                  onChange={(e) => setCompanyForm({...companyForm, companyName: e.target.value})}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="companyDomain">Company Email Domain <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="companyDomain"
                    placeholder="acmelaw.com"
                    className="pl-10"
                    value={companyForm.companyDomain}
                    onChange={(e) => setCompanyForm({...companyForm, companyDomain: e.target.value.toLowerCase()})}
                  />
                </div>
                <p className="text-xs text-gray-500">Only users with this email domain can be added by the company admin</p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="companyType">Company Type <span className="text-red-500">*</span></Label>
                <Select
                  value={companyForm.companyType}
                  onValueChange={(value: 'law_firm' | 'other') => setCompanyForm({...companyForm, companyType: value as any, customCompanyType: value === 'law_firm' ? '' : companyForm.customCompanyType})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select company type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="law_firm">Law Firm</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {companyForm.companyType === 'other' && (
                <div className="grid gap-2">
                  <Label htmlFor="customCompanyType">Specify Company Type <span className="text-red-500">*</span></Label>
                  <Input
                    id="customCompanyType"
                    placeholder="Enter company type"
                    value={companyForm.customCompanyType}
                    onChange={(e) => setCompanyForm({...companyForm, customCompanyType: e.target.value})}
                  />
                </div>
              )}
            </div>

            {/* Divider */}
            <div className="border-t pt-4">
              <h4 className="text-sm font-semibold mb-3 flex items-center">
                <UserPlus className="h-4 w-4 mr-2" />
                Company Administrator
              </h4>
            </div>

            {/* Admin Information */}
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="adminName">Admin Full Name <span className="text-red-500">*</span></Label>
                <Input
                  id="adminName"
                  placeholder="John Smith"
                  value={companyForm.adminName}
                  onChange={(e) => setCompanyForm({...companyForm, adminName: e.target.value})}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="adminEmail">Admin Email Address <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="adminEmail"
                    type="email"
                    placeholder="admin@acmelaw.com"
                    className="pl-10"
                    value={companyForm.adminEmail}
                    onChange={(e) => setCompanyForm({...companyForm, adminEmail: e.target.value.toLowerCase()})}
                  />
                </div>
                <p className="text-xs text-gray-500">Must match the company domain entered above</p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="adminPhone">Admin Phone Number (for 2FA)</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="adminPhone"
                    type="tel"
                    placeholder="+1234567890"
                    className="pl-10"
                    value={companyForm.adminPhone}
                    onChange={(e) => setCompanyForm({...companyForm, adminPhone: e.target.value})}
                  />
                </div>
                <p className="text-xs text-gray-500">Optional - Required for 2FA authentication</p>
              </div>
            </div>

            {/* Info Box */}
            <Alert>
              <Shield className="h-4 w-4" />
              <AlertDescription className="text-xs mt-1">
                The company admin will receive an email with login credentials. They can then add users from their organization (matching the domain) to access your portal.
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsCompanyModalOpen(false);
                setErrorMessage('');
              }}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleInviteCompany} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Sending Invitation...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invitation
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attorney Invite Modal */}
      <Dialog open={isAttorneyModalOpen} onOpenChange={setIsAttorneyModalOpen}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-amber-600" />
              Invite Attorney
            </DialogTitle>
            <DialogDescription>
              Send an invitation to an attorney to grant them access to your portal
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {/* Monday.com Contact Directory for Attorneys */}
            <div className="grid gap-2">
              <Label>Monday.com Contact Directory</Label>
              <Select
                value={selectedMondayAttorney}
                onValueChange={handleMondayAttorneySelect}
                disabled={loadingMondayAttorneyContacts}
              >
                <SelectTrigger>
                  <SelectValue placeholder={
                    loadingMondayAttorneyContacts
                      ? 'Loading contacts...'
                      : mondayAttorneyContacts.length > 0
                        ? 'Select from Contact Directory'
                        : 'No attorney contacts found'
                  } />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Enter Manually</SelectItem>
                  {mondayAttorneyContacts.map((contact) => {
                    const alreadyInvited = contact.portalId && contact.portalId.trim() !== '';
                    return (
                      <SelectItem key={contact.mondayItemId} value={contact.mondayItemId} disabled={alreadyInvited}>
                        {contact.contactName} {contact.email ? `(${contact.email})` : ''}{alreadyInvited ? ' - Already Invited' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {loadingMondayAttorneyContacts && (
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader className="h-3 w-3" />
                  Fetching attorney contacts from Monday.com...
                </div>
              )}
              <p className="text-xs text-gray-500">
                Select a contact to auto-fill name, email and phone, or enter manually.
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="attorney-name">Full Name *</Label>
              <Input
                id="attorney-name"
                placeholder="John Smith, Esq."
                value={attorneyForm.name}
                onChange={(e) => setAttorneyForm({...attorneyForm, name: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="attorney-email">Email Address *</Label>
              <Input
                id="attorney-email"
                type="email"
                placeholder="attorney@lawfirm.com"
                value={attorneyForm.email}
                onChange={(e) => setAttorneyForm({...attorneyForm, email: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="attorney-phone">Phone Number (for 2FA)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="attorney-phone"
                  type="tel"
                  placeholder="+1234567890"
                  className="pl-10"
                  value={attorneyForm.phone}
                  onChange={(e) => setAttorneyForm({...attorneyForm, phone: e.target.value})}
                />
              </div>
              <p className="text-xs text-gray-500">Optional - Required for 2FA authentication</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="attorney-lawfirm">Law Firm (Optional)</Label>
              <Select
                value={attorneyForm.lawFirmId || "none"}
                onValueChange={(value) => setAttorneyForm({...attorneyForm, lawFirmId: value === "none" ? "" : value})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select law firm (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Solo Practice / None</SelectItem>
                  {lawFirms.map((firm: any) => (
                    <SelectItem key={firm.id} value={firm.companyId || firm.id}>
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        {firm.companyName}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Link this attorney to an existing law firm or leave blank for solo practice</p>
            </div>
          </div>

          <Alert className="border-amber-200 bg-amber-50">
            <Scale className="h-4 w-4 text-amber-600" />
            <AlertDescription className="text-amber-800 text-xs">
              Attorneys will have access to case-related documents and can be assigned to multiple medical practices.
            </AlertDescription>
          </Alert>

          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setIsAttorneyModalOpen(false);
                setAttorneyForm({ name: '', email: '', phone: '', lawFirmId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
                setMondayAttorneyContacts([]);
                setSelectedMondayAttorney('');
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleInviteAttorney}
              disabled={isSubmitting}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invitation
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2FA Modal */}
      <Dialog open={is2FAModalOpen} onOpenChange={(open) => {
        setIs2FAModalOpen(open);
        if (!open) {
          setSelected2FAUser(null);
          setMfaPhoneInput('');
        }
      }}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-teal-600" />
              {selected2FAUser?.mfaEnabled ? 'Manage Two-Factor Authentication' : 'Enable Two-Factor Authentication'}
            </DialogTitle>
            <DialogDescription>
              {selected2FAUser?.mfaEnabled
                ? 'Update or disable 2FA for this user'
                : 'Enable SMS-based 2FA for enhanced security'}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <div className="bg-gray-50 p-3 rounded-lg">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center text-white font-semibold">
                  {selected2FAUser?.name?.charAt(0) || 'U'}
                </div>
                <div>
                  <p className="font-medium text-gray-900">{selected2FAUser?.name}</p>
                  <p className="text-sm text-gray-500">{selected2FAUser?.email}</p>
                </div>
                <Badge variant="outline" className="text-xs capitalize ml-auto">
                  {selected2FAUser?.userType === 'external' ? 'External User' :
                   selected2FAUser?.userType === 'attorney' ? 'Attorney' :
                   selected2FAUser?.userType === 'company_admin' ? 'Company Admin' : 'Internal User'}
                </Badge>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mfa-phone">Phone Number for SMS Verification</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="mfa-phone"
                  type="tel"
                  placeholder="+1234567890"
                  className="pl-10"
                  value={mfaPhoneInput}
                  onChange={(e) => setMfaPhoneInput(e.target.value)}
                />
              </div>
              <p className="text-xs text-gray-500">
                Enter phone in international format (e.g., +1234567890)
              </p>
            </div>

            {selected2FAUser?.mfaEnabled && (
              <Alert className="border-green-200 bg-green-50">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800 text-sm">
                  2FA is currently enabled for this user
                </AlertDescription>
              </Alert>
            )}
          </div>

          <DialogFooter className="flex gap-2">
            {selected2FAUser?.mfaEnabled ? (
              <>
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => handleEnable2FA('disable')}
                  disabled={is2FASubmitting}
                >
                  {is2FASubmitting ? <Loader className="h-4 w-4" /> : 'Disable 2FA'}
                </Button>
                <Button
                  onClick={() => handleEnable2FA('update')}
                  disabled={is2FASubmitting || !mfaPhoneInput}
                  className="bg-teal-600 hover:bg-teal-700"
                >
                  {is2FASubmitting ? <Loader className="h-4 w-4 mr-2" /> : null}
                  Update Phone
                </Button>
              </>
            ) : (
              <Button
                onClick={() => handleEnable2FA('enable')}
                disabled={is2FASubmitting || !mfaPhoneInput}
                className="bg-teal-600 hover:bg-teal-700 w-full"
              >
                {is2FASubmitting ? <Loader className="h-4 w-4 mr-2" /> : <Shield className="h-4 w-4 mr-2" />}
                Enable 2FA
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Action Bar - Floating at bottom when users selected */}
      {selectedUsers.length > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-50">
          <div className="bg-white rounded-lg shadow-2xl border border-gray-200 px-6 py-4 flex items-center gap-4">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-teal-600" />
              <span className="font-medium text-gray-900">
                {selectedUsers.length} user{selectedUsers.length > 1 ? 's' : ''} selected
              </span>
            </div>
            <div className="h-6 w-px bg-gray-300" />
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="bg-teal-600 hover:bg-teal-700 gap-2"
                onClick={() => handleBulkMFA('enable')}
                disabled={isBulkActionLoading}
              >
                {isBulkActionLoading ? (
                  <Loader className="h-4 w-4" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
                Enable 2FA
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-600 border-red-200 hover:bg-red-50 gap-2"
                onClick={() => handleBulkMFA('disable')}
                disabled={isBulkActionLoading}
              >
                {isBulkActionLoading ? (
                  <Loader className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                Disable 2FA
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={clearSelection}
                disabled={isBulkActionLoading}
              >
                Clear
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Results Modal */}
      <Dialog open={bulkResultsModal?.open || false} onOpenChange={(open) => !open && setBulkResultsModal(null)}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-600" />
              Bulk 2FA {bulkResultsModal?.action === 'enable' ? 'Enable' : 'Disable'} Results
            </DialogTitle>
            <DialogDescription>
              Summary of the bulk 2FA operation
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Success Section */}
            {bulkResultsModal?.success && bulkResultsModal.success.length > 0 && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  <span className="font-medium text-green-800">
                    Successfully {bulkResultsModal.action === 'enable' ? 'enabled' : 'disabled'} for {bulkResultsModal.success.length} user(s)
                  </span>
                </div>
                <div className="text-sm text-green-700 ml-7">
                  {bulkResultsModal.success.slice(0, 5).map((u, i) => (
                    <div key={i}>{u.email}</div>
                  ))}
                  {bulkResultsModal.success.length > 5 && (
                    <div className="text-green-600 italic">...and {bulkResultsModal.success.length - 5} more</div>
                  )}
                </div>
              </div>
            )}

            {/* Skipped Section - No Phone Numbers */}
            {bulkResultsModal?.skipped && bulkResultsModal.skipped.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  <span className="font-medium text-yellow-800">
                    Skipped {bulkResultsModal.skipped.length} user(s)
                  </span>
                </div>
                <p className="text-sm text-yellow-700 mb-3 ml-7">
                  The following users don't have phone numbers saved in the system. Please add their phone numbers first if you want to enable 2FA for them.
                </p>
                <div className="text-sm text-yellow-700 ml-7 space-y-1">
                  {bulkResultsModal.skipped.map((u, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <span>{u.email}</span>
                      <Badge variant="outline" className="text-xs text-yellow-600 border-yellow-300">
                        {u.reason}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Failed Section */}
            {bulkResultsModal?.failed && bulkResultsModal.failed.length > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-2">
                  <XCircle className="h-5 w-5 text-red-600" />
                  <span className="font-medium text-red-800">
                    Failed for {bulkResultsModal.failed.length} user(s)
                  </span>
                </div>
                <div className="text-sm text-red-700 ml-7 space-y-1">
                  {bulkResultsModal.failed.map((u, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <span>{u.email}</span>
                      <Badge variant="outline" className="text-xs text-red-600 border-red-300">
                        {u.reason}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button onClick={() => setBulkResultsModal(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Credentials Modal — shown after a user is created so the admin can
          copy the temporary password and share it manually if needed. */}
      <Dialog
        open={!!createdCredentials}
        onOpenChange={(open) => { if (!open) setCreatedCredentials(null); }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-green-700">
              <CheckCircle className="h-5 w-5" />
              User Created
            </DialogTitle>
            <DialogDescription>
              {createdCredentials?.emailSent
                ? 'An invitation email was sent. You can also copy these credentials to share manually.'
                : 'The email could not be sent. Copy these credentials and share them with the user manually.'}
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-4">
            {!createdCredentials?.emailSent && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Invitation email failed to send. Please share the password below directly.
                </AlertDescription>
              </Alert>
            )}

            <Alert className="bg-amber-50 border-amber-200">
              <KeyRound className="h-4 w-4 text-amber-600" />
              <AlertDescription className="text-amber-800 text-xs">
                This is the only time the password is shown. The user must change it on first login.
              </AlertDescription>
            </Alert>

            {/* Email */}
            <div className="grid gap-1.5">
              <Label className="text-xs text-gray-500">Email</Label>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-md border bg-gray-50 px-3 py-2 text-sm font-mono text-gray-800 break-all">
                  {createdCredentials?.email}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(createdCredentials?.email || '', 'email')}
                >
                  {copiedField === 'email'
                    ? <Check className="h-4 w-4 text-green-600" />
                    : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {/* Temporary Password */}
            <div className="grid gap-1.5">
              <Label className="text-xs text-gray-500">Temporary Password</Label>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-md border bg-gray-50 px-3 py-2 text-sm font-mono text-gray-800 break-all">
                  {createdCredentials?.temporaryPassword}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(createdCredentials?.temporaryPassword || '', 'password')}
                >
                  {copiedField === 'password'
                    ? <Check className="h-4 w-4 text-green-600" />
                    : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                handleCopy(
                  `Email: ${createdCredentials?.email}\nTemporary Password: ${createdCredentials?.temporaryPassword}`,
                  'both'
                )
              }
            >
              {copiedField === 'both'
                ? <><Check className="h-4 w-4 mr-2 text-green-600" /> Copied</>
                : <><Copy className="h-4 w-4 mr-2" /> Copy Both</>}
            </Button>
            <Button onClick={() => setCreatedCredentials(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
