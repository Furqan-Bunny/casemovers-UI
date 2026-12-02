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
import { Switch } from '@/components/ui/switch';
import {
  ClipboardList,
  Search,
  Edit,
  CheckCircle,
  Globe,
  FileText,
  Building2,
  MessageSquare
} from 'lucide-react';

import { BrandLoader } from '@/components/ui/loader';
interface ClientWithFormStatus {
  id: string;
  name: string;
  email: string;
  status: string;
  hasCustomForm: boolean;
  formLanguages: string[];
  lastUpdated: string | null;
  intakeSmsEnabled: boolean;
}

export default function IntakeFormsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [clients, setClients] = useState<ClientWithFormStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch clients with their form configuration status
  useEffect(() => {
    fetchClientsWithFormStatus();
  }, []);

  const fetchClientsWithFormStatus = async () => {
    try {
      setIsLoading(true);

      // Fetch all clients
      const clientsRes = await fetch('/api/admin/clients', {
        credentials: 'include'
      });

      if (!clientsRes.ok) {
        throw new Error('Failed to fetch clients');
      }

      const clientsData = await clientsRes.json();

      // Fetch form configs for all clients
      const formConfigsRes = await fetch('/api/intake/config', {
        credentials: 'include'
      });

      let formConfigs: Record<string, any> = {};
      if (formConfigsRes.ok) {
        const configsData = await formConfigsRes.json();
        // Create a map of clientId -> config
        if (configsData.configs && Array.isArray(configsData.configs)) {
          configsData.configs.forEach((config: any) => {
            formConfigs[config.clientId] = config;
          });
        }
      }

      // Merge clients with form status
      const clientsWithStatus: ClientWithFormStatus[] = (clientsData.clients || []).map((client: any) => {
        const config = formConfigs[client.id];
        return {
          id: client.id,
          name: client.practiceName || client.name || 'Unknown',
          email: client.practiceEmail || client.email || '',
          status: client.status || 'active',
          hasCustomForm: !!config,
          formLanguages: config?.supportedLanguages || ['en'],
          lastUpdated: config?.updatedAt || null,
          intakeSmsEnabled: client.intakeSmsEnabled !== false // Default to true
        };
      });

      setClients(clientsWithStatus);
    } catch (error) {
      console.error('Error fetching clients:', error);
      toast.error('Failed to load clients');
    } finally {
      setIsLoading(false);
    }
  };

  // Filter clients based on search
  const filteredClients = clients.filter(client => {
    const matchesSearch =
      client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      client.email.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  // Navigate to form builder
  const handleEditForm = (clientId: string) => {
    router.push(`/dashboard/admin/intake-forms/${clientId}`);
  };

  // Get CSRF token from cookies
  const getCsrfToken = () => {
    const match = document.cookie.match(/csrf-token=([^;]+)/);
    return match ? match[1] : '';
  };

  // Toggle intake SMS for a client
  const handleToggleSms = async (clientId: string, enabled: boolean) => {
    try {
      const response = await fetch(`/api/admin/clients/${clientId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': getCsrfToken(),
        },
        credentials: 'include',
        body: JSON.stringify({ intakeSmsEnabled: enabled }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update SMS setting');
      }

      // Update local state
      setClients(prev =>
        prev.map(c =>
          c.id === clientId ? { ...c, intakeSmsEnabled: enabled } : c
        )
      );

      toast.success(`Intake SMS ${enabled ? 'enabled' : 'disabled'} for this client`);
    } catch (error: any) {
      console.error('Error updating SMS setting:', error);
      toast.error(error.message || 'Failed to update SMS setting');
    }
  };

  // Format date
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'Never';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return 'Never';
    }
  };

  return (
    <div className="p-6">
      {/* Page Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <ClipboardList className="h-7 w-7 text-[#2B8C82]" />
                Intake Form Management
              </h1>
              <p className="text-gray-600 mt-1">
                Configure patient intake forms for each client
              </p>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Total Clients</p>
                    <p className="text-2xl font-bold text-gray-900">{clients.length}</p>
                  </div>
                  <Building2 className="h-8 w-8 text-gray-400" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Custom Forms</p>
                    <p className="text-2xl font-bold text-[#2B8C82]">
                      {clients.filter(c => c.hasCustomForm).length}
                    </p>
                  </div>
                  <FileText className="h-8 w-8 text-[#2B8C82]" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">Using Default</p>
                    <p className="text-2xl font-bold text-gray-600">
                      {clients.filter(c => !c.hasCustomForm).length}
                    </p>
                  </div>
                  <ClipboardList className="h-8 w-8 text-gray-400" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">SMS Enabled</p>
                    <p className="text-2xl font-bold text-blue-600">
                      {clients.filter(c => c.intakeSmsEnabled).length}
                    </p>
                  </div>
                  <MessageSquare className="h-8 w-8 text-blue-500" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Content Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Client Intake Forms</CardTitle>
                  <CardDescription>
                    Click on a client to configure their patient intake form
                  </CardDescription>
                </div>

                {/* Search */}
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search clients..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent>
              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <BrandLoader label="Loading clients" />
                </div>
              ) : filteredClients.length === 0 ? (
                <div className="text-center py-12">
                  <ClipboardList className="h-12 w-12 mx-auto text-gray-300 mb-4" />
                  <p className="text-gray-500">
                    {searchQuery ? 'No clients found matching your search' : 'No clients found'}
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Client Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Form Status</TableHead>
                      <TableHead>Languages</TableHead>
                      <TableHead>Intake SMS</TableHead>
                      <TableHead>Last Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredClients.map((client) => (
                      <TableRow
                        key={client.id}
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => handleEditForm(client.id)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Building2 className="h-4 w-4 text-gray-400" />
                            <span className="font-medium">{client.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-gray-500">
                          {client.email || '-'}
                        </TableCell>
                        <TableCell>
                          {client.hasCustomForm ? (
                            <Badge className="bg-[#2B8C82] hover:bg-[#2B8C82]/90">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              Custom Form
                            </Badge>
                          ) : (
                            <Badge variant="secondary">
                              <FileText className="h-3 w-3 mr-1" />
                              Default Form
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Globe className="h-3 w-3 text-gray-400" />
                            <span className="text-sm text-gray-600">
                              {client.formLanguages.length} {client.formLanguages.length === 1 ? 'language' : 'languages'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div
                            className="flex items-center gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Switch
                              checked={client.intakeSmsEnabled}
                              onCheckedChange={(checked) => handleToggleSms(client.id, checked)}
                            />
                            <span className={`text-xs ${client.intakeSmsEnabled ? 'text-green-600' : 'text-gray-400'}`}>
                              {client.intakeSmsEnabled ? 'On' : 'Off'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-gray-500">
                          {formatDate(client.lastUpdated)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEditForm(client.id);
                            }}
                          >
                            <Edit className="h-4 w-4 mr-1" />
                            Configure
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
      </Card>
    </div>
  );
}
