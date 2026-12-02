'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Database,
  Search,
  RefreshCw,
  AlertCircle,
  Filter,
  Download,
  Eye
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
interface BoardColumn {
  id: string;
  title: string;
  type: string;
  description?: string;
}

interface BoardItem {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  state: string;
  column_values: {
    id: string;
    text: string;
    value: string;
    type: string;
    display_value?: string;
    linked_items?: { id: string; name: string }[];
  }[];
}

interface BoardData {
  id: string;
  name: string;
  description?: string;
  state: string;
  boardSlug: string;
  configuredName: string;
  columns: BoardColumn[];
  items: BoardItem[];
  totalItems: number;
}

export default function AttorneyBoardPage() {
  const params = useParams();
  const boardSlug = params.boardSlug as string;

  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  useEffect(() => {
    fetchBoardData();
  }, [boardSlug]);

  const fetchBoardData = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch(`/api/stakeholder/boards/${boardSlug}`, {
        credentials: 'include'
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch board data');
      }

      const data = await response.json();
      setBoard(data.board);
    } catch (err: any) {
      console.error('Error fetching board:', err);
      setError(err.message || 'Failed to load board data');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchBoardData();
    setRefreshing(false);
  };

  const filteredItems = board?.items.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  // Pagination logic
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, endIndex);

  // Reset to page 1 when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const getColumnValue = (item: BoardItem, columnId: string) => {
    const columnValue = item.column_values.find(cv => cv.id === columnId);

    if (!columnValue) return '-';

    // For file columns, return JSX with download links
    if (columnValue.type === 'file' && columnValue.value && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);
        if (parsedValue.files && Array.isArray(parsedValue.files) && parsedValue.files.length > 0) {
          return (
            <div className="flex flex-col gap-1">
              {parsedValue.files.map((file: any, idx: number) => (
                <a
                  key={idx}
                  href={`/api/stakeholder/files/${file.assetId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-600 hover:text-purple-800 underline text-sm flex items-center gap-1"
                >
                  <Eye className="h-3 w-3" />
                  {file.name}
                </a>
              ))}
            </div>
          );
        }
      } catch (e) {
        // Ignore parse errors
      }
    }

    // For board_relation columns, show linked items names
    if (columnValue.type === 'board_relation' && columnValue.linked_items && columnValue.linked_items.length > 0) {
      return columnValue.linked_items.map(li => li.name).join(', ');
    }

    // Check display_value (for mirror and board_relation columns)
    if (columnValue.display_value && columnValue.display_value !== '') {
      return columnValue.display_value;
    }

    // If text is available, use it
    if (columnValue.text && columnValue.text !== '' && columnValue.text !== 'null') {
      return columnValue.text;
    }

    // For columns without text, try to parse value
    if (columnValue.value && columnValue.value !== '' && columnValue.value !== 'null') {
      try {
        const parsedValue = JSON.parse(columnValue.value);

        // Handle different column types
        if (columnValue.type === 'board_relation') {
          // Board relation shows linked item IDs
          if (parsedValue.linkedPulseIds && Array.isArray(parsedValue.linkedPulseIds)) {
            return parsedValue.linkedPulseIds.length > 0
              ? `${parsedValue.linkedPulseIds.length} linked item(s)`
              : '-';
          }
        } else if (columnValue.type === 'mirror') {
          // Mirror column - try to extract text
          if (typeof parsedValue === 'string') {
            return parsedValue;
          } else if (parsedValue.text) {
            return parsedValue.text;
          }
        } else if (parsedValue.text) {
          return parsedValue.text;
        } else if (typeof parsedValue === 'string') {
          return parsedValue;
        }
      } catch (e) {
        // If JSON parse fails, return the raw value
        return columnValue.value;
      }
    }

    return '-';
  };

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar userRole="attorney" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : board ? (
            <>
              {/* Header */}
              <div className="mb-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                      <Database className="h-6 w-6 text-purple-600" />
                      {board.configuredName || board.name}
                    </h1>
                    {board.description && (
                      <p className="text-gray-600 mt-1">{board.description}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRefresh}
                      disabled={refreshing}
                    >
                      {refreshing ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                      Refresh
                    </Button>
                  </div>
                </div>

                {/* Stats */}
                <div className="mt-4 flex gap-4">
                  <Badge variant="secondary">
                    {filteredItems.length} of {board.totalItems} items
                  </Badge>
                  <Badge variant="secondary">
                    {board.columns.length} columns
                  </Badge>
                  <Badge
                    className={board.state === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}
                  >
                    {board.state}
                  </Badge>
                </div>
              </div>

              {/* Search */}
              <div className="mb-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {/* Board Table */}
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Item Name
                          </th>
                          {board.columns.map(column => (
                            <th
                              key={column.id}
                              className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                            >
                              {column.title}
                              <Badge variant="outline" className="ml-2 text-xs">
                                {column.type}
                              </Badge>
                            </th>
                          ))}
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {paginatedItems.length === 0 ? (
                          <tr>
                            <td
                              colSpan={board.columns.length + 2}
                              className="px-4 py-8 text-center text-gray-500"
                            >
                              {searchQuery ? 'No items found matching your search' : 'No items in this board'}
                            </td>
                          </tr>
                        ) : (
                          paginatedItems.map((item, index) => (
                            <tr
                              key={item.id}
                              className={`hover:bg-purple-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}
                            >
                              <td className="px-4 py-3 text-sm font-medium text-gray-900">
                                {item.name}
                              </td>
                              {board.columns.map(column => (
                                <td
                                  key={column.id}
                                  className="px-4 py-3 text-sm text-gray-700"
                                >
                                  {getColumnValue(item, column.id)}
                                </td>
                              ))}
                              <td className="px-4 py-3 text-sm">
                                <Badge
                                  className={
                                    item.state === 'active'
                                      ? 'bg-green-100 text-green-800'
                                      : 'bg-gray-100 text-gray-800'
                                  }
                                >
                                  {item.state || 'active'}
                                </Badge>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>

              {/* Pagination */}
              {filteredItems.length > 0 && (
                <div className="mt-4 flex items-center justify-between">
                  <div className="text-sm text-gray-500">
                    Showing {startIndex + 1} to {Math.min(endIndex, filteredItems.length)} of {filteredItems.length} items
                    {filteredItems.length < board.totalItems && ` (filtered from ${board.totalItems} total)`}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>

                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                        <Button
                          key={page}
                          variant={currentPage === page ? "default" : "outline"}
                          size="sm"
                          onClick={() => setCurrentPage(page)}
                          className="w-10"
                        >
                          {page}
                        </Button>
                      ))}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
