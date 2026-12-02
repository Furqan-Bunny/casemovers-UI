'use client';

import { useState, useEffect, useRef } from 'react';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress-simple';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Upload,
  FileText,
  File,
  Image,
  FileBarChart,
  Download,
  Eye,
  Trash2,
  MoreVertical,
  Search,
  Filter,
  RefreshCw,
  X,
  CheckCircle,
  AlertCircle,
  Clock,
  FolderOpen,
  FileUp,
  CloudUpload,
  Paperclip,
  Calendar,
  User,
  DollarSign,
  Briefcase,
  Activity,
  Shield
} from 'lucide-react';
import { useRouter } from 'next/navigation';

import { Loader } from '@/components/ui/loader';
interface Document {
  id: string;
  name: string;
  type: string;
  category: string;
  size: string;
  patientName: string;
  patientId: string;
  caseId: string;
  uploadedAt: string;
  uploadedBy: string;
  status: 'synced' | 'pending' | 'failed';
  url: string;
  notes?: string;
}

interface UploadFile {
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'success' | 'error';
  patientId?: string;
  category?: string;
}

export default function DocumentsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPatient, setFilterPatient] = useState('all');
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([]);
  const [selectedPatient, setSelectedPatient] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Mock patients list for dropdown
  const patients = [
    { id: '1', name: 'John Smith', caseId: 'CASE-001' },
    { id: '2', name: 'Sarah Johnson', caseId: 'CASE-002' },
    { id: '3', name: 'Michael Davis', caseId: 'CASE-003' }
  ];

  useEffect(() => {
    // Mock data - in production, fetch from Monday.com
    const mockDocuments: Document[] = [
      {
        id: '1',
        name: 'Initial_Medical_Report_Smith.pdf',
        type: 'PDF',
        category: 'Medical Records',
        size: '2.4 MB',
        patientName: 'John Smith',
        patientId: '1',
        caseId: 'CASE-001',
        uploadedAt: '2024-08-12 10:30 AM',
        uploadedBy: 'Dr. Emily Brown',
        status: 'synced',
        url: '#',
        notes: 'Initial evaluation report'
      },
      {
        id: '2',
        name: 'MRI_Scan_Johnson.dcm',
        type: 'DICOM',
        category: 'Imaging',
        size: '15.2 MB',
        patientName: 'Sarah Johnson',
        patientId: '2',
        caseId: 'CASE-002',
        uploadedAt: '2024-08-11 02:15 PM',
        uploadedBy: 'Radiology Dept',
        status: 'synced',
        url: '#'
      },
      {
        id: '3',
        name: 'Insurance_Claim_Davis.pdf',
        type: 'PDF',
        category: 'Bills',
        size: '456 KB',
        patientName: 'Michael Davis',
        patientId: '3',
        caseId: 'CASE-003',
        uploadedAt: '2024-08-11 09:45 AM',
        uploadedBy: 'Admin Staff',
        status: 'pending',
        url: '#',
        notes: 'Pending insurance approval'
      },
      {
        id: '4',
        name: 'PT_Progress_Notes_Smith.docx',
        type: 'DOCX',
        category: 'Medical Records',
        size: '89 KB',
        patientName: 'John Smith',
        patientId: '1',
        caseId: 'CASE-001',
        uploadedAt: '2024-08-10 04:20 PM',
        uploadedBy: 'PT James Wilson',
        status: 'synced',
        url: '#'
      },
      {
        id: '5',
        name: 'Legal_Lien_Johnson.pdf',
        type: 'PDF',
        category: 'Legal',
        size: '1.8 MB',
        patientName: 'Sarah Johnson',
        patientId: '2',
        caseId: 'CASE-002',
        uploadedAt: '2024-08-09 11:00 AM',
        uploadedBy: 'Legal Team',
        status: 'synced',
        url: '#'
      }
    ];

    setTimeout(() => {
      setDocuments(mockDocuments);
      setLoading(false);
    }, 1000);
  }, []);

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Medical Records':
        return <FileText className="h-4 w-4 text-blue-500" />;
      case 'Imaging':
        return <Image className="h-4 w-4 text-purple-500" />;
      case 'Bills':
        return <DollarSign className="h-4 w-4 text-green-500" />;
      case 'Legal':
        return <Briefcase className="h-4 w-4 text-orange-500" />;
      case 'Insurance':
        return <Shield className="h-4 w-4 text-indigo-500" />;
      default:
        return <File className="h-4 w-4 text-gray-500" />;
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: { [key: string]: string } = {
      'Medical Records': 'bg-blue-100 text-blue-800',
      'Imaging': 'bg-purple-100 text-purple-800',
      'Bills': 'bg-green-100 text-green-800',
      'Legal': 'bg-orange-100 text-orange-800',
      'Insurance': 'bg-indigo-100 text-indigo-800'
    };
    return colors[category] || 'bg-gray-100 text-gray-800';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'synced':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-500" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      default:
        return null;
    }
  };

  const filteredDocuments = documents.filter(doc => {
    const matchesSearch = 
      doc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.patientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      doc.caseId.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesCategory = filterCategory === 'all' || doc.category === filterCategory;
    const matchesPatient = filterPatient === 'all' || doc.patientId === filterPatient;
    
    return matchesSearch && matchesCategory && matchesPatient;
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files).map(file => ({
        file,
        progress: 0,
        status: 'pending' as const
      }));
      setUploadFiles(prev => [...prev, ...newFiles]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = Array.from(e.dataTransfer.files).map(file => ({
      file,
      progress: 0,
      status: 'pending' as const
    }));
    setUploadFiles(prev => [...prev, ...files]);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const removeFile = (index: number) => {
    setUploadFiles(prev => prev.filter((_, i) => i !== index));
  };

  const simulateUpload = async () => {
    if (!selectedPatient || !selectedCategory) {
      alert('Please select a patient and category');
      return;
    }

    // Simulate file upload with progress
    for (let i = 0; i < uploadFiles.length; i++) {
      setUploadFiles(prev => prev.map((f, idx) => 
        idx === i ? { ...f, status: 'uploading' } : f
      ));

      // Simulate progress
      for (let progress = 0; progress <= 100; progress += 20) {
        await new Promise(resolve => setTimeout(resolve, 200));
        setUploadFiles(prev => prev.map((f, idx) => 
          idx === i ? { ...f, progress } : f
        ));
      }

      setUploadFiles(prev => prev.map((f, idx) => 
        idx === i ? { ...f, status: 'success', progress: 100 } : f
      ));
    }

    // Reset after 2 seconds
    setTimeout(() => {
      setUploadFiles([]);
      setSelectedPatient('');
      setSelectedCategory('');
      setUploadNotes('');
      setIsUploadDialogOpen(false);
    }, 2000);
  };

  // Calculate stats
  const totalDocuments = documents.length;
  const syncedDocuments = documents.filter(d => d.status === 'synced').length;
  const pendingDocuments = documents.filter(d => d.status === 'pending').length;
  const totalSize = documents.reduce((acc, doc) => {
    const size = parseFloat(doc.size);
    const unit = doc.size.includes('MB') ? 1 : 0.001;
    return acc + (size * unit);
  }, 0);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar userRole="medical" />
      
      <div className="flex-1 flex flex-col">
        <Header />
        
        <main className="flex-1 p-6">
          {/* Page Header */}
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Documents Management</h1>
            <p className="text-gray-600">Upload and manage patient documents synced with Monday.com</p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Documents</CardTitle>
                <FileText className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalDocuments}</div>
                <p className="text-xs text-muted-foreground">Across all patients</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Synced to Monday</CardTitle>
                <CloudUpload className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{syncedDocuments}</div>
                <p className="text-xs text-muted-foreground text-green-600">Successfully synced</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Pending Sync</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{pendingDocuments}</div>
                <p className="text-xs text-muted-foreground text-yellow-600">Awaiting upload</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Size</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalSize.toFixed(1)} MB</div>
                <p className="text-xs text-muted-foreground">Storage used</p>
              </CardContent>
            </Card>
          </div>

          {/* Upload Section */}
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Upload Documents</CardTitle>
              <CardDescription>
                Upload medical records, bills, and other documents to Monday.com
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                  isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'
                }`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
              >
                <CloudUpload className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Drop files here or click to browse
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Support for PDF, DOCX, Images, and DICOM files (Max 50MB per file)
                </p>
                <Button
                  onClick={() => setIsUploadDialogOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Select Files to Upload
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Filters */}
          <Card className="mb-6">
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Search documents, patients, or case IDs..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger className="w-[200px]">
                    <Filter className="h-4 w-4 mr-2" />
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    <SelectItem value="Medical Records">Medical Records</SelectItem>
                    <SelectItem value="Imaging">Imaging</SelectItem>
                    <SelectItem value="Bills">Bills</SelectItem>
                    <SelectItem value="Legal">Legal Documents</SelectItem>
                    <SelectItem value="Insurance">Insurance</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={filterPatient} onValueChange={setFilterPatient}>
                  <SelectTrigger className="w-[200px]">
                    <User className="h-4 w-4 mr-2" />
                    <SelectValue placeholder="All Patients" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Patients</SelectItem>
                    {patients.map(patient => (
                      <SelectItem key={patient.id} value={patient.id}>
                        {patient.name} ({patient.caseId})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button variant="outline">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Refresh
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Documents Table */}
          <Card>
            <CardHeader>
              <CardTitle>All Documents</CardTitle>
              <CardDescription>
                Documents stored in Monday.com file columns
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="h-8 w-8 text-gray-400" />
                </div>
              ) : filteredDocuments.length === 0 ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    No documents found matching your criteria.
                  </AlertDescription>
                </Alert>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Document</TableHead>
                      <TableHead>Patient</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Uploaded</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDocuments.map((doc) => (
                      <TableRow key={doc.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {getCategoryIcon(doc.category)}
                            <div>
                              <p className="font-medium">{doc.name}</p>
                              <p className="text-xs text-gray-500">{doc.type}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <button
                              onClick={() => router.push(`/dashboard/medical/patients/${doc.patientId}`)}
                              className="text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              {doc.patientName}
                            </button>
                            <p className="text-xs text-gray-500">{doc.caseId}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={getCategoryColor(doc.category)}>
                            {doc.category}
                          </Badge>
                        </TableCell>
                        <TableCell>{doc.size}</TableCell>
                        <TableCell>
                          <div>
                            <p className="text-sm">{doc.uploadedAt}</p>
                            <p className="text-xs text-gray-500">by {doc.uploadedBy}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {getStatusIcon(doc.status)}
                            <span className="text-sm capitalize">{doc.status}</span>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">
                          {doc.notes || '-'}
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
                              <DropdownMenuItem>
                                <Eye className="h-4 w-4 mr-2" />
                                View
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <Download className="h-4 w-4 mr-2" />
                                Download
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-red-600">
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Upload Dialog */}
          <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
            <DialogContent className="sm:max-w-[625px]">
              <DialogHeader>
                <DialogTitle>Upload Documents to Monday.com</DialogTitle>
                <DialogDescription>
                  Select patient and category, then choose files to upload
                </DialogDescription>
              </DialogHeader>
              
              <div className="grid gap-4 py-4">
                {/* Patient Selection */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="patient">Select Patient *</Label>
                    <Select value={selectedPatient} onValueChange={setSelectedPatient}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose patient..." />
                      </SelectTrigger>
                      <SelectContent>
                        {patients.map(patient => (
                          <SelectItem key={patient.id} value={patient.id}>
                            {patient.name} ({patient.caseId})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  
                  <div>
                    <Label htmlFor="category">Category *</Label>
                    <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="medical-records">Medical Records</SelectItem>
                        <SelectItem value="imaging">Imaging</SelectItem>
                        <SelectItem value="bills">Bills</SelectItem>
                        <SelectItem value="insurance">Insurance</SelectItem>
                        <SelectItem value="legal">Legal Documents</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <Label htmlFor="notes">Notes (Optional)</Label>
                  <Textarea
                    id="notes"
                    value={uploadNotes}
                    onChange={(e) => setUploadNotes(e.target.value)}
                    placeholder="Add any notes about these documents..."
                    rows={3}
                  />
                </div>

                {/* File Selection Area */}
                <div>
                  <Label>Files</Label>
                  <div
                    className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                      isDragging ? 'border-blue-500 bg-blue-50' : 'border-gray-300'
                    }`}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                    <Paperclip className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-600 mb-2">
                      Drag and drop files here, or{' '}
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="text-blue-600 hover:text-blue-700 underline"
                      >
                        browse
                      </button>
                    </p>
                    <p className="text-xs text-gray-500">
                      PDF, DOCX, JPG, PNG, DICOM (Max 50MB per file)
                    </p>
                  </div>
                </div>

                {/* Selected Files */}
                {uploadFiles.length > 0 && (
                  <div className="space-y-2">
                    <Label>Selected Files ({uploadFiles.length})</Label>
                    <div className="max-h-48 overflow-y-auto space-y-2">
                      {uploadFiles.map((uploadFile, index) => (
                        <div key={index} className="flex items-center justify-between bg-gray-50 p-3 rounded-lg">
                          <div className="flex items-center gap-3 flex-1">
                            <FileText className="h-5 w-5 text-gray-400" />
                            <div className="flex-1">
                              <p className="text-sm font-medium">{uploadFile.file.name}</p>
                              <p className="text-xs text-gray-500">
                                {(uploadFile.file.size / 1024 / 1024).toFixed(2)} MB
                              </p>
                            </div>
                          </div>
                          
                          {uploadFile.status === 'uploading' && (
                            <div className="w-32">
                              <Progress value={uploadFile.progress} className="h-2" />
                              <p className="text-xs text-gray-500 mt-1">{uploadFile.progress}%</p>
                            </div>
                          )}
                          
                          {uploadFile.status === 'success' && (
                            <CheckCircle className="h-5 w-5 text-green-500" />
                          )}
                          
                          {uploadFile.status === 'pending' && (
                            <button
                              onClick={() => removeFile(index)}
                              className="text-gray-400 hover:text-red-500"
                            >
                              <X className="h-5 w-5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setUploadFiles([]);
                    setSelectedPatient('');
                    setSelectedCategory('');
                    setUploadNotes('');
                    setIsUploadDialogOpen(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  onClick={simulateUpload}
                  disabled={uploadFiles.length === 0 || !selectedPatient || !selectedCategory}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <CloudUpload className="h-4 w-4 mr-2" />
                  Upload to Monday.com
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </main>
      </div>
    </div>
  );
}