'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Building2,
  Mail,
  Phone,
  MapPin,
  Calendar,
  User,
  Users,
  Shield,
  CheckCircle,
  XCircle,
  Clock,
  Activity,
  Link2
} from 'lucide-react';
import { toast } from 'sonner';

import { BrandLoader } from '@/components/ui/loader';
interface ClientDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientId: string | null;
}

export default function ClientDetailsModal({ isOpen, onClose, clientId }: ClientDetailsModalProps) {
  const [loading, setLoading] = useState(false);
  const [clientData, setClientData] = useState<any>(null);
  const [externalUsers, setExternalUsers] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('info');

  useEffect(() => {
    if (isOpen && clientId) {
      fetchClientDetails();
    } else {
      // Reset state when modal closes
      setClientData(null);
      setExternalUsers([]);
      setActiveTab('info');
    }
  }, [isOpen, clientId]);

  const fetchClientDetails = async () => {
    if (!clientId) return;

    try {
      setLoading(true);

      // Get CSRF token
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page.');
        return;
      }

      // Fetch client details and external users
      const [clientResponse, usersResponse] = await Promise.all([
        fetch(`/api/admin/clients/details?clientId=${clientId}`, {
          method: 'GET',
          headers: {
            'x-csrf-token': csrfToken,
          },
          credentials: 'include',
        }),
        fetch(`/api/admin/external-users?clientId=${clientId}`, {
          method: 'GET',
          headers: {
            'x-csrf-token': csrfToken,
          },
          credentials: 'include',
        })
      ]);

      if (clientResponse.ok) {
        const clientData = await clientResponse.json();
        setClientData(clientData.client);
      } else {
        toast.error('Failed to fetch client details');
      }

      if (usersResponse.ok) {
        const usersData = await usersResponse.json();
        setExternalUsers(usersData.externalUsers || []);
      } else {
        toast.error('Failed to fetch external users');
      }

    } catch (error) {
      toast.error('Failed to load client details');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800">Active</Badge>;
      case 'inactive':
        return <Badge className="bg-gray-100 text-gray-800">Inactive</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800">Pending Setup</Badge>;
      case 'invited':
        return <Badge className="bg-blue-100 text-blue-800">Invited</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'provider':
        return <Badge className="bg-purple-100 text-purple-800">Provider</Badge>;
      case 'non-provider':
        return <Badge className="bg-gray-100 text-gray-800">Non-Provider</Badge>;
      default:
        return <Badge>{role}</Badge>;
    }
  };

  const formatDate = (date: any) => {
    if (!date) return 'Never';
    try {
      const dateObj = date._seconds
        ? new Date(date._seconds * 1000)
        : (date.toDate ? date.toDate() : new Date(date));
      return dateObj.toLocaleString();
    } catch {
      return 'Invalid Date';
    }
  };

  const formatDateShort = (date: any) => {
    if (!date) return 'Never';
    try {
      const dateObj = date._seconds
        ? new Date(date._seconds * 1000)
        : (date.toDate ? date.toDate() : new Date(date));
      return dateObj.toLocaleDateString();
    } catch {
      return 'Invalid Date';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] w-full max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold flex items-center gap-2">
            <Building2 className="h-6 w-6 text-blue-600" />
            Client Details
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <BrandLoader />
          </div>
        ) : clientData ? (
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="info" className="flex items-center gap-2">
                <Building2 className="h-4 w-4" />
                Client Information
              </TabsTrigger>
              <TabsTrigger value="users" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                User Management ({externalUsers.length})
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Client Information */}
            <TabsContent value="info" className="space-y-4 mt-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Basic Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Basic Information</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-start gap-3">
                      <Building2 className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Practice Name</p>
                        <p className="font-medium">{clientData.name || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Shield className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Practice Type</p>
                        <p className="font-medium">{clientData.type || 'Medical Practice'}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Activity className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Status</p>
                        {getStatusBadge(clientData.status)}
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Mail className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Email Address</p>
                        <p className="font-medium">{clientData.email || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Phone className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Phone Number</p>
                        <p className="font-medium">{clientData.phone || 'N/A'}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <MapPin className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Address</p>
                        <p className="font-medium">{clientData.address || 'N/A'}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Account Activity */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Account Activity</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-start gap-3">
                      <User className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Invited By</p>
                        <p className="font-medium">{clientData.invitedBy || 'Admin'}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Calendar className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Created Date</p>
                        <p className="font-medium">{formatDate(clientData.createdAt)}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Clock className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Last Login</p>
                        <p className="font-medium">{formatDate(clientData.lastLogin)}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Activity className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Total Logins</p>
                        <p className="font-medium">{clientData.loginCount || 0}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Calendar className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">First Login</p>
                        <p className="font-medium">{formatDate(clientData.firstLoginAt)}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Monday.com Integration */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Link2 className="h-5 w-5" />
                    Monday.com Integration
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="flex items-start gap-3">
                      {clientData.mondayIntegration?.isConnected || clientData.mondayConfig?.isConnected ? (
                        <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm text-gray-500">Connection Status</p>
                        <p className="font-medium">
                          {clientData.mondayIntegration?.isConnected || clientData.mondayConfig?.isConnected
                            ? 'Connected'
                            : 'Not Connected'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Activity className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Last Sync</p>
                        <p className="font-medium">
                          {formatDate(
                            clientData.mondayIntegration?.lastSyncAt ||
                            clientData.mondayConfig?.lastConfigUpdate
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Building2 className="h-5 w-5 text-gray-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-gray-500">Workspace ID</p>
                        <p className="font-medium">
                          {clientData.mondayIntegration?.workspaceId || 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab 2: User Management */}
            <TabsContent value="users" className="space-y-4 mt-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">External Users</CardTitle>
                  <CardDescription>
                    Users invited by this client or admin
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {externalUsers.length === 0 ? (
                    <div className="text-center py-12">
                      <Users className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-gray-500">No external users found</p>
                      <p className="text-sm text-gray-400 mt-1">
                        This client hasn't invited any external users yet
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="min-w-[180px]">Name</TableHead>
                            <TableHead className="min-w-[200px]">Email</TableHead>
                            <TableHead className="min-w-[120px]">Role</TableHead>
                            <TableHead className="min-w-[100px]">Status</TableHead>
                            <TableHead className="min-w-[150px]">Invited By</TableHead>
                            <TableHead className="min-w-[120px]">Created</TableHead>
                            <TableHead className="min-w-[80px] text-center">Logins</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {externalUsers.map((user) => (
                            <TableRow key={user.id}>
                              <TableCell className="min-w-[180px]">
                                <div className="flex items-center gap-2">
                                  <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                                    <User className="h-4 w-4 text-blue-600" />
                                  </div>
                                  <span className="font-medium whitespace-nowrap">{user.name || 'N/A'}</span>
                                </div>
                              </TableCell>
                              <TableCell className="min-w-[200px]">{user.email || 'N/A'}</TableCell>
                              <TableCell className="min-w-[120px]">{getRoleBadge(user.role)}</TableCell>
                              <TableCell className="min-w-[100px]">{getStatusBadge(user.status)}</TableCell>
                              <TableCell className="min-w-[150px] text-sm">{user.invitedBy || 'N/A'}</TableCell>
                              <TableCell className="min-w-[120px] text-sm whitespace-nowrap">{formatDateShort(user.createdAt)}</TableCell>
                              <TableCell className="min-w-[80px] text-center">{user.loginCount || 0}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : (
          <div className="text-center py-12">
            <p className="text-gray-500">No client data available</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
