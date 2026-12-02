'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ClientSelector } from '@/components/admin/client-selector';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertCircle,
  RefreshCw,
  Search,
  Briefcase,
  Calendar,
  Users,
  FileText,
  Building2,
  MapPin,
  ClipboardList,
  Gavel,
  Clock,
  Settings,
  Database,
  ArrowRight,
  Layers
} from 'lucide-react';

import { Loader, BrandLoader } from '@/components/ui/loader';
// Board type icons
const BOARD_ICONS: Record<string, any> = {
  cases: Briefcase,
  appointments: Calendar,
  scheduling: Clock,
  contacts: Users,
  companies: Building2,
  locations: MapPin,
  orders: ClipboardList,
  depositions: Gavel,
  documents: FileText,
  custom: Settings
};

// Board type colors
const BOARD_COLORS: Record<string, string> = {
  cases: 'bg-blue-100 text-blue-600',
  appointments: 'bg-green-100 text-green-600',
  scheduling: 'bg-purple-100 text-purple-600',
  contacts: 'bg-orange-100 text-orange-600',
  companies: 'bg-indigo-100 text-indigo-600',
  locations: 'bg-red-100 text-red-600',
  orders: 'bg-yellow-100 text-yellow-600',
  depositions: 'bg-pink-100 text-pink-600',
  documents: 'bg-gray-100 text-gray-600',
  custom: 'bg-slate-100 text-slate-600'
};

interface Board {
  boardId: string;
  boardName: string;
  boardSlug: string;
  workspace: string;
  itemsCount: number;
  purposes: string[];
  primaryPurpose: string;
}

export default function BoardsListPage() {
  const router = useRouter();
  const [selectedClient, setSelectedClient] = useState('');
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (selectedClient) {
      fetchBoards();
    } else {
      setBoards([]);
    }
  }, [selectedClient]);

  const fetchBoards = async () => {
    if (!selectedClient) return;

    try {
      setLoading(true);
      setError(null);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/boards?clientId=${selectedClient}`, {
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch boards');
      }

      setBoards(result.boards || []);
    } catch (err: any) {
      console.error('Error fetching boards:', err);
      setError(err.message || 'Failed to load boards');
    } finally {
      setLoading(false);
    }
  };

  const filteredBoards = boards.filter(board => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return (
      board.boardName.toLowerCase().includes(searchLower) ||
      board.workspace.toLowerCase().includes(searchLower) ||
      board.purposes.some(purpose => purpose.toLowerCase().includes(searchLower))
    );
  });

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-100 rounded-lg">
            <Layers className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Monday.com Boards</h1>
            <p className="text-gray-600">
              {boards.length > 0 ? `${boards.length} boards available` : 'Select a client to view their boards'}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={fetchBoards} disabled={!selectedClient || loading}>
          {loading ? (
            <Loader className="h-4 w-4" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Client Selector */}
      <Card>
        <CardHeader>
          <CardTitle>Select Client</CardTitle>
          <CardDescription>
            Choose a medical practice to view their configured boards
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClientSelector
            value={selectedClient}
            onValueChange={setSelectedClient}
            placeholder="Select a medical practice..."
            required
            showLabel={false}
          />
        </CardContent>
      </Card>

      {/* Error Alert */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Boards List */}
      {selectedClient && !error && (
        <div className="space-y-4">
          {/* Search */}
          {boards.length > 0 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="text"
                placeholder="Search boards by name, workspace, or purpose..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          )}

          {loading ? (
            <Card>
              <CardContent className="py-12">
                <div className="flex items-center justify-center">
                  <BrandLoader label="Loading boards" />
                </div>
              </CardContent>
            </Card>
          ) : boards.length === 0 ? (
            <Card>
              <CardContent className="py-12">
                <div className="text-center">
                  <Database className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Boards Configured</h3>
                  <p className="text-gray-600 mb-4">
                    This client doesn't have any boards configured yet.
                  </p>
                  <Button onClick={() => router.push('/dashboard/admin/monday')}>
                    Configure Boards
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Boards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredBoards.map((board) => {
                  const BoardIcon = BOARD_ICONS[board.primaryPurpose] || Settings;
                  const iconColor = BOARD_COLORS[board.primaryPurpose] || BOARD_COLORS.custom;

                  return (
                    <Card
                      key={board.boardId}
                      className="hover:shadow-lg transition-shadow cursor-pointer group"
                      onClick={() => router.push(`/dashboard/admin/boards/${board.boardSlug}?clientId=${selectedClient}`)}
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div className={`p-3 rounded-lg ${iconColor}`}>
                            <BoardIcon className="h-6 w-6" />
                          </div>
                          <ArrowRight className="h-5 w-5 text-gray-400 group-hover:text-blue-600 transition-colors" />
                        </div>
                        <CardTitle className="mt-4 line-clamp-1">{board.boardName}</CardTitle>
                        <CardDescription className="line-clamp-1">
                          {board.workspace}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-sm">
                            <span className="text-gray-600">Items</span>
                            <span className="font-semibold text-gray-900">{board.itemsCount || 0}</span>
                          </div>

                          {board.purposes && board.purposes.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {board.purposes.slice(0, 3).map((purpose) => (
                                <Badge key={purpose} variant="outline" className="text-xs capitalize">
                                  {purpose}
                                </Badge>
                              ))}
                              {board.purposes.length > 3 && (
                                <Badge variant="outline" className="text-xs">
                                  +{board.purposes.length - 3}
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Results count */}
              {searchQuery && (
                <div className="text-sm text-gray-600 text-center">
                  Showing {filteredBoards.length} of {boards.length} boards
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
