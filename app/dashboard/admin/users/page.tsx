'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useAdminAllUsers } from '@/hooks/use-admin-all-users';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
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
  X,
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
  Scale,
  Gavel,
  Settings,
  Smartphone,
  Phone,
  Plus,
  Hospital,
  Copy,
  Check,
  KeyRound,
  AlertCircle,
  LayoutDashboard
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CopyDashboardPicker } from '@/components/admin/copy-dashboard-picker';
import { csrfHeaders } from '@/lib/csrf';
import { LAW_FIRM_TEMPLATE_NAME } from '@/lib/dashboard-template-ids';
import { ExistingUserResend, type ExistingUser } from '@/components/admin/existing-user-resend';
// Dashboard column: the badge links to where that dashboard is edited, "+N dashboards" lists
// the rest, and its menu assigns or removes a dashboard.
import { UserDashboardsCell, type DashboardRowType } from '@/components/admin/user-dashboards-cell';
import { AssignDashboardDialog, type AssignDashboardResult, type AssignTarget } from '@/components/admin/assign-dashboard-dialog';
import { ConfirmActionDialog, type ConfirmActionConfig } from '@/components/admin/confirm-action-dialog';
import { removeCustomDashboards } from '@/lib/admin-user-actions-client';

import { Loader } from '@/components/ui/loader';
export default function AdminAllUsersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const {
    externalUsers,
    internalUsers,
    companies,
    attorneys,
    clients,
    loading,
    error,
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
  } = useAdminAllUsers();

  const [selectedTab, setSelectedTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClient, setSelectedClient] = useState<string>('all');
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
  // Set when an invite hits an email that already belongs to a portal user (offers a resend).
  const [inviteExistingUser, setInviteExistingUser] = useState<ExistingUser | null>(null);

  // Modal states
  const [isExternalUserModalOpen, setIsExternalUserModalOpen] = useState(false);
  const [isInternalUserModalOpen, setIsInternalUserModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [isAttorneyModalOpen, setIsAttorneyModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  // 2FA Modal state
  const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
  const [selected2FAUser, setSelected2FAUser] = useState<{
    id: string;
    name: string;
    email: string;
    phone?: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    clientId?: string;
    mfaEnabled?: boolean;
  } | null>(null);
  const [mfaPhoneInput, setMfaPhoneInput] = useState('');
  const [is2FASubmitting, setIs2FASubmitting] = useState(false);

  // Add Client modal state
  const [addClientTarget, setAddClientTarget] = useState<{ type: 'company' | 'attorney'; id: string; name: string; companyId?: string; clients: any[] } | null>(null);
  const [addClientSelectedId, setAddClientSelectedId] = useState('');
  const [isAddingClient, setIsAddingClient] = useState(false);
  const [removingClientId, setRemovingClientId] = useState<string | null>(null);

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

  // Bulk "Assign Dashboard": pick one source user, copy their dashboard to all selected targets.
  const [assignDashboardOpen, setAssignDashboardOpen] = useState(false);
  // Set when Assign was opened from one row's Dashboard cell; null = the bulk selection.
  const [assignTargetsOverride, setAssignTargetsOverride] = useState<AssignTarget[] | null>(null);
  // Confirmation step for removing a row's custom dashboard.
  const [confirmAction, setConfirmAction] = useState<ConfirmActionConfig | null>(null);
  // Row-click details modal (company → members + activity; user → details + activity).
  const [dashboardResultsModal, setDashboardResultsModal] = useState<{
    open: boolean;
    sourceName: string;
    success: Array<{ email: string }>;
    skipped: Array<{ email: string; reason: string }>;
    failed: Array<{ email: string; reason: string }>;
  } | null>(null);

  // External User Form
  const [externalUserForm, setExternalUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'provider' as 'provider' | 'non-provider' | 'other',
    customRole: '',
    clientId: '',
    companyId: '',
    // Monday.com Contact Directory fields
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });

  // Monday.com Contact Directory state
  const [mondayContacts, setMondayContacts] = useState<any[]>([]);
  const [loadingMondayContacts, setLoadingMondayContacts] = useState(false);
  const [selectedMondayContact, setSelectedMondayContact] = useState('');

  // Internal User Form
  const [internalUserForm, setInternalUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'medical',
    clientId: ''
  });

  // Company Form
  const [companyForm, setCompanyForm] = useState({
    companyName: '',
    companyDomain: '',
    companyType: 'law_firm' as 'law_firm' | 'other',
    customCompanyType: '',
    adminName: '',
    adminEmail: '',
    adminPhone: '',
    clientIds: [] as string[],
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: '',
    mondaySourceClientId: '' // Which practice's Monday directory was used
  });

  // Dashboard-at-invite (company): optionally copy a source user's dashboard when
  // creating the company — as a LINKED (synced) or INDEPENDENT (standalone) copy.
  const [companyDash, setCompanyDash] = useState<{
    config: any | null;
    sourceName: string;
    source: { id: string; userType: string } | null;
    mode: 'linked' | 'independent';
    customName: string;
  }>({ config: null, sourceName: '', source: null, mode: 'linked', customName: '' });
  const resetCompanyDash = () => setCompanyDash({ config: null, sourceName: '', source: null, mode: 'linked', customName: '' });

  // Monday Company Directory state (per-client for multi-practice support)
  const [mondayCompaniesMap, setMondayCompaniesMap] = useState<Record<string, any[]>>({});
  const [loadingMondayCompaniesMap, setLoadingMondayCompaniesMap] = useState<Record<string, boolean>>({});
  const [selectedMondayCompanyMap, setSelectedMondayCompanyMap] = useState<Record<string, string>>({});
  const [mondayBoardsDebugMap, setMondayBoardsDebugMap] = useState<Record<string, string[]>>({});
  const [mondayBoardInfoMap, setMondayBoardInfoMap] = useState<Record<string, { boardId: string; portalIdColumnId: string }>>({});
  // Legacy aliases for backward compat with existing code
  const mondayCompanies = Object.values(mondayCompaniesMap).flat();
  const loadingMondayCompanies = Object.values(loadingMondayCompaniesMap).some(v => v);
  const mondayBoardsDebug = Object.values(mondayBoardsDebugMap).flat();

  // Attorney Form
  const [attorneyForm, setAttorneyForm] = useState({
    name: '',
    email: '',
    phone: '',
    lawFirmId: '',
    clientIds: [] as string[],
    // Monday.com Contact Directory fields
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });
  const [lawFirms, setLawFirms] = useState<any[]>([]);

  // Monday.com Attorney Contact Directory state
  const [mondayAttorneyContacts, setMondayAttorneyContacts] = useState<any[]>([]);
  const [loadingMondayAttorneyContacts, setLoadingMondayAttorneyContacts] = useState(false);
  const [selectedMondayAttorney, setSelectedMondayAttorney] = useState('');

  // Fetch law firms for attorney modal
  const fetchLawFirms = async () => {
    try {
      const response = await fetch('/api/admin/law-firms', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setLawFirms(data.lawFirms || []);
      }
    } catch (error) {
      console.error('Error fetching law firms:', error);
    }
  };

  // Fetch companies from Monday.com Company Directory
  const fetchMondayCompaniesForClient = async (clientId: string) => {
    if (!clientId) return;

    setLoadingMondayCompaniesMap(prev => ({ ...prev, [clientId]: true }));
    try {
      const response = await fetch(`/api/admin/monday/company-directory?clientId=${clientId}`, {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setMondayCompaniesMap(prev => ({ ...prev, [clientId]: data.companies || [] }));
        setMondayBoardsDebugMap(prev => ({ ...prev, [clientId]: data.availableBoards || [] }));
        if (data.boardId) {
          setMondayBoardInfoMap(prev => ({
            ...prev,
            [clientId]: { boardId: data.boardId, portalIdColumnId: data.portalIdColumnId || '' }
          }));
        }
      } else {
        setMondayCompaniesMap(prev => ({ ...prev, [clientId]: [] }));
        setMondayBoardsDebugMap(prev => ({ ...prev, [clientId]: [] }));
      }
    } catch (error) {
      console.error('Error fetching Monday companies for client:', clientId, error);
      setMondayCompaniesMap(prev => ({ ...prev, [clientId]: [] }));
      setMondayBoardsDebugMap(prev => ({ ...prev, [clientId]: [] }));
    } finally {
      setLoadingMondayCompaniesMap(prev => ({ ...prev, [clientId]: false }));
    }
  };

  // Handle Monday company selection (from a specific practice's directory)
  const handleMondayCompanySelect = (mondayItemId: string, fromClientId: string) => {
    setSelectedMondayCompanyMap(prev => ({ ...prev, [fromClientId]: mondayItemId }));

    if (mondayItemId === 'manual') {
      // Clear form for manual entry
      setCompanyForm(prev => ({
        ...prev,
        companyName: '',
        companyDomain: '',
        adminName: '',
        adminEmail: '',
        adminPhone: '',
        mondayItemId: '',
        mondayBoardId: '',
        portalIdColumnId: '',
        mondaySourceClientId: ''
      }));
      return;
    }

    const clientCompanies = mondayCompaniesMap[fromClientId] || [];
    const company = clientCompanies.find(c => c.mondayItemId === mondayItemId);
    const boardInfo = mondayBoardInfoMap[fromClientId];
    if (company) {
      // Auto-fill form with Monday data + board info from the practice that was used
      setCompanyForm(prev => ({
        ...prev,
        companyName: company.companyName || '',
        companyDomain: company.domain || '',
        adminName: company.adminName || '',
        adminEmail: company.adminEmail || '',
        adminPhone: company.adminPhone || '',
        mondayItemId: company.mondayItemId,
        mondayBoardId: boardInfo?.boardId || prev.mondayBoardId,
        portalIdColumnId: boardInfo?.portalIdColumnId || prev.portalIdColumnId,
        mondaySourceClientId: fromClientId,
        companyType: company.companyType?.toLowerCase().includes('law') ? 'law_firm' : 'other',
        customCompanyType: company.companyType?.toLowerCase().includes('law') ? '' : (company.companyType || '')
      }));
    }
  };

  // Load data on mount
  useEffect(() => {
    if (user) {
      fetchClients();
      fetchAllExternalUsers();
      fetchAllInternalUsers();
      fetchAllExternalCompanies();
      fetchAllAttorneys();
      fetchLawFirms();
    }
  }, [user]);

  // Fetch Monday attorney contacts when clientIds change in attorney modal
  useEffect(() => {
    if (isAttorneyModalOpen && attorneyForm.clientIds.length > 0) {
      // Use the first selected clientId to fetch attorney contacts
      fetchMondayAttorneyContacts(attorneyForm.clientIds[0]);
    } else if (isAttorneyModalOpen && attorneyForm.clientIds.length === 0) {
      setMondayAttorneyContacts([]);
      setSelectedMondayAttorney('');
    }
  }, [isAttorneyModalOpen, attorneyForm.clientIds.length > 0 ? attorneyForm.clientIds[0] : '']);

  // Fetch Monday company contacts for ALL selected practices in company modal
  useEffect(() => {
    if (isCompanyModalOpen && companyForm.clientIds.length > 0) {
      companyForm.clientIds.forEach(cId => {
        // Only fetch if not already loaded for this client
        if (!mondayCompaniesMap[cId] && !loadingMondayCompaniesMap[cId]) {
          fetchMondayCompaniesForClient(cId);
        }
      });
    } else if (isCompanyModalOpen && companyForm.clientIds.length === 0) {
      setMondayCompaniesMap({});
      setMondayBoardsDebugMap({});
      setMondayBoardInfoMap({});
      setSelectedMondayCompanyMap({});
    }
  }, [isCompanyModalOpen, companyForm.clientIds.join(',')]);

  // Calculate global stats from real data
  const stats = {
    totalUsers: externalUsers.length + internalUsers.length + companies.reduce((sum, c) => sum + (c.totalUsers || 0), 0),
    activeUsers: externalUsers.filter(u => u.status === 'active').length + internalUsers.filter(u => u.status === 'active').length,
    totalClients: clients.length,
    companies: companies.length,
    pendingInvites: externalUsers.filter(u => u.status === 'pending').length + internalUsers.filter(u => u.status === 'pending').length + companies.filter(c => c.status === 'pending').length + attorneys.filter(a => a.status === 'pending').length
  };

  // Get pending invitations (users, companies, internal users, and attorneys)
  const pendingUsers = externalUsers.filter(u => u.status === 'pending').map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    invitedDate: u.invitedDate,
    status: u.status,
    type: 'External User',
    clientId: u.clientId,
    clientName: u.clientName
  }));

  const pendingInternalUsers = internalUsers.filter(u => u.status === 'pending').map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    invitedDate: u.invitedDate,
    status: u.status,
    type: 'Internal User',
    clientId: u.clientId,
    clientName: u.clientName
  }));

  const pendingCompanies = companies.filter(c => c.status === 'pending').map(c => ({
    id: c.id,
    name: c.companyName,
    email: c.adminEmail,
    invitedDate: c.createdAt?._seconds
      ? new Date(c.createdAt._seconds * 1000).toLocaleDateString()
      : 'N/A',
    status: c.status,
    type: 'Company',
    clientId: c.clientId,
    clientName: c.clientName
  }));

  const pendingAttorneys = attorneys.filter(a => a.status === 'pending').map(a => ({
    id: a.id,
    name: a.name,
    email: a.email,
    invitedDate: a.invitedDate,
    status: a.status,
    type: 'Attorney',
    clientId: a.clientId,
    clientName: a.clientName
  }));

  const allInvitations = [...pendingUsers, ...pendingInternalUsers, ...pendingCompanies, ...pendingAttorneys];

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="h-3 w-3 mr-1" />Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800"><Clock className="h-3 w-3 mr-1" />Pending</Badge>;
      case 'expired':
        return <Badge className="bg-orange-100 text-orange-800"><AlertTriangle className="h-3 w-3 mr-1" />Expired</Badge>;
      case 'revoked':
      case 'inactive':
        return <Badge className="bg-red-100 text-red-800"><XCircle className="h-3 w-3 mr-1" />Revoked</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  // Helper function to check if user/company matches selected client
  // Checks both clientId and clientDocId (document ID) for compatibility
  const matchesSelectedClient = (item: any, selectedClientValue: string) => {
    if (selectedClientValue === 'all') return true;
    // Check clientId field
    if (item.clientId === selectedClientValue) return true;
    // Check clientDocId field (document ID, used by some APIs)
    if (item.clientDocId === selectedClientValue) return true;
    // Check if selectedClient matches the document id stored as clientId
    // This handles cases where clientId in users is the document ID
    const client = clients.find(c => c.clientId === selectedClientValue || c.id === selectedClientValue);
    if (client) {
      return item.clientId === client.id || item.clientId === client.clientId ||
             item.clientDocId === client.id || item.clientDocId === client.clientId;
    }
    return false;
  };

  // Apply filters
  const filteredExternalUsers = externalUsers.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (user.clientName && user.clientName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesClient = matchesSelectedClient(user, selectedClient);
    const matchesStatus = selectedStatus === 'all' || user.status === selectedStatus;
    const matchesRole = selectedRole === 'all' || user.role === selectedRole;
    const matchesCompany = selectedCompany === 'all' || user.companyName === selectedCompany;
    return matchesSearch && matchesClient && matchesStatus && matchesRole && matchesCompany;
  });

  const filteredInternalUsers = internalUsers.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (user.clientName && user.clientName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesClient = matchesSelectedClient(user, selectedClient);
    const matchesStatus = selectedStatus === 'all' || user.status === selectedStatus;
    const matchesRole = selectedRole === 'all' || user.role === selectedRole;
    // Internal users have no company, so any specific company selection excludes them.
    const matchesCompany = selectedCompany === 'all';
    return matchesSearch && matchesClient && matchesStatus && matchesRole && matchesCompany;
  });

  const filteredCompanies = companies.filter(company => {
    const matchesSearch = company.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (company.adminEmail || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (company.clientName && company.clientName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesClient = matchesSelectedClient(company, selectedClient);
    const matchesStatus = selectedStatus === 'all' || company.status === selectedStatus;
    const matchesCompany = selectedCompany === 'all' || company.companyName === selectedCompany;
    return matchesSearch && matchesClient && matchesStatus && matchesCompany;
  });

  const filteredAttorneys = attorneys.filter(attorney => {
    const matchesSearch = attorney.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      attorney.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (attorney.lawFirmName && attorney.lawFirmName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (attorney.clientName && attorney.clientName.toLowerCase().includes(searchQuery.toLowerCase()));

    // For multi-client attorneys, check if selected client is in their clients array
    let matchesClient = selectedClient === 'all';
    if (!matchesClient) {
      // Get the selected client object to compare both id and clientId
      const selectedClientObj = clients.find(c => c.clientId === selectedClient || c.id === selectedClient);

      // Check single clientId (backward compatibility)
      if (matchesSelectedClient(attorney, selectedClient)) {
        matchesClient = true;
      }
      // Check clients array (multi-client)
      else if (attorney.clients && attorney.clients.length > 0) {
        matchesClient = attorney.clients.some((client: any) => {
          // Check against both clientId and document id
          if (client.clientId === selectedClient) return true;
          if (selectedClientObj) {
            return client.clientId === selectedClientObj.id ||
                   client.clientId === selectedClientObj.clientId;
          }
          return false;
        });
      }
    }

    const matchesStatus = selectedStatus === 'all' || attorney.status === selectedStatus;
    // Attorneys are matched by their law firm name (companies list keys on name).
    const matchesCompany = selectedCompany === 'all' || attorney.lawFirmName === selectedCompany;
    return matchesSearch && matchesClient && matchesStatus && matchesCompany;
  });

  const filteredInvitations = allInvitations.filter(invite => {
    const matchesSearch = invite.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (invite.email || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (invite.clientName && invite.clientName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesClient = matchesSelectedClient(invite, selectedClient);
    return matchesSearch && matchesClient;
  });

  // Reset every tab's pagination to page 1 whenever the filters or active tab change,
  // so a filtered/smaller list never lands on an out-of-range page.
  useEffect(() => {
    setExternalPage(1);
    setInternalPage(1);
    setCompaniesPage(1);
    setInvitationsPage(1);
  }, [searchQuery, selectedClient, selectedStatus, selectedCompany, selectedTab]);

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
    fetchAllExternalUsers();
    fetchAllExternalCompanies();
    fetchAllAttorneys();
    fetchClients();
  };

  // Handle actions
  const handleResend = async (id: string, clientId: string) => {
    const result = await resendInvitation(id, clientId);
    if (result.success) {
      setSuccessMessage('Invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Open a read-only live preview of a user's account in a new tab.
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const handleImpersonate = async (
    userId: string,
    userType: 'external' | 'attorney' | 'internal' | 'practice'
  ) => {
    setPreviewLoadingId(userId);
    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];
      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken || '' },
        body: JSON.stringify({ userId, userType }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to start preview');
        setTimeout(() => setErrorMessage(''), 5000);
        return;
      }
      window.open(data.redirectTo || '/dashboard', '_blank', 'noopener,noreferrer');
    } catch {
      setErrorMessage('Failed to start preview');
      setTimeout(() => setErrorMessage(''), 5000);
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleRevoke = async (id: string, clientId: string) => {
    if (!confirm('Are you sure you want to revoke access?')) return;
    const result = await revokeAccess(id, clientId);
    if (result.success) {
      setSuccessMessage('Access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleDelete = async (id: string, clientId: string) => {
    console.log('Delete called with:', { id, clientId }); // DEBUG - clientId should now be clientDocId
    if (!confirm('Are you sure you want to permanently delete this user?')) return;
    const result = await deleteExternalUser(id, clientId);
    if (result.success) {
      setSuccessMessage('User deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Internal user handlers
  const handleInternalResend = async (id: string, clientId: string) => {
    const result = await resendInternalUserInvitation(id, clientId);
    if (result.success) {
      setSuccessMessage('Internal user invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleInternalRevoke = async (id: string, clientId: string) => {
    if (!confirm('Are you sure you want to revoke access for this internal user?')) return;
    const result = await revokeInternalUserAccess(id, clientId);
    if (result.success) {
      setSuccessMessage('Internal user access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleInternalDelete = async (id: string, clientId: string) => {
    if (!confirm('Are you sure you want to permanently delete this internal user?')) return;
    const result = await deleteInternalUser(id, clientId);
    if (result.success) {
      setSuccessMessage('Internal user deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Company handlers
  const handleCompanyResend = async (id: string, clientId: string) => {
    const result = await resendCompanyInvitation(id, clientId);
    if (result.success) {
      setSuccessMessage('Company invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleCompanyRevoke = async (id: string, clientId: string) => {
    if (!confirm('Are you sure you want to revoke access for this company?')) return;
    const result = await revokeCompanyAccess(id, clientId);
    if (result.success) {
      setSuccessMessage('Company access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke company access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleCompanyDelete = async (id: string, clientId: string) => {
    if (!confirm('Are you sure you want to permanently delete this company?')) return;
    const result = await deleteCompany(id, clientId);
    if (result.success) {
      setSuccessMessage('Company deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete company');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Attorney handlers
  const handleAttorneyDelete = async (id: string) => {
    if (!confirm('Are you sure you want to permanently delete this attorney?')) return;
    const result = await deleteAttorney(id);
    if (result.success) {
      setSuccessMessage('Attorney deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete attorney');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Fetch contacts from Monday.com Contact Directory
  const fetchMondayContacts = async (clientId: string) => {
    if (!clientId) {
      setMondayContacts([]);
      return;
    }

    setLoadingMondayContacts(true);
    try {
      const response = await fetch(`/api/admin/monday/contact-directory?clientId=${clientId}`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setMondayContacts(data.contacts || []);
        // Store board info for later use
        if (data.boardId && data.portalIdColumnId) {
          setExternalUserForm(prev => ({
            ...prev,
            mondayBoardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          }));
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

  // Handle Monday.com contact selection
  const handleMondayContactSelect = (contactId: string) => {
    setSelectedMondayContact(contactId);

    if (contactId === '' || contactId === 'manual') {
      // Clear form for manual entry
      setExternalUserForm(prev => ({
        ...prev,
        name: '',
        email: '',
        phone: '',
        role: 'provider',
        customRole: '',
        mondayItemId: ''
      }));
      return;
    }

    const contact = mondayContacts.find(c => c.mondayItemId === contactId);
    if (contact) {
      // Auto-fill form with contact data
      let role: 'provider' | 'non-provider' | 'other' = 'non-provider';
      let customRole = '';

      if (contact.role) {
        const roleLower = contact.role.toLowerCase();
        if (roleLower === 'provider' || roleLower.includes('doctor') || roleLower.includes('physician')) {
          role = 'provider';
        } else if (roleLower === 'non-provider' || roleLower === 'non provider') {
          role = 'non-provider';
        } else {
          role = 'other';
          customRole = contact.role;
        }
      }

      // Auto-select the External Company from the contact's company (matched by name within
      // the selected practice), so linking is pre-filled instead of manual. Falls back to
      // "None" when the contact has no company or it isn't linked to this practice.
      const inSelectedPractice = (c: any) =>
        c.clientDocId === externalUserForm.clientId ||
        c.clientId === externalUserForm.clientId ||
        (Array.isArray(c.clients) && c.clients.some((x: any) => (x.clientDocId || x.clientId) === externalUserForm.clientId));
      const contactCompany = String((contact as any).company || '').trim().toLowerCase();
      const emailDomain = String(contact.email || '').split('@')[1]?.trim().toLowerCase() || '';
      let matchedCompanyId = '';
      // 1) Match by the contact's linked company name (scoped to the selected practice).
      if (contactCompany) {
        const match = companies.find((c: any) =>
          inSelectedPractice(c) && String(c.companyName || '').trim().toLowerCase() === contactCompany);
        if (match) matchedCompanyId = match.companyId;
      }
      // 2) Fallback: match by the contact's email domain (e.g. adam@poncelaw.com → Ponce Law).
      if (!matchedCompanyId && emailDomain) {
        const match = companies.find((c: any) =>
          inSelectedPractice(c) && String(c.companyDomain || '').trim().toLowerCase() === emailDomain);
        if (match) matchedCompanyId = match.companyId;
      }

      setExternalUserForm(prev => ({
        ...prev,
        name: contact.contactName || '',
        email: contact.email || '',
        phone: contact.phone || '',
        role: role,
        customRole: customRole,
        companyId: matchedCompanyId,
        mondayItemId: contact.mondayItemId
      }));
    }
  };

  // Reset the Invite External User form + picked contact (used on Cancel / close so a stale
  // selection doesn't carry over to the next open).
  const resetExternalUserForm = () => {
    setExternalUserForm({
      name: '', email: '', phone: '', role: 'provider', customRole: '', clientId: '',
      companyId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: ''
    });
    setSelectedMondayContact('');
    setMondayContacts([]);
    setErrorMessage('');
  };

  // Fetch attorney contacts from Monday.com Contact Directory (filtered by type=attorney)
  const fetchMondayAttorneyContacts = async (clientId: string) => {
    if (!clientId) {
      setMondayAttorneyContacts([]);
      return;
    }

    setLoadingMondayAttorneyContacts(true);
    try {
      const response = await fetch(`/api/admin/monday/contact-directory?clientId=${clientId}&type=attorney`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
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

  // Handle invite external user
  const handleInviteExternalUser = async () => {
    if (!externalUserForm.name || !externalUserForm.email || !externalUserForm.clientId) {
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
    setInviteExistingUser(null);
    const result = await inviteExternalUser({
      name: externalUserForm.name,
      email: externalUserForm.email,
      role: externalUserForm.role,
      customRole: externalUserForm.role === 'other' ? externalUserForm.customRole.trim() : undefined,
      clientId: externalUserForm.clientId,
      companyId: externalUserForm.companyId || undefined,
      mondayItemId: externalUserForm.mondayItemId || undefined,
      mondayBoardId: externalUserForm.mondayBoardId || undefined,
      portalIdColumnId: externalUserForm.portalIdColumnId || undefined
    });
    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`External user invited successfully!${mondayMsg}`);
      // Show the temp password so the admin can share it manually if needed.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: externalUserForm.name,
          email: externalUserForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setIsExternalUserModalOpen(false);
      setExternalUserForm({
        name: '',
        email: '',
        phone: '',
        role: 'provider',
        customRole: '',
        clientId: '',
        companyId: '',
        mondayItemId: '',
        mondayBoardId: '',
        portalIdColumnId: ''
      });
      setMondayContacts([]);
      setSelectedMondayContact('');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else if (result.existingUser) {
      setInviteExistingUser(result.existingUser);
    } else {
      setErrorMessage(result.error || 'Failed to invite user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle invite internal user
  const handleInviteInternalUser = async () => {
    if (!internalUserForm.name || !internalUserForm.email || !internalUserForm.clientId) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIsSubmitting(true);
    const result = await inviteInternalUser(internalUserForm);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('Internal user invited successfully!');
      // Show the temp password so the admin can share it manually if needed.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: internalUserForm.name,
          email: internalUserForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setIsInternalUserModalOpen(false);
      setInternalUserForm({ name: '', email: '', phone: '', role: 'medical', clientId: '' });
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle invite external company
  const handleInviteCompany = async () => {
    if (!companyForm.companyName || companyForm.clientIds.length === 0 || !companyForm.companyDomain) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // The company admin is optional, but name and email go together.
    const hasAdminName = !!companyForm.adminName.trim();
    const hasAdminEmail = !!companyForm.adminEmail.trim();
    if (hasAdminName !== hasAdminEmail) {
      setErrorMessage('Enter both the admin name and email, or leave both empty to add an admin later');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }
    const withAdmin = hasAdminName && hasAdminEmail;

    // Validate custom company type when "other" is selected
    if (companyForm.companyType === 'other' && !companyForm.customCompanyType.trim()) {
      setErrorMessage('Please specify the company type');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Warn (but allow) if the admin email domain doesn't match the company domain
    const emailDomain = companyForm.adminEmail.split('@')[1]?.toLowerCase();
    if (withAdmin && companyForm.companyDomain && emailDomain !== companyForm.companyDomain.toLowerCase()) {
      const proceed = window.confirm(
        `The admin email domain (@${emailDomain}) does not match the company domain (@${companyForm.companyDomain}).\n\nDo you still want to send this invitation?`
      );
      if (!proceed) return;
    }

    // Optionally build the dashboard to assign at invite time (linked or independent),
    // mirroring the bulk-assign logic: strip any inherited link metadata, then re-apply.
    let customDashboardConfig: any = null;
    if (companyDash.config) {
      const {
        copiedFromUserId: _a, copiedFromUserType: _b, copiedFromName: _c,
        isIndependent: _d, customName: _e, ...clean
      } = companyDash.config;
      if (companyDash.mode === 'independent') {
        customDashboardConfig = {
          ...clean,
          enabled: true,
          isIndependent: true,
          ...(companyDash.customName.trim() ? { customName: companyDash.customName.trim() } : {}),
        };
      } else {
        const normType = companyDash.source?.userType === 'company_admin' ? 'company' : (companyDash.source?.userType || 'external');
        customDashboardConfig = {
          ...clean,
          enabled: true,
          ...(companyDash.source ? { copiedFromUserId: companyDash.source.id, copiedFromUserType: normType, copiedFromName: companyDash.sourceName } : {}),
        };
      }
    }

    // The Company Directory item picked for each selected practice, so the company's
    // portal ID is written to every practice's Monday (not just the last one picked).
    // Practices with no pick get an item found by company name, or created, server-side.
    const mondaySelections = companyForm.clientIds
      .map(cId => {
        const itemId = selectedMondayCompanyMap[cId];
        const boardInfo = mondayBoardInfoMap[cId];
        if (!itemId || itemId === 'manual' || !boardInfo?.boardId || !boardInfo.portalIdColumnId) return null;
        return { clientId: cId, mondayItemId: itemId, mondayBoardId: boardInfo.boardId, portalIdColumnId: boardInfo.portalIdColumnId };
      })
      .filter((s): s is { clientId: string; mondayItemId: string; mondayBoardId: string; portalIdColumnId: string } => !!s);

    // Prepare payload - use customCompanyType if 'other' is selected
    const payload = {
      ...companyForm,
      mondaySelections,
      adminName: withAdmin ? companyForm.adminName.trim() : '',
      adminEmail: withAdmin ? companyForm.adminEmail.trim() : '',
      adminPhone: withAdmin ? companyForm.adminPhone : '',
      companyType: companyForm.companyType === 'other' ? companyForm.customCompanyType.trim() : companyForm.companyType,
      ...(customDashboardConfig ? { customDashboardConfig } : {}),
    };

    setIsSubmitting(true);
    const result = await inviteExternalCompany(payload);
    setIsSubmitting(false);

    if (result.success) {
      // Per-practice Monday result, e.g. "Monday: Sport Ortho ✓, OneTree Health ✓".
      const mondayMsg = Array.isArray(result.mondaySync) && result.mondaySync.length > 0
        ? ' Monday: ' + result.mondaySync.map((r: any) =>
            r.status === 'synced'
              ? `${r.clientName} ✓${r.created ? ' (new item)' : ''}`
              : r.status === 'conflict'
                ? `${r.clientName} ✗ (item already belongs to ${r.conflictCompanyName})`
                : `${r.clientName} ✗ (${r.reason || 'not synced'})`
          ).join(', ') + '.'
        : result.mondayUpdated ? ' Monday.com updated.' : '';
      const mondayProblem = Array.isArray(result.mondaySync) && result.mondaySync.some((r: any) => r.status !== 'synced');
      setSuccessMessage(withAdmin
        ? `Company invited successfully!${mondayMsg}`
        : `Company created. Add a company admin anytime from the company page.${mondayMsg}`);
      // Show the temp password so the admin can share it manually if needed.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: companyForm.adminName,
          email: companyForm.adminEmail,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setIsCompanyModalOpen(false);
      setCompanyForm({ companyName: '', companyDomain: '', companyType: 'law_firm', customCompanyType: '', adminName: '', adminEmail: '', adminPhone: '', clientIds: [], mondayItemId: '', mondayBoardId: '', portalIdColumnId: '', mondaySourceClientId: '' });
      resetCompanyDash();
      setSelectedMondayCompanyMap({});
      setMondayCompaniesMap({});
      setMondayBoardsDebugMap({});
      setMondayBoardInfoMap({});
      setLoadingMondayCompaniesMap({});
      // Keep the message up longer when a practice's Monday wasn't synced, so it gets read.
      setTimeout(() => setSuccessMessage(''), mondayProblem ? 15000 : 5000);
    } else {
      setErrorMessage(result.error || 'Failed to invite company');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle invite attorney
  const handleInviteAttorney = async () => {
    if (!attorneyForm.name || !attorneyForm.email) {
      setErrorMessage('Please fill in all required fields');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(attorneyForm.email)) {
      setErrorMessage('Please enter a valid email address');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIsSubmitting(true);
    setInviteExistingUser(null);
    const result = await inviteAttorney({
      ...attorneyForm,
      mondayItemId: attorneyForm.mondayItemId || undefined,
      mondayBoardId: attorneyForm.mondayBoardId || undefined,
      portalIdColumnId: attorneyForm.portalIdColumnId || undefined
    });
    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`Attorney invited successfully!${mondayMsg}`);
      // Show the temp password so the admin can share it manually if needed.
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: attorneyForm.name,
          email: attorneyForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }
      setIsAttorneyModalOpen(false);
      setAttorneyForm({ name: '', email: '', phone: '', lawFirmId: '', clientIds: [], mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
      setMondayAttorneyContacts([]);
      setSelectedMondayAttorney('');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else if (result.existingUser) {
      setInviteExistingUser(result.existingUser);
    } else {
      setErrorMessage(result.error || 'Failed to invite attorney');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle attorney actions
  const handleAttorneyRevoke = async (attorneyId: string) => {
    if (!confirm('Are you sure you want to revoke access for this attorney?')) return;
    const result = await revokeAttorneyAccess(attorneyId);
    if (result.success) {
      setSuccessMessage('Attorney access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleAttorneyResend = async (attorneyId: string) => {
    const result = await resendAttorneyInvitation(attorneyId);
    if (result.success) {
      setSuccessMessage('Attorney invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Handle opening 2FA modal
  const handleOpen2FAModal = (user: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    clientId?: string;
    mfaEnabled?: boolean;
  }) => {
    setSelected2FAUser(user);
    setMfaPhoneInput(user.phone || '');
    setIs2FAModalOpen(true);
  };

  // Handle enabling/disabling 2FA for a user
  const handleEnable2FA = async (action: 'enable' | 'disable' = 'enable') => {
    if (!selected2FAUser) return;

    // Validate phone number when enabling
    if (action === 'enable' && (!mfaPhoneInput || mfaPhoneInput.length < 10)) {
      setErrorMessage('Please enter a valid phone number');
      setTimeout(() => setErrorMessage(''), 5000);
      return;
    }

    setIs2FASubmitting(true);

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/users/enable-mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          userId: selected2FAUser.id,
          userType: selected2FAUser.userType,
          phoneNumber: action === 'enable' ? mfaPhoneInput : null,
          action: action,
          clientId: selected2FAUser.clientId
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update 2FA settings');
      }

      setIs2FAModalOpen(false);
      setSelected2FAUser(null);
      setMfaPhoneInput('');

      const actionText = action === 'enable' ? 'enabled' : 'disabled';
      setSuccessMessage(`2FA has been ${actionText} for ${selected2FAUser.name}${action === 'enable' ? '. They will receive SMS verification on their next login.' : '.'}`);
      setTimeout(() => setSuccessMessage(''), 5000);

      // Refresh data based on user type
      if (selected2FAUser.userType === 'external') {
        fetchAllExternalUsers();
      } else if (selected2FAUser.userType === 'internal') {
        fetchAllInternalUsers();
      } else if (selected2FAUser.userType === 'attorney') {
        fetchAllAttorneys();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to update 2FA settings');
      setTimeout(() => setErrorMessage(''), 5000);
    } finally {
      setIs2FASubmitting(false);
    }
  };

  // Bulk selection handlers
  const toggleUserSelection = (user: {
    userId: string;
    email: string;
    userType: 'external' | 'internal' | 'attorney' | 'company_admin';
    phone?: string;
    mfaEnabled?: boolean;
  }) => {
    setSelectedUsers(prev => {
      const exists = prev.find(u => u.userId === user.userId && u.userType === user.userType);
      if (exists) {
        return prev.filter(u => !(u.userId === user.userId && u.userType === user.userType));
      }
      return [...prev, user];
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
      // Select both external users and attorneys from this tab (all statuses, including
      // pending/expired invites so they can be bulk-assigned a dashboard).
      const allExternalUsers = filteredExternalUsers.map(u => ({
        userId: u.id,
        email: u.email,
        userType: 'external' as const,
        phone: u.phone || u.mfaPhone,
        mfaEnabled: u.mfaEnabled
      }));
      const allAttorneys = filteredAttorneys.map(a => ({
        userId: a.id,
        email: a.email,
        userType: 'attorney' as const,
        phone: a.phone || a.mfaPhone,
        mfaEnabled: a.mfaEnabled
      }));
      usersToSelect = [...allExternalUsers, ...allAttorneys];
    } else if (tab === 'internal-users') {
      usersToSelect = filteredInternalUsers.map(u => ({
        userId: u.id,
        email: u.email,
        userType: 'internal' as const,
        phone: u.phone || u.mfaPhone,
        mfaEnabled: u.mfaEnabled
      }));
    } else if (tab === 'companies') {
      usersToSelect = filteredCompanies.map(c => ({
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
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/users/bulk-enable-mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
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
      const successCount = results.success.length;
      const skippedCount = results.skipped.length;
      const failedCount = results.failed.length;

      // If there are skipped or failed users, show detailed modal
      if (skippedCount > 0 || failedCount > 0) {
        setBulkResultsModal({
          open: true,
          action,
          success: results.success,
          skipped: results.skipped,
          failed: results.failed
        });
      } else {
        // All successful - just show success message
        setSuccessMessage(`2FA ${action === 'enable' ? 'enabled' : 'disabled'} successfully for ${successCount} user(s).`);
        setTimeout(() => setSuccessMessage(''), 7000);
      }

      // Clear selection and refresh data
      setSelectedUsers([]);
      fetchAllExternalUsers();
      fetchAllInternalUsers();
      fetchAllExternalCompanies();
      fetchAllAttorneys();

    } catch (err: any) {
      setErrorMessage(err.message || 'Bulk operation failed');
      setTimeout(() => setErrorMessage(''), 5000);
    } finally {
      setIsBulkActionLoading(false);
    }
  };

  // Targets for the Assign Dashboard dialog: one row (from its Dashboard cell) or the selection.
  const assignTargets: AssignTarget[] = assignTargetsOverride
    ?? selectedUsers.map(u => ({ userId: u.userId, userType: u.userType, email: u.email }));

  const openAssignFor = (targets: AssignTarget[]) => {
    setAssignTargetsOverride(targets);
    setAssignDashboardOpen(true);
  };

  const refetchDirectory = () => {
    fetchAllExternalUsers();
    fetchAllInternalUsers();
    fetchAllExternalCompanies();
    fetchAllAttorneys();
  };

  // After the source user's dashboard was copied onto the targets (bulk or one row).
  const handleAssignDone = ({ sourceName, mode, customName, results }: AssignDashboardResult) => {
    if ((results.skipped?.length || 0) > 0 || (results.failed?.length || 0) > 0) {
      setDashboardResultsModal({
        open: true,
        sourceName: sourceName || '',
        success: results.success || [],
        skipped: results.skipped || [],
        failed: results.failed || [],
      });
    } else {
      setSuccessMessage(`Dashboard assigned to ${results.success.length} user(s).`);
      setTimeout(() => setSuccessMessage(''), 7000);
    }

    // Optimistically patch the assigned rows so the "Copied from …" badge shows immediately,
    // instead of only after the background refetch below finishes.
    const okEmails = new Set((results.success || []).map((u: any) => (u.email || '').toLowerCase()));
    const patch = (u: any) => mode === 'independent'
      ? { ...u, copiedFromName: null, isIndependentDashboard: true, customDashboardName: customName || null, hasCustomDashboard: true, assignedDashboardName: null, dashboardHref: null, dashboards: [] }
      : { ...u, copiedFromName: sourceName, isIndependentDashboard: false, customDashboardName: null, hasCustomDashboard: true, assignedDashboardName: null, dashboardHref: null, dashboards: [] };
    if (okEmails.size > 0) {
      setExternalUsers((prev: any[]) => prev.map((u) => okEmails.has((u.email || '').toLowerCase()) ? patch(u) : u));
      setInternalUsers((prev: any[]) => prev.map((u) => okEmails.has((u.email || '').toLowerCase()) ? patch(u) : u));
      setAttorneys((prev: any[]) => prev.map((u) => okEmails.has((u.email || '').toLowerCase()) ? patch(u) : u));
      setCompanies((prev: any[]) => prev.map((c) => okEmails.has((c.adminEmail || '').toLowerCase()) ? patch(c) : c));
    }

    if (!assignTargetsOverride) setSelectedUsers([]);
    setAssignTargetsOverride(null);
    refetchDirectory();
  };

  // Remove one row's own custom dashboard (back to the company's or role-based dashboard).
  const askRemoveDashboard = (row: any, rowType: DashboardRowType) => {
    const who = row.name || row.companyName || row.email || 'this user';
    setConfirmAction({
      title: `Remove the custom dashboard of ${who}?`,
      description: rowType === 'company' ? (
        <>
          <p>The company goes back to the practices&apos; role-based company dashboards.</p>
          <p>Members who inherit the company&apos;s dashboard switch to their role-based dashboards too; members with their own dashboard keep it.</p>
          <p className="text-xs text-gray-500">The removed dashboard is saved in the audit log, so it can be recovered.</p>
        </>
      ) : (
        <>
          <p>{who} goes back to the default dashboard: the company&apos;s if they belong to one that has a dashboard, otherwise the practice&apos;s role-based dashboards.</p>
          <p className="text-xs text-gray-500">The removed dashboard is saved in the audit log, so it can be recovered.</p>
        </>
      ),
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: async () => {
        try {
          const r = await removeCustomDashboards([{ userId: row.id, userType: rowType }]);
          if (r.success.length > 0) {
            setSuccessMessage(`Custom dashboard removed for ${who}.`);
            setTimeout(() => setSuccessMessage(''), 7000);
          } else {
            setErrorMessage((r.skipped[0] || r.failed[0])?.reason || 'The dashboard was not removed.');
            setTimeout(() => setErrorMessage(''), 7000);
          }
          refetchDirectory();
        } catch (err: any) {
          setErrorMessage(err.message || 'Failed to remove the dashboard');
          setTimeout(() => setErrorMessage(''), 5000);
        }
      },
    });
  };

  // Get button label and action based on selected tab
  const getAddButtonConfig = () => {
    switch (selectedTab) {
      case 'external-users':
        return {
          label: 'Add User',
          icon: UserPlus,
          isDropdown: true,
          options: [
            { label: 'Add External User', icon: UserPlus, action: () => setIsExternalUserModalOpen(true) },
            { label: 'Add Attorney', icon: Scale, action: () => setIsAttorneyModalOpen(true) }
          ]
        };
      case 'internal-users':
        return { label: 'Add Internal User', icon: UserCheck, action: () => setIsInternalUserModalOpen(true) };
      case 'companies':
        return { label: 'Add Company', icon: Building2, action: () => setIsCompanyModalOpen(true) };
      default:
        return null;
    }
  };

  const addButtonConfig = getAddButtonConfig();

  const handleAddClientToTarget = async () => {
    if (!addClientTarget || !addClientSelectedId) return;

    setIsAddingClient(true);
    setErrorMessage('');

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const endpoint = addClientTarget.type === 'company'
        ? '/api/admin/external-companies/add-client'
        : '/api/admin/attorneys/add-client';

      const body = addClientTarget.type === 'company'
        ? { companyId: addClientTarget.companyId, clientId: addClientSelectedId }
        : { attorneyId: addClientTarget.id, clientId: addClientSelectedId };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(data.message || 'Client added successfully!');
        setAddClientTarget(null);
        setAddClientSelectedId('');
        if (addClientTarget.type === 'company') {
          fetchAllExternalCompanies();
        } else {
          fetchAllAttorneys();
        }
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to add client');
      }
    } catch (error) {
      setErrorMessage('Failed to add client. Please try again.');
    } finally {
      setIsAddingClient(false);
    }
  };

  const handleRemoveClientFromTarget = async (clientId: string, clientName: string) => {
    if (!addClientTarget || !clientId) return;

    const targetLabel = addClientTarget.type === 'company' ? 'company' : 'attorney';
    if (!window.confirm(`Remove "${clientName}" from this ${targetLabel}? They will lose access to this medical practice.`)) {
      return;
    }

    setRemovingClientId(clientId);
    setErrorMessage('');

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const endpoint = addClientTarget.type === 'company'
        ? '/api/admin/external-companies/remove-client'
        : '/api/admin/attorneys/remove-client';

      const body = addClientTarget.type === 'company'
        ? { companyId: addClientTarget.companyId, clientId }
        : { attorneyId: addClientTarget.id, clientId };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(data.message || 'Client removed successfully!');
        // Update the open modal's client list so the UI reflects the change immediately
        setAddClientTarget(prev => prev ? {
          ...prev,
          clients: (prev.clients || []).filter((c: any) => (c.clientId || c) !== clientId)
        } : prev);
        if (addClientTarget.type === 'company') {
          fetchAllExternalCompanies();
        } else {
          fetchAllAttorneys();
        }
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to remove client');
      }
    } catch (error) {
      setErrorMessage('Failed to remove client. Please try again.');
    } finally {
      setRemovingClientId(null);
    }
  };

  return (
    <div className="p-4 md:p-6">
          {/* Page Header */}
          <div className="mb-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-gray-900 mb-2">Global User Management</h1>
                <p className="text-gray-600">Manage all users across all medical practices and external partners</p>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
            <Card className="hover:shadow-lg transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">Total Users</CardTitle>
                <Users className="h-5 w-5 text-blue-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.totalUsers}</div>
                <p className="text-xs text-gray-500 mt-1">Across all practices</p>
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
                <CardTitle className="text-sm font-medium text-gray-600">Medical Practices</CardTitle>
                <Briefcase className="h-5 w-5 text-indigo-600" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold text-gray-900">{stats.totalClients}</div>
                <p className="text-xs text-gray-500 mt-1">Total clients</p>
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
                  <CardTitle className="text-xl">Global User Directory</CardTitle>
                  <CardDescription className="mt-1">View and manage all users, companies, and invitations across all practices</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  {/* Client Filter */}
                  <Select value={selectedClient} onValueChange={setSelectedClient}>
                    <SelectTrigger className="w-48">
                      <SelectValue placeholder="Filter by practice" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Practices</SelectItem>
                      {clients.map((client) => (
                        <SelectItem key={client.id} value={client.clientId}>
                          {client.practiceName || client.clientName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {/* Search */}
                  <div className="relative w-64">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search users..."
                      className="pl-10"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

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
                      External ({filteredExternalUsers.length + (selectedRole === 'all' || selectedRole === 'attorney' ? filteredAttorneys.length : 0)})
                    </TabsTrigger>
                    <TabsTrigger value="internal-users" className="gap-2">
                      <UserCheck className="h-4 w-4" />
                      Internal ({filteredInternalUsers.length})
                    </TabsTrigger>
                    <TabsTrigger value="companies" className="gap-2">
                      <Building2 className="h-4 w-4" />
                      Companies ({filteredCompanies.length})
                    </TabsTrigger>
                    <TabsTrigger value="invitations" className="gap-2">
                      <Mail className="h-4 w-4" />
                      Invitations ({filteredInvitations.length})
                    </TabsTrigger>
                  </TabsList>
                  {addButtonConfig && (
                    addButtonConfig.isDropdown ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button className="gap-2 w-full lg:w-auto">
                            <addButtonConfig.icon className="h-4 w-4" />
                            {addButtonConfig.label}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {addButtonConfig.options?.map((option: any, idx: number) => (
                            <DropdownMenuItem key={idx} onClick={option.action} className="gap-2">
                              <option.icon className="h-4 w-4" />
                              {option.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <Button onClick={addButtonConfig.action} className="gap-2 w-full lg:w-auto">
                        <addButtonConfig.icon className="h-4 w-4" />
                        {addButtonConfig.label}
                      </Button>
                    )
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
                              // Sort on the full timestamp: lastAccess is only a date string.
                              .sort((a, b) => (b.lastAccessTs || 0) - (a.lastAccessTs || 0))
                              .slice(0, 5)
                              .map((user) => {
                                // Every practice the user is linked to, not just the primary one.
                                const practiceNames = (user.linkedPractices && user.linkedPractices.length > 0)
                                  ? user.linkedPractices.map((p) => p.clientName).filter(Boolean)
                                  : (user.clientName ? [user.clientName] : []);
                                const companyKey = user.companyDocId || user.companyId;
                                return (
                                <div key={user.id} className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors">
                                  <div className={`w-2 h-2 rounded-full mt-2 ${
                                    user.status === 'active' ? 'bg-green-500' :
                                    user.status === 'pending' ? 'bg-yellow-500' : 'bg-gray-400'
                                  }`} />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-900">{user.name}</p>
                                    {practiceNames.length > 0 && (
                                      <p className="text-xs text-gray-500" title={practiceNames.join(', ')}>
                                        {practiceNames.length > 1 ? 'Practices: ' : ''}{practiceNames.join(', ')}
                                      </p>
                                    )}
                                    {user.companyName && (
                                      <p className="text-xs text-gray-500 flex items-center gap-1">
                                        <Building2 className="h-3 w-3 shrink-0" />
                                        {companyKey ? (
                                          <Link
                                            href={`/dashboard/admin/entity/company/${encodeURIComponent(companyKey)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-indigo-600 hover:underline truncate"
                                            title={`Open ${user.companyName}`}
                                          >
                                            {user.companyName}
                                          </Link>
                                        ) : (
                                          <span className="truncate">{user.companyName}</span>
                                        )}
                                      </p>
                                    )}
                                    <p className="text-xs text-gray-500">
                                      {user.status === 'active'
                                        ? 'Active user'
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
                                );
                              })}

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
                          Global Analytics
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
                              <span className="text-sm font-medium text-gray-700">Total Active Users</span>
                              <span className="text-2xl font-bold text-green-600">
                                {externalUsers.filter(u => u.status === 'active').length}
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">Medical Practices</span>
                              <span className="text-2xl font-bold text-indigo-600">
                                {stats.totalClients}
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">External Companies</span>
                              <span className="text-2xl font-bold text-purple-600">
                                {companies.filter(c => c.status === 'active').length}
                              </span>
                            </div>
                            <div className="flex items-center justify-between p-3 rounded-lg bg-gray-50">
                              <span className="text-sm font-medium text-gray-700">Pending Invitations</span>
                              <span className="text-2xl font-bold text-yellow-600">
                                {stats.pendingInvites}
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
                        Global User Status Distribution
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

                  {/* Top Active Users Across All Practices */}
                  <Card className="border-2">
                    <CardHeader className="bg-gradient-to-r from-indigo-50 to-blue-50">
                      <CardTitle className="text-lg flex items-center gap-2">
                        <UserCheck className="h-5 w-5 text-indigo-600" />
                        Most Active Users (Global)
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
                            .filter(u => u.status === 'active' && u.lastAccess && u.lastAccess !== '-')
                            .sort((a, b) => {
                              const dateA = new Date(a.lastAccess).getTime();
                              const dateB = new Date(b.lastAccess).getTime();
                              return dateB - dateA;
                            })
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
                                  <p className="text-xs text-gray-400">{user.clientName}</p>
                                </div>
                                <div className="flex-shrink-0 text-right">
                                  <p className="text-xs text-gray-500">Last access</p>
                                  <p className="text-sm font-semibold text-indigo-600">{user.lastAccess}</p>
                                </div>
                                <div className="flex-shrink-0">
                                  <Badge className="bg-indigo-100 text-indigo-800">#{index + 1}</Badge>
                                </div>
                              </div>
                            ))}

                          {externalUsers.filter(u => u.status === 'active' && u.lastAccess && u.lastAccess !== '-').length === 0 && (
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

                {/* External Users Tab (includes Attorneys) */}
                <TabsContent value="external-users" className="space-y-4">
                  {(() => {
                    // Combine external users and attorneys based on role filter
                    const combinedUsers = [
                      ...(selectedRole !== 'attorney' ? filteredExternalUsers.map(u => ({ ...u, _type: 'external' as const })) : []),
                      ...(selectedRole === 'all' || selectedRole === 'attorney' ? filteredAttorneys.map(a => ({ ...a, _type: 'attorney' as const })) : [])
                    ];

                    if (loading) {
                      return (
                        <div className="flex items-center justify-center py-12">
                          <Loader className="h-8 w-8 text-gray-400 mr-2" />
                          <span className="text-gray-600">Loading users...</span>
                        </div>
                      );
                    }

                    if (combinedUsers.length === 0) {
                      return (
                        <div className="text-center py-12">
                          <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                          <h3 className="text-lg font-semibold text-gray-900 mb-2">No users found</h3>
                          <p className="text-gray-600">Try adjusting your filters</p>
                        </div>
                      );
                    }

                    // Show only the current page's rows.
                    const pagedUsers = combinedUsers.slice((externalPage - 1) * PAGE_SIZE, externalPage * PAGE_SIZE);

                    return (
                      <div className="rounded-lg border overflow-hidden">
                        <div className="overflow-x-auto subtle-scroll">
                          <table className="w-full">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                              <tr>
                                <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-10">
                                  <Checkbox
                                    checked={combinedUsers.length > 0 &&
                                             combinedUsers.every(u =>
                                               isUserSelected(u.id, u._type === 'attorney' ? 'attorney' : 'external')
                                             )}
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
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Practice / Law Firm</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Portal Access</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Extension Access</th>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                              {pagedUsers.map((user: any, index) => {
                                const isAttorney = user._type === 'attorney';
                                const userType = isAttorney ? 'attorney' : 'external';
                                return (
                                  <tr key={`${user._type}-${user.id}`} className={`hover:bg-blue-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                    <td className="px-3 py-4 whitespace-nowrap">
                                      <Checkbox
                                        checked={isUserSelected(user.id, userType)}
                                        onCheckedChange={() => toggleUserSelection({
                                          userId: user.id,
                                          email: user.email,
                                          userType: userType as 'external' | 'attorney',
                                          phone: user.phone || user.mfaPhone,
                                          mfaEnabled: user.mfaEnabled
                                        })}
                                      />
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="flex items-center">
                                        <div className="flex-shrink-0 h-10 w-10">
                                          <div className={`h-10 w-10 rounded-full flex items-center justify-center text-white font-semibold ${isAttorney ? 'bg-gradient-to-br from-indigo-500 to-purple-500' : 'bg-gradient-to-br from-blue-500 to-purple-500'}`}>
                                            {isAttorney ? <Scale className="h-5 w-5" /> : user.name.charAt(0)}
                                          </div>
                                        </div>
                                        <div className="ml-4">
                                          <button
                                            type="button"
                                            onClick={() => window.open(`/dashboard/admin/entity/${isAttorney ? 'attorney' : 'external'}/${user.id}`, '_blank', 'noopener,noreferrer')}
                                            className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                          >
                                            {user.name}
                                          </button>
                                          <div className="text-xs text-gray-500">{user.email}</div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">
                                        {isAttorney
                                          ? ((user.clients || [])
                                              .map((client: any) => client.clientName)
                                              .filter(Boolean)
                                              .join(', ') || 'No client assigned')
                                          : ((user.linkedPractices && user.linkedPractices.length > 0)
                                              ? user.linkedPractices
                                                  .map((p: any) => p.clientName)
                                                  .filter(Boolean)
                                                  .join(', ')
                                              : (user.clientName || '-'))
                                        }
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">
                                        {isAttorney
                                          ? (user.lawFirmName || 'Solo Attorney')
                                          : (user.companyName || '-')
                                        }
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <Badge variant="outline" className={`capitalize ${isAttorney ? 'border-indigo-300 text-indigo-700' : ''}`}>
                                        {isAttorney ? 'Attorney' : (user.displayRole || (user.role === 'provider' ? 'Provider' : user.role === 'non-provider' ? 'Non-Provider' : 'Company Admin'))}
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
                                          <Shield className="h-3 w-3" />
                                          Disabled
                                        </Badge>
                                      )}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <UserDashboardsCell
                                        row={user}
                                        rowType={userType}
                                        onAssign={(row) => openAssignFor([{ userId: row.id, userType, email: row.email }])}
                                        onRemove={(row) => askRemoveDashboard(row, userType)}
                                      />
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                      {user.lastPortalAccess || '-'}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                      {user.lastExtensionAccess || '-'}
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
                                            onClick={() => router.push(`/dashboard/admin/users/${user.id}/settings?type=${isAttorney ? 'attorney' : 'external'}`)}
                                          >
                                            <Settings className="h-4 w-4" />
                                            User Settings
                                          </DropdownMenuItem>
                                          {user.status !== 'revoked' && (
                                            <DropdownMenuItem
                                              className="gap-2 text-indigo-600"
                                              disabled={previewLoadingId === user.id}
                                              onClick={() => handleImpersonate(user.id, isAttorney ? 'attorney' : 'external')}
                                            >
                                              <Eye className="h-4 w-4" />
                                              {previewLoadingId === user.id ? 'Opening…' : 'Live Preview'}
                                            </DropdownMenuItem>
                                          )}
                                          {user.status === 'active' && (
                                            <DropdownMenuItem
                                              className="gap-2 text-teal-600"
                                              onClick={() => handleOpen2FAModal({
                                                id: user.id,
                                                name: user.name,
                                                email: user.email,
                                                phone: user.phone || user.mfaPhone,
                                                userType: isAttorney ? 'attorney' : 'external',
                                                clientId: isAttorney ? undefined : user.clientDocId,
                                                mfaEnabled: user.mfaEnabled
                                              })}
                                            >
                                              <Smartphone className="h-4 w-4" />
                                              {user.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                            </DropdownMenuItem>
                                          )}
                                          {isAttorney && user.status !== 'revoked' && (
                                            <DropdownMenuItem
                                              className="gap-2"
                                              onClick={() => {
                                                setAddClientTarget({
                                                  type: 'attorney',
                                                  id: user.id,
                                                  name: user.name,
                                                  clients: user.clients || []
                                                });
                                                setAddClientSelectedId('');
                                                setErrorMessage('');
                                              }}
                                            >
                                              <Hospital className="h-4 w-4" />
                                              Add Client
                                            </DropdownMenuItem>
                                          )}
                                          <DropdownMenuSeparator />
                                          {isAttorney ? (
                                            <>
                                              {user.status === 'pending' && (
                                                <DropdownMenuItem className="gap-2 text-blue-600" onClick={() => handleAttorneyResend(user.id)}>
                                                  <Send className="h-4 w-4" />
                                                  Resend Invite
                                                </DropdownMenuItem>
                                              )}
                                              {user.status === 'active' && (
                                                <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleAttorneyRevoke(user.id)}>
                                                  <UserX className="h-4 w-4" />
                                                  Revoke Access
                                                </DropdownMenuItem>
                                              )}
                                              <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleAttorneyDelete(user.id)}>
                                                <Trash2 className="h-4 w-4" />
                                                Delete Permanently
                                              </DropdownMenuItem>
                                            </>
                                          ) : (
                                            <>
                                              {user.status === 'expired' && (
                                                <DropdownMenuItem className="gap-2 text-blue-600" onClick={() => handleResend(user.id, user.clientDocId)}>
                                                  <Send className="h-4 w-4" />
                                                  Resend Invite
                                                </DropdownMenuItem>
                                              )}
                                              {user.status === 'active' && (
                                                <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleRevoke(user.id, user.clientDocId)}>
                                                  <UserX className="h-4 w-4" />
                                                  Revoke Access
                                                </DropdownMenuItem>
                                              )}
                                              <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleDelete(user.id, user.clientDocId)}>
                                                <Trash2 className="h-4 w-4" />
                                                Delete Permanently
                                              </DropdownMenuItem>
                                            </>
                                          )}
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        <PaginationFooter page={externalPage} setPage={setExternalPage} total={combinedUsers.length} />
                      </div>
                    );
                  })()}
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
                      <p className="text-gray-600">Try adjusting your filters</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border overflow-hidden">
                      <div className="overflow-x-auto subtle-scroll">
                        <table className="w-full">
                          <thead className="bg-gray-50 sticky top-0 z-10">
                            <tr>
                              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-10">
                                <Checkbox
                                  checked={filteredInternalUsers.length > 0 &&
                                           filteredInternalUsers.every(u =>
                                             isUserSelected(u.id, 'internal')
                                           )}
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
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Practice</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Portal Access</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Extension Access</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {filteredInternalUsers.slice((internalPage - 1) * PAGE_SIZE, internalPage * PAGE_SIZE).map((user, index) => (
                              <tr key={user.id} className={`hover:bg-green-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                <td className="px-3 py-4 whitespace-nowrap">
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
                                        onClick={() => window.open(`/dashboard/admin/entity/internal/${user.id}`, '_blank', 'noopener,noreferrer')}
                                        className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                      >
                                        {user.name}
                                      </button>
                                      <div className="text-xs text-gray-500">{user.email}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm text-gray-900">{user.clientName}</div>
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
                                      <Shield className="h-3 w-3" />
                                      Disabled
                                    </Badge>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <UserDashboardsCell
                                    row={user}
                                    rowType="internal"
                                    onAssign={(row) => openAssignFor([{ userId: row.id, userType: 'internal', email: row.email }])}
                                    onRemove={(row) => askRemoveDashboard(row, 'internal')}
                                  />
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                  {user.lastPortalAccess || '-'}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                  {user.lastExtensionAccess || '-'}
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
                                        onClick={() => router.push(`/dashboard/admin/users/${user.id}/settings?type=internal`)}
                                      >
                                        <Settings className="h-4 w-4" />
                                        User Settings
                                      </DropdownMenuItem>
                                      {user.status !== 'revoked' && (
                                        <DropdownMenuItem
                                          className="gap-2 text-indigo-600"
                                          disabled={previewLoadingId === user.id}
                                          onClick={() => handleImpersonate(user.id, 'internal')}
                                        >
                                          <Eye className="h-4 w-4" />
                                          {previewLoadingId === user.id ? 'Opening…' : 'Live Preview'}
                                        </DropdownMenuItem>
                                      )}
                                      {user.status === 'active' && (
                                        <DropdownMenuItem
                                          className="gap-2 text-teal-600"
                                          onClick={() => handleOpen2FAModal({
                                            id: user.id,
                                            name: user.name,
                                            email: user.email,
                                            phone: user.phone || user.mfaPhone,
                                            userType: 'internal',
                                            clientId: user.clientId,
                                            mfaEnabled: user.mfaEnabled
                                          })}
                                        >
                                          <Smartphone className="h-4 w-4" />
                                          {user.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuSeparator />
                                      {user.status === 'expired' && (
                                        <DropdownMenuItem className="gap-2 text-blue-600" onClick={() => handleInternalResend(user.id, user.clientId)}>
                                          <Send className="h-4 w-4" />
                                          Resend Invite
                                        </DropdownMenuItem>
                                      )}
                                      {user.status === 'active' && (
                                        <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleInternalRevoke(user.id, user.clientId)}>
                                          <UserX className="h-4 w-4" />
                                          Revoke Access
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleInternalDelete(user.id, user.clientId)}>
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
                      <PaginationFooter page={internalPage} setPage={setInternalPage} total={filteredInternalUsers.length} />
                    </div>
                  )}
                </TabsContent>

                {/* Companies Tab */}
                <TabsContent value="companies" className="space-y-4">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader className="h-8 w-8 text-gray-400 mr-2" />
                      <span className="text-gray-600">Loading companies...</span>
                    </div>
                  ) : filteredCompanies.length === 0 ? (
                    <div className="text-center py-12">
                      <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No companies found</h3>
                      <p className="text-gray-600">Try adjusting your filters</p>
                    </div>
                  ) : (
                    <div className="rounded-lg border overflow-hidden">
                      <div className="overflow-x-auto subtle-scroll">
                        <table className="w-full">
                          <thead className="bg-gray-50 sticky top-0 z-10">
                            <tr>
                              <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-10">
                                <Checkbox
                                  checked={filteredCompanies.length > 0 &&
                                           filteredCompanies.every(c =>
                                             isUserSelected(c.id, 'company_admin')
                                           )}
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
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Practice</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">2FA</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Dashboard</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total Users</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Active Users</th>
                              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {filteredCompanies.slice((companiesPage - 1) * PAGE_SIZE, companiesPage * PAGE_SIZE).map((company, index) => (
                              <tr key={company.id} className={`hover:bg-purple-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                                <td className="px-3 py-4 whitespace-nowrap">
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
                                        onClick={() => window.open(`/dashboard/admin/entity/company/${company.id}`, '_blank', 'noopener,noreferrer')}
                                        className="text-sm font-medium text-gray-900 hover:text-indigo-600 hover:underline text-left"
                                      >
                                        {company.companyName}
                                      </button>
                                      <div className="text-xs text-gray-500">{company.adminEmail || <span className="italic text-gray-400">No admin yet</span>}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm text-gray-900">{company.clientName}</div>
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
                                      <Shield className="h-3 w-3" />
                                      Disabled
                                    </Badge>
                                  )}
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <UserDashboardsCell
                                    row={company}
                                    rowType="company"
                                    onAssign={(row) => openAssignFor([{ userId: row.id, userType: 'company_admin', email: row.adminEmail || row.companyName }])}
                                    onRemove={(row) => askRemoveDashboard(row, 'company')}
                                  />
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900">{company.totalUsers || 0}</div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="text-sm font-medium text-gray-900">{company.activeUsers || 0}</div>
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
                                        onClick={() => router.push(`/dashboard/admin/users/${company.id}/settings?type=company`)}
                                      >
                                        <Settings className="h-4 w-4" />
                                        Company Settings
                                      </DropdownMenuItem>
                                      {company.status === 'active' && company.adminEmail && (
                                        <DropdownMenuItem
                                          className="gap-2 text-teal-600"
                                          onClick={() => handleOpen2FAModal({
                                            id: company.id,
                                            name: company.adminName,
                                            email: company.adminEmail,
                                            phone: company.adminPhone || company.mfaPhone,
                                            userType: 'company_admin',
                                            clientId: company.clientDocId,
                                            mfaEnabled: company.mfaEnabled
                                          })}
                                        >
                                          <Smartphone className="h-4 w-4" />
                                          {company.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                                        </DropdownMenuItem>
                                      )}
                                      {company.status !== 'revoked' && (
                                        <DropdownMenuItem
                                          className="gap-2"
                                          onClick={() => {
                                            setAddClientTarget({
                                              type: 'company',
                                              id: company.id,
                                              name: company.companyName,
                                              companyId: company.companyId,
                                              clients: company.clients || []
                                            });
                                            setAddClientSelectedId('');
                                            setErrorMessage('');
                                          }}
                                        >
                                          <Hospital className="h-4 w-4" />
                                          Add Client
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuSeparator />
                                      {company.status === 'pending' && (
                                        <DropdownMenuItem className="gap-2 text-blue-600" onClick={() => handleCompanyResend(company.id, company.clientDocId)}>
                                          <Send className="h-4 w-4" />
                                          Resend Invite
                                        </DropdownMenuItem>
                                      )}
                                      {company.status === 'active' && (
                                        <DropdownMenuItem className="gap-2 text-orange-600" onClick={() => handleCompanyRevoke(company.id, company.clientDocId)}>
                                          <UserX className="h-4 w-4" />
                                          Revoke Access
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem className="gap-2 text-red-600" onClick={() => handleCompanyDelete(company.id, company.clientDocId)}>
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
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Practice</th>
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
                                <div className="text-sm text-gray-900">{invite.clientName}</div>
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
                                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleResend(invite.id, invite.clientId)}>
                                      <Send className="h-3 w-3" />
                                      Resend
                                    </Button>
                                  )}
                                  {invite.type === 'Internal User' && (
                                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleInternalResend(invite.id, invite.clientId)}>
                                      <Send className="h-3 w-3" />
                                      Resend
                                    </Button>
                                  )}
                                  {invite.type === 'Company' && (
                                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleCompanyResend(invite.id, invite.clientId)}>
                                      <Send className="h-3 w-3" />
                                      Resend
                                    </Button>
                                  )}
                                  {invite.type === 'Attorney' && (
                                    <Button size="sm" variant="outline" className="gap-1" onClick={() => handleAttorneyResend(invite.id)}>
                                      <Send className="h-3 w-3" />
                                      Resend
                                    </Button>
                                  )}
                                  {invite.type === 'External User' && (
                                    <Button size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => handleDelete(invite.id, invite.clientId)}>
                                      <XCircle className="h-3 w-3" />
                                      Cancel
                                    </Button>
                                  )}
                                  {invite.type === 'Internal User' && (
                                    <Button size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => handleInternalDelete(invite.id, invite.clientId)}>
                                      <XCircle className="h-3 w-3" />
                                      Cancel
                                    </Button>
                                  )}
                                  {invite.type === 'Company' && (
                                    <Button size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => handleCompanyDelete(invite.id, invite.clientId)}>
                                      <XCircle className="h-3 w-3" />
                                      Cancel
                                    </Button>
                                  )}
                                  {invite.type === 'Attorney' && (
                                    <Button size="sm" variant="outline" className="gap-1 text-red-600" onClick={() => handleAttorneyDelete(invite.id)}>
                                      <XCircle className="h-3 w-3" />
                                      Cancel
                                    </Button>
                                  )}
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
              <div className="h-6 w-px bg-gray-300" />
              <Button
                size="sm"
                variant="outline"
                className="text-indigo-600 border-indigo-200 hover:bg-indigo-50 gap-2"
                onClick={() => { setAssignTargetsOverride(null); setAssignDashboardOpen(true); }}
                disabled={isBulkActionLoading}
              >
                <LayoutDashboard className="h-4 w-4" />
                Assign Dashboard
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

      {/* Assign Dashboard: pick a source user; their dashboard is copied to the selected users
          (or to the one row whose Dashboard cell opened it). */}
      <AssignDashboardDialog
        open={assignDashboardOpen}
        onOpenChange={(open) => { setAssignDashboardOpen(open); if (!open) setAssignTargetsOverride(null); }}
        targets={assignTargets}
        onDone={handleAssignDone}
        onError={(message) => { setErrorMessage(message); setTimeout(() => setErrorMessage(''), 5000); }}
      />

      {/* Confirmation for removing a row's custom dashboard. */}
      <ConfirmActionDialog config={confirmAction} onClose={() => setConfirmAction(null)} />

      {/* Row-click details: company members + dashboards + activity, or per-user details + activity. */}

      {/* Assign Dashboard results (only when some were skipped/failed). */}
      <Dialog open={dashboardResultsModal?.open || false} onOpenChange={(open) => !open && setDashboardResultsModal(null)}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <LayoutDashboard className="h-5 w-5 text-indigo-600" />
              Assign Dashboard Results
            </DialogTitle>
            <DialogDescription>
              Copied from <span className="font-medium">{dashboardResultsModal?.sourceName || '—'}</span>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[50vh] overflow-y-auto">
            {(dashboardResultsModal?.success.length || 0) > 0 && (
              <div>
                <p className="text-sm font-medium text-green-700 mb-1 flex items-center gap-1">
                  <CheckCircle className="h-4 w-4" /> Assigned ({dashboardResultsModal?.success.length})
                </p>
                <ul className="text-sm text-gray-600 list-disc list-inside">
                  {dashboardResultsModal?.success.map((u, i) => <li key={i}>{u.email}</li>)}
                </ul>
              </div>
            )}
            {(dashboardResultsModal?.skipped.length || 0) > 0 && (
              <div>
                <p className="text-sm font-medium text-amber-700 mb-1 flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4" /> Skipped ({dashboardResultsModal?.skipped.length})
                </p>
                <ul className="text-sm text-gray-600 space-y-0.5">
                  {dashboardResultsModal?.skipped.map((u, i) => (
                    <li key={i}><span className="font-medium">{u.email}</span> — {u.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            {(dashboardResultsModal?.failed.length || 0) > 0 && (
              <div>
                <p className="text-sm font-medium text-red-700 mb-1 flex items-center gap-1">
                  <XCircle className="h-4 w-4" /> Failed ({dashboardResultsModal?.failed.length})
                </p>
                <ul className="text-sm text-gray-600 space-y-0.5">
                  {dashboardResultsModal?.failed.map((u, i) => (
                    <li key={i}><span className="font-medium">{u.email}</span> — {u.reason}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={() => setDashboardResultsModal(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

      {/* External User Invite Modal */}
      <Dialog open={isExternalUserModalOpen} onOpenChange={(open) => { setIsExternalUserModalOpen(open); setInviteExistingUser(null); if (open) setErrorMessage(''); else resetExternalUserForm(); }}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Invite External User</DialogTitle>
            <DialogDescription>
              Send an invitation to grant external access to a medical practice portal
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {/* In-modal error (e.g. "a user with this email already exists") — the page-level
                alert sits behind the dialog, so surface it here where the admin can see it. */}
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
            {inviteExistingUser && (
              <ExistingUserResend user={inviteExistingUser} onResent={() => { fetchAllExternalUsers(); fetchAllAttorneys(); }} />
            )}
            <div className="grid gap-2">
              <Label htmlFor="client">Medical Practice *</Label>
              <Select
                value={externalUserForm.clientId}
                onValueChange={(value) => {
                  // Reset the company too — the External Company list is scoped to the practice.
                  setExternalUserForm({...externalUserForm, clientId: value, companyId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: ''});
                  setSelectedMondayContact('');
                  fetchMondayContacts(value);
                }}
                disabled={clients.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={clients.length === 0 ? "No clients found" : "Select medical practice"} />
                </SelectTrigger>
                <SelectContent>
                  {clients.length === 0 ? (
                    <SelectItem value="no-clients" disabled>
                      No medical practices found
                    </SelectItem>
                  ) : (
                    clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.practiceName || client.clientName}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Contact Directory Dropdown - shows when client is selected */}
            {externalUserForm.clientId && (
              <div className="grid gap-2">
                <Label htmlFor="contact-directory">Select from Contact Directory</Label>
                <Select
                  value={selectedMondayContact}
                  onValueChange={handleMondayContactSelect}
                  disabled={loadingMondayContacts}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={loadingMondayContacts ? "Loading contacts..." : "Select contact or enter manually"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">-- Enter Manually --</SelectItem>
                    {mondayContacts.length === 0 && !loadingMondayContacts ? (
                      <SelectItem value="no-contacts" disabled>
                        No contacts available
                      </SelectItem>
                    ) : (
                      mondayContacts.map((contact) => (
                        <SelectItem key={contact.mondayItemId} value={contact.mondayItemId}>
                          {contact.contactName} {contact.email ? `(${contact.email})` : ''}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <p className="text-xs text-gray-500">
                  {loadingMondayContacts ? 'Fetching contacts from Monday.com...' :
                   mondayContacts.length > 0 ? `${mondayContacts.length} contacts available` :
                   'No Contact Directory found or no available contacts'}
                </p>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="email">Email Address *</Label>
              <Input
                id="email"
                type="email"
                placeholder="user@example.com"
                value={externalUserForm.email}
                onChange={(e) => setExternalUserForm({...externalUserForm, email: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                placeholder="John Doe"
                value={externalUserForm.name}
                onChange={(e) => setExternalUserForm({...externalUserForm, name: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="phone">Phone Number (Optional)</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="+1234567890"
                value={externalUserForm.phone}
                onChange={(e) => setExternalUserForm({...externalUserForm, phone: e.target.value})}
              />
              <p className="text-xs text-gray-500">For 2FA SMS verification. Include country code.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="role">Role *</Label>
              <Select
                value={externalUserForm.role}
                onValueChange={(value: 'provider' | 'non-provider' | 'other') => setExternalUserForm({...externalUserForm, role: value, customRole: value !== 'other' ? '' : externalUserForm.customRole})}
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

            {/* Custom Role Input - shows when "Other" is selected */}
            {externalUserForm.role === 'other' && (
              <div className="grid gap-2">
                <Label htmlFor="customRole">Specify Role *</Label>
                <Input
                  id="customRole"
                  placeholder="e.g., Case Manager, Medical Assistant"
                  value={externalUserForm.customRole}
                  onChange={(e) => setExternalUserForm({...externalUserForm, customRole: e.target.value})}
                />
              </div>
            )}

            {/* External Company (Optional) — scoped to the selected practice, mirrors the
                practice-admin invite. Linking a user to a company makes them inherit the
                company's dashboard/data at runtime. */}
            <div className="grid gap-2">
              <Label htmlFor="ext-company">External Company (Optional)</Label>
              <Select
                value={externalUserForm.companyId || 'none'}
                onValueChange={(value) => setExternalUserForm({...externalUserForm, companyId: value === 'none' ? '' : value})}
                disabled={!externalUserForm.clientId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={!externalUserForm.clientId ? 'Select a practice first' : 'None (Direct user)'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Direct user)</SelectItem>
                  {companies
                    .filter((c: any) =>
                      c.clientDocId === externalUserForm.clientId ||
                      c.clientId === externalUserForm.clientId ||
                      (Array.isArray(c.clients) && c.clients.some((x: any) => (x.clientDocId || x.clientId) === externalUserForm.clientId))
                    )
                    .map((c: any) => (
                      <SelectItem key={c.id} value={c.companyId}>
                        {c.companyName || c.adminEmail || 'Company'}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Link this user to an external company or leave blank for direct access.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setIsExternalUserModalOpen(false); resetExternalUserForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleInviteExternalUser} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2 text-white" />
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
              Send an invitation to grant internal access to a medical practice portal
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="client">Medical Practice *</Label>
              <Select
                value={internalUserForm.clientId}
                onValueChange={(value) => setInternalUserForm({...internalUserForm, clientId: value})}
                disabled={clients.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={clients.length === 0 ? "No clients found" : "Select medical practice"} />
                </SelectTrigger>
                <SelectContent>
                  {clients.length === 0 ? (
                    <SelectItem value="no-clients" disabled>
                      No medical practices found
                    </SelectItem>
                  ) : (
                    clients.map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.practiceName || client.clientName}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">Email Address *</Label>
              <Input
                id="email"
                type="email"
                placeholder="user@example.com"
                value={internalUserForm.email}
                onChange={(e) => setInternalUserForm({...internalUserForm, email: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="name">Full Name *</Label>
              <Input
                id="name"
                placeholder="John Doe"
                value={internalUserForm.name}
                onChange={(e) => setInternalUserForm({...internalUserForm, name: e.target.value})}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="internal-phone">Phone Number (Optional)</Label>
              <Input
                id="internal-phone"
                type="tel"
                placeholder="+1234567890"
                value={internalUserForm.phone}
                onChange={(e) => setInternalUserForm({...internalUserForm, phone: e.target.value})}
              />
              <p className="text-xs text-gray-500">For 2FA SMS verification. Include country code.</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="role">Role *</Label>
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
                  <Loader className="h-4 w-4 mr-2 text-white" />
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
        <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto overflow-x-hidden">
          <DialogHeader>
            <DialogTitle>Invite External Company</DialogTitle>
            <DialogDescription>
              Send an invitation to an external organization to grant them access to a client's portal
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {/* Error Message */}
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            {/* Client Selection - Multi-select checkboxes (mirrors attorney pattern) */}
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label>Medical Practices <span className="text-red-500">*</span></Label>
                <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                  {clients.length === 0 ? (
                    <p className="text-sm text-gray-500">No medical practices available</p>
                  ) : (
                    clients.map((client) => (
                      <label key={client.id} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                        <input
                          type="checkbox"
                          checked={companyForm.clientIds.includes(client.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setCompanyForm({
                                ...companyForm,
                                clientIds: [...companyForm.clientIds, client.id]
                              });
                            } else {
                              const newClientIds = companyForm.clientIds.filter(id => id !== client.id);
                              // Remove this client's Monday data from maps
                              setMondayCompaniesMap(prev => { const n = {...prev}; delete n[client.id]; return n; });
                              setMondayBoardsDebugMap(prev => { const n = {...prev}; delete n[client.id]; return n; });
                              setMondayBoardInfoMap(prev => { const n = {...prev}; delete n[client.id]; return n; });
                              setLoadingMondayCompaniesMap(prev => { const n = {...prev}; delete n[client.id]; return n; });
                              setSelectedMondayCompanyMap(prev => { const n = {...prev}; delete n[client.id]; return n; });
                              setCompanyForm({
                                ...companyForm,
                                clientIds: newClientIds,
                                mondayItemId: '',
                                mondayBoardId: '',
                                portalIdColumnId: '',
                                mondaySourceClientId: ''
                              });
                            }
                          }}
                          className="rounded border-gray-300"
                        />
                        <span className="text-sm">{client.practiceName || client.clientName}</span>
                      </label>
                    ))
                  )}
                </div>
                <p className="text-xs text-gray-500">
                  Select one or more medical practices. Company will have access to all selected practices.
                </p>
                {companyForm.clientIds.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {companyForm.clientIds.map(clientId => {
                      const client = clients.find(c => c.id === clientId);
                      return client ? (
                        <Badge key={clientId} variant="secondary" className="text-xs">
                          {client.practiceName || client.clientName}
                        </Badge>
                      ) : null;
                    })}
                  </div>
                )}
              </div>

              {/* Monday Company Directory Selection — one dropdown per selected practice */}
              {companyForm.clientIds.map(cId => {
                const client = clients.find(c => c.id === cId);
                const clientName = client?.practiceName || client?.clientName || cId;
                const clientCompanies = mondayCompaniesMap[cId] || [];
                const isLoading = loadingMondayCompaniesMap[cId] || false;
                const clientBoardsDebug = mondayBoardsDebugMap[cId] || [];
                const boardInfo = mondayBoardInfoMap[cId];

                return (
                  <div key={cId} className="grid gap-2">
                    <Label>Company Directory ({clientName})</Label>
                    {isLoading ? (
                      <div className="flex items-center gap-2 p-3 border rounded-md bg-gray-50">
                        <Loader className="h-4 w-4" />
                        <span className="text-sm text-gray-500">Loading companies from {clientName}...</span>
                      </div>
                    ) : clientCompanies.length > 0 ? (
                      <Select
                        value={selectedMondayCompanyMap[cId] || ''}
                        onValueChange={(value) => handleMondayCompanySelect(value, cId)}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a company or enter manually" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="max-h-[300px] w-[var(--radix-select-trigger-width)]">
                          <SelectItem value="manual">
                            <div className="flex items-center gap-2 text-blue-600">
                              <Plus className="h-4 w-4" />
                              Enter company details manually
                            </div>
                          </SelectItem>
                          {clientCompanies.map((company: any) => (
                            <SelectItem key={company.mondayItemId} value={company.mondayItemId}>
                              <div className="flex flex-col min-w-0">
                                <span className="font-medium truncate">{company.companyName}</span>
                                {company.domain && (
                                  <span className="text-xs text-gray-500 truncate">{company.domain}</span>
                                )}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="p-3 border rounded-md bg-yellow-50 text-yellow-700 text-sm">
                        <p>No "Company Directory" board found for {clientName}.</p>
                        {clientBoardsDebug.length > 0 && (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-xs">Available boards ({clientBoardsDebug.length})</summary>
                            <ul className="mt-1 text-xs list-disc pl-4 max-h-32 overflow-y-auto">
                              {clientBoardsDebug.map((name: string, i: number) => (
                                <li key={i}>{name}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-gray-500">
                      {clientCompanies.length > 0
                        ? boardInfo?.portalIdColumnId
                          ? `Select a company from ${clientName} to auto-fill details`
                          : `Select a company (Note: CaseMoversPortalID column not found in ${clientName})`
                        : 'Enter company details manually below'
                      }
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Divider */}
            <div className="border-t pt-4">
              <h4 className="text-sm font-semibold mb-3 flex items-center">
                <Building2 className="h-4 w-4 mr-2" />
                Company Information
              </h4>
            </div>

            {/* Company Information */}
            <div className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="companyName">Company Name <span className="text-red-500">*</span></Label>
                <Input
                  id="companyName"
                  placeholder="Windy City Law Firm"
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
                    placeholder="windycity.com"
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
                  onValueChange={(value: 'law_firm' | 'other') => setCompanyForm({...companyForm, companyType: value, customCompanyType: value === 'law_firm' ? '' : companyForm.customCompanyType})}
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

            {/* Admin Information (optional — can be added later from the company page) */}
            <div className="space-y-4">
              <p className="text-xs text-gray-500 -mt-1">
                Optional. Leave these empty to create the company now and add an admin later from the company page.
              </p>
              <div className="grid gap-2">
                <Label htmlFor="adminName">Admin Full Name (Optional)</Label>
                <Input
                  id="adminName"
                  placeholder="Andy B"
                  value={companyForm.adminName}
                  onChange={(e) => setCompanyForm({...companyForm, adminName: e.target.value})}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="adminEmail">Admin Email Address (Optional)</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    id="adminEmail"
                    type="email"
                    placeholder="andy@windycity.com"
                    className="pl-10"
                    value={companyForm.adminEmail}
                    onChange={(e) => setCompanyForm({...companyForm, adminEmail: e.target.value.toLowerCase()})}
                  />
                </div>
                <p className="text-xs text-gray-500">Should match the company domain entered above</p>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="adminPhone">Admin Phone Number (Optional)</Label>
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
                <p className="text-xs text-gray-500">For 2FA SMS verification. Include country code.</p>
              </div>
            </div>

            {/* Dashboard (optional) — copy a source user's dashboard at invite time */}
            <div className="rounded-lg border p-4 bg-gray-50/60 space-y-3">
              <div>
                <p className="text-sm font-medium text-gray-800">Dashboard (optional)</p>
                <p className="text-xs text-gray-500">
                  {companyForm.companyType === 'law_firm'
                    ? `Leave empty to use the ${LAW_FIRM_TEMPLATE_NAME} (recommended), or copy an existing user's dashboard instead.`
                    : "Copy an existing user's dashboard to this company now, or leave empty to assign later."}
                </p>
              </div>
              {companyDash.config ? (
                <>
                  <div className="flex items-center justify-between gap-3 rounded-md border bg-white p-2.5">
                    <span className="text-sm text-gray-700">Copying from <strong>{companyDash.sourceName}</strong></span>
                    <button
                      type="button"
                      onClick={() => setCompanyDash(d => ({ ...d, config: null, sourceName: '', source: null }))}
                      className="text-xs font-medium text-gray-600 underline hover:text-gray-900"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCompanyDash(d => ({ ...d, mode: 'linked' }))}
                      className={`text-left rounded-md border p-2.5 text-xs transition-colors ${companyDash.mode === 'linked' ? 'border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300' : 'border-gray-200 hover:bg-gray-100'}`}
                    >
                      <span className="block font-medium text-gray-800">🔗 Linked copy</span>
                      <span className="block text-gray-500 mt-0.5">Stays in sync with the source.</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompanyDash(d => ({ ...d, mode: 'independent' }))}
                      className={`text-left rounded-md border p-2.5 text-xs transition-colors ${companyDash.mode === 'independent' ? 'border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300' : 'border-gray-200 hover:bg-gray-100'}`}
                    >
                      <span className="block font-medium text-gray-800">📄 Independent copy</span>
                      <span className="block text-gray-500 mt-0.5">Standalone, renameable, no sync.</span>
                    </button>
                  </div>
                  {companyDash.mode === 'independent' && (
                    <div>
                      <Label className="text-xs text-gray-600">Dashboard name (optional)</Label>
                      <Input
                        value={companyDash.customName}
                        onChange={(e) => setCompanyDash(d => ({ ...d, customName: e.target.value }))}
                        placeholder="e.g. Windy City Dashboard"
                        className="h-8 text-sm mt-1"
                      />
                    </div>
                  )}
                </>
              ) : (
                <CopyDashboardPicker
                  externalUsersUrl="/api/admin/external-users/all"
                  internalUsersUrl="/api/admin/internal-users"
                  companiesUrl="/api/admin/external-companies/all"
                  attorneysUrl="/api/admin/attorneys"
                  buildUserConfigUrl={(id, type) => `/api/admin/users/${id}?type=${type}`}
                  getAuthHeaders={() => csrfHeaders()}
                  targetClientNames={companyForm.clientIds
                    .map((id) => (clients.find((c: any) => c.id === id) as any))
                    .map((c: any) => c?.name || c?.clientName || c?.practiceName)
                    .filter(Boolean)}
                  onCopied={(config, sourceName, source) => setCompanyDash(d => ({ ...d, config, sourceName, source }))}
                />
              )}
            </div>

            {/* Info Box */}
            <Alert>
              <Shield className="h-4 w-4" />
              <AlertDescription className="text-xs mt-1">
                The company admin will receive an email with login credentials. They can then add users from their organization (matching the domain) to access the selected medical practice's portal.
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsCompanyModalOpen(false);
                setErrorMessage('');
                resetCompanyDash();
              }}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleInviteCompany} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  {companyForm.adminEmail.trim() ? 'Sending Invitation...' : 'Creating Company...'}
                </>
              ) : companyForm.adminEmail.trim() ? (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invitation
                </>
              ) : (
                <>
                  <Building2 className="h-4 w-4 mr-2" />
                  Create Company
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Attorney Invite Modal */}
      <Dialog open={isAttorneyModalOpen} onOpenChange={(open) => { setIsAttorneyModalOpen(open); setInviteExistingUser(null); }}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Add Attorney</DialogTitle>
            <DialogDescription>
              Invite a new attorney to the platform. They will receive an email with login credentials.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {/* Error Message inside modal */}
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}
            {inviteExistingUser && (
              <ExistingUserResend user={inviteExistingUser} onResent={() => { fetchAllExternalUsers(); fetchAllAttorneys(); }} />
            )}

            {/* Medical Practices Selection - moved to top so Contact Directory can use selected clientId */}
            <div className="grid gap-2">
              <Label>Medical Practices (Optional)</Label>
              <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                {clients.length === 0 ? (
                  <p className="text-sm text-gray-500">No medical practices available</p>
                ) : (
                  clients.map((client) => (
                    <label key={client.id} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                      <input
                        type="checkbox"
                        checked={attorneyForm.clientIds.includes(client.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setAttorneyForm({
                              ...attorneyForm,
                              clientIds: [...attorneyForm.clientIds, client.id]
                            });
                          } else {
                            setAttorneyForm({
                              ...attorneyForm,
                              clientIds: attorneyForm.clientIds.filter(id => id !== client.id)
                            });
                          }
                        }}
                        className="rounded border-gray-300"
                      />
                      <span className="text-sm">{client.practiceName || client.clientName}</span>
                    </label>
                  ))
                )}
              </div>
              <p className="text-xs text-gray-500">
                Select one or more medical practices. Attorney will see cases from all selected practices.
              </p>
              {attorneyForm.clientIds.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {attorneyForm.clientIds.map(clientId => {
                    const client = clients.find(c => c.id === clientId);
                    return client ? (
                      <Badge key={clientId} variant="secondary" className="text-xs">
                        {client.practiceName || client.clientName}
                      </Badge>
                    ) : null;
                  })}
                </div>
              )}
            </div>

            {/* Monday.com Contact Directory for Attorneys */}
            {attorneyForm.clientIds.length > 0 && (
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
            )}

            <div className="grid gap-2">
              <Label htmlFor="attorneyName">Full Name <span className="text-red-500">*</span></Label>
              <Input
                id="attorneyName"
                placeholder="John Doe"
                value={attorneyForm.name}
                onChange={(e) => setAttorneyForm({...attorneyForm, name: e.target.value})}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="attorneyEmail">Email Address <span className="text-red-500">*</span></Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="attorneyEmail"
                  type="email"
                  placeholder="attorney@lawfirm.com"
                  className="pl-10"
                  value={attorneyForm.email}
                  onChange={(e) => setAttorneyForm({...attorneyForm, email: e.target.value.toLowerCase()})}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="attorneyPhone">Phone Number (Optional)</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="attorneyPhone"
                  type="tel"
                  placeholder="+1234567890"
                  className="pl-10"
                  value={attorneyForm.phone}
                  onChange={(e) => setAttorneyForm({...attorneyForm, phone: e.target.value})}
                />
              </div>
              <p className="text-xs text-gray-500">For 2FA SMS verification. Include country code.</p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="lawFirm">Law Firm (Optional)</Label>
              <Select
                value={attorneyForm.lawFirmId}
                onValueChange={(value) => setAttorneyForm({...attorneyForm, lawFirmId: value})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select law firm (optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Solo Attorney)</SelectItem>
                  {lawFirms.map((firm) => (
                    <SelectItem key={firm.id} value={firm.companyId}>
                      {firm.companyName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Associate with a law firm or leave as solo attorney</p>
            </div>

            {/* Info Box */}
            <Alert>
              <Shield className="h-4 w-4" />
              <AlertDescription className="text-xs mt-1">
                The attorney will receive an email with a temporary password. They must change it on first login.
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsAttorneyModalOpen(false);
                setAttorneyForm({ name: '', email: '', phone: '', lawFirmId: '', clientIds: [], mondayItemId: '', mondayBoardId: '', portalIdColumnId: '' });
                setMondayAttorneyContacts([]);
                setSelectedMondayAttorney('');
                setErrorMessage('');
              }}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={handleInviteAttorney} disabled={isSubmitting}>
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

      {/* Add Client Modal */}
      <Dialog open={!!addClientTarget} onOpenChange={(open) => {
        if (!open) {
          setAddClientTarget(null);
          setAddClientSelectedId('');
          setErrorMessage('');
        }
      }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Add Client to {addClientTarget?.type === 'company' ? 'Company' : 'Attorney'}</DialogTitle>
            <DialogDescription>
              Grant {addClientTarget?.name} access to an additional medical practice
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-2">
              <Label>{addClientTarget?.type === 'company' ? 'Company' : 'Attorney'}</Label>
              <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-md">
                {addClientTarget?.type === 'company'
                  ? <Building2 className="h-4 w-4 text-gray-400" />
                  : <Briefcase className="h-4 w-4 text-gray-400" />}
                <span className="text-sm font-medium">{addClientTarget?.name}</span>
              </div>
            </div>

            {addClientTarget?.clients && addClientTarget.clients.length > 0 && (
              <div className="grid gap-2">
                <Label>Current Clients</Label>
                <div className="flex flex-wrap gap-1">
                  {addClientTarget.clients.map((c: any, idx: number) => {
                    const cId = c.clientId || c;
                    const cName = c.clientName || 'No client assigned';
                    const isRemoving = removingClientId === cId;
                    return (
                      <Badge key={idx} variant="secondary" className="text-xs flex items-center gap-1 pr-1">
                        {cName}
                        <button
                          type="button"
                          onClick={() => handleRemoveClientFromTarget(cId, cName)}
                          disabled={isRemoving || isAddingClient}
                          className="ml-0.5 rounded-full hover:bg-red-100 hover:text-red-600 p-0.5 transition-colors disabled:opacity-50"
                          title={`Remove ${cName}`}
                          aria-label={`Remove ${cName}`}
                        >
                          {isRemoving
                            ? <Loader className="h-3 w-3" />
                            : <X className="h-3 w-3" />}
                        </button>
                      </Badge>
                    );
                  })}
                </div>
                <p className="text-xs text-gray-500">Click the × on a client to remove its access</p>
              </div>
            )}

            <div className="grid gap-2">
              <Label>Select Medical Practice <span className="text-red-500">*</span></Label>
              <Select value={addClientSelectedId} onValueChange={setAddClientSelectedId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a medical practice" />
                </SelectTrigger>
                <SelectContent>
                  {clients
                    .filter((client: any) => {
                      const assignedIds = (addClientTarget?.clients || []).map((c: any) => c.clientId);
                      return !assignedIds.includes(client.id) && client.status === 'active';
                    })
                    .map((client: any) => (
                      <SelectItem key={client.id} value={client.id}>
                        <div className="flex items-center gap-2">
                          <Hospital className="h-4 w-4" />
                          {client.name || client.email}
                        </div>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-gray-500">Only practices not already assigned are shown</p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setAddClientTarget(null);
                setAddClientSelectedId('');
                setErrorMessage('');
              }}
              disabled={isAddingClient}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddClientToTarget}
              disabled={isAddingClient || !addClientSelectedId}
            >
              {isAddingClient ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Adding...
                </>
              ) : (
                <>
                  <Hospital className="h-4 w-4 mr-2" />
                  Add Client
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Enable 2FA Modal */}
      <Dialog open={is2FAModalOpen} onOpenChange={(open) => {
        setIs2FAModalOpen(open);
        if (!open) {
          setSelected2FAUser(null);
          setMfaPhoneInput('');
        }
      }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-600" />
              {selected2FAUser?.mfaEnabled ? 'Manage Two-Factor Authentication' : 'Enable Two-Factor Authentication'}
            </DialogTitle>
            <DialogDescription>
              {selected2FAUser?.mfaEnabled
                ? `Manage 2FA settings for ${selected2FAUser?.name}`
                : `Enable SMS verification for ${selected2FAUser?.name}. They will receive a verification code on their phone when logging in.`
              }
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            {/* User Info */}
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Users className="h-4 w-4 text-gray-500" />
                <span className="font-medium">{selected2FAUser?.name}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <Mail className="h-4 w-4 text-gray-400" />
                <span>{selected2FAUser?.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs capitalize">
                  {selected2FAUser?.userType === 'external' ? 'External User' :
                   selected2FAUser?.userType === 'attorney' ? 'Attorney' :
                   selected2FAUser?.userType === 'company_admin' ? 'Company Admin' : 'Internal User'}
                </Badge>
                {selected2FAUser?.mfaEnabled && (
                  <Badge className="bg-green-100 text-green-700 border-0 text-xs">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    2FA Enabled
                  </Badge>
                )}
              </div>
            </div>

            {/* Phone Number Input */}
            <div className="space-y-2">
              <Label htmlFor="mfa-phone" className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Phone Number for SMS Verification
              </Label>
              <Input
                id="mfa-phone"
                type="tel"
                placeholder="+1234567890"
                value={mfaPhoneInput}
                onChange={(e) => setMfaPhoneInput(e.target.value)}
                className="mt-1"
              />
              <p className="text-xs text-gray-500">
                Enter the phone number with country code (e.g., +1 for US, +92 for Pakistan)
              </p>
            </div>

            {/* Info Alert */}
            <Alert className="bg-blue-50 border-blue-200">
              <Smartphone className="h-4 w-4 text-blue-600" />
              <AlertDescription className="text-blue-700 text-sm">
                {selected2FAUser?.mfaEnabled
                  ? 'Updating the phone number will require the user to verify with the new number on their next login.'
                  : 'Once enabled, the user will receive a 6-digit SMS code each time they log in from a new device.'
                }
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIs2FAModalOpen(false);
                setSelected2FAUser(null);
                setMfaPhoneInput('');
              }}
              disabled={is2FASubmitting}
            >
              Cancel
            </Button>
            {selected2FAUser?.mfaEnabled && (
              <Button
                variant="outline"
                className="text-red-600 border-red-200 hover:bg-red-50"
                onClick={() => handleEnable2FA('disable')}
                disabled={is2FASubmitting}
              >
                {is2FASubmitting ? (
                  <>
                    <Loader className="h-4 w-4 mr-2" />
                    Disabling...
                  </>
                ) : (
                  'Disable 2FA'
                )}
              </Button>
            )}
            <Button
              onClick={() => handleEnable2FA('enable')}
              disabled={is2FASubmitting || !mfaPhoneInput}
              className="bg-teal-600 hover:bg-teal-700"
            >
              {is2FASubmitting ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  {selected2FAUser?.mfaEnabled ? 'Updating...' : 'Enabling...'}
                </>
              ) : (
                <>
                  <Shield className="h-4 w-4 mr-2" />
                  {selected2FAUser?.mfaEnabled ? 'Update 2FA' : 'Enable 2FA'}
                </>
              )}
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
