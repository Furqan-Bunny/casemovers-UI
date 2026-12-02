'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { useAuth } from '@/hooks/use-auth';
import { useExternalCompanies } from '@/hooks/use-external-companies';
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
  Building2,
  Users,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  MoreVertical,
  Eye,
  ShieldAlert,
  UserPlus,
  Mail,
  Globe,
  AlertCircle,
  Send
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { Loader } from '@/components/ui/loader';
export default function ExternalCompaniesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { companies, loading, error, fetchCompanies, inviteCompany } = useExternalCompanies();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedTab, setSelectedTab] = useState('all');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [inviteForm, setInviteForm] = useState({
    companyName: '',
    companyDomain: '',
    companyType: 'law_firm' as 'law_firm' | 'other',
    customCompanyType: '',
    adminName: '',
    adminEmail: ''
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800">Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>;
      case 'suspended':
        return <Badge className="bg-red-100 text-red-800">Suspended</Badge>;
      case 'revoked':
        return <Badge className="bg-gray-100 text-gray-800">Revoked</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getCompanyTypeLabel = (type: string) => {
    switch (type) {
      case 'law_firm':
        return 'Law Firm';
      case 'insurance':
        return 'Insurance';
      case 'medical_group':
        return 'Medical Group';
      case 'other':
        return 'Other';
      default:
        return type;
    }
  };

  const filteredCompanies = companies.filter(company => {
    const matchesSearch = company.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (company.adminName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (company.adminEmail || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || company.status === statusFilter;
    const matchesTab = selectedTab === 'all' ||
                      (selectedTab === 'active' && company.status === 'active') ||
                      (selectedTab === 'pending' && company.status === 'pending') ||
                      (selectedTab === 'inactive' && (company.status === 'suspended' || company.status === 'revoked'));
    return matchesSearch && matchesStatus && matchesTab;
  });

  const stats = {
    total: companies.length,
    active: companies.filter(c => c.status === 'active').length,
    pending: companies.filter(c => c.status === 'pending').length,
    suspended: companies.filter(c => c.status === 'suspended').length
  };

  const handleInviteCompany = async () => {
    // Validation
    if (!inviteForm.companyName || !inviteForm.companyDomain || !inviteForm.adminName || !inviteForm.adminEmail) {
      setErrorMessage('Please fill in all required fields');
      return;
    }

    // Validate custom company type when "other" is selected
    if (inviteForm.companyType === 'other' && !inviteForm.customCompanyType.trim()) {
      setErrorMessage('Please specify the company type');
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteForm.adminEmail)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }

    // Domain validation
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]?\.[a-zA-Z]{2,}$/;
    if (!domainRegex.test(inviteForm.companyDomain)) {
      setErrorMessage('Please enter a valid domain (e.g., example.com)');
      return;
    }

    // Warn (but allow) if the admin email domain doesn't match the company domain
    const emailDomain = inviteForm.adminEmail.split('@')[1]?.toLowerCase();
    if (emailDomain !== inviteForm.companyDomain.toLowerCase()) {
      const proceed = window.confirm(
        `The admin email domain (@${emailDomain}) does not match the company domain (@${inviteForm.companyDomain}).\n\nDo you still want to send this invitation?`
      );
      if (!proceed) return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    // Prepare payload - use customCompanyType if 'other' is selected
    const payload = {
      companyName: inviteForm.companyName,
      companyDomain: inviteForm.companyDomain,
      companyType: inviteForm.companyType === 'other'
        ? inviteForm.customCompanyType.trim()
        : inviteForm.companyType,
      adminName: inviteForm.adminName,
      adminEmail: inviteForm.adminEmail
    };

    // Call API (companyType may be a free-text value when "other" is chosen)
    const result = await inviteCompany(payload as any);

    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage(result.message || 'Invitation sent successfully!');
      setIsInviteModalOpen(false);

      // Reset form
      setInviteForm({
        companyName: '',
        companyDomain: '',
        companyType: 'law_firm',
        customCompanyType: '',
        adminName: '',
        adminEmail: ''
      });

      // Clear success message after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      setErrorMessage(result.error || 'Failed to send invitation');
    }
  };

  // Refresh when filters change
  useEffect(() => {
    fetchCompanies({ status: statusFilter, search: searchQuery });
  }, [statusFilter, searchQuery]);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />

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
            <h1 className="text-2xl font-bold text-gray-900 mb-2">External Companies</h1>
            <p className="text-gray-600">Manage external organizations that have access to your cases and documents</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Companies</CardTitle>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.total}</div>
                <p className="text-xs text-muted-foreground">All external organizations</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Companies</CardTitle>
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
                <p className="text-xs text-muted-foreground">Awaiting activation</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Suspended</CardTitle>
                <XCircle className="h-4 w-4 text-red-600" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.suspended}</div>
                <p className="text-xs text-muted-foreground">Access suspended</p>
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <Card>
            <CardHeader>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <CardTitle>Manage External Companies</CardTitle>
                  <CardDescription>View and manage all external organizations with access to your portal</CardDescription>
                </div>
                <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
                  <DialogTrigger asChild>
                    <Button className="w-full lg:w-auto">
                      <Building2 className="h-4 w-4 mr-2" />
                      Invite Company
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                      <DialogTitle>Invite External Company</DialogTitle>
                      <DialogDescription>
                        Send an invitation to an external organization to grant them access to your portal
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

                      {/* Company Information */}
                      <div className="space-y-4">
                        <div className="grid gap-2">
                          <Label htmlFor="companyName">Company Name <span className="text-red-500">*</span></Label>
                          <Input
                            id="companyName"
                            placeholder="Windy City Law Firm"
                            value={inviteForm.companyName}
                            onChange={(e) => setInviteForm({...inviteForm, companyName: e.target.value})}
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
                              value={inviteForm.companyDomain}
                              onChange={(e) => setInviteForm({...inviteForm, companyDomain: e.target.value.toLowerCase()})}
                            />
                          </div>
                          <p className="text-xs text-gray-500">Only users with this email domain can be added by the company admin</p>
                        </div>

                        <div className="grid gap-2">
                          <Label htmlFor="companyType">Company Type <span className="text-red-500">*</span></Label>
                          <Select
                            value={inviteForm.companyType}
                            onValueChange={(value: 'law_firm' | 'other') =>
                              setInviteForm({...inviteForm, companyType: value, customCompanyType: value === 'law_firm' ? '' : inviteForm.customCompanyType})
                            }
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

                        {inviteForm.companyType === 'other' && (
                          <div className="grid gap-2">
                            <Label htmlFor="customCompanyType">Specify Company Type <span className="text-red-500">*</span></Label>
                            <Input
                              id="customCompanyType"
                              placeholder="Enter company type"
                              value={inviteForm.customCompanyType}
                              onChange={(e) => setInviteForm({...inviteForm, customCompanyType: e.target.value})}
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
                            placeholder="Andy B"
                            value={inviteForm.adminName}
                            onChange={(e) => setInviteForm({...inviteForm, adminName: e.target.value})}
                          />
                        </div>

                        <div className="grid gap-2">
                          <Label htmlFor="adminEmail">Admin Email Address <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <Input
                              id="adminEmail"
                              type="email"
                              placeholder="andy@windycity.com"
                              className="pl-10"
                              value={inviteForm.adminEmail}
                              onChange={(e) => setInviteForm({...inviteForm, adminEmail: e.target.value.toLowerCase()})}
                            />
                          </div>
                          <p className="text-xs text-gray-500">Must match the company domain entered above</p>
                        </div>
                      </div>

                      {/* Info Box */}
                      <Alert>
                        <ShieldAlert className="h-4 w-4" />
                        <AlertTitle>What happens next?</AlertTitle>
                        <AlertDescription className="text-xs mt-1">
                          The company admin will receive an email with login credentials. They can then add users from their organization (matching the domain) to access your portal.
                        </AlertDescription>
                      </Alert>
                    </div>

                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setIsInviteModalOpen(false);
                          setErrorMessage('');
                        }}
                        disabled={isSubmitting}
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={handleInviteCompany}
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
              {/* Filters and Search */}
              <div className="flex flex-col lg:flex-row gap-4 mb-6">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by company name, admin name, or email..."
                      className="pl-10 w-full"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-full lg:w-[180px]">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                      <SelectItem value="suspended">Suspended</SelectItem>
                      <SelectItem value="revoked">Revoked</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Tabs */}
              <Tabs value={selectedTab} onValueChange={setSelectedTab} className="mb-6">
                <TabsList className="grid w-full lg:w-[400px] grid-cols-4">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="active">Active</TabsTrigger>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="inactive">Inactive</TabsTrigger>
                </TabsList>
              </Tabs>

              {/* Companies Table - Mobile Responsive */}
              <div className="space-y-4 lg:hidden">
                {filteredCompanies.map((company) => (
                  <Card key={company.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <h4 className="font-semibold flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-gray-500" />
                            {company.companyName}
                          </h4>
                          <p className="text-sm text-gray-600 mt-1">
                            <Globe className="h-3 w-3 inline mr-1" />
                            {company.companyDomain}
                          </p>
                          <Badge variant="outline" className="capitalize mt-2">
                            {getCompanyTypeLabel(company.companyType)}
                          </Badge>
                        </div>
                        {getStatusBadge(company.status)}
                      </div>
                      <div className="border-t pt-3 mb-3">
                        <div className="text-sm">
                          <p className="text-gray-500 mb-1">Company Admin:</p>
                          <p className="font-medium">{company.adminName}</p>
                          <p className="text-gray-600 text-xs">{company.adminEmail}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm border-t pt-3">
                        <div>
                          <span className="text-gray-500">Total Users:</span>
                          <p className="font-medium">{company.totalUsers}</p>
                        </div>
                        <div>
                          <span className="text-gray-500">Active Users:</span>
                          <p className="font-medium">{company.activeUsers}</p>
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t flex justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/dashboard/medical/external-companies/${company.id}`)}
                        >
                          <Eye className="h-4 w-4 mr-1" />
                          View Details
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Companies Table - Desktop */}
              <div className="hidden lg:block rounded-md border">
                <table className="w-full">
                  <thead>
                    <tr className="border-b bg-gray-50">
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Company
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Admin
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Domain
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Users
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCompanies.map((company, index) => (
                      <tr key={company.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <Building2 className="h-5 w-5 text-gray-400 mr-3" />
                            <div>
                              <div className="text-sm font-medium text-gray-900">{company.companyName}</div>
                              <div className="text-xs text-gray-500">ID: {company.companyId}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant="outline" className="capitalize">
                            {getCompanyTypeLabel(company.companyType)}
                          </Badge>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <div className="font-medium text-gray-900">{company.adminName}</div>
                            <div className="text-gray-500">{company.adminEmail}</div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900 flex items-center">
                            <Globe className="h-4 w-4 mr-1 text-gray-400" />
                            {company.companyDomain}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getStatusBadge(company.status)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm">
                            <div className="text-gray-900">{company.activeUsers} / {company.totalUsers}</div>
                            <div className="text-xs text-gray-500">Active / Total</div>
                          </div>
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
                              <DropdownMenuItem onClick={() => router.push(`/dashboard/medical/external-companies/${company.id}`)}>
                                <Eye className="h-4 w-4 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Users className="h-4 w-4 mr-2" />
                                View Users
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Mail className="h-4 w-4 mr-2" />
                                Contact Admin
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {company.status === 'active' && (
                                <DropdownMenuItem className="text-yellow-600">
                                  <AlertCircle className="h-4 w-4 mr-2" />
                                  Suspend Access
                                </DropdownMenuItem>
                              )}
                              {company.status === 'suspended' && (
                                <DropdownMenuItem className="text-green-600">
                                  <CheckCircle className="h-4 w-4 mr-2" />
                                  Activate Access
                                </DropdownMenuItem>
                              )}
                              {company.status === 'pending' && (
                                <DropdownMenuItem>
                                  <Mail className="h-4 w-4 mr-2" />
                                  Resend Invitation
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-red-600">
                                <XCircle className="h-4 w-4 mr-2" />
                                Revoke Access
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredCompanies.length === 0 && (
                <div className="text-center py-12">
                  <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No companies found</h3>
                  <p className="text-gray-600 mb-4">Try adjusting your search or filters</p>
                  <Button onClick={() => setIsInviteModalOpen(true)}>
                    <Building2 className="h-4 w-4 mr-2" />
                    Invite Your First Company
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Info Alert */}
          <Alert className="mt-6">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Company-Based Access Control</AlertTitle>
            <AlertDescription>
              When you invite a company, the designated admin can add users from their organization.
              All company activities are logged for compliance and security.
            </AlertDescription>
          </Alert>
        </main>
      </div>
    </div>
  );
}
