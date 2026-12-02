'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Building2,
  Mail,
  Shield,
  Calendar,
  LayoutDashboard,
  Plus,
  Settings2,
  Tag,
  Trash2,
  ChevronDown,
  ChevronUp,
  Save,
  CheckCircle,
  XCircle,
  Clock,
  Eye,
  Edit,
  Search,
  Grip,
  RefreshCw,
  AlertCircle,
  MessageSquare,
  X,
  Star
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// Interfaces
interface ClientData {
  id: string;
  name: string;
  email: string;
  type: string;
  status: string;
  phone?: string;
  address?: string;
  createdAt?: string;
  mondayConfig?: any;
  customDashboardConfig?: CustomDashboardConfig | null;
}

interface CustomDashboardConfig {
  enabled: boolean;
  boards: BoardConfig[];
}

interface BoardColumn {
  id: string;
  title: string;
  type: string;
}

interface FilterConfig {
  filterType: string;
  filterColumnId: string;
}

interface CascadeFilterConfig {
  fromBoardSlug: string;
  viaColumnId: string;
}

// Updates Configuration
interface UpdatesConfig {
  enabled: boolean;
  visibilityMode: 'all' | 'tagged_only';
  allowedTags: string[];
}

// Timeline Configuration
interface TimelineBoardConfig {
  boardId: string;
  boardSlug: string;
  boardName: string;
  includeInTimeline: boolean;
}

interface TimelineConfig {
  enabled: boolean;
  showCaseCreated: boolean;
  showNotes: boolean;
  boardsConfig: TimelineBoardConfig[];
}

interface BoardConfig {
  boardId: string;
  boardName: string;
  boardSlug: string;
  visibleColumns: string[];
  editableColumns: string[];
  searchableColumns: string[];
  filterConfig?: FilterConfig;
  cascadeFilterConfig?: CascadeFilterConfig;
  enabled: boolean;
  expanded?: boolean;
  showInSidebar?: boolean;
  isPrimaryBoard?: boolean;
}

interface AvailableBoard {
  id: string;
  name: string;
  boardSlug?: string;
  columns: BoardColumn[];
}

export default function ClientSettingsPage() {
  const params = useParams();
  const router = useRouter();
  const clientId = params.clientId as string;

  // State
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [clientData, setClientData] = useState<ClientData | null>(null);
  const [configMode, setConfigMode] = useState<'default' | 'custom'>('default');
  const [customBoards, setCustomBoards] = useState<BoardConfig[]>([]);
  const [availableBoards, setAvailableBoards] = useState<AvailableBoard[]>([]);
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [selectedBoardToAdd, setSelectedBoardToAdd] = useState<string>('');

  // Updates & Timeline Configuration State
  const [updatesConfig, setUpdatesConfig] = useState<UpdatesConfig>({
    enabled: false,
    visibilityMode: 'all',
    allowedTags: []
  });
  const [timelineConfig, setTimelineConfig] = useState<TimelineConfig>({
    enabled: false,
    showCaseCreated: true,
    showNotes: true,
    boardsConfig: []
  });
  const [newTag, setNewTag] = useState('');

  // Get CSRF token
  const getCSRFToken = useCallback(() => {
    const cookies = document.cookie.split(';');
    for (let cookie of cookies) {
      const [name, value] = cookie.trim().split('=');
      if (name === 'csrf-token') {
        return decodeURIComponent(value);
      }
    }
    return null;
  }, []);

  // Fetch client data
  const fetchClientData = useCallback(async () => {
    try {
      setLoading(true);
      const csrfToken = getCSRFToken();

      const response = await fetch(`/api/admin/clients/${clientId}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch client');
      }

      const data = await response.json();
      setClientData(data.client);

      // Set config mode based on existing config
      if (data.client.customDashboardConfig?.enabled) {
        setConfigMode('custom');
        setCustomBoards(data.client.customDashboardConfig.boards || []);

        // Load updates config
        if (data.client.customDashboardConfig.updatesConfig) {
          setUpdatesConfig(data.client.customDashboardConfig.updatesConfig);
        }

        // Load timeline config
        if (data.client.customDashboardConfig.timelineConfig) {
          setTimelineConfig(data.client.customDashboardConfig.timelineConfig);
        }
      } else {
        setConfigMode('default');
        setCustomBoards([]);
      }

    } catch (error: any) {
      console.error('Error fetching client data:', error);
      toast.error(error.message || 'Failed to load client data');
    } finally {
      setLoading(false);
    }
  }, [clientId, getCSRFToken]);

  // Fetch available boards for the client
  const fetchAvailableBoards = useCallback(async () => {
    if (!clientId) return;

    try {
      setLoadingBoards(true);
      const csrfToken = getCSRFToken();

      // Get client's monday configuration
      const configResponse = await fetch(`/api/admin/monday/configuration?clientId=${clientId}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (!configResponse.ok) {
        throw new Error('Failed to fetch client configuration');
      }

      const configData = await configResponse.json();
      const selectedBoards = configData.selectedBoards || [];

      if (selectedBoards.length === 0) {
        setAvailableBoards([]);
        return;
      }

      // Fetch columns for each selected board
      const columnsResponse = await fetch('/api/admin/monday/columns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          clientId: clientId,
          boardIds: selectedBoards.map((b: any) => b.boardId)
        })
      });

      if (!columnsResponse.ok) {
        setAvailableBoards(selectedBoards.map((board: any) => ({
          id: board.boardId,
          name: board.boardName,
          boardSlug: board.boardSlug,
          columns: []
        })));
        return;
      }

      const columnsData = await columnsResponse.json();

      const boardsWithColumns: AvailableBoard[] = selectedBoards.map((board: any) => {
        const boardData = columnsData.columns?.[board.boardId];
        const columnsArray = boardData?.columns || [];

        return {
          id: board.boardId,
          name: board.boardName,
          boardSlug: board.boardSlug,
          columns: columnsArray.map((col: any) => ({
            id: col.id,
            title: col.title || col.name || 'Untitled Column',
            type: col.type || 'text'
          }))
        };
      });

      setAvailableBoards(boardsWithColumns);
    } catch (error: any) {
      console.error('Error fetching boards:', error);
      toast.error('Failed to fetch available boards');
    } finally {
      setLoadingBoards(false);
    }
  }, [clientId, getCSRFToken]);

  // Initial data fetch
  useEffect(() => {
    if (clientId) {
      fetchClientData();
      fetchAvailableBoards();
    }
  }, [clientId, fetchClientData, fetchAvailableBoards]);

  // Get status badge color
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="h-3 w-3 mr-1" /> Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800"><Clock className="h-3 w-3 mr-1" /> Pending</Badge>;
      case 'inactive':
        return <Badge className="bg-red-100 text-red-800"><XCircle className="h-3 w-3 mr-1" /> Inactive</Badge>;
      default:
        return <Badge className="bg-gray-100 text-gray-800">{status}</Badge>;
    }
  };

  // Add board to custom config
  const handleAddBoard = () => {
    if (!selectedBoardToAdd) return;

    const board = availableBoards.find(b => b.id === selectedBoardToAdd);
    if (!board) return;

    if (customBoards.some(b => b.boardId === board.id)) {
      toast.error('This board is already added');
      return;
    }

    const newBoard: BoardConfig = {
      boardId: board.id,
      boardName: board.name,
      boardSlug: board.boardSlug || board.name.toLowerCase().replace(/\s+/g, '-'),
      visibleColumns: [],
      editableColumns: [],
      searchableColumns: [],
      enabled: true,
      expanded: true,
      showInSidebar: true,
      isPrimaryBoard: false
    };

    setCustomBoards([...customBoards, newBoard]);
    setSelectedBoardToAdd('');
    toast.success(`${board.name} added to dashboard`);
  };

  // Remove board from custom config
  const handleRemoveBoard = (boardId: string) => {
    setCustomBoards(customBoards.filter(b => b.boardId !== boardId));
    toast.success('Board removed');
  };

  // Toggle board enabled
  const handleToggleBoard = (boardId: string) => {
    setCustomBoards(customBoards.map(b =>
      b.boardId === boardId ? { ...b, enabled: !b.enabled } : b
    ));
  };

  // Toggle board expanded
  const handleToggleExpanded = (boardId: string) => {
    setCustomBoards(customBoards.map(b =>
      b.boardId === boardId ? { ...b, expanded: !b.expanded } : b
    ));
  };

  // Toggle column in a category
  const handleToggleColumn = (boardId: string, columnId: string, category: 'visibleColumns' | 'editableColumns' | 'searchableColumns') => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      const columns = b[category];
      if (columns.includes(columnId)) {
        const updated = { ...b, [category]: columns.filter(id => id !== columnId) };

        if (category === 'visibleColumns') {
          updated.editableColumns = updated.editableColumns.filter(id => id !== columnId);
          updated.searchableColumns = updated.searchableColumns.filter(id => id !== columnId);
        }

        return updated;
      } else {
        return { ...b, [category]: [...columns, columnId] };
      }
    }));
  };

  // Update filter config
  const handleUpdateFilterConfig = (boardId: string, filterType: string, filterColumnId: string) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      if (filterType === 'none') {
        const { filterConfig, ...rest } = b;
        return rest as BoardConfig;
      }

      return {
        ...b,
        filterConfig: { filterType, filterColumnId }
      };
    }));
  };

  // Update cascade filter config
  const handleUpdateCascadeFilter = (boardId: string, fromBoardSlug: string, viaColumnId: string) => {
    setCustomBoards(customBoards.map(b => {
      if (b.boardId !== boardId) return b;

      if (fromBoardSlug === 'none' || !fromBoardSlug) {
        const { cascadeFilterConfig, ...rest } = b;
        return rest as BoardConfig;
      }

      return {
        ...b,
        cascadeFilterConfig: { fromBoardSlug, viaColumnId }
      };
    }));
  };

  // Save configuration
  const handleSave = async () => {
    if (!clientData) {
      toast.error('Missing client data');
      return;
    }

    try {
      setSaving(true);
      const csrfToken = getCSRFToken();

      // Build timeline boards config from customBoards
      const timelineBoardsConfig: TimelineBoardConfig[] = customBoards.map(b => {
        const existingConfig = timelineConfig.boardsConfig.find(tc => tc.boardId === b.boardId);
        return {
          boardId: b.boardId,
          boardSlug: b.boardSlug,
          boardName: b.boardName,
          includeInTimeline: existingConfig?.includeInTimeline ?? false
        };
      });

      const customDashboardConfig = configMode === 'custom' ? {
        enabled: true,
        boards: customBoards.map(b => ({
          boardId: b.boardId,
          boardName: b.boardName,
          boardSlug: b.boardSlug,
          visibleColumns: b.visibleColumns,
          editableColumns: b.editableColumns,
          searchableColumns: b.searchableColumns,
          ...(b.filterConfig && b.filterConfig.filterType !== 'none' ? { filterConfig: b.filterConfig } : {}),
          ...(b.cascadeFilterConfig && b.cascadeFilterConfig.fromBoardSlug !== 'none' ? { cascadeFilterConfig: b.cascadeFilterConfig } : {}),
          enabled: b.enabled,
          showInSidebar: b.showInSidebar !== false,
          isPrimaryBoard: b.isPrimaryBoard === true
        })),
        updatesConfig: updatesConfig,
        timelineConfig: {
          enabled: timelineConfig.enabled,
          showCaseCreated: timelineConfig.showCaseCreated,
          showNotes: timelineConfig.showNotes,
          boardsConfig: timelineBoardsConfig
        }
      } : {
        enabled: false,
        boards: []
      };

      const response = await fetch(`/api/admin/clients/${clientId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include',
        body: JSON.stringify({
          customDashboardConfig: customDashboardConfig
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to save configuration');
      }

      toast.success('Settings saved successfully');
    } catch (error: any) {
      console.error('Error saving settings:', error);
      toast.error(error.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  // Format date
  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return dateString;
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <Skeleton className="h-8 w-48 mb-6" />
        <div className="grid gap-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!clientData) {
    return (
      <div className="p-6">
        <div className="text-center py-12">
          <AlertCircle className="h-12 w-12 mx-auto text-gray-400 mb-4" />
          <p className="text-gray-500">Client not found</p>
          <Button variant="outline" className="mt-4" onClick={() => router.back()}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Back Button */}
      <Button
        variant="ghost"
        className="mb-6 -ml-2"
        onClick={() => router.push('/dashboard/admin/clients')}
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back to Clients
      </Button>

      {/* Page Title */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Client Dashboard Settings</h1>
        <p className="text-gray-500 mt-1">Configure dashboard boards and columns for this client</p>
      </div>

      {/* Client Details Card */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-blue-100 flex items-center justify-center">
                <Building2 className="h-7 w-7 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-xl">{clientData.name}</CardTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Mail className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-600">{clientData.email}</span>
                </div>
              </div>
            </div>
            {getStatusBadge(clientData.status)}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Type</p>
              <p className="font-medium flex items-center gap-2">
                <Shield className="h-4 w-4 text-gray-400" />
                {clientData.type || 'Medical Practice'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Monday.com</p>
              <p className="font-medium flex items-center gap-2">
                {clientData.mondayConfig?.hasApiKey ? (
                  <><CheckCircle className="h-4 w-4 text-green-500" /> Connected</>
                ) : (
                  <><XCircle className="h-4 w-4 text-red-500" /> Not Connected</>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Created</p>
              <p className="font-medium flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                {formatDate(clientData.createdAt)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Dashboard Configuration Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <LayoutDashboard className="h-5 w-5 text-blue-600" />
              <div>
                <CardTitle>Dashboard Configuration</CardTitle>
                <CardDescription>
                  Choose which boards and data this client can see
                </CardDescription>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAvailableBoards}
              disabled={loadingBoards}
            >
              {loadingBoards ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
              Refresh Boards
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {/* Config Mode Selection */}
          <div className="mb-6">
            <Label className="text-base font-medium mb-3 block">Configuration Mode</Label>
            <RadioGroup
              value={configMode}
              onValueChange={(value) => setConfigMode(value as 'default' | 'custom')}
              className="space-y-3"
            >
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <RadioGroupItem value="default" id="default" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="default" className="font-medium cursor-pointer">
                    Use Default (All Monday.com Boards)
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    Client will see all boards configured in Monday.com integration
                  </p>
                </div>
              </div>
              <div className="flex items-start space-x-3 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <RadioGroupItem value="custom" id="custom" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="custom" className="font-medium cursor-pointer">
                    Use Custom Configuration
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    Configure specific boards and columns for this client
                  </p>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Custom Configuration Section */}
          {configMode === 'custom' && (
            <>
              <Separator className="my-6" />

              {/* Add Board Section */}
              <div className="mb-6">
                <Label className="text-base font-medium mb-3 block">Add Board</Label>
                {loadingBoards ? (
                  <div className="flex items-center gap-2 text-gray-500">
                    <Loader className="h-4 w-4" />
                    Loading available boards...
                  </div>
                ) : availableBoards.length === 0 ? (
                  <div className="text-sm text-gray-500 p-4 border rounded-lg bg-gray-50">
                    No boards configured for this client. Please configure Monday.com boards first.
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <Select value={selectedBoardToAdd} onValueChange={setSelectedBoardToAdd}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Select a board to add..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableBoards
                          .filter(b => !customBoards.some(cb => cb.boardId === b.id))
                          .map(board => (
                            <SelectItem key={board.id} value={board.id}>
                              {board.name} ({board.columns.length} columns)
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Button onClick={handleAddBoard} disabled={!selectedBoardToAdd}>
                      <Plus className="h-4 w-4 mr-2" />
                      Add Board
                    </Button>
                  </div>
                )}
              </div>

              {/* Configured Boards List */}
              {customBoards.length === 0 ? (
                <div className="text-center py-12 border-2 border-dashed rounded-lg">
                  <LayoutDashboard className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                  <p className="text-gray-500">No boards configured yet</p>
                  <p className="text-sm text-gray-400 mt-1">Add boards above to customize this client's dashboard</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <Label className="text-base font-medium">Configured Boards ({customBoards.length})</Label>
                  {customBoards.map((board) => {
                    const boardInfo = availableBoards.find(b => b.id === board.boardId);
                    const columns = boardInfo?.columns || [];

                    return (
                      <div key={board.boardId} className="border rounded-lg overflow-hidden">
                        {/* Board Header */}
                        <div className="flex items-center justify-between p-4 bg-gray-50">
                          <div className="flex items-center gap-3">
                            <Grip className="h-4 w-4 text-gray-400 cursor-move" />
                            <div>
                              <h4 className="font-medium">{board.boardName}</h4>
                              <p className="text-xs text-gray-500">
                                {board.visibleColumns.length} visible, {board.editableColumns.length} editable
                                {board.showInSidebar === false && (
                                  <span className="ml-2 text-blue-600">(Hidden from Sidebar)</span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-green-50 rounded-lg border border-green-200 mr-2">
                              <Star className="h-4 w-4 text-green-600" />
                              <Label className="text-xs font-medium text-green-700 cursor-pointer">
                                Primary
                              </Label>
                              <Checkbox
                                checked={board.isPrimaryBoard === true}
                                onCheckedChange={(checked) => {
                                  setCustomBoards(customBoards.map(b => ({
                                    ...b,
                                    isPrimaryBoard: b.boardId === board.boardId ? (checked as boolean) : false
                                  })));
                                }}
                              />
                            </div>
                            <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 rounded-lg border border-blue-200 mr-2">
                              <LayoutDashboard className="h-4 w-4 text-blue-600" />
                              <Label className="text-xs font-medium text-blue-700 cursor-pointer">
                                Sidebar
                              </Label>
                              <Checkbox
                                checked={board.showInSidebar !== false}
                                onCheckedChange={(checked) => {
                                  setCustomBoards(customBoards.map(b =>
                                    b.boardId === board.boardId
                                      ? { ...b, showInSidebar: checked as boolean }
                                      : b
                                  ));
                                }}
                              />
                            </div>
                            <Switch
                              checked={board.enabled}
                              onCheckedChange={() => handleToggleBoard(board.boardId)}
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleExpanded(board.boardId)}
                            >
                              {board.expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                              onClick={() => handleRemoveBoard(board.boardId)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {/* Board Column Configuration */}
                        {board.expanded && (
                          <div className="p-4 border-t">
                            {loadingBoards ? (
                              <div className="text-center py-4 text-gray-500 text-sm flex items-center justify-center gap-2">
                                <Loader className="h-4 w-4" />
                                Loading columns...
                              </div>
                            ) : columns.length === 0 ? (
                              <div className="text-center py-4 text-gray-500 text-sm">
                                No columns available for this board
                              </div>
                            ) : (
                              <>
                              <div className="grid grid-cols-3 gap-6">
                                {/* Visible Columns */}
                                <div>
                                  <Label className="text-sm font-medium flex items-center gap-2 mb-3">
                                    <Eye className="h-4 w-4 text-blue-600" />
                                    Visible Columns
                                  </Label>
                                  <ScrollArea className="h-48 border rounded-md p-3">
                                    <div className="space-y-2">
                                      {columns.map(column => (
                                        <div key={column.id} className="flex items-center space-x-2">
                                          <Checkbox
                                            id={`visible-${board.boardId}-${column.id}`}
                                            checked={board.visibleColumns.includes(column.id)}
                                            onCheckedChange={() => handleToggleColumn(board.boardId, column.id, 'visibleColumns')}
                                          />
                                          <label
                                            htmlFor={`visible-${board.boardId}-${column.id}`}
                                            className="text-sm cursor-pointer flex-1"
                                          >
                                            {column.title}
                                            <span className="text-xs text-gray-400 ml-1">({column.type})</span>
                                          </label>
                                        </div>
                                      ))}
                                    </div>
                                  </ScrollArea>
                                </div>

                                {/* Editable Columns */}
                                <div>
                                  <Label className="text-sm font-medium flex items-center gap-2 mb-3">
                                    <Edit className="h-4 w-4 text-orange-600" />
                                    Editable Columns
                                  </Label>
                                  <ScrollArea className="h-48 border rounded-md p-3">
                                    {board.visibleColumns.length === 0 ? (
                                      <p className="text-xs text-gray-400 text-center py-4">
                                        Select visible columns first
                                      </p>
                                    ) : (
                                      <div className="space-y-2">
                                        {columns
                                          .filter(column => board.visibleColumns.includes(column.id))
                                          .map(column => (
                                            <div key={column.id} className="flex items-center space-x-2">
                                              <Checkbox
                                                id={`editable-${board.boardId}-${column.id}`}
                                                checked={board.editableColumns.includes(column.id)}
                                                onCheckedChange={() => handleToggleColumn(board.boardId, column.id, 'editableColumns')}
                                              />
                                              <label
                                                htmlFor={`editable-${board.boardId}-${column.id}`}
                                                className="text-sm cursor-pointer flex-1"
                                              >
                                                {column.title}
                                                <span className="text-xs text-gray-400 ml-1">({column.type})</span>
                                              </label>
                                            </div>
                                          ))}
                                      </div>
                                    )}
                                  </ScrollArea>
                                </div>

                              </div>

                              {/* Filter Configuration Section */}
                              <Separator className="my-4" />

                              <div className="grid grid-cols-2 gap-6">
                                {/* Matching Filter */}
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium flex items-center gap-2">
                                    <Shield className="h-4 w-4 text-purple-600" />
                                    Data Filtering (Security)
                                  </Label>
                                  <p className="text-xs text-gray-500">Filter rows based on user's data. Example: User only sees their assigned cases.</p>

                                  <div className="space-y-2">
                                    <Label className="text-xs">Filter Type</Label>
                                    <Select
                                      value={board.filterConfig?.filterType || 'none'}
                                      onValueChange={(value) => {
                                        handleUpdateFilterConfig(board.boardId, value, board.filterConfig?.filterColumnId || '');
                                      }}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="No filtering" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">No Filtering (Show All)</SelectItem>
                                        <SelectItem value="match_user_email">Match User Email</SelectItem>
                                      </SelectContent>
                                    </Select>

                                    {board.filterConfig?.filterType === 'match_user_email' && (
                                      <div className="mt-2">
                                        <Label className="text-xs">Filter Column</Label>
                                        <Select
                                          value={board.filterConfig?.filterColumnId || ''}
                                          onValueChange={(value) => {
                                            handleUpdateFilterConfig(board.boardId, board.filterConfig?.filterType || 'match_user_email', value);
                                          }}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select column to match email" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {columns
                                              .filter(col => col.type === 'text' || col.type === 'email' || col.type === 'mirror')
                                              .map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.title} ({column.type})
                                                </SelectItem>
                                              ))}
                                          </SelectContent>
                                        </Select>
                                        <p className="text-xs text-gray-500 mt-1">
                                          Only show rows where this column matches the logged-in user's email
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Cascading Filter */}
                                <div className="space-y-3">
                                  <Label className="text-sm font-medium flex items-center gap-2">
                                    <Settings2 className="h-4 w-4 text-indigo-600" />
                                    Cascading Filter (Linked Data)
                                  </Label>
                                  <p className="text-xs text-gray-500">Filter this board based on filtered items from another board.</p>

                                  <div className="space-y-2">
                                    <Label className="text-xs">Cascade From Board</Label>
                                    <Select
                                      value={board.cascadeFilterConfig?.fromBoardSlug || 'none'}
                                      onValueChange={(value) => {
                                        handleUpdateCascadeFilter(board.boardId, value, board.cascadeFilterConfig?.viaColumnId || '');
                                      }}
                                    >
                                      <SelectTrigger className="h-8 text-xs">
                                        <SelectValue placeholder="No cascading" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">No Cascading Filter</SelectItem>
                                        {customBoards
                                          .filter(b => b.boardId !== board.boardId && b.enabled)
                                          .map(b => (
                                            <SelectItem key={b.boardId} value={b.boardSlug}>
                                              {b.boardName}
                                            </SelectItem>
                                          ))}
                                      </SelectContent>
                                    </Select>

                                    {board.cascadeFilterConfig?.fromBoardSlug && board.cascadeFilterConfig.fromBoardSlug !== 'none' && (
                                      <div className="mt-2">
                                        <Label className="text-xs">Via Link Column</Label>
                                        <Select
                                          value={board.cascadeFilterConfig?.viaColumnId || ''}
                                          onValueChange={(value) => {
                                            handleUpdateCascadeFilter(board.boardId, board.cascadeFilterConfig?.fromBoardSlug || '', value);
                                          }}
                                        >
                                          <SelectTrigger className="h-8 text-xs">
                                            <SelectValue placeholder="Select link column" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {columns
                                              .filter(col => col.type === 'board_relation')
                                              .map(column => (
                                                <SelectItem key={column.id} value={column.id}>
                                                  {column.title} (board_relation)
                                                </SelectItem>
                                              ))}
                                          </SelectContent>
                                        </Select>
                                        <p className="text-xs text-gray-500 mt-1">
                                          Select the column that links to the source board
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              {/* Updates Configuration Section */}
              <Separator className="my-6" />
              <Card className="mb-6 border-purple-200 bg-purple-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-5 w-5 text-purple-600" />
                      <div>
                        <CardTitle className="text-base">Updates Configuration</CardTitle>
                        <CardDescription>
                          Control which updates this client can see. If disabled, Updates tab will be hidden.
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={updatesConfig.enabled}
                      onCheckedChange={(checked) => setUpdatesConfig({ ...updatesConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {updatesConfig.enabled && (
                  <CardContent className="space-y-4">
                    {/* Visibility Mode */}
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Visibility Mode</Label>
                      <Select
                        value={updatesConfig.visibilityMode}
                        onValueChange={(value: 'all' | 'tagged_only') => setUpdatesConfig({ ...updatesConfig, visibilityMode: value })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Updates - Show all updates</SelectItem>
                          <SelectItem value="tagged_only">Tagged Only - Show only updates with specific tags</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Tags Section - Only show when tagged_only is selected */}
                    {updatesConfig.visibilityMode === 'tagged_only' && (
                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Allowed Tags</Label>
                        <p className="text-xs text-gray-500">
                          Only updates containing these tags will be visible to this client.
                        </p>

                        {/* Add new tag */}
                        <div className="flex gap-2">
                          <Input
                            placeholder="Enter tag (e.g., @public)"
                            value={newTag}
                            onChange={(e) => setNewTag(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (!newTag.trim()) return;
                                let tagToAdd = newTag.trim();
                                if (!tagToAdd.startsWith('@')) tagToAdd = '@' + tagToAdd;
                                if (!updatesConfig.allowedTags.includes(tagToAdd)) {
                                  setUpdatesConfig({ ...updatesConfig, allowedTags: [...updatesConfig.allowedTags, tagToAdd] });
                                }
                                setNewTag('');
                              }
                            }}
                            className="flex-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              if (!newTag.trim()) return;
                              let tagToAdd = newTag.trim();
                              if (!tagToAdd.startsWith('@')) tagToAdd = '@' + tagToAdd;
                              if (!updatesConfig.allowedTags.includes(tagToAdd)) {
                                setUpdatesConfig({ ...updatesConfig, allowedTags: [...updatesConfig.allowedTags, tagToAdd] });
                              }
                              setNewTag('');
                            }}
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Add Tag
                          </Button>
                        </div>

                        {/* Display current tags */}
                        <div className="flex flex-wrap gap-2">
                          {updatesConfig.allowedTags.map(tag => (
                            <Badge
                              key={tag}
                              variant="secondary"
                              className="px-3 py-1 bg-purple-100 text-purple-700 hover:bg-purple-200"
                            >
                              <Tag className="h-3 w-3 mr-1" />
                              {tag}
                              <button
                                type="button"
                                onClick={() => setUpdatesConfig({
                                  ...updatesConfig,
                                  allowedTags: updatesConfig.allowedTags.filter(t => t !== tag)
                                })}
                                className="ml-2 hover:text-purple-900"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                          {updatesConfig.allowedTags.length === 0 && (
                            <p className="text-xs text-amber-600 italic">
                              No tags added. Add at least one tag for client to see any updates.
                            </p>
                          )}
                        </div>

                        {/* Quick add common tags */}
                        <div className="flex items-center gap-2 pt-2">
                          <span className="text-xs text-gray-500">Quick add:</span>
                          {['@public', '@internal', '@provider', '@attorney'].map(quickTag => (
                            !updatesConfig.allowedTags.includes(quickTag) && (
                              <Button
                                key={quickTag}
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-6 text-xs"
                                onClick={() => setUpdatesConfig({
                                  ...updatesConfig,
                                  allowedTags: [...updatesConfig.allowedTags, quickTag]
                                })}
                              >
                                {quickTag}
                              </Button>
                            )
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>

              {/* Timeline Configuration Section */}
              <Card className="mb-6 border-blue-200 bg-blue-50/50">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="h-5 w-5 text-blue-600" />
                      <div>
                        <CardTitle className="text-base">Timeline Configuration</CardTitle>
                        <CardDescription>
                          Control what appears in the timeline for this client. If disabled, Timeline tab will be hidden.
                        </CardDescription>
                      </div>
                    </div>
                    <Switch
                      checked={timelineConfig.enabled}
                      onCheckedChange={(checked) => setTimelineConfig({ ...timelineConfig, enabled: checked })}
                    />
                  </div>
                </CardHeader>

                {timelineConfig.enabled && (
                  <CardContent className="space-y-4">
                    {/* Timeline Options */}
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">Show in Timeline</Label>

                      <div className="space-y-2 p-3 bg-white rounded-lg border">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={timelineConfig.showCaseCreated}
                              onCheckedChange={(checked) => setTimelineConfig({
                                ...timelineConfig,
                                showCaseCreated: checked as boolean
                              })}
                            />
                            <Label className="text-sm cursor-pointer">Case Created Milestone</Label>
                          </div>
                          <Badge variant="outline" className="text-xs">Milestone</Badge>
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={timelineConfig.showNotes}
                              onCheckedChange={(checked) => setTimelineConfig({
                                ...timelineConfig,
                                showNotes: checked as boolean
                              })}
                            />
                            <Label className="text-sm cursor-pointer">Notes/Updates</Label>
                          </div>
                          <Badge variant="outline" className="text-xs">Activity</Badge>
                        </div>
                      </div>
                    </div>

                    {/* Board Timeline Inclusion */}
                    {customBoards.length > 0 && (
                      <div className="space-y-3">
                        <Label className="text-sm font-medium">Include Board Data in Timeline</Label>
                        <p className="text-xs text-gray-500">
                          Select which boards' items should appear as events in the timeline.
                        </p>

                        <div className="space-y-2 p-3 bg-white rounded-lg border">
                          {customBoards.filter(b => b.enabled).map(board => (
                            <div key={board.boardId} className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  checked={timelineConfig.boardsConfig.find(bc => bc.boardId === board.boardId)?.includeInTimeline || false}
                                  onCheckedChange={(checked) => {
                                    const existingConfig = timelineConfig.boardsConfig.find(bc => bc.boardId === board.boardId);
                                    if (existingConfig) {
                                      setTimelineConfig({
                                        ...timelineConfig,
                                        boardsConfig: timelineConfig.boardsConfig.map(bc =>
                                          bc.boardId === board.boardId
                                            ? { ...bc, includeInTimeline: checked as boolean }
                                            : bc
                                        )
                                      });
                                    } else {
                                      setTimelineConfig({
                                        ...timelineConfig,
                                        boardsConfig: [
                                          ...timelineConfig.boardsConfig,
                                          {
                                            boardId: board.boardId,
                                            boardSlug: board.boardSlug,
                                            boardName: board.boardName,
                                            includeInTimeline: checked as boolean
                                          }
                                        ]
                                      });
                                    }
                                  }}
                                />
                                <Label className="text-sm cursor-pointer">{board.boardName}</Label>
                              </div>
                              <Badge variant="outline" className="text-xs">Board</Badge>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            </>
          )}

          {/* Save Button */}
          <div className="mt-8 flex justify-end">
            <Button onClick={handleSave} disabled={saving} size="lg">
              {saving ? (
                <>
                  <Loader className="h-4 w-4 mr-2" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
