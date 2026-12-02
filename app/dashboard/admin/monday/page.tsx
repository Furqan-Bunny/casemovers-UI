// @ts-nocheck

'use client';

import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { OAuthAppsManager } from '@/components/admin/monday/oauth-apps-manager';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Link2,
  Settings,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Database,
  Copy,
  Eye,
  EyeOff,
  Save,
  Building2,
  FileText,
  Calendar,
  Users,
  MapPin,
  Briefcase,
  ClipboardList,
  Clock,
  Gavel,
  Search,
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// Board type definitions with icons
const BOARD_TYPES = {
  cases: { label: 'Case Management', icon: Briefcase, color: 'blue' },
  appointments: { label: 'Appointments', icon: Calendar, color: 'green' },
  scheduling: { label: 'Scheduling', icon: Clock, color: 'purple' },
  contacts: { label: 'Contact Directory', icon: Users, color: 'orange' },
  companies: { label: 'Company Directory', icon: Building2, color: 'indigo' },
  locations: { label: 'Location Directory', icon: MapPin, color: 'red' },
  orders: { label: 'Orders & Procedures', icon: ClipboardList, color: 'yellow' },
  depositions: { label: 'Deposition Requests', icon: Gavel, color: 'pink' },
  documents: { label: 'Documents', icon: FileText, color: 'gray' },
  custom: { label: 'Custom', icon: Settings, color: 'slate' }
};

interface SelectedBoard {
  boardId: string;
  boardName: string;
  workspace: string;
  itemsCount: number;
  purposes: string[];
  primaryPurpose: string;
  isActive: boolean;
}

export default function MondayConfigPage() {
  const [selectedClient, setSelectedClient] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [availableBoards, setAvailableBoards] = useState<any[]>([]);
  const [fetchingBoards, setFetchingBoards] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [selectedBoards, setSelectedBoards] = useState<SelectedBoard[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [loadingClients, setLoadingClients] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [existingConfig, setExistingConfig] = useState<any>(null);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [loadingApiKey, setLoadingApiKey] = useState(false);
  const [isEditingApiKey, setIsEditingApiKey] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [boardSearch, setBoardSearch] = useState('');
  const [workspaceFilter, setWorkspaceFilter] = useState('all');


  // Fetch CSRF token on mount
  useEffect(() => {
    const token = document.cookie
      .split('; ')
      .find(row => row.startsWith('csrf-token='))
      ?.split('=')[1];


    if (token) {
      setCsrfToken(decodeURIComponent(token));
    }
  }, []);

  // Fetch clients when CSRF token is available
  useEffect(() => {
    if (csrfToken) {
      fetchClients();
    }
  }, [csrfToken]);

  // Fetch configuration when client is selected
  useEffect(() => {
    if (selectedClient && csrfToken) {
      fetchClientConfiguration();
    }
  }, [selectedClient, csrfToken]);

  const fetchClients = async () => {
    if (!csrfToken) return;

    setLoadingClients(true);
    try {
      const response = await fetch('/api/admin/monday/clients', {
        headers: {
          'x-csrf-token': csrfToken
        }
      });

      if (response.ok) {
        const data = await response.json();
        setClients(data.clients);
      } else {
      }
    } catch (error) {
    } finally {
      setLoadingClients(false);
    }
  };

  const fetchClientConfiguration = async () => {
    if (!csrfToken) return;

    // Show loading state immediately
    setLoadingApiKey(true);
    setApiKeyInput(''); // Clear previous key to show loading
    setSelectedBoards([]); // Clear previous boards
    setAvailableBoards([]); // Clear previous boards list

    try {
      // Small delay to ensure loading state is visible
      await new Promise(resolve => setTimeout(resolve, 300));

      const response = await fetch(`/api/admin/monday/configuration?clientId=${selectedClient}`, {
        headers: {
          'x-csrf-token': csrfToken
        }
      });

      if (response.ok) {
        const data = await response.json();
        setExistingConfig(data);

        // Load selected boards if they exist
        if (data.selectedBoards && data.selectedBoards.length > 0) {
          setSelectedBoards(data.selectedBoards);
        }

        if (data.hasApiKey) {
          // Fetch API key info
          const apiKeyResponse = await fetch(`/api/admin/monday/api-key?clientId=${selectedClient}`, {
            headers: {
              'x-csrf-token': csrfToken
            }
          });
          if (apiKeyResponse.ok) {
            const apiKeyData = await apiKeyResponse.json();
            if (apiKeyData.maskedKey) {
              setApiKeyInput(apiKeyData.maskedKey);
            }
          }
        }
      }
    } catch (error) {
      toast.error('Failed to load client configuration');
    } finally {
      // Always stop loading
      setLoadingApiKey(false);
    }
  };

  // Save API Key
  const handleSaveApiKey = async () => {
    if (!apiKeyInput || !selectedClient) {
      toast.error('Please enter an API key and select a client');
      return;
    }

    // Skip if it's a masked key (already saved)
    if (apiKeyInput.includes('...')) {
      return;
    }

    try {
      const response = await fetch('/api/admin/monday/api-key', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken
        },
        body: JSON.stringify({
          clientId: selectedClient,
          apiKey: apiKeyInput
        })
      });

      if (response.ok) {
        toast.success('API key saved successfully');
      } else {
        const error = await response.json();
        toast.error(`Failed to save API key: ${error.error}`);
      }
    } catch (error) {
      toast.error('Failed to save API key');
    }
  };

  // Fetch available boards from Monday.com
  const handleFetchBoards = async () => {
    if (!apiKeyInput || !selectedClient) {
      toast.error('Please enter an API key and select a client first');
      return;
    }

    // Save API key first if it's new
    if (!apiKeyInput.includes('...')) {
      await handleSaveApiKey();
    }

    setFetchingBoards(true);
    setAvailableBoards([]);

    try {
      const response = await fetch(`/api/admin/monday/boards?clientId=${selectedClient}&force=true`, {
        headers: {
          'x-csrf-token': csrfToken
        }
      });

      if (response.ok) {
        const data = await response.json();
        setAvailableBoards(data.boards || []);

        // If we have existing selected boards, update their info
        if (selectedBoards.length > 0) {
          const updatedSelected = selectedBoards.map(selected => {
            const boardInfo = data.boards.find((b: any) => b.id === selected.boardId);
            if (boardInfo) {
              return {
                ...selected,
                boardName: boardInfo.name,
                workspace: boardInfo.workspace,
                itemsCount: boardInfo.items_count
              };
            }
            return selected;
          });
          setSelectedBoards(updatedSelected);
        }
        toast.success(`Successfully fetched ${data.boards.length} boards from Monday.com`);
      } else {
        const error = await response.json();
        toast.error(`Failed to fetch boards: ${error.error}`);
      }
    } catch (error) {
      toast.error('Failed to fetch boards from Monday.com');
    } finally {
      setFetchingBoards(false);
    }
  };

  const handleBoardToggle = (board: any, checked: boolean) => {
    if (checked) {
      // Add board to selected
      const newBoard: SelectedBoard = {
        boardId: board.id,
        boardName: board.name,
        workspace: board.workspace,
        itemsCount: board.items_count,
        purposes: [],
        primaryPurpose: detectBoardPurpose(board.name),
        isActive: true
      };
      setSelectedBoards([...selectedBoards, newBoard]);
    } else {
      // Remove board from selected
      setSelectedBoards(selectedBoards.filter(b => b.boardId !== board.id));
    }
  };

  const detectBoardPurpose = (boardName: string): string => {
    const name = boardName.toLowerCase();
    if (name.includes('case') || name.includes('patient')) return 'cases';
    if (name.includes('appointment')) return 'appointments';
    if (name.includes('schedul')) return 'scheduling';
    if (name.includes('contact')) return 'contacts';
    if (name.includes('company') || name.includes('firm')) return 'companies';
    if (name.includes('location')) return 'locations';
    if (name.includes('order') || name.includes('procedure')) return 'orders';
    if (name.includes('deposition')) return 'depositions';
    if (name.includes('document')) return 'documents';
    return 'custom';
  };

  const handlePurposeChange = (boardId: string, purpose: string) => {
    setSelectedBoards(selectedBoards.map(board =>
      board.boardId === boardId
        ? { ...board, primaryPurpose: purpose }
        : board
    ));
  };

  const handleSaveConfiguration = async () => {
    if (!selectedClient) {
      toast.error('Please select a client first');
      return;
    }

    setSavingConfig(true);
    try {
      const response = await fetch('/api/admin/monday/configuration', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken
        },
        body: JSON.stringify({
          clientId: selectedClient,
          selectedBoards: selectedBoards
        })
      });

      if (response.ok) {
        toast.success('Configuration saved successfully! 🎉');
        await fetchClientConfiguration();
      } else {
        const error = await response.json();
        toast.error(`Failed to save configuration: ${error.error}`);
      }
    } catch (error) {
      toast.error('Failed to save configuration');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="p-6">
      {/* Page Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Monday.com Configuration</h1>
        <p className="text-gray-600">Configure Monday.com board connections for each client</p>
      </div>

      {/* Client Selection */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Select Client</CardTitle>
          <CardDescription>Choose a client to configure their Monday.com integration</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4">
            <Select value={selectedClient} onValueChange={setSelectedClient} disabled={loadingClients}>
              <SelectTrigger className="w-[300px]">
                <SelectValue placeholder={loadingClients ? "Loading clients..." : "Select a client..."} />
              </SelectTrigger>
              <SelectContent>
                {clients.length === 0 && !loadingClients ? (
                  <div className="p-2 text-sm text-gray-500 text-center">No clients available</div>
                ) : (
                  clients.map(client => (
                    <SelectItem key={client.id} value={client.id}>
                      <div className="flex items-center justify-between w-full">
                        <span>{client.name}</span>
                        <Badge variant="outline" className="ml-2">
                          {client.hasApiKey ? 'Configured' : 'Not Configured'}
                        </Badge>
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {selectedClient && (
              <Button variant="outline" onClick={() => setShowClientModal(true)}>
                <Building2 className="h-4 w-4 mr-2" />
                View Client Details
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedClient ? (
        <div className="space-y-6">
            {/* API Key Configuration */}
            <Card>
              <CardHeader>
                <CardTitle>API Configuration</CardTitle>
                <CardDescription>Monday.com API key for this client</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="api-key">API Key</Label>
                  <div className="flex gap-2 mt-1">
                    <div className="relative flex-1">
                      {loadingApiKey && (
                        <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-10 rounded-md">
                          <Loader className="h-4 w-4 text-gray-500" />
                        </div>
                      )}
                      <Input
                        id="api-key"
                        type={showApiKey ? "text" : "password"}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={loadingApiKey ? "Loading API key..." : "Enter Monday.com API key"}
                        disabled={(!isEditingApiKey && apiKeyInput.includes('...')) || loadingApiKey}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute right-2 top-1/2 -translate-y-1/2"
                        onClick={() => setShowApiKey(!showApiKey)}
                        disabled={loadingApiKey}
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    <Button variant="outline" size="icon">
                      <Copy className="h-4 w-4" />
                    </Button>
                    {apiKeyInput.includes('...') && !isEditingApiKey ? (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setIsEditingApiKey(true);
                          setApiKeyInput('');
                        }}
                      >
                        <Settings className="h-4 w-4 mr-2" />
                        Edit
                      </Button>
                    ) : isEditingApiKey ? (
                      <>
                        <Button
                          onClick={async () => {
                            await handleSaveApiKey();
                            setIsEditingApiKey(false);
                            await fetchClientConfiguration();
                          }}
                          disabled={!apiKeyInput || apiKeyInput.includes('...')}
                        >
                          <Save className="h-4 w-4 mr-2" />
                          Save
                        </Button>
                        <Button
                          variant="outline"
                          onClick={async () => {
                            setIsEditingApiKey(false);
                            await fetchClientConfiguration();
                          }}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : null}
                    <Button
                      onClick={handleFetchBoards}
                      disabled={fetchingBoards || isEditingApiKey}
                    >
                      {fetchingBoards ? (
                        <>
                          <Loader className="h-4 w-4 mr-2" />
                          Fetching...
                        </>
                      ) : (
                        <>
                          <Database className="h-4 w-4 mr-2" />
                          Fetch Boards
                        </>
                      )}
                    </Button>
                  </div>
                  <p className="text-sm text-gray-500 mt-1">
                    {isEditingApiKey
                      ? "Enter your new API key and click Save to update"
                      : "Enter your API key and click \"Fetch Boards\" to load available Monday.com boards"}
                  </p>
                </div>

                {availableBoards.length > 0 && (
                  <Alert className="bg-green-50 border-green-200">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <AlertDescription className="text-green-800">
                      Successfully fetched {availableBoards.length} boards from Monday.com.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            {/* Extension OAuth apps (per-user Monday sign-in) */}
            <OAuthAppsManager clientId={selectedClient} csrfToken={csrfToken} />

            {/* Board Selection */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Board Selection</CardTitle>
                    <CardDescription>
                      {availableBoards.length > 0
                        ? `Select boards to integrate (${selectedBoards.length} selected)`
                        : "Fetch boards first to see available options"}
                    </CardDescription>
                  </div>
                  {availableBoards.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Select value={workspaceFilter} onValueChange={setWorkspaceFilter}>
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="All Workspaces" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Workspaces</SelectItem>
                          {[...new Set(availableBoards.map(b => b.workspace))].sort().map(ws => (
                            <SelectItem key={ws} value={ws}>{ws}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <div className="relative w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <Input
                          placeholder="Search boards..."
                          value={boardSearch}
                          onChange={(e) => setBoardSearch(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {availableBoards.length === 0 ? (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      Please enter your API key and click "Fetch Boards" above to load available Monday.com boards.
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="space-y-6">
                    {/* Available Boards Table */}
                    <div>
                      <h4 className="text-sm font-medium mb-3">Available Boards</h4>
                      <div className="border rounded-lg">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-12">Select</TableHead>
                              <TableHead>Board Name</TableHead>
                              <TableHead>Workspace</TableHead>
                              <TableHead>Items</TableHead>
                              <TableHead>Purpose</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {availableBoards.filter((board) => {
                              if (workspaceFilter !== 'all' && board.workspace !== workspaceFilter) return false;
                              if (boardSearch && !board.name.toLowerCase().includes(boardSearch.toLowerCase())) return false;
                              return true;
                            }).map((board) => {
                              const isSelected = selectedBoards.some(b => b.boardId === board.id);
                              const selectedBoard = selectedBoards.find(b => b.boardId === board.id);
                              return (
                                <TableRow key={board.id}>
                                  <TableCell>
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={(checked) => handleBoardToggle(board, checked as boolean)}
                                    />
                                  </TableCell>
                                  <TableCell className="font-medium">{board.name}</TableCell>
                                  <TableCell>
                                    <Badge variant="outline">{board.workspace}</Badge>
                                  </TableCell>
                                  <TableCell>{board.items_count}</TableCell>
                                  <TableCell>
                                    {isSelected ? (
                                      <Select
                                        value={selectedBoard?.primaryPurpose}
                                        onValueChange={(value) => handlePurposeChange(board.id, value)}
                                      >
                                        <SelectTrigger className="w-[180px] h-8">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {Object.entries(BOARD_TYPES).map(([key, type]) => (
                                            <SelectItem key={key} value={key}>
                                              <div className="flex items-center gap-2">
                                                {React.createElement(type.icon, { className: 'h-4 w-4' })}
                                                <span>{type.label}</span>
                                              </div>
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    ) : (
                                      <span className="text-gray-400 text-sm">Not selected</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>

                    {/* Selected Boards Summary */}
                    {selectedBoards.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium mb-3">Selected Boards Configuration</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {selectedBoards.map((board) => {
                            const boardType = BOARD_TYPES[board.primaryPurpose as keyof typeof BOARD_TYPES];
                            const Icon = boardType?.icon || Settings;
                            return (
                              <Card key={board.boardId} className="border-2">
                                <CardContent className="pt-4">
                                  <div className="flex items-start justify-between">
                                    <div className="flex items-start gap-3">
                                      <div className={`p-2 rounded-lg bg-${boardType?.color || 'gray'}-100`}>
                                        <Icon className={`h-5 w-5 text-${boardType?.color || 'gray'}-600`} />
                                      </div>
                                      <div>
                                        <h5 className="font-medium">{board.boardName}</h5>
                                        <p className="text-xs text-gray-500 mt-1">
                                          {board.workspace} • {board.itemsCount} items
                                        </p>
                                        <Badge variant="outline" className="mt-2">
                                          {boardType?.label || 'Custom'}
                                        </Badge>
                                      </div>
                                    </div>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        // Remove board from selected list
                                        setSelectedBoards(selectedBoards.filter(b => b.boardId !== board.boardId));
                                      }}
                                      className="hover:bg-red-50"
                                    >
                                      <XCircle className="h-4 w-4 text-red-500" />
                                    </Button>
                                  </div>
                                </CardContent>
                              </Card>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between">
                      <Button variant="outline" onClick={handleFetchBoards}>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Refresh Boards
                      </Button>
                      <Button
                        className="bg-blue-600 hover:bg-blue-700"
                        onClick={handleSaveConfiguration}
                        disabled={savingConfig || selectedBoards.length === 0}
                      >
                        {savingConfig ? (
                          <>
                            <Loader className="h-4 w-4 mr-2" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save Configuration
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Link2 className="h-12 w-12 text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No Client Selected</h3>
            <p className="text-sm text-gray-500 text-center max-w-sm">
              Please select a client from the dropdown above to configure their Monday.com integration
            </p>
          </CardContent>
        </Card>
      )}

      {/* Client Details Modal */}
      <Dialog open={showClientModal} onOpenChange={setShowClientModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Client Details</DialogTitle>
          </DialogHeader>
          {(() => {
            const client = clients.find(c => c.id === selectedClient);
            if (!client) return <p className="text-sm text-gray-500">No client data available.</p>;

            const formatDate = (ts: any) => {
              if (!ts) return 'N/A';
              const d = ts._seconds ? new Date(ts._seconds * 1000) : new Date(ts);
              return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
            };

            return (
              <div className="space-y-4">
                {/* Client Info */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 mb-2">Client Info</h4>
                  <div className="grid grid-cols-2 gap-y-2 text-sm">
                    <span className="text-gray-500">Name</span>
                    <span className="font-medium">{client.name}</span>
                    <span className="text-gray-500">Email</span>
                    <span className="font-medium">{client.email || 'N/A'}</span>
                    <span className="text-gray-500">Phone</span>
                    <span className="font-medium">{client.phone || 'N/A'}</span>
                    <span className="text-gray-500">Address</span>
                    <span className="font-medium">{client.address || 'N/A'}</span>
                    <span className="text-gray-500">Type</span>
                    <span className="font-medium">{client.type || 'N/A'}</span>
                  </div>
                </div>

                <Separator />

                {/* Account */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 mb-2">Account</h4>
                  <div className="grid grid-cols-2 gap-y-2 text-sm">
                    <span className="text-gray-500">Status</span>
                    <span>
                      <Badge className={client.hasApiKey ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                        {client.hasApiKey ? 'Configured' : 'Not Configured'}
                      </Badge>
                    </span>
                    <span className="text-gray-500">Created</span>
                    <span className="font-medium">{formatDate(client.createdAt)}</span>
                    <span className="text-gray-500">Last Login</span>
                    <span className="font-medium">{formatDate(client.lastLogin)}</span>
                    <span className="text-gray-500">Login Count</span>
                    <span className="font-medium">{client.loginCount}</span>
                    <span className="text-gray-500">MFA</span>
                    <span>
                      <Badge variant="outline" className={client.mfaEnabled ? 'border-green-300 text-green-700' : 'border-gray-300 text-gray-500'}>
                        {client.mfaEnabled ? 'Enabled' : 'Disabled'}
                      </Badge>
                    </span>
                  </div>
                </div>

                <Separator />

                {/* Monday.com Boards */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 mb-2">
                    Connected Boards ({client.selectedBoards?.length || 0})
                  </h4>
                  {client.selectedBoards?.length > 0 ? (
                    <div className="space-y-1">
                      {client.selectedBoards.map((board: any, i: number) => (
                        <div key={i} className="flex items-center justify-between text-sm py-1">
                          <span className="font-medium">{board.boardName}</span>
                          <Badge variant="outline" className="text-xs">{board.primaryPurpose}</Badge>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400">No boards connected</p>
                  )}
                </div>

                <Separator />

                {/* Dashboards */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-500 mb-2">Dashboards</h4>
                  <p className="text-sm font-medium">{client.dashboardCount} dashboard(s) configured</p>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}