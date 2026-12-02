'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { useAuth } from '@/hooks/use-auth';
import { useCompanyAdmin } from '@/hooks/use-company-admin';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Users,
  UserPlus,
  CheckCircle,
  XCircle,
  Mail,
  Search,
  MoreVertical,
  ShieldAlert,
  AlertCircle,
  Send,
  Trash2,
  Copy,
  KeyRound,
  Check
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { Loader } from '@/components/ui/loader';
export default function CompanyAdminUsersPage() {

  const { user } = useAuth();
  const { users, companyInfo, loading, error, fetchUsers, addUser, deleteUser, mondayContacts, loadingMondayContacts, mondayBoardInfo, fetchMondayContacts } = useCompanyAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [addUserForm, setAddUserForm] = useState({
    name: '',
    email: '',
    role: 'attorney' as 'attorney' | 'provider' | 'non-provider' | 'other',
    customRole: '',
    mondayItemId: '',
    mondayBoardId: '',
    portalIdColumnId: '',
    clientId: '',
    occurrences: [] as any[]
  });
  const [selectedMondayContact, setSelectedMondayContact] = useState('');

  // Domain warning modal state
  const [isDomainWarningOpen, setIsDomainWarningOpen] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<{name: string; email: string; role: string} | null>(null);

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

  const filteredUsers = users.filter(user =>
    user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    user.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const stats = {
    total: users.length,
    active: users.filter(u => u.status === 'active').length,
    pending: users.filter(u => u.status === 'pending').length,
    revoked: users.filter(u => u.status === 'revoked').length
  };

  const handleAddUser = async (skipDomainCheck: boolean = false) => {
    console.log('[AddUser] Function called! Form:', addUserForm, 'Company domain:', companyDomain, 'Skip check:', skipDomainCheck);

    // Validation
    if (!addUserForm.name || !addUserForm.email) {
      setErrorMessage('Please fill in all required fields');
      return;
    }

    // Require a custom role label when "Other" is selected
    if (addUserForm.role === 'other' && !addUserForm.customRole.trim()) {
      setErrorMessage('Please enter a custom role for the "Other" option');
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(addUserForm.email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }

    // Check if email domain matches company domain (only if not skipping check)
    if (!skipDomainCheck) {
      const emailDomain = addUserForm.email.split('@')[1]?.toLowerCase();
      const expectedDomain = companyDomain?.toLowerCase() || '';

      console.log('[AddUser] Email domain:', emailDomain, 'Company domain:', expectedDomain);

      // Show warning if domains don't match (and we have a valid company domain to compare)
      if (expectedDomain && emailDomain !== expectedDomain) {
        // Show warning modal
        console.log('[AddUser] Domains dont match - showing warning modal');
        setPendingInvite({
          name: addUserForm.name,
          email: addUserForm.email,
          role: addUserForm.role
        });
        setIsDomainWarningOpen(true);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage('');

    // Call API
    const result = await addUser(addUserForm);

    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage(result.message || 'Invitation sent successfully!');
      setIsAddUserModalOpen(false);
      setIsDomainWarningOpen(false);
      setPendingInvite(null);

      // Show the temp password to the admin so it can be shared manually
      // (covers cases where the invitee's email never receives the invitation).
      if (result.temporaryPassword) {
        setCreatedCredentials({
          name: addUserForm.name,
          email: addUserForm.email,
          temporaryPassword: result.temporaryPassword,
          emailSent: !!result.emailSent
        });
      }

      // Reset form
      setAddUserForm({
        name: '',
        email: '',
        role: 'attorney',
        customRole: '',
        mondayItemId: '',
        mondayBoardId: '',
        portalIdColumnId: '',
        clientId: '',
        occurrences: []
      });
      setSelectedMondayContact('');

      // Clear success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to send invitation');
    }
  };

  // Handle confirming the domain warning and proceeding with invite
  const handleConfirmDifferentDomain = async () => {
    if (!pendingInvite) return;

    // Close warning modal and proceed with invite
    setIsDomainWarningOpen(false);
    await handleAddUser(true); // Skip domain check since user confirmed
  };

  const handleDeleteUser = async (userId: string, userName: string) => {
    if (!confirm(`Are you sure you want to permanently delete ${userName}? This action cannot be undone.`)) {
      return;
    }

    const result = await deleteUser(userId);

    if (result.success) {
      setSuccessMessage(result.message || `${userName} has been deleted`);
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to delete user');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  // Fetch Monday contacts when modal opens
  useEffect(() => {
    if (isAddUserModalOpen) {
      fetchMondayContacts();
    }
  }, [isAddUserModalOpen]);

  const handleMondayContactSelect = (contactId: string) => {
    setSelectedMondayContact(contactId);

    if (contactId === '' || contactId === 'manual') {
      setAddUserForm(prev => ({
        ...prev,
        name: '',
        email: '',
        mondayItemId: ''
      }));
      return;
    }

    const contact = mondayContacts.find(c => c.mondayItemId === contactId);
    if (contact) {
      setAddUserForm(prev => ({
        ...prev,
        name: contact.contactName || '',
        email: (contact.email || '').toLowerCase(),
        mondayItemId: contact.mondayItemId,
        // Use the CONTACT's own practice/board (multi-client) so the portal ID is written to
        // the right board; fall back to the top-level info for older single-client responses.
        mondayBoardId: contact.boardId || mondayBoardInfo?.boardId || '',
        portalIdColumnId: contact.portalIdColumnId || mondayBoardInfo?.portalIdColumnId || '',
        clientId: contact.clientId || '',
        // All practices this person appears in — the invite stamps the portal ID on each.
        occurrences: contact.occurrences || []
      }));
    }
  };

  // Get company domain from user's email or user token
  // Extract domain from user's email as fallback
  const userEmailDomain = user?.email?.split('@')[1] || '';
  const companyDomain = user?.companyDomain || userEmailDomain || '';
  const companyName = user?.companyName || companyInfo?.companyName || user?.profile?.organization || 'Your Company';

  // Debug log
  console.log('[CompanyAdmin] User:', user?.email, 'Company Domain:', companyDomain);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="company_admin" />

      <div className="flex-1 flex flex-col">
        <Header />

          <main className="flex-1 p-4 md:p-6">
          {/* Success Message */}
          {successMessage && (
            <Alert className="mb-6 bg-green-50 border-green-200">
              <CheckCircle className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">{successMessage}</AlertDescription>
            </Alert>
          )}

          {/* Page Header */}
          <div className="mb-6 md:mb-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Company Users</h1>
            <p className="text-gray-600">Manage users from your organization</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.total}</div>
                <p className="text-xs text-muted-foreground">All users in your company</p>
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
                <Mail className="h-4 w-4 text-yellow-600" />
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

          {/* Users Management Card */}
          <Card>
            <CardHeader>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <CardTitle>Company Users</CardTitle>
                  <CardDescription>Manage users from {companyName}</CardDescription>
                </div>
                <Dialog open={isAddUserModalOpen} onOpenChange={setIsAddUserModalOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full lg:w-auto">
                      <UserPlus className="h-4 w-4 mr-2" />
                      Add User
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                      <DialogTitle>Add User to {companyName}</DialogTitle>
                      <DialogDescription>
                        Invite a new user to your organization. They will receive an email with login credentials.
                      </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 py-4">
                      {/* Error Message */}
                      {errorMessage && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertDescription>{errorMessage}</AlertDescription>
                        </Alert>
                      )}

                      {/* Monday.com Contact Directory */}
                      <div className="grid gap-2">
                        <Label>Monday.com Contact Directory</Label>
                        <Select
                          value={selectedMondayContact}
                          onValueChange={handleMondayContactSelect}
                          disabled={loadingMondayContacts}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={
                              loadingMondayContacts
                                ? 'Loading contacts...'
                                : mondayContacts.length > 0
                                  ? 'Select from Contact Directory'
                                  : 'No contacts found'
                            } />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="manual">Enter Manually</SelectItem>
                            {mondayContacts.map((contact) => {
                              const alreadyInvited = contact.portalId && contact.portalId.trim() !== '';
                              return (
                                <SelectItem
                                  key={`${contact.clientId || ''}:${contact.mondayItemId}`}
                                  value={contact.mondayItemId}
                                  disabled={alreadyInvited}
                                >
                                  {contact.contactName} {contact.email ? `(${contact.email})` : ''}
                                  {contact.occurrences && contact.occurrences.length > 1
                                    ? ` — ${contact.occurrences.map((o: any) => o.clientName).filter(Boolean).join(', ')}`
                                    : contact.clientName ? ` — ${contact.clientName}` : ''}
                                  {alreadyInvited ? ' - Already Invited' : ''}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        {loadingMondayContacts && (
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <Loader className="h-3 w-3" />
                            Fetching contacts from Monday.com...
                          </div>
                        )}
                        <p className="text-xs text-gray-500">
                          Select a contact to auto-fill name and email, or enter manually.
                        </p>
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="userName">Full Name <span className="text-red-500">*</span></Label>
                        <Input
                          id="userName"
                          placeholder="John Doe"
                          value={addUserForm.name}
                          onChange={(e) => setAddUserForm({...addUserForm, name: e.target.value})}
                        />
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="userEmail">Email Address <span className="text-red-500">*</span></Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                          <Input
                            id="userEmail"
                            type="email"
                            placeholder="user@example.com"
                            className="pl-10"
                            value={addUserForm.email}
                            onChange={(e) => setAddUserForm({...addUserForm, email: e.target.value.toLowerCase()})}
                          />
                        </div>
                      </div>

                      <div className="grid gap-2">
                        <Label htmlFor="userRole">Role <span className="text-red-500">*</span></Label>
                        <Select
                          value={addUserForm.role}
                          onValueChange={(value: 'attorney' | 'provider' | 'non-provider' | 'other') =>
                            setAddUserForm({...addUserForm, role: value})
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select role" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="attorney">Attorney</SelectItem>
                            <SelectItem value="provider">Provider</SelectItem>
                            <SelectItem value="non-provider">Non-Provider</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>

                        {addUserForm.role === 'other' && (
                          <div className="grid gap-2 mt-2">
                            <Label htmlFor="customRole">Custom Role <span className="text-red-500">*</span></Label>
                            <Input
                              id="customRole"
                              placeholder="e.g. Paralegal, Case Manager"
                              value={addUserForm.customRole}
                              onChange={(e) => setAddUserForm({...addUserForm, customRole: e.target.value})}
                            />
                            <p className="text-xs text-gray-500">
                              This title is shown to the user and in their invitation email. They receive standard external (Non-Provider) access.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Info Box */}
                      <Alert>
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle>What happens next?</AlertTitle>
                        <AlertDescription className="text-xs mt-1">
                          The user will receive an email with a temporary password, and you'll also be shown the password so you can share it manually if needed. They must change it on first login.
                        </AlertDescription>
                      </Alert>
                    </div>

                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setIsAddUserModalOpen(false);
                          setErrorMessage('');
                        }}
                        disabled={isSubmitting}
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={() => handleAddUser()}
                        disabled={isSubmitting}
                      >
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
              </div>
            </CardHeader>
            <CardContent>
              {/* Search */}
              <div className="mb-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search by name or email..."
                    className="pl-10"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader className="h-6 w-6 text-gray-400" />
                  <span className="ml-2 text-sm text-gray-500">Loading users...</span>
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-center py-12">
                  <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No users found</h3>
                  <p className="text-gray-600">Try adjusting your search</p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden lg:block rounded-md border">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b bg-gray-50">
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Login</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map((usr, index) => (
                          <tr key={usr.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="px-6 py-4">
                              <div>
                                <div className="font-medium text-gray-900 flex items-center gap-2">
                                  {usr.name}
                                  {usr.isCompanyAdmin && (
                                    <Badge variant="outline" className="text-xs">You</Badge>
                                  )}
                                </div>
                                <div className="text-sm text-gray-500">{usr.email}</div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <Badge variant="outline" className="capitalize">
                                {usr.customRoleLabel ? usr.customRoleLabel :
                                 usr.role === 'company_admin' ? 'Company Admin' :
                                 usr.role === 'attorney' ? 'Attorney' :
                                 usr.role === 'provider' ? 'Provider' : 'Non-Provider'}
                              </Badge>
                            </td>
                            <td className="px-6 py-4">
                              {getStatusBadge(usr.status)}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-600">
                              {usr.lastLogin
                                ? new Date(usr.lastLogin._seconds * 1000).toLocaleDateString()
                                : 'Never'}
                            </td>
                            <td className="px-6 py-4">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm" disabled={usr.isCompanyAdmin}>
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-red-600"
                                    onClick={() => handleDeleteUser(usr.id, usr.name)}
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete User
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="lg:hidden space-y-4">
                    {filteredUsers.map((usr) => (
                      <Card key={usr.id}>
                        <CardContent className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <h4 className="font-semibold flex items-center gap-2">
                                {usr.name}
                                {usr.isCompanyAdmin && (
                                  <Badge variant="outline" className="text-xs">You</Badge>
                                )}
                              </h4>
                              <p className="text-sm text-gray-600">{usr.email}</p>
                              <Badge variant="outline" className="capitalize mt-2">
                                {usr.customRoleLabel ? usr.customRoleLabel :
                                 usr.role === 'company_admin' ? 'Company Admin' :
                                 usr.role === 'attorney' ? 'Attorney' :
                                 usr.role === 'provider' ? 'Provider' : 'Non-Provider'}
                              </Badge>
                            </div>
                            {getStatusBadge(usr.status)}
                          </div>
                          <div className="text-sm">
                            <span className="text-gray-500">Last Login:</span>
                            <p className="font-medium">
                              {usr.lastLogin
                                ? new Date(usr.lastLogin._seconds * 1000).toLocaleDateString()
                                : 'Never'}
                            </p>
                          </div>
                          {!usr.isCompanyAdmin && (
                            <div className="mt-3 pt-3 border-t space-y-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="w-full text-red-600 hover:text-red-700 hover:bg-red-50"
                                onClick={() => handleDeleteUser(usr.id, usr.name)}
                              >
                                <Trash2 className="h-4 w-4 mr-1" />
                                Delete User
                              </Button>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {/* Info Alert */}
          <Alert className="mt-6">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Security Notice</AlertTitle>
            <AlertDescription>
              All user activities are logged for security and compliance.
            </AlertDescription>
          </Alert>

          {/* Domain Warning Modal */}
          <Dialog open={isDomainWarningOpen} onOpenChange={setIsDomainWarningOpen}>
            <DialogContent className="sm:max-w-[450px]">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-amber-600">
                  <AlertCircle className="h-5 w-5" />
                  Different Email Domain
                </DialogTitle>
                <DialogDescription>
                  The email address you entered is from a different domain than your company.
                </DialogDescription>
              </DialogHeader>

              <div className="py-4">
                <Alert className="bg-amber-50 border-amber-200">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-800">
                    <p className="font-medium mb-2">You are inviting:</p>
                    <p className="text-sm"><strong>Name:</strong> {pendingInvite?.name}</p>
                    <p className="text-sm"><strong>Email:</strong> {pendingInvite?.email}</p>
                    <p className="text-sm mt-2">
                      This email domain (<strong>@{pendingInvite?.email?.split('@')[1]}</strong>)
                      is different from your company domain (<strong>@{companyDomain}</strong>).
                    </p>
                  </AlertDescription>
                </Alert>
                <p className="text-sm text-gray-600 mt-4">
                  Are you sure you want to send an invitation to this email address?
                </p>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsDomainWarningOpen(false);
                    setPendingInvite(null);
                  }}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleConfirmDifferentDomain}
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
                      Yes, Send Invitation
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
        </main>
      </div>
    </div>
  );
}
