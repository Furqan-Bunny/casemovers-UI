'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  ArrowLeft,
  Calendar,
  Phone,
  Mail,
  MapPin,
  User,
  FileText,
  AlertCircle,
  Briefcase,
  Database,
  Clock,
  Activity,
  DollarSign,
  Users,
  Building,
  Hash
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface PatientDetail {
  id: string;
  _mondayItemId?: string;
  _boardId?: string;
  _boardName?: string;
  _clientId?: string;
  _lastSyncedAt?: any;
  _itemName?: string;
  [key: string]: any; // For dynamic fields from Monday.com
}

interface RelatedData {
  boardName: string;
  boardId: string;
  items: any[];
}

export default function AdminPatientDetailPage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;
  
  const [patient, setPatient] = useState<PatientDetail | null>(null);
  const [relatedData, setRelatedData] = useState<RelatedData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPatientDetails();
  }, [patientId]);

  const fetchPatientDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      // Get CSRF token from cookie
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/patients/${patientId}`, {
        headers: {
          'x-csrf-token': csrfToken || ''
        }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch patient details');
      }
      
      const data = await response.json();
      
      setPatient(data.patient);
      setRelatedData(data.relatedData || []);
      
    } catch (error) {
      setError('Failed to load patient details');
    } finally {
      setLoading(false);
    }
  };

  const getDisplayValue = (value: any): string => {
    if (value === null || value === undefined) return 'N/A';
    if (typeof value === 'object' && value.toDate) {
      return new Date(value.toDate()).toLocaleDateString();
    }
    if (typeof value === 'object') {
      return JSON.stringify(value);
    }
    return String(value);
  };

  const getPatientName = (): string => {
    if (!patient) return 'Unknown';
    return patient.patientName || patient.name || patient._itemName || 'Unknown Patient';
  };

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'Active': 'bg-green-100 text-green-800',
      'Inactive': 'bg-gray-100 text-gray-800',
      'Physical Therapy': 'bg-blue-100 text-blue-800',
      'Initial Evaluation': 'bg-purple-100 text-purple-800',
      'Pending': 'bg-yellow-100 text-yellow-800',
      'Completed': 'bg-green-100 text-green-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const formatSyncTime = (timestamp: any) => {
    if (!timestamp) return 'Never';
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
      return formatDistanceToNow(date, { addSuffix: true });
    } catch {
      return 'Unknown';
    }
  };

  // Group fields by category for better organization
  const categorizeFields = () => {
    if (!patient) return {};
    
    const categories: { [key: string]: { [key: string]: any } } = {
      'Basic Information': {},
      'Contact Information': {},
      'Medical Information': {},
      'Legal Information': {},
      'System Information': {},
      'Other Information': {}
    };

    Object.entries(patient).forEach(([key, value]) => {
      // Skip system fields starting with underscore
      if (key.startsWith('_') || key === 'id') {
        if (!key.startsWith('id')) {
          categories['System Information'][key] = value;
        }
        return;
      }

      // Categorize based on field name
      const lowerKey = key.toLowerCase();
      
      if (lowerKey.includes('name') || lowerKey.includes('dob') || lowerKey.includes('birth') || lowerKey.includes('gender')) {
        categories['Basic Information'][key] = value;
      } else if (lowerKey.includes('phone') || lowerKey.includes('email') || lowerKey.includes('address') || lowerKey.includes('contact')) {
        categories['Contact Information'][key] = value;
      } else if (lowerKey.includes('diagnosis') || lowerKey.includes('medical') || lowerKey.includes('therapy') || lowerKey.includes('treatment') || lowerKey.includes('injury')) {
        categories['Medical Information'][key] = value;
      } else if (lowerKey.includes('attorney') || lowerKey.includes('law') || lowerKey.includes('case') || lowerKey.includes('claim') || lowerKey.includes('insurance')) {
        categories['Legal Information'][key] = value;
      } else {
        categories['Other Information'][key] = value;
      }
    });

    // Remove empty categories
    Object.keys(categories).forEach(key => {
      if (Object.keys(categories[key]).length === 0) {
        delete categories[key];
      }
    });

    return categories;
  };

  const renderFieldValue = (key: string, value: any) => {
    // Format field names to be more readable
    const formatFieldName = (name: string) => {
      return name
        .replace(/([A-Z])/g, ' $1')
        .replace(/_/g, ' ')
        .replace(/^\w/, c => c.toUpperCase())
        .trim();
    };

    return (
      <div key={key} className="flex justify-between py-2 border-b border-gray-100">
        <span className="text-sm font-medium text-gray-600">
          {formatFieldName(key)}
        </span>
        <span className="text-sm text-gray-900">
          {key.toLowerCase().includes('status') ? (
            <Badge className={getStatusColor(getDisplayValue(value))}>
              {getDisplayValue(value)}
            </Badge>
          ) : (
            getDisplayValue(value)
          )}
        </span>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-500">Loading patient details...</div>
        </div>
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="p-6">
        <Alert className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error || 'Patient not found'}
          </AlertDescription>
        </Alert>
        <Button onClick={() => router.push('/dashboard/admin/patients')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Patients
        </Button>
      </div>
    );
  }

  const categorizedFields = categorizeFields();

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <Button 
            variant="ghost" 
            onClick={() => router.push('/dashboard/admin/patients')}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Patients
          </Button>
        </div>
        
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              {getPatientName()}
            </h1>
            <div className="flex items-center gap-4 text-sm text-gray-600">
              <div className="flex items-center gap-1">
                <Database className="h-4 w-4" />
                Board: {patient._boardName || 'Unknown'}
              </div>
              <div className="flex items-center gap-1">
                <Building className="h-4 w-4" />
                Client: {patient._clientId || 'Unknown'}
              </div>
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                Synced: {formatSyncTime(patient._lastSyncedAt)}
              </div>
            </div>
          </div>
          {patient._mondayItemId && (
            <Badge variant="outline">
              Monday ID: {patient._mondayItemId}
            </Badge>
          )}
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="related">Related Data</TabsTrigger>
          <TabsTrigger value="raw">Raw Data</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {Object.entries(categorizedFields).map(([category, fields]) => (
              <Card key={category}>
                <CardHeader>
                  <CardTitle className="text-lg">{category}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1">
                    {Object.entries(fields).map(([key, value]) => 
                      renderFieldValue(key, value)
                    )}
                    {Object.keys(fields).length === 0 && (
                      <p className="text-sm text-gray-500">No data available</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Related Data Tab */}
        <TabsContent value="related">
          {relatedData.length > 0 ? (
            <div className="space-y-6">
              {relatedData.map((board, index) => (
                <Card key={index}>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      {board.boardName}
                    </CardTitle>
                    <CardDescription>
                      Board ID: {board.boardId} • {board.items.length} related items
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {board.items.length > 0 ? (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Item Name</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Last Updated</TableHead>
                            <TableHead>Details</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {board.items.map((item, itemIndex) => (
                            <TableRow key={itemIndex}>
                              <TableCell>{item._itemName || item.name || 'N/A'}</TableCell>
                              <TableCell>
                                {item.status ? (
                                  <Badge className={getStatusColor(item.status)}>
                                    {item.status}
                                  </Badge>
                                ) : 'N/A'}
                              </TableCell>
                              <TableCell>{formatSyncTime(item._lastSyncedAt)}</TableCell>
                              <TableCell>
                                <Button 
                                  variant="ghost" 
                                  size="sm"
                                >
                                  View
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <Alert>
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          No related items found in this board
                        </AlertDescription>
                      </Alert>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                This patient has no related data from other boards
              </AlertDescription>
            </Alert>
          )}
        </TabsContent>

        {/* Raw Data Tab */}
        <TabsContent value="raw">
          <Card>
            <CardHeader>
              <CardTitle>Raw Data (JSON)</CardTitle>
              <CardDescription>
                Complete data as stored in the database
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="bg-gray-50 p-4 rounded-lg overflow-auto max-h-96 text-xs">
                {JSON.stringify(patient, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}