export type EventType = 'appointment' | 'document' | 'milestone' | 'billing' | 'note' | 'status_change';

export type EventStatus = 'completed' | 'pending' | 'cancelled' | 'scheduled';

export type EventCategory = 'imaging' | 'specialist' | 'physical_therapy' | 'surgery' | 'medication' | 'appointment' | 'document' | 'billing' | 'note' | 'status_change' | 'milestone';

export interface CaseEvent {
  id: string;
  title: string;
  description?: string;
  date: string; // ISO date string
  endDate?: string; // For events with duration
  type: EventType;
  category?: EventCategory; // More specific category for timeline display
  status: EventStatus;

  // Facility/Provider info
  facility?: string;
  provider?: string;
  address?: string;
  phone?: string;
  email?: string;

  // Financial info
  cost?: number;

  // Documentation status
  billsReceived?: boolean;
  recordsReceived?: boolean;

  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  metadata?: Record<string, any>;
}

export interface TimelineFilter {
  eventTypes: EventType[];
  status: EventStatus | 'all';
  dateRange: {
    start: string | null;
    end: string | null;
  };
  searchQuery: string;
}

export const EVENT_TYPE_CONFIG: Record<EventType, { label: string; color: string; bgColor: string; icon: string }> = {
  appointment: {
    label: 'Appointment',
    color: '#2563eb', // blue-600
    bgColor: '#dbeafe', // blue-100
    icon: 'Calendar'
  },
  document: {
    label: 'Document',
    color: '#7c3aed', // violet-600
    bgColor: '#ede9fe', // violet-100
    icon: 'FileText'
  },
  milestone: {
    label: 'Milestone',
    color: '#059669', // emerald-600
    bgColor: '#d1fae5', // emerald-100
    icon: 'Flag'
  },
  billing: {
    label: 'Billing',
    color: '#ca8a04', // yellow-600
    bgColor: '#fef9c3', // yellow-100
    icon: 'DollarSign'
  },
  note: {
    label: 'Note',
    color: '#6b7280', // gray-500
    bgColor: '#f3f4f6', // gray-100
    icon: 'MessageSquare'
  },
  status_change: {
    label: 'Status Change',
    color: '#dc2626', // red-600
    bgColor: '#fee2e2', // red-100
    icon: 'Activity'
  }
};

export const EVENT_STATUS_CONFIG: Record<EventStatus, { label: string; color: string; bgColor: string }> = {
  completed: {
    label: 'Completed',
    color: '#059669',
    bgColor: '#d1fae5'
  },
  pending: {
    label: 'Pending',
    color: '#ca8a04',
    bgColor: '#fef9c3'
  },
  scheduled: {
    label: 'Scheduled',
    color: '#2563eb',
    bgColor: '#dbeafe'
  },
  cancelled: {
    label: 'Cancelled',
    color: '#dc2626',
    bgColor: '#fee2e2'
  }
};
