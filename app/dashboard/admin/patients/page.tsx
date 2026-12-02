'use client';

import { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Search,
  Filter,
  Download,
  RefreshCw,
  MoreVertical,
  Eye,
  Upload,
  Calendar,
  FileText,
  Users,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { formatDistanceToNow } from 'date-fns';

import { Loader } from '@/components/ui/loader';
interface Patient {
  id: string;
  _mondayItemId?: string;
  _boardId?: string;
  _boardName?: string;
  _clientId?: string;
  _lastSyncedAt?: any;
  _itemName?: string;
  // Common mapped fields - these may vary based on field mappings
  patientName?: string;
  name?: string;
  caseId?: string;
  dateOfBirth?: string;
  dateOfInjury?: string;
  status?: string;
  referralType?: string;
  attorneyName?: string;
  attorneyContact?: string;
  location?: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  diagnosis?: string;
  insuranceProvider?: string;
  claimNumber?: string;
  customFields?: Record<string, any>; // Custom fields from Monday
  [key: string]: any; // For dynamic fields
}

interface FieldMapping {
  [key: string]: {
    boardId: string;
    boardName: string;
    columnId: string;
    columnName: string;
    columnType: string;
  };
}

export default function AdminPatientsPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterBoard, setFilterBoard] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [uniqueBoards, setUniqueBoards] = useState<string[]>([]);
  const [uniqueStatuses, setUniqueStatuses] = useState<string[]>([]);
  const [customFieldKeys, setCustomFieldKeys] = useState<string[]>([]);
  const [dataFetched, setDataFetched] = useState(false);
  const [fieldMappings, setFieldMappings] = useState<FieldMapping>({});
  const [mappedFields, setMappedFields] = useState<string[]>([]);
  const itemsPerPage = 10;

  // Safe value renderer - handles all types of values
  const renderFieldValue = (value: any): string => {
    if (value === null || value === undefined || value === '') {
      return '-';
    }
    
    // Handle primitive types
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    
    // Handle dates
    if (value instanceof Date) {
      return value.toLocaleDateString();
    }
    
    // Handle Firestore timestamps
    if (value && value._seconds) {
      return new Date(value._seconds * 1000).toLocaleDateString();
    }
    
    // Handle arrays
    if (Array.isArray(value)) {
      return value.map(item => {
        if (typeof item === 'object' && item !== null) {
          return item.text || item.name || item.label || JSON.stringify(item);
        }
        return String(item);
      }).join(', ');
    }
    
    // Handle objects
    if (typeof value === 'object') {
      // Check for common object patterns
      if (value.text) return value.text;
      if (value.label) return value.label;
      if (value.name) return value.name;
      if (value.value) return String(value.value);
      
      // Try to stringify
      try {
        return JSON.stringify(value);
      } catch {
        return '[Complex Object]';
      }
    }
    
    return String(value);
  };

  useEffect(() => {
    fetchPatientsFromAPI();
    fetchFieldMappings();
  }, []);

  useEffect(() => {
  }, [customFieldKeys]);

  const fetchFieldMappings = async () => {
    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      // Fetch field mappings from all clients
      const response = await fetch('/api/admin/field-mappings', {
        headers: {
          'x-csrf-token': csrfToken || ''
        }
      });
      
      if (response.ok) {
        const data = await response.json();
        
        // Combine all field mappings from all clients
        const allMappings: FieldMapping = {};
        const allMappedFields = new Set<string>();
        
        if (data.mappings) {
          Object.entries(data.mappings).forEach(([clientId, clientMappings]: [string, any]) => {
            if (clientMappings && typeof clientMappings === 'object') {
              Object.entries(clientMappings).forEach(([fieldKey, mapping]: [string, any]) => {
                if (mapping && mapping.columnId) {
                  allMappings[fieldKey] = mapping;
                  allMappedFields.add(fieldKey);
                }
              });
            }
          });
        }
        
        
        setFieldMappings(allMappings);
        setMappedFields(Array.from(allMappedFields).sort());
      }
    } catch (error) {
    }
  };

  const fetchPatientsFromAPI = async () => {
    setLoading(true);
    // Don't reset customFieldKeys here
    try {
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch('/api/admin/patients', {
        headers: {
          'x-csrf-token': csrfToken || ''
        }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch patients');
      }
      
      const data = await response.json();
      
      
      const patientsData = data.patients || [];
      
      // Debug: Check first patient's customFields
      if (patientsData.length > 0) {
        
        // Check all patients for customFields
        patientsData.forEach((patient: any, index: number) => {
          if (patient.customFields && Object.keys(patient.customFields).length > 0) {
          }
        });
      }
      
      // Debug: Check _lastSyncedAt field
      if (patientsData.length > 0) {
      }
      
      setPatients(patientsData);
      setUniqueBoards(data.boards?.map((b: any) => b.boardName) || []);
      setUniqueStatuses(data.statuses || []);
      setTotalPages(Math.ceil((patientsData.length || 0) / itemsPerPage));
      
      // Simple approach - get all unique custom field keys from all patients
      const allCustomKeys = new Set<string>();
      const allDynamicFields = new Set<string>();
      
      // Fields jo already fixed columns mein show ho rahe hain
      const fixedColumns = [
        '_mondayItemId', '_boardId', '_boardName', '_clientId', 
        '_lastSyncedAt', '_itemName', '_createdAt', '_updatedAt',
        '_collectionName', '_syncVersion', '_id', 'id',
        'patientName', 'name', 'caseId', 'dateOfBirth', 'dateOfInjury', 
        'status', 'attorneyName', 'attorneyEmail', 'attorneyContact', 
        'location', 'phoneNumber', 'email', 'address', 'phone', 'customFields'
      ];
      
      patientsData.forEach((patient: Patient) => {
        // Get all custom fields from customFields object
        if (patient.customFields && typeof patient.customFields === 'object') {
          Object.keys(patient.customFields).forEach(key => {
            allCustomKeys.add(key);
          });
        }
        
        // Get other dynamic fields (like appointmentStatus, caseStatus, etc)
        Object.keys(patient).forEach(key => {
          if (!fixedColumns.includes(key)) {
            allDynamicFields.add(key);
          }
        });
      });
      
      // Combine both - custom fields from customFields object + other dynamic fields
      const allFieldsToShow = [...Array.from(allDynamicFields), ...Array.from(allCustomKeys)];
      const uniqueFields = [...new Set(allFieldsToShow)].sort();
      
      
      setCustomFieldKeys(uniqueFields);
      setDataFetched(true);
      
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const getPatientName = (patient: Patient): string => {
    return patient.patientName || 
           patient.name || 
           patient._itemName || 
           patient.customFields?.patientName || 
           patient.customFields?.name ||
           patient.customFields?.['Patient Name'] ||
           'N/A';
  };

  const getPatientPhone = (patient: Patient): string => {
    return patient.phoneNumber || 
           patient.phone || 
           patient.customFields?.phoneNumber || 
           patient.customFields?.phone ||
           patient.customFields?.['Phone Number'] ||
           patient.customFields?.['Patient Phone'] ||
           'N/A';
  };

  const getPatientEmail = (patient: Patient): string => {
    return patient.email || 
           patient.customFields?.email ||
           patient.customFields?.['Email'] ||
           patient.customFields?.['Patient Email'] ||
           'N/A';
  };

  const getStatusColor = (status: string) => {
    const statusColors: { [key: string]: string } = {
      'Intake': 'bg-blue-100 text-blue-800',
      'Initial Scheduling in Progress': 'bg-yellow-100 text-yellow-800',
      'Initial Evaluation': 'bg-purple-100 text-purple-800',
      'Physical Therapy': 'bg-green-100 text-green-800',
      'Follow up after PT': 'bg-indigo-100 text-indigo-800',
      'Pending imaging': 'bg-orange-100 text-orange-800',
      'Follow up after imaging': 'bg-pink-100 text-pink-800',
      'Conversion Lost': 'bg-red-100 text-red-800',
      'Active': 'bg-green-100 text-green-800',
      'Inactive': 'bg-gray-100 text-gray-800',
      'Pending': 'bg-yellow-100 text-yellow-800'
    };
    return statusColors[status] || 'bg-gray-100 text-gray-800';
  };

  const getReferralTypeColor = (type: string) => {
    const typeColors: { [key: string]: string } = {
      'Personal Injury': 'bg-blue-100 text-blue-800',
      'Workers Comp': 'bg-green-100 text-green-800',
      'Auto Accident': 'bg-orange-100 text-orange-800',
      'Medical Malpractice': 'bg-red-100 text-red-800'
    };
    return typeColors[type] || 'bg-gray-100 text-gray-800';
  };

  // Directly compute custom fields from current patients data
  const computeCustomFields = () => {
    const allFields = new Set<string>();
    const fixedColumns = [
      '_mondayItemId', '_boardId', '_boardName', '_clientId', 
      '_lastSyncedAt', '_itemName', '_createdAt', '_updatedAt',
      '_collectionName', '_syncVersion', '_id', 'id',
      'patientName', 'name', 'caseId', 'dateOfBirth', 'dateOfInjury', 
      'status', 'attorneyName', 'attorneyEmail', 'attorneyContact', 
      'location', 'phoneNumber', 'email', 'address', 'phone', 'customFields'
    ];
    
    // Use filteredPatients if available, otherwise use patients
    const patientsToCheck = patients.length > 0 ? patients : [];
    
    patientsToCheck.forEach((patient: Patient, index: number) => {
      // Debug first patient
      if (index === 0) {
      }
      
      // Get fields from main object
      Object.keys(patient).forEach(key => {
        if (!fixedColumns.includes(key)) {
          allFields.add(key);
        }
      });
      
      // Get fields from customFields object
      if (patient.customFields && typeof patient.customFields === 'object') {
        Object.keys(patient.customFields).forEach(key => {
          allFields.add(key);
        });
      }
    });
    
    const finalFields = Array.from(allFields).sort();
    return finalFields;
  };
  
  // Use useMemo to compute only when patients change
  const dynamicFields = useMemo(() => {
    const fields = computeCustomFields();
    
    // If no fields computed but we know they should exist, use customFieldKeys as fallback
    if (fields.length === 0 && customFieldKeys.length > 0) {
      return customFieldKeys;
    }
    
    return fields;
  }, [patients, customFieldKeys]);

  const filteredPatients = patients.filter(patient => {
    const patientName = getPatientName(patient).toLowerCase();
    const patientPhone = getPatientPhone(patient);
    const patientEmail = getPatientEmail(patient).toLowerCase();
    
    const matchesSearch = 
      patientName.includes(searchQuery.toLowerCase()) ||
      (patient.caseId && patient.caseId.toLowerCase().includes(searchQuery.toLowerCase())) ||
      patientEmail.includes(searchQuery.toLowerCase()) ||
      patientPhone.includes(searchQuery);
    
    const matchesStatus = filterStatus === 'all' || patient.status === filterStatus;
    const matchesBoard = filterBoard === 'all' || patient._boardName === filterBoard;
    
    return matchesSearch && matchesStatus && matchesBoard;
  });

  const paginatedPatients = filteredPatients.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleRefresh = async () => {
    await fetchPatientsFromAPI();
  };

  const handleViewPatient = (patientId: string) => {
    router.push(`/dashboard/admin/patients/${patientId}`);
  };

  const formatSyncTime = (timestamp: any) => {
    if (!timestamp) return 'Never';
    
    try {
      let date: Date;
      
      // Handle Firestore timestamp
      if (timestamp && timestamp._seconds) {
        date = new Date(timestamp._seconds * 1000);
      }
      // Handle Firestore server timestamp with toDate method
      else if (timestamp && typeof timestamp.toDate === 'function') {
        date = timestamp.toDate();
      }
      // Handle Firestore nanoseconds format
      else if (timestamp && timestamp.seconds) {
        date = new Date(timestamp.seconds * 1000);
      }
      // Handle ISO string or other date formats
      else if (typeof timestamp === 'string' || typeof timestamp === 'number') {
        date = new Date(timestamp);
      }
      // Handle Date object
      else if (timestamp instanceof Date) {
        date = timestamp;
      }
      else {
        return 'Recently';
      }
      
      // Check if date is valid
      if (isNaN(date.getTime())) {
        return 'Recently';
      }
      
      return formatDistanceToNow(date, { addSuffix: true });
    } catch (error) {
      return 'Recently';
    }
  };

  return (
    <div className="w-full">
      <div className="p-4 md:p-6">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">All Patients</h1>
          <p className="text-gray-600">View all synced patient data from Monday.com boards</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{patients.length}</div>
                <p className="text-xs text-muted-foreground">Synced from all boards</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Boards Connected</CardTitle>
                <Database className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{uniqueBoards.length}</div>
                <p className="text-xs text-muted-foreground">Active Monday boards</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">In Treatment</CardTitle>
                <Briefcase className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {patients.filter(p => p.status === 'Physical Therapy' || p.status === 'Active').length}
                </div>
                <p className="text-xs text-muted-foreground">Active cases</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Pending Evaluation</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {patients.filter(p => p.status === 'Initial Evaluation' || p.status === 'Pending').length}
                </div>
                <p className="text-xs text-muted-foreground">Awaiting evaluation</p>
              </CardContent>
            </Card>
        </div>

        {/* Filters and Actions */}
        <Card className="mb-6 w-full">
            <CardContent className="p-4 md:p-6">
              <div className="flex flex-col gap-4">
                {/* Search Bar */}
                <div className="w-full">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search patients..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 w-full"
                    />
                  </div>
                </div>
                
                {/* Filters and Actions Row */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <Filter className="h-4 w-4 mr-2" />
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      {uniqueStatuses.map(status => (
                        <SelectItem key={status} value={status}>{status}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={filterBoard} onValueChange={setFilterBoard}>
                    <SelectTrigger className="w-full sm:w-[180px]">
                      <Database className="h-4 w-4 mr-2" />
                      <SelectValue placeholder="Board" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Boards</SelectItem>
                      {uniqueBoards.map(board => (
                        <SelectItem key={board} value={board}>{board}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex gap-2 ml-auto">
                    <Button 
                      variant="outline"
                      onClick={handleRefresh}
                      disabled={loading}
                      size="sm"
                      className="whitespace-nowrap"
                    >
                      {loading ? <Loader className="h-4 w-4 sm:mr-2" /> : <RefreshCw className="h-4 w-4 sm:mr-2" />}
                      <span className="hidden sm:inline">Refresh</span>
                    </Button>

                    <Button variant="outline" size="sm" className="whitespace-nowrap">
                      <Download className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Export</span>
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
        </Card>

        {/* Patients Table */}
        <Card className="w-full overflow-hidden">
            <CardHeader>
              <CardTitle>Patient Data</CardTitle>
              <CardDescription>
                All patient data synced from Monday.com boards across all clients
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-8 px-6">
                  <Loader className="h-8 w-8 text-gray-400" />
                </div>
              ) : paginatedPatients.length === 0 ? (
                <div className="p-6">
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      {patients.length === 0 
                        ? "No patient data found. Please sync data from Monday.com first."
                        : "No patients found matching your search criteria."}
                    </AlertDescription>
                  </Alert>
                </div>
              ) : (
                <>
                  {/* Desktop Table View */}
                  <div className="hidden lg:block w-full">
                    <div className="overflow-x-auto rounded-lg border">
                      <Table className="min-w-[1500px]">
                    <TableHeader className="sticky top-0 bg-white z-10">
                      <TableRow>
                        {/* Fixed columns that always show */}
                        <TableHead>Patient Name</TableHead>
                        <TableHead>Board</TableHead>
                        
                        {/* Dynamic columns based on field mappings */}
                        {(() => {
                          // If we have field mappings, show all mapped fields
                          if (mappedFields.length > 0) {
                            return mappedFields.map(fieldKey => {
                              const mapping = fieldMappings[fieldKey];
                              const displayName = mapping?.columnName || fieldKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                              return (
                                <TableHead key={fieldKey} className="border-l">
                                  {displayName}
                                </TableHead>
                              );
                            });
                          }
                          
                          // Fallback: Show columns based on actual data
                          const dynamicColumns = new Map<string, { key: string, hasData: boolean }>();
                          
                          const skipFields = [
                            '_mondayItemId', '_boardId', '_boardName', '_clientId', 
                            '_lastSyncedAt', '_itemName', '_createdAt', '_updatedAt',
                            '_collectionName', '_syncVersion', '_id', 'id',
                            'patientName', 'name', 'customFields'
                          ];
                          
                          paginatedPatients.forEach(patient => {
                            Object.keys(patient).forEach(key => {
                              if (!skipFields.includes(key)) {
                                const value = patient[key];
                                const hasValue = value !== null && value !== undefined && value !== '';
                                if (hasValue || dynamicColumns.has(key)) {
                                  dynamicColumns.set(key, { 
                                    key, 
                                    hasData: dynamicColumns.get(key)?.hasData || hasValue 
                                  });
                                }
                              }
                            });
                            
                            if (patient.customFields && typeof patient.customFields === 'object') {
                              Object.keys(patient.customFields).forEach(key => {
                                const value = patient.customFields[key];
                                const hasValue = value !== null && value !== undefined && value !== '';
                                const columnKey = `customField_${key}`;
                                if (hasValue || dynamicColumns.has(columnKey)) {
                                  dynamicColumns.set(columnKey, { 
                                    key, 
                                    hasData: dynamicColumns.get(columnKey)?.hasData || hasValue 
                                  });
                                }
                              });
                            }
                          });
                          
                          return Array.from(dynamicColumns.entries())
                            .filter(([_, info]) => info.hasData)
                            .sort((a, b) => a[0].localeCompare(b[0]))
                            .map(([columnKey, info]) => (
                              <TableHead key={columnKey} className="border-l">
                                {info.key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                              </TableHead>
                            ));
                        })()}
                        
                        <TableHead>Client</TableHead>
                        <TableHead>Last Synced</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedPatients.map((patient) => {
                        // Build dynamic columns data for this row
                        const dynamicColumns = new Map<string, { key: string, hasData: boolean }>();
                        const skipFields = [
                          '_mondayItemId', '_boardId', '_boardName', '_clientId', 
                          '_lastSyncedAt', '_itemName', '_createdAt', '_updatedAt',
                          '_collectionName', '_syncVersion', '_id', 'id',
                          'patientName', 'name', 'customFields'
                        ];
                        
                        // Collect columns exactly as in header
                        paginatedPatients.forEach(p => {
                          Object.keys(p).forEach(key => {
                            if (!skipFields.includes(key)) {
                              const value = p[key];
                              const hasValue = value !== null && value !== undefined && value !== '';
                              if (hasValue || dynamicColumns.has(key)) {
                                dynamicColumns.set(key, { 
                                  key, 
                                  hasData: dynamicColumns.get(key)?.hasData || hasValue 
                                });
                              }
                            }
                          });
                          
                          if (p.customFields && typeof p.customFields === 'object') {
                            Object.keys(p.customFields).forEach(key => {
                              const value = p.customFields[key];
                              const hasValue = value !== null && value !== undefined && value !== '';
                              const columnKey = `customField_${key}`;
                              if (hasValue || dynamicColumns.has(columnKey)) {
                                dynamicColumns.set(columnKey, { 
                                  key, 
                                  hasData: dynamicColumns.get(columnKey)?.hasData || hasValue 
                                });
                              }
                            });
                          }
                        });
                        
                        return (
                          <TableRow key={patient.id} className="hover:bg-gray-50">
                            {/* Fixed columns */}
                            <TableCell className="font-medium">
                              <div>
                                <div>{getPatientName(patient)}</div>
                                {getPatientEmail(patient) !== 'N/A' && (
                                  <div className="text-sm text-gray-500 flex items-center gap-2 mt-1">
                                    <Mail className="h-3 w-3" />
                                    {getPatientEmail(patient)}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {patient._boardName || 'Unknown Board'}
                              </Badge>
                            </TableCell>
                            
                            {/* Dynamic columns matching header */}
                            {(() => {
                              // If we have field mappings, show all mapped fields
                              if (mappedFields.length > 0) {
                                return mappedFields.map(fieldKey => {
                                  // Check main object and customFields for the value
                                  const value = patient[fieldKey] || patient.customFields?.[fieldKey] || '';
                                  
                                  // Special rendering for certain field types
                                  if (fieldKey === 'status' || fieldKey === 'caseStatus' || fieldKey === 'appointmentStatus') {
                                    return (
                                      <TableCell key={fieldKey} className="border-l">
                                        {value ? (
                                          <Badge className={getStatusColor(value)}>
                                            {value}
                                          </Badge>
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  if (fieldKey === 'referralType' || fieldKey === 'referral_type') {
                                    return (
                                      <TableCell key={fieldKey} className="border-l">
                                        {value ? (
                                          <Badge className={getReferralTypeColor(value)}>
                                            {value}
                                          </Badge>
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  if (fieldKey === 'dateOfBirth' || fieldKey === 'dateOfInjury' || fieldKey.includes('date')) {
                                    return (
                                      <TableCell key={fieldKey} className="border-l">
                                        {value ? (
                                          (() => {
                                            try {
                                              return new Date(value).toLocaleDateString();
                                            } catch {
                                              return renderFieldValue(value);
                                            }
                                          })()
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  return (
                                    <TableCell key={fieldKey} className="border-l">
                                      {renderFieldValue(value)}
                                    </TableCell>
                                  );
                                });
                              }
                              
                              // Fallback to existing logic
                              return Array.from(dynamicColumns.entries())
                                .filter(([_, info]) => info.hasData)
                                .sort((a, b) => a[0].localeCompare(b[0]))
                                .map(([columnKey, info]) => {
                                // Check if it's a custom field
                                if (columnKey.startsWith('customField_')) {
                                  const fieldKey = info.key;
                                  const value = patient.customFields?.[fieldKey];
                                  return (
                                    <TableCell key={columnKey} className="border-l">
                                      {renderFieldValue(value)}
                                    </TableCell>
                                  );
                                } else {
                                  // Regular field
                                  const value = patient[info.key];
                                  
                                  // Special rendering for certain field types
                                  if (info.key === 'status' || info.key === 'caseStatus' || info.key === 'appointmentStatus') {
                                    return (
                                      <TableCell key={columnKey} className="border-l">
                                        {value ? (
                                          <Badge className={getStatusColor(value)}>
                                            {value}
                                          </Badge>
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  if (info.key === 'referralType' || info.key === 'referral_type') {
                                    return (
                                      <TableCell key={columnKey} className="border-l">
                                        {value ? (
                                          <Badge className={getReferralTypeColor(value)}>
                                            {value}
                                          </Badge>
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  if (info.key === 'dateOfBirth' || info.key === 'dateOfInjury') {
                                    return (
                                      <TableCell key={columnKey} className="border-l">
                                        {value ? (
                                          (() => {
                                            try {
                                              return new Date(value).toLocaleDateString();
                                            } catch {
                                              return renderFieldValue(value);
                                            }
                                          })()
                                        ) : '-'}
                                      </TableCell>
                                    );
                                  }
                                  
                                  return (
                                    <TableCell key={columnKey} className="border-l">
                                      {renderFieldValue(value)}
                                    </TableCell>
                                  );
                                }
                              });
                            })()}
                            
                            {/* Fixed trailing columns */}
                            <TableCell>
                              <Badge variant="secondary">
                                {patient._clientId || 'Unknown'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-sm text-gray-500">
                              {formatSyncTime(patient._lastSyncedAt)}
                            </TableCell>
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                  <DropdownMenuItem 
                                    onClick={() => handleViewPatient(patient.id)}
                                    className="cursor-pointer"
                                  >
                                    <Eye className="h-4 w-4 mr-2" />
                                    View Details
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem>
                                    <Database className="h-4 w-4 mr-2" />
                                    View in Monday.com
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                      </Table>
                    </div>
                  </div>

                  {/* Mobile Card View */}
                  <div className="lg:hidden space-y-4">
                    {paginatedPatients.map((patient) => (
                      <Card key={patient.id} className="p-4">
                        <div className="space-y-3">
                          {/* Patient Name and Board */}
                          <div className="flex justify-between items-start">
                            <div>
                              <h3 className="font-semibold text-lg">{getPatientName(patient)}</h3>
                              <Badge variant="outline" className="mt-1">
                                {patient._boardName || 'Unknown Board'}
                              </Badge>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem 
                                  onClick={() => handleViewPatient(patient.id)}
                                  className="cursor-pointer"
                                >
                                  <Eye className="h-4 w-4 mr-2" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem>
                                  <Database className="h-4 w-4 mr-2" />
                                  View in Monday
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>

                          {/* Contact Info */}
                          <div className="space-y-2 text-sm">
                            {getPatientEmail(patient) !== 'N/A' && (
                              <div className="flex items-center gap-2 text-gray-600">
                                <Mail className="h-3 w-3" />
                                <span className="truncate">{getPatientEmail(patient)}</span>
                              </div>
                            )}
                            {getPatientPhone(patient) !== 'N/A' && (
                              <div className="flex items-center gap-2 text-gray-600">
                                <Phone className="h-3 w-3" />
                                <span>{getPatientPhone(patient)}</span>
                              </div>
                            )}
                            {(() => {
                              const location = patient.location || patient.customFields?.location || patient.customFields?.address;
                              return location && (
                                <div className="flex items-center gap-2 text-gray-600">
                                  <MapPin className="h-3 w-3" />
                                  <span>{renderFieldValue(location)}</span>
                                </div>
                              );
                            })()}
                          </div>

                          {/* Status and Info */}
                          <div className="flex flex-wrap gap-2">
                            {(() => {
                              const status = patient.status || patient.caseStatus || patient.appointmentStatus || patient.customFields?.status || patient.customFields?.caseStatus || patient.customFields?.appointmentStatus;
                              return status && (
                                <Badge className={getStatusColor(status)}>
                                  {status}
                                </Badge>
                              );
                            })()}
                            {(() => {
                              const referralType = patient.referralType || patient.referral_type || patient.customFields?.referralType || patient.customFields?.referral_type || patient.customFields?.['Referral Type'];
                              return referralType && (
                                <Badge className={getReferralTypeColor(referralType)}>
                                  {referralType}
                                </Badge>
                              );
                            })()}
                            {(() => {
                              const caseId = patient.caseId || patient.customFields?.caseId || patient.customFields?.['Case ID'] || patient._mondayItemId;
                              return caseId && (
                                <Badge variant="outline">
                                  Case: {caseId}
                                </Badge>
                              );
                            })()}
                          </div>

                          {/* Custom Fields */}
                          {patient.customFields && Object.keys(patient.customFields).length > 0 && (
                            <div className="pt-2 border-t space-y-1">
                              <div className="text-xs font-medium text-gray-500 mb-1">Custom Fields:</div>
                              {Object.entries(patient.customFields).map(([key, value]) => (
                                <div key={key} className="text-sm">
                                  <span className="font-medium text-gray-600">
                                    {key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}:
                                  </span>{' '}
                                  <span className="text-gray-900">{renderFieldValue(value)}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Attorney and Sync Info */}
                          <div className="pt-2 border-t text-xs text-gray-500">
                            <div className="flex justify-between">
                              <span>{(() => {
                                const attorneyInfo = patient.attorneyName || patient.attorneyContact || patient.customFields?.attorneyName || patient.customFields?.attorneyContact || patient.customFields?.attorney || patient.customFields?.['Attorney Name'];
                                return attorneyInfo || 'No attorney assigned';
                              })()}</span>
                              <span>Synced {formatSyncTime(patient._lastSyncedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>

                  {/* Pagination */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-6">
                    <p className="text-sm text-gray-700 text-center sm:text-left">
                      Showing {((currentPage - 1) * itemsPerPage) + 1} to{' '}
                      {Math.min(currentPage * itemsPerPage, filteredPatients.length)} of{' '}
                      {filteredPatients.length} results
                    </p>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span className="hidden sm:inline">Previous</span>
                      </Button>
                      
                      {/* Show limited pages on mobile */}
                      <div className="flex items-center gap-1">
                        {totalPages <= 5 ? (
                          Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                            <Button
                              key={page}
                              variant={currentPage === page ? 'default' : 'outline'}
                              size="sm"
                              onClick={() => setCurrentPage(page)}
                              className="w-8 h-8 p-0"
                            >
                              {page}
                            </Button>
                          ))
                        ) : (
                          <>
                            {currentPage > 2 && (
                              <>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setCurrentPage(1)}
                                  className="w-8 h-8 p-0"
                                >
                                  1
                                </Button>
                                {currentPage > 3 && <span className="px-1">...</span>}
                              </>
                            )}
                            {Array.from({ length: 3 }, (_, i) => currentPage - 1 + i)
                              .filter(page => page > 0 && page <= totalPages)
                              .map(page => (
                                <Button
                                  key={page}
                                  variant={currentPage === page ? 'default' : 'outline'}
                                  size="sm"
                                  onClick={() => setCurrentPage(page)}
                                  className="w-8 h-8 p-0"
                                >
                                  {page}
                                </Button>
                              ))}
                            {currentPage < totalPages - 1 && (
                              <>
                                {currentPage < totalPages - 2 && <span className="px-1">...</span>}
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setCurrentPage(totalPages)}
                                  className="w-8 h-8 p-0"
                                >
                                  {totalPages}
                                </Button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                      
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                      >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
      </div>
    </div>
  );
}