'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress-simple';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  ArrowLeft,
  Calendar,
  DollarSign,
  FileText,
  User,
  Clock,
  Download,
  Eye,
  Phone,
  Mail,
  MapPin,
  Activity
} from 'lucide-react';
import { 
  mockCases, 
  mockDocuments, 
  mockAppointments, 
  mockBilling,
  type Document,
  type Appointment,
  type Billing
} from '@/lib/mock-data';

export default function CaseDetailPage() {
  const params = useParams();
  const caseId = params.id as string;
  
  const case_ = mockCases.find(c => c.id === caseId);
  const caseDocuments = mockDocuments.filter(d => d.caseId === caseId);
  const caseAppointments = mockAppointments.filter(a => a.caseId === caseId);
  const caseBilling = mockBilling.filter(b => b.caseId === caseId);

  if (!case_) {
    return <div>Case not found</div>;
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'High': return 'bg-red-100 text-red-800';
      case 'Medium': return 'bg-yellow-100 text-yellow-800';
      case 'Low': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Intake': return 'bg-orange-100 text-orange-800';
      case 'Scheduling': return 'bg-yellow-100 text-yellow-800';
      case 'Treatment': return 'bg-blue-100 text-blue-800';
      case 'Discharge': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getDocumentTypeColor = (type: string) => {
    switch (type) {
      case 'Medical Records': return 'bg-blue-100 text-blue-800';
      case 'Bills': return 'bg-green-100 text-green-800';
      case 'Legal Documents': return 'bg-purple-100 text-purple-800';
      case 'Images': return 'bg-pink-100 text-pink-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getAppointmentStatusColor = (status: string) => {
    switch (status) {
      case 'Completed': return 'bg-green-100 text-green-800';
      case 'Scheduled': return 'bg-blue-100 text-blue-800';
      case 'Cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getBillingStatusColor = (status: string) => {
    switch (status) {
      case 'Paid': return 'bg-green-100 text-green-800';
      case 'Pending': return 'bg-yellow-100 text-yellow-800';
      case 'Overdue': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Timeline data
  const timelineEvents = [
    { date: '2024-07-26', title: 'Physical Therapy Session Completed', type: 'appointment', status: 'completed' },
    { date: '2024-07-20', title: 'MRI Results Uploaded', type: 'document', status: 'completed' },
    { date: '2024-07-15', title: 'MRI Scan Completed', type: 'appointment', status: 'completed' },
    { date: '2024-07-10', title: 'Initial Consultation', type: 'appointment', status: 'completed' },
    { date: '2024-03-22', title: 'Case Created', type: 'case', status: 'completed' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="attorney" />
      
      <div className="flex-1 flex flex-col">
        <Header />
        
        <main className="flex-1 p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <Button variant="ghost" size="sm" asChild>
                <Link href="/dashboard/attorney/cases">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Cases
                </Link>
              </Button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">{case_.patientName}</h1>
                <p className="text-gray-600">{case_.caseId}</p>
              </div>
            </div>
            <div className="flex space-x-3">
              <Button variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Export Case
              </Button>
              <Button>
                <Activity className="h-4 w-4 mr-2" />
                Update Status
              </Button>
            </div>
          </div>

          {/* Case Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Status</p>
                    <Badge className={`mt-1 ${getStatusColor(case_.status)}`}>
                      {case_.status}
                    </Badge>
                  </div>
                  <Activity className="h-8 w-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Priority</p>
                    <Badge className={`mt-1 ${getPriorityColor(case_.priority)}`}>
                      {case_.priority}
                    </Badge>
                  </div>
                  <Clock className="h-8 w-8 text-orange-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Total Billing</p>
                    <p className="text-2xl font-bold">${case_.billingTotal.toLocaleString()}</p>
                  </div>
                  <DollarSign className="h-8 w-8 text-green-600" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Progress</p>
                    <div className="mt-2">
                      <Progress value={case_.completionPercentage} className="h-2" />
                      <p className="text-sm text-gray-500 mt-1">{case_.completionPercentage}%</p>
                    </div>
                  </div>
                  <Activity className="h-8 w-8 text-purple-600" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Content Tabs */}
          <Tabs defaultValue="overview" className="space-y-6">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="timeline">Timeline</TabsTrigger>
              <TabsTrigger value="documents">Documents</TabsTrigger>
              <TabsTrigger value="appointments">Appointments</TabsTrigger>
              <TabsTrigger value="billing">Billing</TabsTrigger>
            </TabsList>

            {/* Overview Tab */}
            <TabsContent value="overview" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Patient Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <User className="h-5 w-5 mr-2" />
                      Patient Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-600">Full Name</label>
                      <p className="text-sm">{case_.patientName}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Date of Birth</label>
                      <p className="text-sm">{case_.dob}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Date of Injury</label>
                      <p className="text-sm">{case_.doi}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Phone</label>
                      <p className="text-sm flex items-center">
                        <Phone className="h-4 w-4 mr-1" />
                        +1 (555) 987-6543
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Email</label>
                      <p className="text-sm flex items-center">
                        <Mail className="h-4 w-4 mr-1" />
                        patient.a@email.com
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Address</label>
                      <p className="text-sm flex items-center">
                        <MapPin className="h-4 w-4 mr-1" />
                        123 Main St, City, State 12345
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Case Details */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center">
                      <FileText className="h-5 w-5 mr-2" />
                      Case Details
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <label className="text-sm font-medium text-gray-600">Case ID</label>
                      <p className="text-sm font-mono">{case_.caseId}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Attorney Assigned</label>
                      <p className="text-sm">{case_.attorney}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Case Created</label>
                      <p className="text-sm">{case_.createdDate}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Last Update</label>
                      <p className="text-sm">{case_.lastUpdate}</p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Next Appointment</label>
                      <p className="text-sm flex items-center">
                        <Calendar className="h-4 w-4 mr-1" />
                        {case_.nextAppointment}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-600">Injury Description</label>
                      <p className="text-sm">Cervical spine injury from motor vehicle accident. Patient experiencing neck pain, headaches, and limited range of motion.</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Timeline Tab */}
            <TabsContent value="timeline">
              <Card>
                <CardHeader>
                  <CardTitle>Case Timeline</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    {timelineEvents.map((event, index) => (
                      <div key={index} className="flex items-start space-x-4">
                        <div className="flex flex-col items-center">
                          <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                            {event.type === 'appointment' && <Calendar className="h-4 w-4 text-white" />}
                            {event.type === 'document' && <FileText className="h-4 w-4 text-white" />}
                            {event.type === 'case' && <Activity className="h-4 w-4 text-white" />}
                          </div>
                          {index < timelineEvents.length - 1 && (
                            <div className="w-px h-12 bg-gray-300 mt-2" />
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <h4 className="font-medium">{event.title}</h4>
                            <span className="text-sm text-gray-500">{event.date}</span>
                          </div>
                          <Badge className="mt-1 bg-green-100 text-green-800">
                            Completed
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Documents Tab */}
            <TabsContent value="documents">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Documents ({caseDocuments.length})</CardTitle>
                  <div className="flex space-x-2">
                    <Button variant="outline" size="sm">
                      <Download className="h-4 w-4 mr-2" />
                      Bulk Download
                    </Button>
                    <Button size="sm">
                      <FileText className="h-4 w-4 mr-2" />
                      Upload Document
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {caseDocuments.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between p-4 border rounded-lg hover:bg-gray-50">
                        <div className="flex items-center space-x-4">
                          <FileText className="h-8 w-8 text-blue-600" />
                          <div>
                            <h4 className="font-medium">{doc.name}</h4>
                            <div className="flex items-center space-x-2 mt-1">
                              <Badge className={getDocumentTypeColor(doc.type)}>
                                {doc.type}
                              </Badge>
                              <span className="text-xs text-gray-500">{doc.size}</span>
                              <span className="text-xs text-gray-500">Uploaded by {doc.uploadedBy}</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <Badge className={doc.status === 'Approved' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}>
                            {doc.status}
                          </Badge>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm">
                            <Download className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Appointments Tab */}
            <TabsContent value="appointments">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Appointments ({caseAppointments.length})</CardTitle>
                  <Button size="sm">
                    <Calendar className="h-4 w-4 mr-2" />
                    Schedule Appointment
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {caseAppointments.map((appointment) => (
                      <div key={appointment.id} className="flex items-center justify-between p-4 border rounded-lg">
                        <div className="flex items-center space-x-4">
                          <Calendar className="h-8 w-8 text-blue-600" />
                          <div>
                            <h4 className="font-medium">{appointment.type}</h4>
                            <p className="text-sm text-gray-600">{appointment.provider}</p>
                            <p className="text-sm text-gray-500">{appointment.date} at {appointment.time}</p>
                            {appointment.notes && (
                              <p className="text-sm text-gray-600 mt-1">{appointment.notes}</p>
                            )}
                          </div>
                        </div>
                        <Badge className={getAppointmentStatusColor(appointment.status)}>
                          {appointment.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Billing Tab */}
            <TabsContent value="billing">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Billing Summary</CardTitle>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Total Amount</p>
                    <p className="text-2xl font-bold">${case_.billingTotal.toLocaleString()}</p>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {caseBilling.map((billing) => (
                      <div key={billing.id} className="flex items-center justify-between p-4 border rounded-lg">
                        <div className="flex items-center space-x-4">
                          <DollarSign className="h-8 w-8 text-green-600" />
                          <div>
                            <h4 className="font-medium">{billing.service}</h4>
                            <p className="text-sm text-gray-600">{billing.provider}</p>
                            <p className="text-sm text-gray-500">{billing.date}</p>
                          </div>
                        </div>
                        <div className="text-right flex items-center space-x-4">
                          <div>
                            <p className="font-medium">${billing.amount.toLocaleString()}</p>
                            <Badge className={getBillingStatusColor(billing.status)}>
                              {billing.status}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
}