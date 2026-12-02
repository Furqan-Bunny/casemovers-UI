'use client';

import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { ClientSelector } from '@/components/admin/client-selector';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertCircle,
  RefreshCw,
  Search,
  Download,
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
  ChevronLeft,
  ChevronRight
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

export default function DynamicBoardPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const boardSlug = params.boardSlug as string;
  const clientIdFromUrl = searchParams.get('clientId');

  const [selectedClient, setSelectedClient] = useState(clientIdFromUrl || '');
  const [boardData, setBoardData] = useState<any>(null);
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10); // Items per page

  // Set client from URL parameter on mount
  useEffect(() => {
    if (clientIdFromUrl && !selectedClient) {
      setSelectedClient(clientIdFromUrl);
    }
  }, [clientIdFromUrl]);

  useEffect(() => {
    if (selectedClient) {
      fetchBoardData();
    }
  }, [selectedClient, boardSlug]);

  const fetchBoardData = async () => {
    if (!selectedClient) return;

    try {
      setLoading(true);
      setError(null);

      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/boards/${boardSlug}?clientId=${selectedClient}`, {
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      const result = await response.json();

      console.log('API Response:', result);
      console.log('Board Data:', result.board);
      console.log('Data Array:', result.data);
      console.log('Data Length:', result.data?.length);

      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch board data');
      }

      setBoardData(result.board);
      setData(result.data || []);
    } catch (err: any) {
      console.error('Error fetching board data:', err);
      setError(err.message || 'Failed to load board data');
    } finally {
      setLoading(false);
    }
  };

  const BoardIcon = boardData?.primaryPurpose ? BOARD_ICONS[boardData.primaryPurpose] || Settings : Settings;

  // Define proper column order
  const columnOrder = [
    'patientName',
    'caseId',
    'dateOfBirth',
    'dateOfInjury',
    'phoneNumber',
    'email',
    'address',
    'status',
    'caseStatus',
    'attorneyName',
    'attorneyContact',
    'lawFirm',
    'referralType',
    'location',
    'diagnosis',
    'insuranceProvider',
    'claimNumber'
  ];

  // Column display names
  const columnDisplayNames: Record<string, string> = {
    'patientName': 'Patient Name',
    'caseId': 'Case ID',
    'dateOfBirth': 'Date of Birth',
    'dateOfInjury': 'Date of Injury',
    'phoneNumber': 'Phone Number',
    'email': 'Email',
    'address': 'Address',
    'status': 'Status',
    'caseStatus': 'Case Status',
    'attorneyName': 'Attorney Name',
    'attorneyContact': 'Attorney Contact',
    'lawFirm': 'Law Firm',
    'referralType': 'Referral Type',
    'location': 'Location',
    'diagnosis': 'Diagnosis',
    'insuranceProvider': 'Insurance Provider',
    'claimNumber': 'Claim Number'
  };

  // Process data to include _itemName as patientName if not already present
  const processedData = data.map(item => {
    const processed = { ...item };

    // If patientName doesn't exist but _itemName does, use it
    if (!processed.patientName && !processed.name && processed._itemName) {
      processed.patientName = processed._itemName;
    }

    // Flatten customFields into main object for display
    if (processed.customFields && typeof processed.customFields === 'object') {
      Object.keys(processed.customFields).forEach(key => {
        // Only add if not already present in main object
        if (!processed[key]) {
          processed[key] = processed.customFields[key];
        }
      });
    }

    return processed;
  });

  // Get ordered columns from first item
  const getOrderedColumns = (item: any): string[] => {
    if (!item) return [];

    const availableFields = Object.keys(item).filter(
      key => !key.startsWith('_') && key !== 'id' && key !== 'customFields'
    );

    // First add columns in defined order
    const orderedCols = columnOrder.filter(col => availableFields.includes(col));

    // Then add any remaining columns that aren't in the order list
    const remainingCols = availableFields.filter(field => !columnOrder.includes(field));

    return [...orderedCols, ...remainingCols];
  };

  const filteredData = processedData.filter(item => {
    if (!searchQuery) return true;
    const searchLower = searchQuery.toLowerCase();
    return Object.values(item).some(value =>
      String(value).toLowerCase().includes(searchLower)
    );
  });

  // Pagination calculations
  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedData = filteredData.slice(startIndex, endIndex);

  // Reset to page 1 when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    const maxPagesToShow = 5;

    if (totalPages <= maxPagesToShow) {
      // Show all pages if total is small
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Show first page
      pages.push(1);

      // Calculate range around current page
      let startPage = Math.max(2, currentPage - 1);
      let endPage = Math.min(totalPages - 1, currentPage + 1);

      // Adjust if at the beginning
      if (currentPage <= 3) {
        endPage = 4;
      }

      // Adjust if at the end
      if (currentPage >= totalPages - 2) {
        startPage = totalPages - 3;
      }

      // Add ellipsis if needed
      if (startPage > 2) {
        pages.push('...');
      }

      // Add middle pages
      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }

      // Add ellipsis if needed
      if (endPage < totalPages - 1) {
        pages.push('...');
      }

      // Show last page
      pages.push(totalPages);
    }

    return pages;
  };

  return (
    <div className="p-6 space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-100 rounded-lg">
            <BoardIcon className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 capitalize">
              {boardSlug.replace(/-/g, ' ')}
            </h1>
            <p className="text-gray-600">
              {boardData ? `${boardData.boardName} - ${boardData.itemsCount || 0} items` : 'Select a client to view data'}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchBoardData} disabled={!selectedClient || loading}>
            {loading ? (
              <Loader className="h-4 w-4" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
          <Button variant="outline" size="sm" disabled={!selectedClient || data.length === 0}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Client Selector */}
      <Card>
        <CardHeader>
          <CardTitle>Select Client</CardTitle>
          <CardDescription>
            Choose a medical practice to view their board data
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

      {/* Board Data */}
      {selectedClient && !error && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Board Data</CardTitle>
                <CardDescription>
                  {boardData && `Viewing ${boardData.boardName} for selected client`}
                </CardDescription>
              </div>
              {boardData && (
                <div className="flex gap-2">
                  {boardData.purposes?.map((purpose: string) => (
                    <Badge key={purpose} variant="outline" className="capitalize">
                      {purpose}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <BrandLoader label="Loading board data" />
              </div>
            ) : data.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No Data Found</h3>
                <p className="text-gray-600">
                  No synced data available for this board. Try syncing from Monday.com.
                </p>
              </div>
            ) : (
              <>
                {/* Search */}
                <div className="mb-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      type="text"
                      placeholder="Search data..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>

                {/* Data Table */}
                <div className="border rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-gray-50">
                          {paginatedData[0] && getOrderedColumns(paginatedData[0]).map((key) => (
                            <TableHead key={key} className="font-semibold whitespace-nowrap">
                              {columnDisplayNames[key] || key.replace(/([A-Z])/g, ' $1').trim()}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedData.map((item, index) => (
                          <TableRow key={item.id || index}>
                            {getOrderedColumns(item).map((key) => (
                              <TableCell key={key} className="whitespace-nowrap">
                                {typeof item[key] === 'object' && item[key] !== null
                                  ? JSON.stringify(item[key])
                                  : String(item[key] || '-')}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-4 flex items-center justify-between">
                    <div className="text-sm text-gray-600">
                      Showing {startIndex + 1} to {Math.min(endIndex, filteredData.length)} of {filteredData.length} items
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Previous Button */}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>

                      {/* Page Numbers */}
                      <div className="flex items-center gap-1">
                        {getPageNumbers().map((pageNum, index) => (
                          pageNum === '...' ? (
                            <span key={`ellipsis-${index}`} className="px-2 text-gray-500">...</span>
                          ) : (
                            <Button
                              key={pageNum}
                              variant={currentPage === pageNum ? "default" : "outline"}
                              size="sm"
                              onClick={() => setCurrentPage(pageNum as number)}
                              className="min-w-[40px]"
                            >
                              {pageNum}
                            </Button>
                          )
                        ))}
                      </div>

                      {/* Next Button */}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* Summary when no pagination needed */}
                {totalPages <= 1 && (
                  <div className="mt-4 text-sm text-gray-600">
                    Showing all {filteredData.length} items
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
