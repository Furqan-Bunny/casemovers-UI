'use client';

import { useState, useMemo } from 'react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Search,
  Plus,
  Eye,
  Download,
  Calendar,
  DollarSign,
  Clock,
  ArrowUpDown,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { format } from 'date-fns';

// Mock data for cases
const MOCK_CASES = [
  {
    id: '1',
    name: 'John Anderson',
    caseId: 'CASE-2024-001',
    email: 'john.anderson@email.com',
    phone: '(555) 123-4567',
    dob: '1985-03-15',
    doi: '2024-01-10',
    address: '123 Main St, Los Angeles, CA 90001',
    status: 'Treatment',
    priority: 'Medium',
    referralType: 'MVA/PI',
    referralSource: 'Smith Law Firm',
    location: 'Downtown Clinic',
    policyLimits: 50000,
    policyStatus: 'Active',
    appointmentCount: 5,
    files: 12,
    lastUpdate: '2024-01-15T10:30:00',
    dateAdded: '2024-01-10T09:00:00',
    assignedTo: ['Attorney Smith', 'Case Manager Jones'],
  },
  {
    id: '2',
    name: 'Sarah Mitchell',
    caseId: 'CASE-2024-002',
    email: 'sarah.mitchell@email.com',
    phone: '(555) 234-5678',
    dob: '1990-07-22',
    doi: '2023-12-05',
    address: '456 Oak Ave, Los Angeles, CA 90002',
    status: 'Discharge',
    priority: 'Low',
    referralType: 'Workcomp',
    referralSource: 'Johnson Associates',
    location: 'West Side Medical',
    policyLimits: 100000,
    policyStatus: 'Active',
    appointmentCount: 8,
    files: 25,
    lastUpdate: '2024-01-14T14:20:00',
    dateAdded: '2023-12-05T11:30:00',
    assignedTo: ['Attorney Davis'],
  },
  {
    id: '3',
    name: 'Michael Chen',
    caseId: 'CASE-2024-003',
    email: 'michael.chen@email.com',
    phone: '(555) 345-6789',
    dob: '1988-11-30',
    doi: '2024-01-20',
    address: '789 Pine Rd, Los Angeles, CA 90003',
    status: 'Intake',
    priority: 'High',
    referralType: 'MVA/PI',
    referralSource: 'Brown Law Group',
    location: 'East Medical Center',
    policyLimits: 25000,
    policyStatus: 'Pending',
    appointmentCount: 2,
    files: 3,
    lastUpdate: '2024-01-20T16:45:00',
    dateAdded: '2024-01-20T08:15:00',
    assignedTo: ['Attorney Smith', 'Case Manager Lee'],
  },
  {
    id: '4',
    name: 'Emily Rodriguez',
    caseId: 'CASE-2024-004',
    email: 'emily.rodriguez@email.com',
    phone: '(555) 456-7890',
    dob: '1995-05-18',
    doi: '2024-01-08',
    address: '321 Elm St, Los Angeles, CA 90004',
    status: 'Scheduling',
    priority: 'Medium',
    referralType: 'WorkComp/PI',
    referralSource: 'Williams & Partners',
    location: 'South Clinic',
    policyLimits: 75000,
    policyStatus: 'Active',
    appointmentCount: 3,
    files: 8,
    lastUpdate: '2024-01-12T11:15:00',
    dateAdded: '2024-01-08T13:45:00',
    assignedTo: ['Attorney Davis', 'Case Manager Jones'],
  },
  {
    id: '5',
    name: 'David Thompson',
    caseId: 'CASE-2024-005',
    email: 'david.thompson@email.com',
    phone: '(555) 567-8901',
    dob: '1982-09-25',
    doi: '2023-12-15',
    address: '654 Maple Dr, Los Angeles, CA 90005',
    status: 'Treatment',
    priority: 'Low',
    referralType: 'Medicare/BCBS',
    referralSource: 'Taylor Law Office',
    location: 'North Medical',
    policyLimits: 150000,
    policyStatus: 'Active',
    appointmentCount: 10,
    files: 30,
    lastUpdate: '2024-01-13T09:30:00',
    dateAdded: '2023-12-15T10:00:00',
    assignedTo: ['Attorney Wilson'],
  },
  {
    id: '6',
    name: 'Jessica Martinez',
    caseId: 'CASE-2024-006',
    email: 'jessica.martinez@email.com',
    phone: '(555) 678-9012',
    dob: '1992-12-10',
    doi: '2024-01-18',
    address: '987 Cedar Ln, Los Angeles, CA 90006',
    status: 'Intake',
    priority: 'High',
    referralType: 'MVA/PI',
    referralSource: 'Anderson Legal',
    location: 'Central Clinic',
    policyLimits: 30000,
    policyStatus: 'Pending',
    appointmentCount: 1,
    files: 2,
    lastUpdate: '2024-01-18T15:20:00',
    dateAdded: '2024-01-18T12:30:00',
    assignedTo: ['Attorney Smith'],
  },
  {
    id: '7',
    name: 'Robert Wilson',
    caseId: 'CASE-2024-007',
    email: 'robert.wilson@email.com',
    phone: '(555) 789-0123',
    dob: '1987-04-05',
    doi: '2023-11-20',
    address: '147 Birch Ave, Los Angeles, CA 90007',
    status: 'Case Closed',
    priority: 'Low',
    referralType: 'Workcomp',
    referralSource: 'Miller Law Firm',
    location: 'West Medical',
    policyLimits: 80000,
    policyStatus: 'Closed',
    appointmentCount: 15,
    files: 45,
    lastUpdate: '2024-01-05T13:00:00',
    dateAdded: '2023-11-20T09:15:00',
    assignedTo: ['Attorney Davis', 'Case Manager Lee'],
  },
  {
    id: '8',
    name: 'Amanda Taylor',
    caseId: 'CASE-2024-008',
    email: 'amanda.taylor@email.com',
    phone: '(555) 890-1234',
    dob: '1993-08-14',
    doi: '2024-01-12',
    address: '258 Willow St, Los Angeles, CA 90008',
    status: 'Treatment',
    priority: 'Medium',
    referralType: 'MVA/PI',
    referralSource: 'Garcia & Associates',
    location: 'East Clinic',
    policyLimits: 60000,
    policyStatus: 'Active',
    appointmentCount: 6,
    files: 18,
    lastUpdate: '2024-01-16T10:45:00',
    dateAdded: '2024-01-12T14:20:00',
    assignedTo: ['Attorney Wilson', 'Case Manager Jones'],
  },
];

export default function CasesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortField, setSortField] = useState('lastUpdate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCase, setSelectedCase] = useState<any | null>(null);

  const filteredCases = useMemo(() => {
    return MOCK_CASES
      .filter(case_ => {
        // Search filter
        const matchesSearch =
          case_.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          case_.caseId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          case_.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          case_.phone?.includes(searchTerm);

        // Status filter
        const matchesStatus = statusFilter === 'all' || case_.status === statusFilter;

        // Priority filter
        const matchesPriority = priorityFilter === 'all' || case_.priority === priorityFilter;

        return matchesSearch && matchesStatus && matchesPriority;
      })
      .sort((a, b) => {
        let aValue: any = a[sortField as keyof typeof a];
        let bValue: any = b[sortField as keyof typeof b];

        // Handle date fields
        if (sortField === 'lastUpdate' || sortField === 'dateAdded') {
          aValue = new Date(aValue).getTime();
          bValue = new Date(bValue).getTime();
        }

        if (sortDirection === 'asc') {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });
  }, [searchTerm, statusFilter, priorityFilter, sortField, sortDirection]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Intake': return 'bg-orange-100 text-orange-800';
      case 'Scheduling': return 'bg-yellow-100 text-yellow-800';
      case 'Treatment': return 'bg-blue-100 text-blue-800';
      case 'Discharge': return 'bg-green-100 text-green-800';
      case 'Case Closed': return 'bg-gray-100 text-gray-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'High': return 'bg-red-100 text-red-800';
      case 'Medium': return 'bg-yellow-100 text-yellow-800';
      case 'Low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const formatDate = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy');
    } catch {
      return dateString;
    }
  };

  const formatDateTime = (dateString: string) => {
    try {
      return format(new Date(dateString), 'MMM dd, yyyy HH:mm');
    } catch {
      return dateString;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="attorney" />

      <div className="flex-1 flex flex-col">
        <Header />

        <main className="flex-1 p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">My Cases</h1>
              <p className="text-gray-600">
                Manage and track all your active cases
              </p>
            </div>
            <div className="flex space-x-3">
              <Button variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Export
              </Button>
            </div>
          </div>

          {/* Filters and Search */}
          <Card className="mb-6">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search by name, case ID, email or phone..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full md:w-[200px]">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="Intake">Intake</SelectItem>
                    <SelectItem value="Scheduling">Scheduling</SelectItem>
                    <SelectItem value="Treatment">Treatment</SelectItem>
                    <SelectItem value="Discharge">Discharge</SelectItem>
                    <SelectItem value="Case Closed">Case Closed</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="w-full md:w-[180px]">
                    <SelectValue placeholder="Filter by priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Priorities</SelectItem>
                    <SelectItem value="High">High Priority</SelectItem>
                    <SelectItem value="Medium">Medium Priority</SelectItem>
                    <SelectItem value="Low">Low Priority</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Cases Table */}
          <Card>
            <CardHeader>
              <CardTitle>Cases ({filteredCases.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => handleSort('name')}
                      >
                        <div className="flex items-center">
                          Name
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </div>
                      </TableHead>
                      <TableHead>Case ID</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>
                        <div className="flex items-center">
                          <Mail className="mr-1 h-4 w-4" />
                          Email
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center">
                          <Phone className="mr-1 h-4 w-4" />
                          Phone
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center">
                          <DollarSign className="mr-1 h-4 w-4" />
                          Policy Limits
                        </div>
                      </TableHead>
                      <TableHead
                        className="cursor-pointer hover:bg-gray-50"
                        onClick={() => handleSort('lastUpdate')}
                      >
                        <div className="flex items-center">
                          <Clock className="mr-1 h-4 w-4" />
                          Last Updated
                          <ArrowUpDown className="ml-2 h-4 w-4" />
                        </div>
                      </TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCases.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={9}
                          className="text-center py-8 text-gray-500"
                        >
                          No cases found matching your filters
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredCases.map((case_) => (
                        <TableRow
                          key={case_.id}
                          className="hover:bg-gray-50"
                        >
                          <TableCell className="font-medium">{case_.name}</TableCell>
                          <TableCell className="font-mono text-sm">{case_.caseId}</TableCell>
                          <TableCell>
                            <Badge className={getStatusColor(case_.status)}>
                              {case_.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={getPriorityColor(case_.priority)}>
                              {case_.priority}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{case_.email}</TableCell>
                          <TableCell className="text-sm">{case_.phone}</TableCell>
                          <TableCell className="font-medium">
                            ${case_.policyLimits.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-sm">
                            {formatDateTime(case_.lastUpdate)}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedCase(case_);
                                setIsModalOpen(true);
                              }}
                            >
                              <Eye className="h-4 w-4 mr-1" />
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>

      {/* Case Details Modal */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Case Details</DialogTitle>
            <DialogDescription>
              Complete information for {selectedCase?.name}
            </DialogDescription>
          </DialogHeader>

          {selectedCase && (
            <div className="space-y-6 mt-4">
              {/* Basic Information */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Basic Information</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Case Name</p>
                    <p className="text-lg font-semibold">{selectedCase.name}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Case ID</p>
                    <p className="text-lg font-mono">{selectedCase.caseId}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Status</p>
                    <Badge className={getStatusColor(selectedCase.status)}>
                      {selectedCase.status}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Priority</p>
                    <Badge className={getPriorityColor(selectedCase.priority)}>
                      {selectedCase.priority}
                    </Badge>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Referral Type</p>
                    <p className="text-lg">{selectedCase.referralType}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Referral Source</p>
                    <p className="text-lg">{selectedCase.referralSource}</p>
                  </div>
                </div>
              </div>

              {/* Patient Information */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Patient Information</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Email</p>
                    <p className="text-lg">{selectedCase.email}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Phone</p>
                    <p className="text-lg">{selectedCase.phone}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">DOB</p>
                    <p className="text-lg">{formatDate(selectedCase.dob)}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-sm font-medium text-gray-500">Address</p>
                    <p className="text-lg">{selectedCase.address}</p>
                  </div>
                </div>
              </div>

              {/* Case Details */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Case Details</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Date of Incident</p>
                    <p className="text-lg">{formatDate(selectedCase.doi)}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Location</p>
                    <p className="text-lg">{selectedCase.location}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Policy Limits</p>
                    <p className="text-lg font-semibold">${selectedCase.policyLimits.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Policy Status</p>
                    <p className="text-lg">{selectedCase.policyStatus}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Appointments</p>
                    <p className="text-lg">{selectedCase.appointmentCount} total</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Files</p>
                    <p className="text-lg">{selectedCase.files} documents</p>
                  </div>
                </div>
              </div>

              {/* Assignment & Activity */}
              <div>
                <h3 className="text-lg font-semibold mb-3">Assignment & Activity</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Assigned To</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedCase.assignedTo.map((person: string, idx: number) => (
                        <Badge key={idx} variant="outline">{person}</Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Last Updated</p>
                    <p className="text-lg">{formatDateTime(selectedCase.lastUpdate)}</p>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-gray-500">Date Added</p>
                    <p className="text-lg">{formatDate(selectedCase.dateAdded)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
