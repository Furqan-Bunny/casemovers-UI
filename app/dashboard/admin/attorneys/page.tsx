'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Briefcase,
  UserPlus,
  CheckCircle,
  XCircle,
  Mail,
  Search,
  MoreVertical,
  Eye,
  ShieldAlert,
  AlertCircle,
  Send,
  Building2,
  Hospital
} from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

import { Loader, BrandLoader } from '@/components/ui/loader';
interface Attorney {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  lawFirmName?: string;
  lawFirmId?: string;
  clientName?: string;
  clientId?: string;
  clients?: { clientId: string; clientName: string }[];
  lastLogin?: any;
  createdAt?: any;
  isCompanyAdmin?: boolean;
}

interface LawFirm {
  id: string;
  companyId: string;
  companyName: string;
  clientId?: string;
  clientName?: string;
  status: string;
}

interface Client {
  id: string;
  name: string;
  email: string;
  status: string;
}


export default function AdminAttorneysPage() {
  const { user } = useAuth();
  const [attorneys, setAttorneys] = useState<Attorney[]>([]);
  const [lawFirms, setLawFirms] = useState<LawFirm[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddAttorneyModalOpen, setIsAddAttorneyModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const [addAttorneyForm, setAddAttorneyForm] = useState({
    name: '',
    email: '',
    lawFirmId: '',
    clientIds: [] as string[]
  });

  // Add Client modal state
  const [addClientAttorney, setAddClientAttorney] = useState<Attorney | null>(null);
  const [addClientId, setAddClientId] = useState('');
  const [isAddingClient, setIsAddingClient] = useState(false);

  // Fetch attorneys, law firms, and clients
  useEffect(() => {
    fetchAttorneys();
    fetchLawFirms();
    fetchClients();
  }, []);

  const fetchAttorneys = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/attorneys', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        setAttorneys(data.attorneys || []);
      }
    } catch (error) {
      console.error('Error fetching attorneys:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchLawFirms = async () => {
    try {
      const response = await fetch('/api/admin/law-firms', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Law firms fetched:', data.lawFirms);
        setLawFirms(data.lawFirms || []);
      } else {
        const errorData = await response.json();
        console.error('Failed to fetch law firms:', errorData);
      }
    } catch (error) {
      console.error('Error fetching law firms:', error);
    }
  };

  const fetchClients = async () => {
    try {
      const response = await fetch('/api/admin/clients', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        console.log('Clients fetched:', data.clients);
        setClients(data.clients || []);
      } else {
        const errorData = await response.json();
        console.error('Failed to fetch clients:', errorData);
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
    }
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

  const filteredAttorneys = attorneys.filter(attorney =>
    attorney.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    attorney.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (attorney.lawFirmName && attorney.lawFirmName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const stats = {
    total: attorneys.length,
    active: attorneys.filter(a => a.status === 'active').length,
    pending: attorneys.filter(a => a.status === 'pending').length,
    revoked: attorneys.filter(a => a.status === 'revoked').length
  };

  const handleAddAttorney = async () => {
    // Validation
    if (!addAttorneyForm.name || !addAttorneyForm.email) {
      setErrorMessage('Please fill in all required fields');
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(addAttorneyForm.email)) {
      setErrorMessage('Please enter a valid email address');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      // Get CSRF token
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/attorneys/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify(addAttorneyForm)
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(data.message || 'Attorney invitation sent successfully!');
        setIsAddAttorneyModalOpen(false);

        // Reset form
        setAddAttorneyForm({
          name: '',
          email: '',
          lawFirmId: '',
          clientIds: []
        });

        // Refresh attorneys list
        fetchAttorneys();

        // Clear success message after 5 seconds
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to send invitation');
      }
    } catch (error) {
      console.error('Error inviting attorney:', error);
      setErrorMessage('Failed to send invitation. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokeAttorney = async (attorneyId: string, attorneyName: string) => {
    if (!confirm(`Are you sure you want to revoke access for ${attorneyName}?`)) {
      return;
    }

    try {
      const response = await fetch('/api/admin/attorneys/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ attorneyId })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(`Access revoked for ${attorneyName}`);
        fetchAttorneys();
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to revoke access');
        setTimeout(() => setErrorMessage(''), 5000);
      }
    } catch (error) {
      console.error('Error revoking attorney:', error);
      setErrorMessage('Failed to revoke access. Please try again.');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleRestoreAttorney = async (attorneyId: string, attorneyName: string) => {
    try {
      const response = await fetch('/api/admin/attorneys/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ attorneyId })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(`Access restored for ${attorneyName}`);
        fetchAttorneys();
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to restore access');
        setTimeout(() => setErrorMessage(''), 5000);
      }
    } catch (error) {
      console.error('Error restoring attorney:', error);
      setErrorMessage('Failed to restore access. Please try again.');
      setTimeout(() => setErrorMessage(''), 5000);
    }
  };

  const handleAddClientToAttorney = async () => {
    if (!addClientAttorney || !addClientId) {
      setErrorMessage('Please select a client');
      return;
    }

    setIsAddingClient(true);
    setErrorMessage('');

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/attorneys/add-client', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          attorneyId: addClientAttorney.id,
          clientId: addClientId
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccessMessage(data.message || 'Client added successfully!');
        setAddClientAttorney(null);
        setAddClientId('');
        fetchAttorneys();
        setTimeout(() => setSuccessMessage(''), 5000);
      } else {
        setErrorMessage(data.error || 'Failed to add client');
      }
    } catch (error) {
      console.error('Error adding client to attorney:', error);
      setErrorMessage('Failed to add client. Please try again.');
    } finally {
      setIsAddingClient(false);
    }
  };

  return (
    <div className="p-4 md:p-6">
      {/* Success Message */}
      {successMessage && (
        <Alert className="mb-6 bg-green-50 border-green-200">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">{successMessage}</AlertDescription>
        </Alert>
      )}

      {/* Page Header */}
      <div className="mb-6 md:mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Attorney Management</h1>
        <p className="text-gray-600">Manage attorneys across all practices and law firms</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Attorneys</CardTitle>
            <Briefcase className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground">All attorneys</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Attorneys</CardTitle>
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

      {/* Attorneys Management Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <CardTitle>Attorneys</CardTitle>
              <CardDescription>Manage attorney accounts and invitations</CardDescription>
            </div>
            <Dialog open={isAddAttorneyModalOpen} onOpenChange={setIsAddAttorneyModalOpen}>
              <DialogTrigger asChild>
                <Button className="w-full lg:w-auto">
                  <UserPlus className="h-4 w-4 mr-2" />
                  Add Attorney
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Add Attorney</DialogTitle>
                  <DialogDescription>
                    Invite a new attorney to the platform. They will receive an email with login credentials.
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

                  <div className="grid gap-2">
                    <Label htmlFor="attorneyName">Full Name <span className="text-red-500">*</span></Label>
                    <Input
                      id="attorneyName"
                      placeholder="John Doe"
                      value={addAttorneyForm.name}
                      onChange={(e) => setAddAttorneyForm({...addAttorneyForm, name: e.target.value})}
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
                        value={addAttorneyForm.email}
                        onChange={(e) => setAddAttorneyForm({...addAttorneyForm, email: e.target.value.toLowerCase()})}
                      />
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="lawFirm">Law Firm (Optional)</Label>
                    <Select
                      value={addAttorneyForm.lawFirmId}
                      onValueChange={(value) => setAddAttorneyForm({...addAttorneyForm, lawFirmId: value})}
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

                  <div className="grid gap-2">
                    <Label>Medical Practices (Optional)</Label>
                    <div className="border rounded-md p-3 max-h-48 overflow-y-auto space-y-2">
                      {clients.filter(c => c.status === 'active').length === 0 ? (
                        <p className="text-sm text-gray-500">No active medical practices available</p>
                      ) : (
                        clients.filter(c => c.status === 'active').map((client) => (
                          <label key={client.id} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded">
                            <input
                              type="checkbox"
                              checked={addAttorneyForm.clientIds.includes(client.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setAddAttorneyForm({
                                    ...addAttorneyForm,
                                    clientIds: [...addAttorneyForm.clientIds, client.id]
                                  });
                                } else {
                                  setAddAttorneyForm({
                                    ...addAttorneyForm,
                                    clientIds: addAttorneyForm.clientIds.filter(id => id !== client.id)
                                  });
                                }
                              }}
                              className="rounded border-gray-300"
                            />
                            <span className="text-sm">{client.name}</span>
                          </label>
                        ))
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Select one or more medical practices. Attorney will see cases from all selected practices.
                    </p>
                    {addAttorneyForm.clientIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {addAttorneyForm.clientIds.map(clientId => {
                          const client = clients.find(c => c.id === clientId);
                          return client ? (
                            <Badge key={clientId} variant="secondary" className="text-xs">
                              {client.name}
                            </Badge>
                          ) : null;
                        })}
                      </div>
                    )}
                  </div>

                  {/* Info Box */}
                  <Alert>
                    <ShieldAlert className="h-4 w-4" />
                    <AlertTitle>What happens next?</AlertTitle>
                    <AlertDescription className="text-xs mt-1">
                      The attorney will receive an email with a temporary password. They must change it on first login.
                    </AlertDescription>
                  </Alert>
                </div>

                <DialogFooter>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsAddAttorneyModalOpen(false);
                      setErrorMessage('');
                    }}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleAddAttorney}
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
                placeholder="Search by name, email, or law firm..."
                className="pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-md border">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Attorney</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Law Firm</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Last Login</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <BrandLoader />
                    </td>
                  </tr>
                ) : filteredAttorneys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                      No attorneys found
                    </td>
                  </tr>
                ) : (
                  filteredAttorneys.map((attorney, index) => (
                    <tr key={attorney.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-medium text-gray-900">{attorney.name}</div>
                          <div className="text-sm text-gray-500">{attorney.email}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {attorney.lawFirmName ? (
                            <>
                              <Building2 className="h-4 w-4 text-gray-400" />
                              <span className="text-sm text-gray-900">{attorney.lawFirmName}</span>
                            </>
                          ) : (
                            <span className="text-sm text-gray-500 italic">Solo Attorney</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {attorney.clients && attorney.clients.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {attorney.clients.slice(0, 2).map((client: any, idx: number) => (
                              <Badge key={idx} variant="outline" className="text-xs">
                                {client.clientName || 'No client assigned'}
                              </Badge>
                            ))}
                            {attorney.clients.length > 2 && (
                              <Badge variant="secondary" className="text-xs">
                                +{attorney.clients.length - 2}
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-gray-500">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(attorney.status)}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        {attorney.lastLogin
                          ? new Date(attorney.lastLogin._seconds * 1000).toLocaleDateString()
                          : 'Never'}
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
                              View Activity
                            </DropdownMenuItem>
                            {attorney.status !== 'revoked' && (
                              <DropdownMenuItem onClick={() => {
                                setAddClientAttorney(attorney);
                                setAddClientId('');
                                setErrorMessage('');
                              }}>
                                <Hospital className="h-4 w-4 mr-2" />
                                Add Client
                              </DropdownMenuItem>
                            )}
                            {attorney.status === 'active' && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-red-600"
                                  onClick={() => handleRevokeAttorney(attorney.id, attorney.name)}
                                >
                                  <XCircle className="h-4 w-4 mr-2" />
                                  Revoke Access
                                </DropdownMenuItem>
                              </>
                            )}
                            {attorney.status === 'revoked' && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-green-600"
                                  onClick={() => handleRestoreAttorney(attorney.id, attorney.name)}
                                >
                                  <CheckCircle className="h-4 w-4 mr-2" />
                                  Restore Access
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="lg:hidden space-y-4">
            {loading ? (
              <div className="flex justify-center py-12">
                <BrandLoader />
              </div>
            ) : filteredAttorneys.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                No attorneys found
              </div>
            ) : (
              filteredAttorneys.map((attorney) => (
                <Card key={attorney.id}>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="font-semibold">{attorney.name}</h4>
                        <p className="text-sm text-gray-600">{attorney.email}</p>
                        {attorney.lawFirmName && (
                          <div className="flex items-center gap-1 mt-1">
                            <Building2 className="h-3 w-3 text-gray-400" />
                            <span className="text-xs text-gray-500">{attorney.lawFirmName}</span>
                          </div>
                        )}
                      </div>
                      {getStatusBadge(attorney.status)}
                    </div>
                    <div className="text-sm">
                      <span className="text-gray-500">Last Login:</span>
                      <p className="font-medium">
                        {attorney.lastLogin
                          ? new Date(attorney.lastLogin._seconds * 1000).toLocaleDateString()
                          : 'Never'}
                      </p>
                    </div>
                    <div className="mt-3 pt-3 border-t">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => attorney.status === 'active'
                          ? handleRevokeAttorney(attorney.id, attorney.name)
                          : handleRestoreAttorney(attorney.id, attorney.name)}
                      >
                        {attorney.status === 'active' ? (
                          <>
                            <XCircle className="h-4 w-4 mr-1" />
                            Revoke Access
                          </>
                        ) : (
                          <>
                            <CheckCircle className="h-4 w-4 mr-1" />
                            Restore Access
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Add Client Modal */}
      <Dialog open={!!addClientAttorney} onOpenChange={(open) => {
        if (!open) {
          setAddClientAttorney(null);
          setAddClientId('');
          setErrorMessage('');
        }
      }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Add Client to Attorney</DialogTitle>
            <DialogDescription>
              Grant {addClientAttorney?.name} access to an additional medical practice
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            <div className="grid gap-2">
              <Label>Attorney</Label>
              <div className="flex items-center gap-2 p-2 bg-gray-50 rounded-md">
                <Briefcase className="h-4 w-4 text-gray-400" />
                <div>
                  <span className="text-sm font-medium">{addClientAttorney?.name}</span>
                  <span className="text-xs text-gray-500 ml-2">{addClientAttorney?.email}</span>
                </div>
              </div>
            </div>

            {addClientAttorney?.clients && addClientAttorney.clients.length > 0 && (
              <div className="grid gap-2">
                <Label>Current Clients</Label>
                <div className="flex flex-wrap gap-1">
                  {addClientAttorney.clients.map((c: any, idx: number) => (
                    <Badge key={idx} variant="secondary" className="text-xs">
                      {c.clientName}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="addClientSelect">Select Medical Practice <span className="text-red-500">*</span></Label>
              <Select value={addClientId} onValueChange={setAddClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a medical practice" />
                </SelectTrigger>
                <SelectContent>
                  {clients
                    .filter(client => {
                      const assignedIds = (addClientAttorney?.clients || []).map((c: any) => c.clientId);
                      return client.status === 'active' && !assignedIds.includes(client.id);
                    })
                    .map((client) => (
                      <SelectItem key={client.id} value={client.id}>
                        <div className="flex items-center gap-2">
                          <Hospital className="h-4 w-4" />
                          {client.name}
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
                setAddClientAttorney(null);
                setAddClientId('');
                setErrorMessage('');
              }}
              disabled={isAddingClient}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAddClientToAttorney}
              disabled={isAddingClient || !addClientId}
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

      {/* Info Alert */}
      <Alert className="mt-6">
        <ShieldAlert className="h-4 w-4" />
        <AlertTitle>Attorney Management</AlertTitle>
        <AlertDescription>
          Attorneys can be associated with law firms or work as solo practitioners.
          All attorney activities are logged for security and compliance.
        </AlertDescription>
      </Alert>
    </div>
  );
}
