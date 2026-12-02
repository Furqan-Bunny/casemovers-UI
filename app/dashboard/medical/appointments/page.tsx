'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  Calendar,
  Clock,
  MapPin,
  User,
  Filter,
  Download,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  XCircle,
  AlertCircle,
  Eye,
  FileText,
  Activity
} from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Loader } from '@/components/ui/loader';
interface Appointment {
  id: string;
  patientName: string;
  patientId: string;
  caseId: string;
  date: string;
  time: string;
  type: string;
  status: string;
  location: string;
  provider: string;
  reviewedByDr: boolean;
  notes: string;
}

export default function AppointmentsPage() {
  const router = useRouter();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterProvider, setFilterProvider] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedDate, setSelectedDate] = useState(new Date());

  useEffect(() => {
    // Mock data - in production, fetch from Monday.com Appointments board
    const mockAppointments: Appointment[] = [
      {
        id: '1',
        patientName: 'John Smith',
        patientId: '1',
        caseId: 'CASE-001',
        date: '2024-08-15',
        time: '10:00 AM',
        type: 'Initial Evaluation',
        status: 'Scheduled',
        location: 'Dallas Medical Center',
        provider: 'Dr. Emily Brown',
        reviewedByDr: false,
        notes: 'First consultation for back pain'
      },
      {
        id: '2',
        patientName: 'Sarah Johnson',
        patientId: '2',
        caseId: 'CASE-002',
        date: '2024-08-15',
        time: '11:30 AM',
        type: 'Follow-up',
        status: 'Scheduled',
        location: 'Dallas Medical Center',
        provider: 'Dr. Emily Brown',
        reviewedByDr: false,
        notes: 'Post-surgery follow-up'
      },
      {
        id: '3',
        patientName: 'Michael Davis',
        patientId: '3',
        caseId: 'CASE-003',
        date: '2024-08-14',
        time: '2:00 PM',
        type: 'Physical Therapy',
        status: 'Scheduled',
        location: 'PT Clinic - North',
        provider: 'PT James Wilson',
        reviewedByDr: false,
        notes: 'Session 5 of 12'
      },
      {
        id: '4',
        patientName: 'Emily Williams',
        patientId: '4',
        caseId: 'CASE-004',
        date: '2024-08-13',
        time: '9:00 AM',
        type: 'Imaging',
        status: 'Completed',
        location: 'Radiology Department',
        provider: 'Dr. Robert Chen',
        reviewedByDr: true,
        notes: 'MRI of lumbar spine completed'
      },
      {
        id: '5',
        patientName: 'James Brown',
        patientId: '5',
        caseId: 'CASE-005',
        date: '2024-08-12',
        time: '3:30 PM',
        type: 'Initial Evaluation',
        status: 'Completed',
        location: 'Dallas Medical Center',
        provider: 'Dr. Emily Brown',
        reviewedByDr: true,
        notes: 'New patient evaluation completed'
      },
      {
        id: '6',
        patientName: 'Lisa Anderson',
        patientId: '6',
        caseId: 'CASE-006',
        date: '2024-08-12',
        time: '10:00 AM',
        type: 'Physical Therapy',
        status: 'No Show',
        location: 'PT Clinic - South',
        provider: 'PT Maria Garcia',
        reviewedByDr: false,
        notes: 'Patient did not show up'
      }
    ];

    setTimeout(() => {
      setAppointments(mockAppointments);
      setLoading(false);
    }, 1000);
  }, []);

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'Scheduled': 'bg-blue-100 text-blue-800',
      'Completed': 'bg-green-100 text-green-800',
      'Cancelled': 'bg-red-100 text-red-800',
      'No Show': 'bg-gray-100 text-gray-800',
      'In Progress': 'bg-yellow-100 text-yellow-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'Initial Evaluation': 'bg-purple-100 text-purple-800',
      'Follow-up': 'bg-indigo-100 text-indigo-800',
      'Physical Therapy': 'bg-green-100 text-green-800',
      'Imaging': 'bg-orange-100 text-orange-800',
      'Surgery': 'bg-red-100 text-red-800'
    };
    return colors[type] || 'bg-gray-100 text-gray-800';
  };

  const filteredAppointments = appointments.filter(appointment => {
    const matchesSearch = 
      appointment.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      appointment.caseId.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesStatus = filterStatus === 'all' || appointment.status === filterStatus;
    const matchesType = filterType === 'all' || appointment.type === filterType;
    const matchesProvider = filterProvider === 'all' || appointment.provider === filterProvider;
    
    return matchesSearch && matchesStatus && matchesType && matchesProvider;
  });

  // Group appointments by date for better organization
  const appointmentsByDate = filteredAppointments.reduce((acc, appointment) => {
    const date = appointment.date;
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(appointment);
    return acc;
  }, {} as Record<string, Appointment[]>);

  // Stats calculations
  const todayAppointments = appointments.filter(a => a.date === new Date().toISOString().split('T')[0]).length;
  const weekAppointments = appointments.filter(a => {
    const appointmentDate = new Date(a.date);
    const today = new Date();
    const weekFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    return appointmentDate >= today && appointmentDate <= weekFromNow;
  }).length;
  const completedAppointments = appointments.filter(a => a.status === 'Completed').length;
  const noShowAppointments = appointments.filter(a => a.status === 'No Show').length;

  const handleViewPatient = (patientId: string) => {
    router.push(`/dashboard/medical/patients/${patientId}`);
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />
      
      <div className="flex-1 flex flex-col">
        <Header />
        
        <main className="flex-1 p-6">
          {/* Page Header */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Appointments</h1>
            <p className="text-gray-600">Manage all patient appointments from Monday.com</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Today's Appointments</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{todayAppointments}</div>
                <p className="text-xs text-muted-foreground">Scheduled for today</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">This Week</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{weekAppointments}</div>
                <p className="text-xs text-muted-foreground">Next 7 days</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Completed</CardTitle>
                <CheckCircle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{completedAppointments}</div>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">No Shows</CardTitle>
                <XCircle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{noShowAppointments}</div>
                <p className="text-xs text-muted-foreground">This month</p>
              </CardContent>
            </Card>
          </div>

          {/* Filters */}
          <Card className="mb-6">
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1">
                  <Input
                    placeholder="Search by patient name or case ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full"
                  />
                </div>
                
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="Scheduled">Scheduled</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                    <SelectItem value="No Show">No Show</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="Initial Evaluation">Initial Evaluation</SelectItem>
                    <SelectItem value="Follow-up">Follow-up</SelectItem>
                    <SelectItem value="Physical Therapy">Physical Therapy</SelectItem>
                    <SelectItem value="Imaging">Imaging</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={filterProvider} onValueChange={setFilterProvider}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="All Providers" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Providers</SelectItem>
                    <SelectItem value="Dr. Emily Brown">Dr. Emily Brown</SelectItem>
                    <SelectItem value="Dr. Robert Chen">Dr. Robert Chen</SelectItem>
                    <SelectItem value="PT James Wilson">PT James Wilson</SelectItem>
                    <SelectItem value="PT Maria Garcia">PT Maria Garcia</SelectItem>
                  </SelectContent>
                </Select>

                <Button variant="outline">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </Button>

                <Button variant="outline">
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Appointments List */}
          <Card>
            <CardHeader>
              <CardTitle>All Appointments</CardTitle>
              <CardDescription>
                Appointments synced from Monday.com Appointments board
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="h-8 w-8 text-gray-400" />
                </div>
              ) : Object.keys(appointmentsByDate).length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No appointments found matching your criteria
                </div>
              ) : (
                <div className="space-y-6">
                  {Object.entries(appointmentsByDate)
                    .sort(([dateA], [dateB]) => new Date(dateB).getTime() - new Date(dateA).getTime())
                    .map(([date, dateAppointments]) => (
                    <div key={date}>
                      <div className="flex items-center gap-2 mb-3">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        <h3 className="font-medium text-gray-900">
                          {new Date(date).toLocaleDateString('en-US', { 
                            weekday: 'long', 
                            year: 'numeric', 
                            month: 'long', 
                            day: 'numeric' 
                          })}
                        </h3>
                        <Badge variant="outline">{dateAppointments.length} appointments</Badge>
                      </div>
                      
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Time</TableHead>
                            <TableHead>Patient</TableHead>
                            <TableHead>Case ID</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Provider</TableHead>
                            <TableHead>Location</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Reviewed</TableHead>
                            <TableHead>Notes</TableHead>
                            <TableHead></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {dateAppointments.map((appointment) => (
                            <TableRow key={appointment.id}>
                              <TableCell className="font-medium">{appointment.time}</TableCell>
                              <TableCell>
                                <button
                                  onClick={() => handleViewPatient(appointment.patientId)}
                                  className="text-blue-600 hover:text-blue-800 hover:underline"
                                >
                                  {appointment.patientName}
                                </button>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{appointment.caseId}</Badge>
                              </TableCell>
                              <TableCell>
                                <Badge className={getTypeColor(appointment.type)}>
                                  {appointment.type}
                                </Badge>
                              </TableCell>
                              <TableCell>{appointment.provider}</TableCell>
                              <TableCell>
                                <div className="flex items-center gap-1">
                                  <MapPin className="h-3 w-3 text-gray-400" />
                                  <span className="text-sm">{appointment.location}</span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <Badge className={getStatusColor(appointment.status)}>
                                  {appointment.status}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {appointment.reviewedByDr ? (
                                  <CheckCircle className="h-4 w-4 text-green-600" />
                                ) : (
                                  <Clock className="h-4 w-4 text-gray-400" />
                                )}
                              </TableCell>
                              <TableCell className="max-w-xs truncate">
                                {appointment.notes}
                              </TableCell>
                              <TableCell>
                                <Button variant="ghost" size="sm">
                                  <Eye className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}