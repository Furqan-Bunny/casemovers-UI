'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Building2,
  ArrowLeft,
  Users,
  Mail,
  Globe,
  Calendar,
  Activity,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Eye,
  ShieldAlert,
  MoreVertical,
  UserPlus,
  Edit,
  Shield
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useExternalCompanies, type CompanyDetails } from '@/hooks/use-external-companies';

import { BrandLoader } from '@/components/ui/loader';
// Format a Firestore timestamp / ISO string / Date into a readable date
const formatDate = (value: any): string => {
  if (!value) return '—';
  try {
    // Firestore Admin Timestamp serializes to { _seconds, _nanoseconds } (or { seconds })
    if (typeof value === 'object') {
      const seconds = value._seconds ?? value.seconds;
      if (typeof seconds === 'number') {
        return new Date(seconds * 1000).toLocaleDateString();
      }
      if (typeof value.toDate === 'function') {
        return value.toDate().toLocaleDateString();
      }
    }
    const d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
  } catch {
    return String(value);
  }
};

export default function CompanyDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const companyId = params.id as string;
  const { fetchCompanyDetails } = useExternalCompanies();

  const [company, setCompany] = useState<CompanyDetails | null>(null);
  const [selectedTab, setSelectedTab] = useState('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadCompany = async () => {
      setLoading(true);
      setError(null);

      try {
        const data = await fetchCompanyDetails(companyId);
        if (cancelled) return;

        if (data) {
          setCompany(data);
        } else {
          setCompany(null);
          setError('not_found');
        }
      } catch (err: any) {
        if (cancelled) return;
        setCompany(null);
        setError(err?.message || 'Failed to load company details');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCompany();

    return () => {
      cancelled = true;
    };
  }, [companyId]);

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

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex">
        <Sidebar userRole="medical" />
        <div className="flex-1 flex flex-col">
          <Header />
          <main className="flex-1 p-6 flex items-center justify-center">
            <div className="text-center">
              <BrandLoader label="Loading company details" />
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="min-h-screen bg-gray-50 flex">
        <Sidebar userRole="medical" />
        <div className="flex-1 flex flex-col">
          <Header />
          <main className="flex-1 p-6">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{error && error !== 'not_found' ? 'Unable to Load Company' : 'Company Not Found'}</AlertTitle>
              <AlertDescription>
                {error && error !== 'not_found'
                  ? error
                  : "The company you're looking for doesn't exist or has been removed."}
              </AlertDescription>
            </Alert>
            <Button onClick={() => router.push('/dashboard/medical/external-companies')} className="mt-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Companies
            </Button>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />

      <div className="flex-1 flex flex-col">
        <Header />

        <main className="flex-1 p-4 md:p-6">
          {/* Back Button */}
          <Button
            variant="ghost"
            onClick={() => router.push('/dashboard/medical/external-companies')}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Companies
          </Button>

          {/* Company Header Card */}
          <Card className="mb-6">
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
                {/* Company Info */}
                <div className="flex-1">
                  <div className="flex items-start gap-4">
                    <div className="h-16 w-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      <Building2 className="h-8 w-8 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2 flex-wrap">
                        <h1 className="text-2xl font-bold text-gray-900">{company.companyName}</h1>
                        {getStatusBadge(company.status)}
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center text-sm text-gray-600">
                          <Globe className="h-4 w-4 mr-2" />
                          {company.companyDomain}
                        </div>
                        <div className="flex items-center text-sm text-gray-600">
                          <Badge variant="outline" className="capitalize">
                            {getCompanyTypeLabel(company.companyType)}
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Admin Info */}
                  <div className="mt-6 pt-6 border-t">
                    <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center">
                      <Shield className="h-4 w-4 mr-2" />
                      Company Administrator
                    </h3>
                    <div className="bg-gray-50 rounded-lg p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-medium text-gray-900">{company.adminName}</p>
                          <p className="text-sm text-gray-600 flex items-center mt-1">
                            <Mail className="h-3 w-3 mr-1" />
                            {company.adminEmail}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-xs">Admin</Badge>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Stats Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-1 gap-4 lg:w-64">
                  <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200">
                    <div className="flex items-center justify-between mb-2">
                      <Users className="h-5 w-5 text-green-600" />
                    </div>
                    <p className="text-2xl font-bold text-green-900">{company.activeUsers}</p>
                    <p className="text-xs text-green-700">Active Users</p>
                  </div>
                  <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
                    <div className="flex items-center justify-between mb-2">
                      <Building2 className="h-5 w-5 text-blue-600" />
                    </div>
                    <p className="text-2xl font-bold text-blue-900">{company.totalUsers}</p>
                    <p className="text-xs text-blue-700">Total Users</p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 mt-6 pt-6 border-t">
                <Button variant="outline" size="sm">
                  <Mail className="h-4 w-4 mr-2" />
                  Contact Admin
                </Button>
                {company.status === 'active' && (
                  <Button variant="outline" size="sm" className="text-yellow-600 hover:text-yellow-700">
                    <AlertCircle className="h-4 w-4 mr-2" />
                    Suspend Company
                  </Button>
                )}
                {company.status === 'suspended' && (
                  <Button variant="outline" size="sm" className="text-green-600 hover:text-green-700">
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Activate Company
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tabs */}
          <Tabs value={selectedTab} onValueChange={setSelectedTab}>
            <TabsList className="mb-6">
              <TabsTrigger value="users">
                <Users className="h-4 w-4 mr-2" />
                Users ({company.users.length})
              </TabsTrigger>
              <TabsTrigger value="activity">
                <Activity className="h-4 w-4 mr-2" />
                Activity Log
              </TabsTrigger>
              <TabsTrigger value="info">
                <Building2 className="h-4 w-4 mr-2" />
                Company Info
              </TabsTrigger>
            </TabsList>

            {/* Users Tab */}
            <TabsContent value="users" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Company Users</CardTitle>
                  <CardDescription>All users from {company.companyName}</CardDescription>
                </CardHeader>
                <CardContent>
                  {/* Desktop Table */}
                  <div className="hidden lg:block rounded-md border">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b bg-gray-50">
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Login</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Activity</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {company.users.map((user: any, index: number) => (
                          <tr key={user.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                            <td className="px-6 py-4">
                              <div>
                                <div className="font-medium text-gray-900 flex items-center gap-2">
                                  {user.name}
                                  {user.isCompanyAdmin && (
                                    <Badge variant="outline" className="text-xs">Admin</Badge>
                                  )}
                                </div>
                                <div className="text-sm text-gray-500">{user.email}</div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <Badge variant="outline" className="capitalize">
                                {user.role === 'provider' ? 'Provider' : 'Non-Provider'}
                              </Badge>
                            </td>
                            <td className="px-6 py-4">
                              {getStatusBadge(user.status)}
                            </td>
                            <td className="px-6 py-4 text-sm text-gray-600">
                              {formatDate(user.lastLogin)}
                            </td>
                            <td className="px-6 py-4">
                              <div className="text-sm">
                                <div className="text-gray-900">{user.loginCount} logins</div>
                                <div className="text-gray-500">{user.documentsAccessed} docs</div>
                              </div>
                            </td>
                            <td className="px-6 py-4">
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
                                  <DropdownMenuItem>
                                    <Activity className="h-4 w-4 mr-2" />
                                    View Activity
                                  </DropdownMenuItem>
                                  {!user.isCompanyAdmin && user.status === 'active' && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem className="text-red-600">
                                        <XCircle className="h-4 w-4 mr-2" />
                                        Revoke Access
                                      </DropdownMenuItem>
                                    </>
                                  )}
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
                    {company.users.map((user: any) => (
                      <Card key={user.id}>
                        <CardContent className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <h4 className="font-semibold flex items-center gap-2">
                                {user.name}
                                {user.isCompanyAdmin && (
                                  <Badge variant="outline" className="text-xs">Admin</Badge>
                                )}
                              </h4>
                              <p className="text-sm text-gray-600">{user.email}</p>
                            </div>
                            {getStatusBadge(user.status)}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>
                              <span className="text-gray-500">Role:</span>
                              <p className="font-medium">{user.role === 'provider' ? 'Provider' : 'Non-Provider'}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Last Login:</span>
                              <p className="font-medium">{formatDate(user.lastLogin)}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Logins:</span>
                              <p className="font-medium">{user.loginCount}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Documents:</span>
                              <p className="font-medium">{user.documentsAccessed}</p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    {company.users.length === 0 && (
                      <div className="text-center py-8 text-gray-500 text-sm">
                        No users have been added to this company yet.
                      </div>
                    )}
                  </div>

                  {/* Desktop empty state */}
                  {company.users.length === 0 && (
                    <div className="hidden lg:block text-center py-12">
                      <Users className="h-10 w-10 text-gray-400 mx-auto mb-3" />
                      <p className="text-gray-600">No users have been added to this company yet.</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Activity Log Tab */}
            <TabsContent value="activity">
              <Card>
                <CardHeader>
                  <CardTitle>Activity Log</CardTitle>
                  <CardDescription>Recent activities from {company.companyName}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center py-12">
                    <Activity className="h-10 w-10 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">No activity to display.</p>
                    <p className="text-sm text-gray-500 mt-1">
                      Company activity will appear here as users log in and access documents.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Company Info Tab */}
            <TabsContent value="info">
              <Card>
                <CardHeader>
                  <CardTitle>Company Information</CardTitle>
                  <CardDescription>Details about {company.companyName}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-700 mb-4">Basic Information</h3>
                      <dl className="space-y-3">
                        <div>
                          <dt className="text-sm text-gray-500">Company ID</dt>
                          <dd className="text-sm font-medium text-gray-900">{company.companyId}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Company Name</dt>
                          <dd className="text-sm font-medium text-gray-900">{company.companyName}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Email Domain</dt>
                          <dd className="text-sm font-medium text-gray-900">{company.companyDomain}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Company Type</dt>
                          <dd className="text-sm font-medium text-gray-900">{getCompanyTypeLabel(company.companyType)}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Status</dt>
                          <dd className="text-sm">{getStatusBadge(company.status)}</dd>
                        </div>
                      </dl>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-gray-700 mb-4">Timeline</h3>
                      <dl className="space-y-3">
                        <div>
                          <dt className="text-sm text-gray-500">Created Date</dt>
                          <dd className="text-sm font-medium text-gray-900">{formatDate(company.createdAt)}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Activated Date</dt>
                          <dd className="text-sm font-medium text-gray-900">{formatDate(company.activatedAt)}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Last Activity</dt>
                          <dd className="text-sm font-medium text-gray-900">{formatDate(company.lastActivityAt)}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-gray-500">Invited By</dt>
                          <dd className="text-sm font-medium text-gray-900">{company.invitedBy}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Security Notice */}
          <Alert className="mt-6">
            <ShieldAlert className="h-4 w-4" />
            <AlertTitle>Company Access</AlertTitle>
            <AlertDescription>
              All users from this company are restricted to the domain <strong>{company.companyDomain}</strong>.
              The company admin can manage users within their organization.
            </AlertDescription>
          </Alert>
        </main>
      </div>
    </div>
  );
}
