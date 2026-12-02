'use client';

import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { format } from 'date-fns';
import { 
  Calendar,
  Clock,
  DollarSign,
  FileText,
  Hash,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  User
} from 'lucide-react';

interface CaseDetailModalProps {
  case_: any;
  isOpen: boolean;
  onClose: () => void;
}

export function CaseDetailModal({ case_, isOpen, onClose }: CaseDetailModalProps) {
  if (!case_) return null;

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return 'N/A';
    try {
      return format(new Date(dateString), 'MMM dd, yyyy');
    } catch {
      return dateString;
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Case Details</DialogTitle>
          <DialogDescription>
            Complete information for {case_.name}
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 mt-4">
          {/* Basic Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3">Basic Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500">Case Name</p>
                <p className="text-lg font-semibold">{case_.name}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Case ID</p>
                <p className="text-lg font-mono">{case_.pulse_id_mksmg70b || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Chart ID</p>
                <p className="text-lg font-mono">{case_.text_mksdstkq || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Status</p>
                <Badge className={getStatusColor(case_.group?.title || '')}>
                  {case_.group?.title || 'Unknown'}
                </Badge>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Priority</p>
                <Badge className={getPriorityColor(case_.priority || 'Medium')}>
                  {case_.priority || 'Medium'}
                </Badge>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Sync Status</p>
                <Badge className={getSyncStatusColor(case_.syncStatus || 'synced')}>
                  {case_.syncStatus || 'synced'}
                </Badge>
              </div>
            </div>
          </div>

          {/* Patient Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3">Patient Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Mail className="h-4 w-4 mr-1" />
                  Email
                </p>
                <p className="text-lg">{case_.email_mksvmc5x || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Phone className="h-4 w-4 mr-1" />
                  Phone
                </p>
                <p className="text-lg">{case_.phone_mksmjt87 || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  Date of Birth
                </p>
                <p className="text-lg">{formatDate(case_.date_mksdtyd8)}</p>
              </div>
              <div className="md:col-span-3">
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <MapPin className="h-4 w-4 mr-1" />
                  Address
                </p>
                <p className="text-lg">{case_.text_mksd272z || 'N/A'}</p>
              </div>
            </div>
          </div>

          {/* Case Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3">Case Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500">Date of Injury</p>
                <p className="text-lg">{formatDate(case_.date_mksd1w4r)}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Scheduling Time</p>
                <p className="text-lg">{formatDate(case_.date_mksmjjpz)}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Date Added</p>
                <p className="text-lg">{formatDate(case_.date_mkt356p0)}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Referral Type</p>
                <p className="text-lg">{case_.color_mksdbcsz || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Policy Status</p>
                <p className="text-lg">{case_.color_mkt3py0r || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <DollarSign className="h-4 w-4 mr-1" />
                  Policy Limits
                </p>
                <p className="text-lg">
                  {case_.numeric_mkt375jm ? formatCurrency(case_.numeric_mkt375jm) : 'N/A'}
                </p>
              </div>
            </div>
          </div>

          {/* Activity Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3">Activity Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Hash className="h-4 w-4 mr-1" />
                  Appointment Count
                </p>
                <p className="text-lg">{case_.numeric_mksmdwtb || 0}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Paperclip className="h-4 w-4 mr-1" />
                  Files
                </p>
                <p className="text-lg">{case_.file_mks2st7s || 0}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500 flex items-center">
                  <Clock className="h-4 w-4 mr-1" />
                  Last Updated
                </p>
                <p className="text-lg">{formatDate(case_.pulse_updated_mksdm74b)}</p>
              </div>
            </div>
          </div>

          {/* Assigned People */}
          {case_.person && case_.person.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold mb-3 flex items-center">
                <User className="h-5 w-5 mr-2" />
                Assigned People
              </h3>
              <div className="flex flex-wrap gap-2">
                {case_.person.map((person: string, idx: number) => (
                  <Badge key={idx} variant="outline" className="text-sm py-1 px-3">
                    {person}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Lost Reason (if applicable) */}
          {case_.color_mkspvhy3 && case_.group?.title === 'Conversion Lost' && (
            <div>
              <h3 className="text-lg font-semibold mb-3">Lost Reason</h3>
              <p className="text-lg text-red-600">{case_.color_mkspvhy3}</p>
            </div>
          )}

          {/* Additional Information */}
          <div>
            <h3 className="text-lg font-semibold mb-3">Additional Information</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div>
                <p className="text-sm font-medium text-gray-500">Thread ID</p>
                <p className="text-lg font-mono">{case_.text_mkt1qcn7 || 'N/A'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Import Date</p>
                <p className="text-lg">{formatDate(case_.color_mkszgmyq)}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Creation Log</p>
                <p className="text-lg">{case_.pulse_log_mksd383d || 'N/A'}</p>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Helper functions for colors
function getStatusColor(status: string) {
  switch (status) {
    case 'Intake': return 'bg-orange-100 text-orange-800';
    case 'Scheduling': return 'bg-yellow-100 text-yellow-800';
    case 'Treatment': return 'bg-blue-100 text-blue-800';
    case 'Discharge': return 'bg-green-100 text-green-800';
    case 'Case Closed': return 'bg-gray-100 text-gray-800';
    case 'Conversion Lost': return 'bg-red-100 text-red-800';
    case 'Conversion Won': return 'bg-emerald-100 text-emerald-800';
    default: return 'bg-gray-100 text-gray-800';
  }
}

function getPriorityColor(priority: string) {
  switch (priority) {
    case 'High': return 'bg-red-100 text-red-800';
    case 'Medium': return 'bg-yellow-100 text-yellow-800';
    case 'Low': return 'bg-green-100 text-green-800';
    default: return 'bg-gray-100 text-gray-800';
  }
}

function getSyncStatusColor(status: string) {
  switch (status) {
    case 'synced': return 'bg-green-100 text-green-800';
    case 'pending': return 'bg-yellow-100 text-yellow-800';
    case 'failed': return 'bg-red-100 text-red-800';
    default: return 'bg-gray-100 text-gray-800';
  }
}