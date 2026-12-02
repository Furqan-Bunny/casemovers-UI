'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  Building2,
  Plus,
  Search,
  Filter,
  MoreVertical,
  Edit,
  Users,
  Link2,
  Eye,
  Settings,
  Mail,
  Phone,
  MapPin,
  Calendar,
  CheckCircle,
  XCircle,
  Clock,
  Shield,
  Smartphone
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import ClientDetailsModal from '@/components/modals/ClientDetailsModal';

import { Loader } from '@/components/ui/loader';
export default function ClientsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeactivateDialogOpen, setIsDeactivateDialogOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState<any>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  // 2FA Modal state
  const [is2FAModalOpen, setIs2FAModalOpen] = useState(false);
  const [selected2FAClient, setSelected2FAClient] = useState<{
    id: string;
    name: string;
    email: string;
    phone?: string;
    mfaEnabled?: boolean;
  } | null>(null);
  const [mfaPhoneInput, setMfaPhoneInput] = useState('');
  const [is2FASubmitting, setIs2FASubmitting] = useState(false);

  // EMR options
  const emrOptions = [
    'Athenahealth (Athena)',
    'AdvancedMD',
    'DrChrono',
    'Kareo / Tebra',
    'Epic',
    'Cerner / Oracle Health',
    'eClinicalWorks (eCW)',
    'NextGen Healthcare',
    'Allscripts / Veradigm',
    'Practice Fusion',
    'Amazing Charts',
    'Greenway Health (Intergy / Prime Suite)',
    'RXNT',
    'CharmHealth',
    'CareCloud',
    'ModMed (Modernizing Medicine)',
    'Office Ally',
    'PrognoCIS',
    'Meditech',
    'OpenEMR',
    'Other'
  ];

  // Specialty options
  const specialtyOptions = [
    'Orthopedics',
    'Pain Management',
    'Neurology',
    'Physical Medicine & Rehabilitation (PM&R)',
    'Physical Therapy',
    'Imaging / Radiology',
    'Primary Care',
    'Sports Medicine',
    'Rheumatology',
    'Spine Surgery',
    'Neurosurgery',
    'Chiropractic',
    'Occupational Therapy',
    'Podiatry',
    'Cardiology',
    'General Surgery',
    'Psychiatry',
    'Pediatrics',
    'OB/GYN',
    'Dermatology'
  ];

  // Form state
  const [formData, setFormData] = useState({
    practiceName: '',
    practiceType: '',
    practiceEmail: '',
    contactPhone: '',
    website: '',
    emr: '',
    specialties: [] as string[],
    address: ''
  });
  const [customClientType, setCustomClientType] = useState('');
  const [isSpecialtyDropdownOpen, setIsSpecialtyDropdownOpen] = useState(false);

  // Fetch clients from database
  useEffect(() => {
    fetchClients();
  }, []);

  const fetchClients = async () => {
    try {
      setIsLoading(true);
      
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page.');
        setIsLoading(false);
        return;
      }

      // Fetch invitations/clients from the API
      const response = await fetch('/api/admin/clients/invite', {
        method: 'GET',
        headers: {
          'x-csrf-token': csrfToken,
        },
        credentials: 'include',
      });

      if (response.ok) {
        const data = await response.json();
        
        // Transform client data
        
        // Transform the client data to match the display format
        const transformedClients = data.clients?.map((client: any) => ({
          id: client.id,
          name: client.name || 'Unknown Practice',
          type: client.type || 'Medical Practice',
          status: client.status === 'active' ? 'active' : client.status === 'invited' ? 'pending' : client.status === 'pending' ? 'pending' : 'inactive',
          users: 0, // This would need to be fetched from users collection
          patients: 0, // This would need to be fetched from actual patient data
          contact: {
            name: client.name || '',
            email: client.email || '',
            phone: client.phone || ''
          },
          address: client.address || '',
          // MFA fields
          mfaEnabled: client.mfaEnabled || false,
          mfaPhone: client.mfaPhone || client.phone || '',
          // Check mondayConfig for actual connection status
          mondayStatus: !client.mondayConfig?.hasApiKey ? 'disconnected' :
                       (client.mondayConfig?.selectedBoards?.length > 0) ||
                       (Object.keys(client.mondayConfig?.boards || {}).some(key => client.mondayConfig.boards[key])) ?
                       'connected' : 'pending',
          lastSync: client.mondayConfig?.lastConfigUpdate ?
            new Date(client.mondayConfig.lastConfigUpdate._seconds ?
              client.mondayConfig.lastConfigUpdate._seconds * 1000 :
              client.mondayConfig.lastConfigUpdate).toLocaleString() :
            'Never',
          createdAt: client.createdAt ?
            (client.createdAt._seconds ?
              new Date(client.createdAt._seconds * 1000) :
              (client.createdAt.toDate ?
                client.createdAt.toDate() :
                new Date(client.createdAt))) :
            new Date()
        })) || [];
        
        setClients(transformedClients);
      } else {
        toast.error('Failed to fetch clients');
      }
    } catch (error) {
      // Error handled by toast
      toast.error('Failed to load clients');
    } finally {
      setIsLoading(false);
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
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getMondayStatusIcon = (status: string) => {
    switch (status) {
      case 'connected':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      case 'disconnected':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return null;
    }
  };

  const filteredClients = clients.filter(client => {
    const matchesSearch = client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         client.contact.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterStatus === 'all' || client.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleClientClick = (clientId: string) => {
    setSelectedClientId(clientId);
    setIsDetailsModalOpen(true);
  };

  const handleDeactivateClient = async () => {
    if (!selectedClient) return;

    setIsUpdatingStatus(true);

    try {
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page and try again.');
        setIsUpdatingStatus(false);
        return;
      }

      const response = await fetch('/api/admin/clients/status', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selectedClient.id,
          action: 'deactivate'
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        toast.success('Client account has been deactivated successfully');
        setIsDeactivateDialogOpen(false);
        setSelectedClient(null);
        // Refresh the clients list
        fetchClients();
      } else {
        toast.error(data.error || 'Failed to deactivate client');
      }
    } catch (error) {
      toast.error('Failed to deactivate client. Please try again.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReactivateClient = async (client: any) => {
    setIsUpdatingStatus(true);

    try {
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page and try again.');
        setIsUpdatingStatus(false);
        return;
      }

      const response = await fetch('/api/admin/clients/status', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: client.id,
          action: 'activate'
        }),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        if (data.emailSent) {
          toast.success('Client account has been reactivated and notification email sent');
        } else {
          toast.success('Client account has been reactivated (email notification failed)');
        }
        // Refresh the clients list
        fetchClients();
      } else {
        toast.error(data.error || 'Failed to reactivate client');
      }
    } catch (error) {
      toast.error('Failed to reactivate client. Please try again.');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Handle opening 2FA modal for client
  const handleOpen2FAModal = (client: any) => {
    setSelected2FAClient({
      id: client.id,
      name: client.name,
      email: client.contact?.email || '',
      phone: client.contact?.phone || '',
      mfaEnabled: client.mfaEnabled
    });
    setMfaPhoneInput(client.contact?.phone || '');
    setIs2FAModalOpen(true);
  };

  // Handle enabling/disabling 2FA for a client
  const handleEnable2FA = async (action: 'enable' | 'disable' = 'enable') => {
    if (!selected2FAClient) return;

    // Validate phone number when enabling
    if (action === 'enable' && (!mfaPhoneInput || mfaPhoneInput.length < 10)) {
      toast.error('Please enter a valid phone number');
      return;
    }

    setIs2FASubmitting(true);

    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/clients/enable-mfa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: selected2FAClient.id,
          phoneNumber: action === 'enable' ? mfaPhoneInput : null,
          action: action
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update 2FA settings');
      }

      setIs2FAModalOpen(false);
      setSelected2FAClient(null);
      setMfaPhoneInput('');

      const actionText = action === 'enable' ? 'enabled' : 'disabled';
      toast.success(`2FA has been ${actionText} for ${selected2FAClient.name}${action === 'enable' ? '. They will receive SMS verification on their next login.' : '.'}`);

      // Refresh clients data
      fetchClients();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update 2FA settings');
    } finally {
      setIs2FASubmitting(false);
    }
  };

  const handleSubmit = async () => {
    // Validate required fields
    if (!formData.practiceName || !formData.practiceEmail) {
      toast.error('Please fill in all required fields');
      return;
    }

    // Validate client type
    if (!formData.practiceType) {
      toast.error('Please select a client type');
      return;
    }

    // Validate custom type if Other is selected
    if (formData.practiceType === 'Other' && !customClientType.trim()) {
      toast.error('Please specify the client type');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.practiceEmail)) {
      toast.error('Please enter a valid email address');
      return;
    }

    setIsSubmitting(true);

    try {
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      if (!csrfToken) {
        toast.error('Session expired. Please refresh the page and try again.');
        setIsSubmitting(false);
        return;
      }

      // Prepare form data - use custom type if "Other" is selected
      const submitData = {
        ...formData,
        practiceType: formData.practiceType === 'Other' ? customClientType.trim() : formData.practiceType
      };

      const response = await fetch('/api/admin/clients/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken, // Include CSRF token in header
        },
        credentials: 'include', // Include cookies
        body: JSON.stringify(submitData),
      });

      const data = await response.json();

      if (response.ok && data.success) {
        // Show appropriate message based on email status
        if (data.emailSent) {
          toast.success('Client invitation sent successfully!');
        } else {
          toast.warning('Client created but email failed to send. Check console for credentials.', {
            duration: 10000,
          });
        }
        
        // Show credentials when email fails or in dev mode
        if (data.credentials) {
          // Credentials available for development
          
          // Show detailed info when email fails
          if (!data.emailSent) {
            toast.info(
              `Login credentials:\nEmail: ${data.credentials.email}\nPassword: Check console`,
              {
                duration: 15000,
              }
            );
          } else {
            toast.info(`Test credentials logged to console`, {
              duration: 5000,
            });
          }
        }
        
        // Reset form and close modal
        setFormData({
          practiceName: '',
          practiceType: '',
          practiceEmail: '',
          contactPhone: '',
          website: '',
          emr: '',
          specialties: [],
          address: ''
        });
        setCustomClientType('');
        setIsAddClientOpen(false);
        
        // Refresh the clients list
        fetchClients();
      } else {
        toast.error(data.error || 'Failed to send invitation');
      }
    } catch (error) {
      // Error handled by toast
      toast.error('Failed to send invitation. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Clients Management</h1>
        <p className="text-gray-600">Manage medical practices and their configurations</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Clients</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clients.length}</div>
            <p className="text-xs text-muted-foreground">
              {clients.filter(c => c.status === 'active').length} active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {clients.reduce((sum, c) => sum + c.users, 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              Across all clients
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {clients.reduce((sum, c) => sum + c.patients, 0).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground">
              Being managed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Connected Boards</CardTitle>
            <Link2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {clients.filter(c => c.mondayStatus === 'connected').length}
            </div>
            <p className="text-xs text-muted-foreground">
              Monday.com integrations
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Actions Bar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search clients by name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[180px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Clients</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="pending">Pending Setup</SelectItem>
          </SelectContent>
        </Select>
        <Dialog open={isAddClientOpen} onOpenChange={setIsAddClientOpen}>
          <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-700">
              <Plus className="h-4 w-4 mr-2" />
              Add Client
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Add New Client</DialogTitle>
              <DialogDescription>
                Add a new medical practice to the system
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="name">Practice Name *</Label>
                  <Input 
                    id="name" 
                    placeholder="Enter practice name" 
                    value={formData.practiceName}
                    onChange={(e) => handleInputChange('practiceName', e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="type">Client Type *</Label>
                  <Select
                    value={formData.practiceType}
                    onValueChange={(value) => {
                      handleInputChange('practiceType', value);
                      if (value !== 'Other') {
                        setCustomClientType('');
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Medical Practice">Medical Practice</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {formData.practiceType === 'Other' && (
                <div>
                  <Label htmlFor="customType">Specify the client type *</Label>
                  <Input
                    id="customType"
                    placeholder="Enter client type"
                    value={customClientType}
                    onChange={(e) => setCustomClientType(e.target.value)}
                    required
                  />
                </div>
              )}
              <div>
                <Label htmlFor="practice_email">Practice Email *</Label>
                <Input 
                  id="practice_email" 
                  type="email" 
                  placeholder="admin@practice.com" 
                  value={formData.practiceEmail}
                  onChange={(e) => handleInputChange('practiceEmail', e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="(555) 123-4567"
                    value={formData.contactPhone}
                    onChange={(e) => handleInputChange('contactPhone', e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="website">Website</Label>
                  <Input
                    id="website"
                    type="url"
                    placeholder="https://www.example.com"
                    value={formData.website}
                    onChange={(e) => handleInputChange('website', e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="emr">EMR System</Label>
                  <Select
                    value={formData.emr}
                    onValueChange={(value) => handleInputChange('emr', value)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select EMR" />
                    </SelectTrigger>
                    <SelectContent>
                      {emrOptions.map((emr) => (
                        <SelectItem key={emr} value={emr}>{emr}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Specialties</Label>
                  <div className="relative">
                    <div
                      className="flex min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm cursor-pointer"
                      onClick={() => setIsSpecialtyDropdownOpen(!isSpecialtyDropdownOpen)}
                    >
                      {formData.specialties.length === 0 ? (
                        <span className="text-muted-foreground">Select specialties</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {formData.specialties.slice(0, 2).map((spec) => (
                            <Badge key={spec} variant="secondary" className="text-xs">
                              {spec}
                            </Badge>
                          ))}
                          {formData.specialties.length > 2 && (
                            <Badge variant="secondary" className="text-xs">
                              +{formData.specialties.length - 2} more
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>
                    {isSpecialtyDropdownOpen && (
                      <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-lg max-h-60 overflow-auto">
                        {specialtyOptions.map((specialty) => (
                          <div
                            key={specialty}
                            className="flex items-center px-3 py-2 hover:bg-accent cursor-pointer"
                            onClick={() => {
                              const newSpecialties = formData.specialties.includes(specialty)
                                ? formData.specialties.filter(s => s !== specialty)
                                : [...formData.specialties, specialty];
                              setFormData(prev => ({ ...prev, specialties: newSpecialties }));
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={formData.specialties.includes(specialty)}
                              onChange={() => {}}
                              className="mr-2 h-4 w-4"
                            />
                            <span className="text-sm">{specialty}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <Label htmlFor="address">Address</Label>
                <Textarea
                  id="address"
                  placeholder="Enter full address"
                  value={formData.address}
                  onChange={(e) => handleInputChange('address', e.target.value)}
                />
              </div>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-sm text-blue-700">
                  ℹ️ An invitation email will be sent to the practice email with login credentials.
                  The client will be required to change their password on first login.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button 
                variant="outline" 
                onClick={() => setIsAddClientOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button 
                className="bg-blue-600 hover:bg-blue-700"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Sending...' : 'Add Client & Send Invitation'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Clients Table */}
      <Card>
        <CardHeader>
          <CardTitle>All Clients</CardTitle>
          <CardDescription>
            Manage your medical practice clients and their configurations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Practice Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Monday.com</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>2FA</TableHead>
                <TableHead>Created</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex items-center justify-center gap-2">
                      <Loader className="h-4 w-4 text-gray-900" />
                      Loading clients...
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredClients.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No clients found
                  </TableCell>
                </TableRow>
              ) : (
                filteredClients.map((client) => (
                <TableRow
                  key={client.id}
                  className="cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() => handleClientClick(client.id)}
                >
                  <TableCell>
                    <div>
                      <div className="font-medium">{client.name}</div>
                      <div className="text-sm text-gray-500">{client.type}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div>
                      <div className="text-sm">{client.contact.name}</div>
                      <div className="text-sm text-gray-500">{client.contact.email}</div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getMondayStatusIcon(client.mondayStatus)}
                      <div>
                        <div className="text-sm capitalize">{client.mondayStatus}</div>
                        <div className="text-xs text-gray-500">
                          {client.mondayStatus === 'disconnected' ? 'Not Configured' : client.lastSync}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{getStatusBadge(client.status)}</TableCell>
                  <TableCell>
                    {client.mfaEnabled ? (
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
                  </TableCell>
                  <TableCell>
                    <div className="text-sm text-gray-500">
                      {new Date(client.createdAt).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={() => router.push(`/dashboard/admin/clients/${client.id}/settings`)}
                        >
                          <Settings className="h-4 w-4 mr-2" />
                          Dashboard Settings
                        </DropdownMenuItem>
                        {client.status === 'active' && (
                          <DropdownMenuItem
                            className="text-teal-600"
                            onClick={() => handleOpen2FAModal(client)}
                          >
                            <Smartphone className="h-4 w-4 mr-2" />
                            {client.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {client.status === 'inactive' ? (
                          <DropdownMenuItem
                            className="text-green-600"
                            onClick={() => handleReactivateClient(client)}
                            disabled={isUpdatingStatus}
                          >
                            Reactivate Client
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            className="text-red-600"
                            onClick={() => {
                              setSelectedClient(client);
                              setIsDeactivateDialogOpen(true);
                            }}
                            disabled={isUpdatingStatus}
                          >
                            Deactivate Client
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Deactivation Confirmation Dialog */}
      <Dialog open={isDeactivateDialogOpen} onOpenChange={setIsDeactivateDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate Client Account</DialogTitle>
            <DialogDescription>
              Are you sure you want to deactivate this client account?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {selectedClient && (
              <div className="space-y-3">
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <p className="text-sm text-amber-700">
                    <strong>Warning:</strong> This will immediately prevent the client from accessing their account.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm">
                    <strong>Practice:</strong> {selectedClient.name}
                  </p>
                  <p className="text-sm">
                    <strong>Email:</strong> {selectedClient.contact.email}
                  </p>
                </div>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <p className="text-sm text-blue-700">
                    ℹ️ The account can be reactivated later if needed. All data will be preserved.
                  </p>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => {
                setIsDeactivateDialogOpen(false);
                setSelectedClient(null);
              }}
              disabled={isUpdatingStatus}
            >
              Cancel
            </Button>
            <Button 
              className="bg-red-600 hover:bg-red-700"
              onClick={handleDeactivateClient}
              disabled={isUpdatingStatus}
            >
              {isUpdatingStatus ? 'Deactivating...' : 'Deactivate Account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Client Details Modal */}
      <ClientDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => {
          setIsDetailsModalOpen(false);
          setSelectedClientId(null);
        }}
        clientId={selectedClientId}
      />

      {/* Enable 2FA Modal for Clients */}
      <Dialog open={is2FAModalOpen} onOpenChange={(open) => {
        setIs2FAModalOpen(open);
        if (!open) {
          setSelected2FAClient(null);
          setMfaPhoneInput('');
        }
      }}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-teal-600" />
              {selected2FAClient?.mfaEnabled ? 'Manage Two-Factor Authentication' : 'Enable Two-Factor Authentication'}
            </DialogTitle>
            <DialogDescription>
              {selected2FAClient?.mfaEnabled
                ? `Manage 2FA settings for ${selected2FAClient?.name}`
                : `Enable SMS verification for ${selected2FAClient?.name}. They will receive a verification code on their phone when logging in.`
              }
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            {/* Client Info */}
            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Building2 className="h-4 w-4 text-gray-500" />
                <span className="font-medium">{selected2FAClient?.name}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <Mail className="h-4 w-4 text-gray-400" />
                <span>{selected2FAClient?.email}</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  Medical Practice
                </Badge>
                {selected2FAClient?.mfaEnabled && (
                  <Badge className="bg-green-100 text-green-700 border-0 text-xs">
                    <CheckCircle className="h-3 w-3 mr-1" />
                    2FA Enabled
                  </Badge>
                )}
              </div>
            </div>

            {/* Phone Number Input */}
            <div className="space-y-2">
              <Label htmlFor="client-mfa-phone" className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Phone Number for SMS Verification
              </Label>
              <Input
                id="client-mfa-phone"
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
                {selected2FAClient?.mfaEnabled
                  ? 'Updating the phone number will require the practice admin to verify with the new number on their next login.'
                  : 'Once enabled, the practice admin will receive a 6-digit SMS code each time they log in from a new device.'
                }
              </AlertDescription>
            </Alert>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIs2FAModalOpen(false);
                setSelected2FAClient(null);
                setMfaPhoneInput('');
              }}
              disabled={is2FASubmitting}
            >
              Cancel
            </Button>
            {selected2FAClient?.mfaEnabled && (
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
                  {selected2FAClient?.mfaEnabled ? 'Updating...' : 'Enabling...'}
                </>
              ) : (
                <>
                  <Shield className="h-4 w-4 mr-2" />
                  {selected2FAClient?.mfaEnabled ? 'Update 2FA' : 'Enable 2FA'}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}