'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  UserPlus,
  Users,
  Mail,
  Shield,
  Clock,
  Search,
  Filter,
  Download,
  MoreVertical,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Activity,
  FileText,
  Eye,
  Edit,
  Trash2,
  Send,
  Calendar,
  Building2,
  Hash
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/hooks/use-auth';
import { useAdminExternalUsers } from '@/hooks/use-admin-external-users';

import { Loader, BrandLoader } from '@/components/ui/loader';
export default function AdminExternalUsersPage() {
  const { user } = useAuth();
  const {
    externalUsers,
    clients,
    loading,
    error,
    inviteExternalUser,
    revokeAccess,
    deleteExternalUser,
    restoreAccess,
    resendInvitation,
    fetchExternalUsers
  } = useAdminExternalUsers();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState('all');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [inviteForm, setInviteForm] = useState({
    email: '',
    name: '',
    role: 'provider' as 'provider' | 'non-provider' | 'other',
    customRole: '',
    clientId: '',
    companyId: '',
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: ''
  });
  const [companies, setCompanies] = useState<any[]>([]);
  const [loadingCompanies, setLoadingCompanies] = useState(false);

  // Monday Contact Directory state
  const [mondayContacts, setMondayContacts] = useState<any[]>([]);
  const [loadingMondayContacts, setLoadingMondayContacts] = useState(false);
  const [selectedMondayContact, setSelectedMondayContact] = useState<string>('');
  const [mondayBoardsDebug, setMondayBoardsDebug] = useState<string[]>([]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800">Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>;
      case 'expired':
        return <Badge className="bg-orange-100 text-orange-800">Expired</Badge>;
      case 'revoked':
        return <Badge className="bg-red-100 text-red-800">Revoked</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const filteredUsers = externalUsers.filter(user => {
    const matchesSearch = user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         user.clientName?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
    const matchesClient = clientFilter === 'all' || user.clientId === clientFilter;
    const matchesTab = selectedTab === 'all' ||
                      (selectedTab === 'active' && user.status === 'active') ||
                      (selectedTab === 'pending' && user.status === 'pending') ||
                      (selectedTab === 'expired' && user.status === 'expired') ||
                      (selectedTab === 'inactive' && user.status === 'revoked');
    return matchesSearch && matchesStatus && matchesClient && matchesTab;
  });

  const stats = {
    total: externalUsers.length,
    active: externalUsers.filter(u => u.status === 'active').length,
    pending: externalUsers.filter(u => u.status === 'pending').length,
    expired: externalUsers.filter(u => u.status === 'expired').length,
    revoked: externalUsers.filter(u => u.status === 'revoked').length
  };

  // Fetch companies for selected client
  const fetchCompaniesForClient = async (clientId: string) => {
    if (!clientId) {
      setCompanies([]);
      return;
    }

    try {
      setLoadingCompanies(true);
      const sessionId = document.cookie
        .split('; ')
        .find(row => row.startsWith('admin-session='))
        ?.split('=')[1];

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const headers: HeadersInit = {
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken || ''
      };

      const res = await fetch(`/api/admin/external-companies?search=&status=active`, { headers });

      if (res.ok) {
        const data = await res.json();
        // Filter companies for the selected client
        const clientCompanies = (data.companies || []).filter((c: any) => c.clientId === clientId);
        setCompanies(clientCompanies);
      }
    } catch (error) {
      console.error('Failed to fetch companies:', error);
      setCompanies([]);
    } finally {
      setLoadingCompanies(false);
    }
  };

  // Fetch contacts from Monday.com Contact Directory
  const fetchMondayContacts = async (clientId: string) => {
    if (!clientId) {
      setMondayContacts([]);
      setMondayBoardsDebug([]);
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
        setMondayBoardsDebug(data.availableBoards || []);
        // Store board info for later use when inviting
        if (data.boardId) {
          setInviteForm(prev => ({
            ...prev,
            mondayBoardId: data.boardId,
            portalIdColumnId: data.portalIdColumnId || ''
          }));
        }
      } else {
        setMondayContacts([]);
        setMondayBoardsDebug([]);
      }
    } catch (error) {
      console.error('Error fetching Monday contacts:', error);
      setMondayContacts([]);
    } finally {
      setLoadingMondayContacts(false);
    }
  };

  // Handle Monday contact selection
  const handleMondayContactSelect = (mondayItemId: string) => {
    setSelectedMondayContact(mondayItemId);

    if (mondayItemId === 'manual') {
      // Clear form for manual entry
      setInviteForm(prev => ({
        ...prev,
        name: '',
        email: '',
        mondayItemId: ''
      }));
      return;
    }

    const contact = mondayContacts.find(c => c.mondayItemId === mondayItemId);
    if (contact) {
      // Auto-fill form with Monday data
      setInviteForm(prev => ({
        ...prev,
        name: contact.contactName || '',
        email: contact.email || '',
        mondayItemId: contact.mondayItemId
      }));
    }
  };

  const handleInvite = async () => {
    if (!inviteForm.email || !inviteForm.name || !inviteForm.role || !inviteForm.clientId) {
      setErrorMessage('Please fill in all required fields');
      return;
    }

    // Validate custom role when "other" is selected
    if (inviteForm.role === 'other' && !inviteForm.customRole.trim()) {
      setErrorMessage('Please specify the role');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    const result = await inviteExternalUser({
      name: inviteForm.name,
      email: inviteForm.email,
      role: inviteForm.role,
      customRole: inviteForm.role === 'other' ? inviteForm.customRole.trim() : undefined,
      clientId: inviteForm.clientId,
      mondayItemId: inviteForm.mondayItemId || undefined,
      mondayBoardId: inviteForm.mondayBoardId || undefined,
      portalIdColumnId: inviteForm.portalIdColumnId || undefined
    });

    setIsSubmitting(false);

    if (result.success) {
      const mondayMsg = result.mondayUpdated ? ' Monday.com updated.' : '';
      setSuccessMessage(`Invitation sent successfully!${mondayMsg}`);
      setIsInviteModalOpen(false);
      setInviteForm({
        email: '',
        name: '',
        role: 'provider',
        customRole: '',
        clientId: '',
        companyId: '',
        mondayItemId: '',
        mondayBoardId: '',
        portalIdColumnId: ''
      });
      setCompanies([]);
      setMondayContacts([]);
      setSelectedMondayContact('');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to send invitation');
    }
  };

  const handleRevoke = async (userId: string, clientId: string) => {
    if (!confirm('Are you sure you want to revoke access for this user?')) return;

    setIsSubmitting(true);
    const result = await revokeAccess(userId, clientId);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('Access revoked successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to revoke access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleRestore = async (userId: string, clientId: string) => {
    setIsSubmitting(true);
    const result = await restoreAccess(userId, clientId);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('Access restored successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to restore access');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleResend = async (userId: string, clientId: string) => {
    setIsSubmitting(true);
    const result = await resendInvitation(userId, clientId);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('Invitation resent successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to resend invitation');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleDelete = async (userId: string, clientId: string) => {
    if (!confirm('Are you sure you want to permanently delete this user? This action cannot be undone.')) return;

    setIsSubmitting(true);
    const result = await deleteExternalUser(userId, clientId);
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage('User deleted successfully');
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Clear messages after component unmounts
  useEffect(() => {
    return () => {
      setSuccessMessage('');
      setErrorMessage('');
    };
  }, []);

  // Refresh data on filter changes
  useEffect(() => {
    fetchExternalUsers({
      status: statusFilter === 'all' ? undefined : statusFilter,
      clientId: clientFilter === 'all' ? undefined : clientFilter,
      search: searchQuery || undefined
    });
  }, [statusFilter, clientFilter, searchQuery]);

  return (
    <div className="p-6">
      {/* Page Header */}
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">External Users Management</h1>
        <p className="text-gray-600">Manage external users across all medical practices</p>
      </div>

      {/* Success/Error Messages */}
      {successMessage && (
        <Alert className="mb-4 bg-green-50 border-green-200">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">{successMessage}</AlertDescription>
        </Alert>
      )}

      {errorMessage && (
        <Alert className="mb-4 bg-red-50 border-red-200">
          <XCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">{errorMessage}</AlertDescription>
        </Alert>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total External Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground">Across all practices</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Users</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.active}</div>
            <p className="text-xs text-muted-foreground">Currently active</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Invites</CardTitle>
            <Clock className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pending}</div>
            <p className="text-xs text-muted-foreground">Awaiting response</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Revoked Access</CardTitle>
            <XCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.revoked}</div>
            <p className="text-xs text-muted-foreground">Access removed</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <CardTitle>Manage External Users</CardTitle>
              <CardDescription>View and manage all external users across medical practices</CardDescription>
            </div>
            <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
              <DialogTrigger asChild>
                <Button className="w-full lg:w-auto">
                  <UserPlus className="h-4 w-4 mr-2" />
                  Invite External User
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[525px]">
                <DialogHeader>
                  <DialogTitle>Invite External User</DialogTitle>
                  <DialogDescription>
                    Send an invitation to grant external access to a medical practice portal
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="client">Medical Practice *</Label>
                    <Select
                      value={inviteForm.clientId}
                      onValueChange={(value) => {
                        setInviteForm({...inviteForm, clientId: value, companyId: '', mondayItemId: '', mondayBoardId: '', portalIdColumnId: ''});
                        setSelectedMondayContact('');
                        setMondayContacts([]);
                        fetchCompaniesForClient(value);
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
                              {client.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Monday Contact Directory Selection */}
                  {inviteForm.clientId && (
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
                        {mondayContacts.length > 0
                          ? inviteForm.portalIdColumnId
                            ? 'Select a contact from Monday.com to auto-fill details'
                            : 'Select a contact (Note: CaseMoversPortalID column not found in board)'
                          : 'Enter contact details manually below'
                        }
                      </p>
                    </div>
                  )}

                  <div className="grid gap-2">
                    <Label htmlFor="company">External Company (Optional)</Label>
                    <Select
                      value={inviteForm.companyId || "none"}
                      onValueChange={(value) => setInviteForm({...inviteForm, companyId: value === "none" ? "" : value})}
                      disabled={!inviteForm.clientId || loadingCompanies}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={
                          !inviteForm.clientId
                            ? "Select a practice first"
                            : loadingCompanies
                              ? "Loading companies..."
                              : companies.length === 0
                                ? "No companies available"
                                : "Select company (optional)"
                        } />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None (Direct user)</SelectItem>
                        {companies.map((company) => (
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
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email Address *</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="user@example.com"
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm({...inviteForm, email: e.target.value})}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="name">Full Name *</Label>
                    <Input
                      id="name"
                      placeholder="John Doe"
                      value={inviteForm.name}
                      onChange={(e) => setInviteForm({...inviteForm, name: e.target.value})}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="role">Role *</Label>
                    <Select
                      value={inviteForm.role}
                      onValueChange={(value: 'provider' | 'non-provider' | 'other') => setInviteForm({...inviteForm, role: value, customRole: value === 'other' ? inviteForm.customRole : ''})}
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

                  {inviteForm.role === 'other' && (
                    <div className="grid gap-2">
                      <Label htmlFor="customRole">Specify Role *</Label>
                      <Input
                        id="customRole"
                        placeholder="Enter custom role"
                        value={inviteForm.customRole}
                        onChange={(e) => setInviteForm({...inviteForm, customRole: e.target.value})}
                      />
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsInviteModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleInvite} disabled={isSubmitting}>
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
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters and Search */}
          <div className="flex flex-col lg:flex-row gap-4 mb-6">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by name, email, or practice..."
                  className="pl-10 w-full"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Select value={clientFilter} onValueChange={setClientFilter}>
                <SelectTrigger className="w-full lg:w-[200px]">
                  <SelectValue placeholder="Filter by practice" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Practices</SelectItem>
                  {clients.map((client) => (
                    <SelectItem key={client.id} value={client.id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full lg:w-[180px]">
                  <SelectValue placeholder="Filter by status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="revoked">Revoked</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Tabs */}
          <Tabs value={selectedTab} onValueChange={setSelectedTab} className="mb-6">
            <TabsList className="grid w-full lg:w-[500px] grid-cols-5">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="active">Active</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
              <TabsTrigger value="expired">Expired</TabsTrigger>
              <TabsTrigger value="inactive">Revoked</TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-12">
              <BrandLoader label="Loading external users" />
            </div>
          )}

          {/* Users Table - Mobile Responsive */}
          {!loading && (
            <div className="space-y-4 lg:hidden">
              {filteredUsers.map((externalUser) => (
              <Card key={externalUser.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h4 className="font-semibold">{externalUser.name}</h4>
                      <p className="text-sm text-gray-600">{externalUser.email}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <Building2 className="h-3 w-3 text-gray-400" />
                        <span className="text-sm text-gray-600">{externalUser.clientName}</span>
                      </div>
                      <Badge variant="outline" className="capitalize mt-1">
                        {externalUser.role === 'provider' ? 'Provider' : 'Non-Provider'}
                      </Badge>
                    </div>
                    {getStatusBadge(externalUser.status)}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-gray-500">Invited:</span>
                      <p className="font-medium">{externalUser.invitedDate}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">Last Portal Access:</span>
                      <p className="font-medium">{externalUser.lastPortalAccess || '-'}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">Last Extension Access:</span>
                      <p className="font-medium">{externalUser.lastExtensionAccess || '-'}</p>
                    </div>
                    <div>
                      <span className="text-gray-500">Documents:</span>
                      <p className="font-medium">{externalUser.documentsAccessed}</p>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t flex justify-end gap-2">
                    <Button variant="outline" size="sm">
                      <Eye className="h-4 w-4 mr-1" />
                      View
                    </Button>
                    <Button variant="outline" size="sm">
                      <Edit className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                    {externalUser.status === 'active' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => handleRevoke(externalUser.id, externalUser.clientId)}
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        Revoke
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
            </div>
          )}

          {/* Users Table - Desktop */}
          {!loading && (
            <div className="hidden lg:block rounded-md border">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Practice
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Invited Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((externalUser, index) => (
                  <tr key={externalUser.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">{externalUser.name}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-500">{externalUser.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-gray-400" />
                        <span className="text-sm text-gray-600">{externalUser.clientName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Badge variant="outline" className="capitalize">
                        {externalUser.role === 'provider' ? 'Provider' : 'Non-Provider'}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {getStatusBadge(externalUser.status)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-600">{externalUser.invitedDate}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Actions</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem>
                            <Eye className="h-4 w-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          {(externalUser.status === 'pending' || externalUser.status === 'expired') && (
                            <DropdownMenuItem onClick={() => handleResend(externalUser.id, externalUser.clientId)}>
                              <Send className="h-4 w-4 mr-2" />
                              Resend Invitation
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          {externalUser.status === 'active' && (
                            <DropdownMenuItem
                              className="text-red-600"
                              onClick={() => handleRevoke(externalUser.id, externalUser.clientId)}
                            >
                              <XCircle className="h-4 w-4 mr-2" />
                              Revoke Access
                            </DropdownMenuItem>
                          )}
                          {externalUser.status === 'revoked' && (
                            <DropdownMenuItem
                              className="text-green-600"
                              onClick={() => handleRestore(externalUser.id, externalUser.clientId)}
                            >
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Restore Access
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-red-600"
                            onClick={() => handleDelete(externalUser.id, externalUser.clientId)}
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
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
          )}

          {!loading && filteredUsers.length === 0 && (
            <div className="text-center py-12">
              <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">No external users found</h3>
              <p className="text-gray-600">Try adjusting your search or filters</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Security Notice */}
      <Alert className="mt-6">
        <Shield className="h-4 w-4" />
        <AlertTitle>Security Notice</AlertTitle>
        <AlertDescription>
          All external user activities are logged and monitored for HIPAA compliance across all medical practices.
        </AlertDescription>
      </Alert>
    </div>
  );
}