export interface User {
  id: string;
  name: string;
  email: string;
  role: 'CaseManager' | 'Attorney/Lawyer' | 'Medical Staff' | 'Funding Company';
  organization: string;
  phone: string;
  avatar?: string;
}

export interface Case {
  id: string;
  patientName: string;
  caseId: string;
  dob: string;
  doi: string;
  status: 'Intake' | 'Scheduling' | 'Treatment' | 'Discharge';
  attorney: string;
  lastUpdate: string;
  daysSinceLastAppointment: number;
  nextAppointment: string;
  billingTotal: number;
  priority: 'High' | 'Medium' | 'Low';
  createdDate: string;
  syncStatus: 'synced' | 'pending' | 'discrepancy';
  completionPercentage: number;
}

export interface Document {
  id: string;
  name: string;
  type: 'Medical Records' | 'Bills' | 'Legal Documents' | 'Images';
  uploadDate: string;
  size: string;
  caseId: string;
  uploadedBy: string;
  status: 'Approved' | 'Pending' | 'Rejected';
}

export interface Appointment {
  id: string;
  caseId: string;
  date: string;
  time: string;
  type: string;
  provider: string;
  status: 'Completed' | 'Scheduled' | 'Cancelled';
  notes?: string;
}

export interface Billing {
  id: string;
  caseId: string;
  date: string;
  service: string;
  amount: number;
  status: 'Paid' | 'Pending' | 'Overdue';
  provider: string;
}

// Mock Users
export const mockUsers: User[] = [
  {
    id: '1',
    name: 'John Smith',
    email: 'john.smith@lawfirm.com',
    role: 'Attorney/Lawyer',
    organization: 'Smith & Associates Law Firm',
    phone: '+1 (555) 123-4567'
  },
  {
    id: '2',
    name: 'Dr. Sarah Johnson',
    email: 'sarah.johnson@healthcenter.com',
    role: 'Medical Staff',
    organization: 'Central Health Medical Center',
    phone: '+1 (555) 987-6543'
  }
];

// Mock Cases
export const mockCases: Case[] = [
  {
    id: '1',
    patientName: 'Patient A',
    caseId: '011585-032224-AB01',
    dob: '01/15/1985',
    doi: '03/22/2024',
    status: 'Treatment',
    attorney: 'John Smith, Esq.',
    lastUpdate: '2 days ago',
    daysSinceLastAppointment: 2,
    nextAppointment: 'July 28, 2025',
    billingTotal: 12450,
    priority: 'High',
    createdDate: '2024-03-22',
    syncStatus: 'synced',
    completionPercentage: 75
  },
  {
    id: '2',
    patientName: 'Patient B',
    caseId: '050290-041224-CD02',
    dob: '05/02/1990',
    doi: '04/12/2024',
    status: 'Scheduling',
    attorney: 'John Smith, Esq.',
    lastUpdate: '1 week ago',
    daysSinceLastAppointment: 7,
    nextAppointment: 'August 5, 2025',
    billingTotal: 8750,
    priority: 'Medium',
    createdDate: '2024-04-12',
    syncStatus: 'pending',
    completionPercentage: 45
  },
  {
    id: '3',
    patientName: 'Patient C',
    caseId: '121278-051524-EF03',
    dob: '12/12/1978',
    doi: '05/15/2024',
    status: 'Intake',
    attorney: 'John Smith, Esq.',
    lastUpdate: '3 days ago',
    daysSinceLastAppointment: 0,
    nextAppointment: 'July 30, 2025',
    billingTotal: 3200,
    priority: 'Low',
    createdDate: '2024-05-15',
    syncStatus: 'discrepancy',
    completionPercentage: 20
  },
  {
    id: '4',
    patientName: 'Patient D',
    caseId: '081195-061024-GH04',
    dob: '08/11/1995',
    doi: '06/10/2024',
    status: 'Treatment',
    attorney: 'John Smith, Esq.',
    lastUpdate: '5 days ago',
    daysSinceLastAppointment: 5,
    nextAppointment: 'August 12, 2025',
    billingTotal: 15600,
    priority: 'High',
    createdDate: '2024-06-10',
    syncStatus: 'synced',
    completionPercentage: 80
  },
  {
    id: '5',
    patientName: 'Patient E',
    caseId: '030388-070224-IJ05',
    dob: '03/03/1988',
    doi: '07/02/2024',
    status: 'Discharge',
    attorney: 'John Smith, Esq.',
    lastUpdate: '1 month ago',
    daysSinceLastAppointment: 30,
    nextAppointment: 'Completed',
    billingTotal: 22300,
    priority: 'Medium',
    createdDate: '2024-07-02',
    syncStatus: 'synced',
    completionPercentage: 100
  }
];

// Mock Documents
export const mockDocuments: Document[] = [
  {
    id: '1',
    name: 'MRI Scan Results - Cervical Spine',
    type: 'Medical Records',
    uploadDate: '2024-07-15',
    size: '2.4 MB',
    caseId: '1',
    uploadedBy: 'Dr. Sarah Johnson',
    status: 'Approved'
  },
  {
    id: '2',
    name: 'Initial Assessment Report',
    type: 'Medical Records',
    uploadDate: '2024-07-10',
    size: '1.8 MB',
    caseId: '1',
    uploadedBy: 'Dr. Sarah Johnson',
    status: 'Approved'
  },
  {
    id: '3',
    name: 'Hospital Bill - Emergency Visit',
    type: 'Bills',
    uploadDate: '2024-07-12',
    size: '456 KB',
    caseId: '1',
    uploadedBy: 'Billing Department',
    status: 'Pending'
  }
];

// Mock Appointments
export const mockAppointments: Appointment[] = [
  {
    id: '1',
    caseId: '1',
    date: '2024-07-26',
    time: '10:00 AM',
    type: 'Physical Therapy',
    provider: 'Central Health PT',
    status: 'Completed',
    notes: 'Patient showed good progress in range of motion exercises.'
  },
  {
    id: '2',
    caseId: '1',
    date: '2024-07-28',
    time: '2:30 PM',
    type: 'Follow-up Consultation',
    provider: 'Dr. Sarah Johnson',
    status: 'Scheduled'
  }
];

// Mock Billing
export const mockBilling: Billing[] = [
  {
    id: '1',
    caseId: '1',
    date: '2024-07-15',
    service: 'MRI Cervical Spine',
    amount: 2400,
    status: 'Paid',
    provider: 'Central Imaging'
  },
  {
    id: '2',
    caseId: '1',
    date: '2024-07-10',
    service: 'Initial Consultation',
    amount: 350,
    status: 'Paid',
    provider: 'Dr. Sarah Johnson'
  },
  {
    id: '3',
    caseId: '1',
    date: '2024-07-26',
    service: 'Physical Therapy Session',
    amount: 180,
    status: 'Pending',
    provider: 'Central Health PT'
  }
];

// Dashboard metrics
export const getDashboardMetrics = () => {
  const totalActiveCases = mockCases.filter(c => c.status !== 'Discharge').length;
  const casesThisMonth = mockCases.filter(c => {
    const caseDate = new Date(c.createdDate);
    const now = new Date();
    return caseDate.getMonth() === now.getMonth() && caseDate.getFullYear() === now.getFullYear();
  }).length;
  
  const completedCases = mockCases.filter(c => c.status === 'Discharge').length;
  const conversionRate = totalActiveCases > 0 ? (completedCases / (totalActiveCases + completedCases)) * 100 : 0;
  
  const totalBilling = mockCases.reduce((sum, c) => sum + c.billingTotal, 0);
  
  const avgDaysSinceUpdate = mockCases.reduce((sum, c) => sum + c.daysSinceLastAppointment, 0) / mockCases.length;
  
  const upcomingAppointments = mockAppointments.filter(a => a.status === 'Scheduled').length;

  return {
    totalActiveCases,
    casesThisMonth,
    conversionRate: Math.round(conversionRate),
    totalBilling,
    avgDaysSinceUpdate: Math.round(avgDaysSinceUpdate),
    upcomingAppointments
  };
};

// Chart data
export const getCaseStatusChartData = () => {
  const statusCounts = mockCases.reduce((acc, case_) => {
    acc[case_.status] = (acc[case_.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return Object.entries(statusCounts).map(([status, count]) => ({
    name: status,
    value: count,
    fill: status === 'Intake' ? '#ef4444' : 
          status === 'Scheduling' ? '#f59e0b' :
          status === 'Treatment' ? '#3b82f6' : '#10b981'
  }));
};

export const getMonthlyProgressData = () => {
  return [
    { month: 'Jan', cases: 8, settled: 3 },
    { month: 'Feb', cases: 12, settled: 5 },
    { month: 'Mar', cases: 15, settled: 7 },
    { month: 'Apr', cases: 18, settled: 8 },
    { month: 'May', cases: 22, settled: 12 },
    { month: 'Jun', cases: 25, settled: 15 },
    { month: 'Jul', cases: 28, settled: 18 }
  ];
};

export const getWeeklyProgressData = () => {
  return [
    { week: 'Week 1', cases: 2, settled: 1 },
    { week: 'Week 2', cases: 3, settled: 1 },
    { week: 'Week 3', cases: 5, settled: 2 },
    { week: 'Week 4', cases: 4, settled: 3 },
    { week: 'Week 5', cases: 6, settled: 4 },
    { week: 'Week 6', cases: 7, settled: 5 },
    { week: 'Week 7', cases: 8, settled: 4 },
    { week: 'Week 8', cases: 7, settled: 6 }
  ];
};