'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Calendar,
  FileText,
  Flag,
  DollarSign,
  MessageSquare,
  Activity,
  User,
  Clock,
  Pencil,
  Trash2,
  X
} from 'lucide-react';
import {
  CaseEvent,
  EventType,
  EVENT_TYPE_CONFIG,
  EVENT_STATUS_CONFIG
} from './types';

interface TimelineEventDetailProps {
  event: CaseEvent | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit?: (event: CaseEvent) => void;
  onDelete?: (event: CaseEvent) => void;
}

const getEventIcon = (type: EventType, size: 'sm' | 'lg' = 'sm') => {
  const className = size === 'lg' ? "h-6 w-6" : "h-4 w-4";
  switch (type) {
    case 'appointment': return <Calendar className={className} />;
    case 'document': return <FileText className={className} />;
    case 'milestone': return <Flag className={className} />;
    case 'billing': return <DollarSign className={className} />;
    case 'note': return <MessageSquare className={className} />;
    case 'status_change': return <Activity className={className} />;
    default: return <Activity className={className} />;
  }
};

export function TimelineEventDetail({
  event,
  isOpen,
  onClose,
  onEdit,
  onDelete
}: TimelineEventDetailProps) {
  if (!event) return null;

  const typeConfig = EVENT_TYPE_CONFIG[event.type];
  const statusConfig = EVENT_STATUS_CONFIG[event.status];

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-start gap-4">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: typeConfig.bgColor }}
            >
              <span style={{ color: typeConfig.color }}>
                {getEventIcon(event.type, 'lg')}
              </span>
            </div>
            <div className="flex-1">
              <DialogTitle className="text-xl">{event.title}</DialogTitle>
              <DialogDescription className="mt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    style={{
                      backgroundColor: typeConfig.bgColor,
                      color: typeConfig.color,
                      borderColor: typeConfig.color
                    }}
                  >
                    {typeConfig.label}
                  </Badge>
                  <Badge
                    variant="outline"
                    style={{
                      backgroundColor: statusConfig.bgColor,
                      color: statusConfig.color,
                      borderColor: statusConfig.color
                    }}
                  >
                    {statusConfig.label}
                  </Badge>
                </div>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Date */}
          <div className="flex items-center gap-3 text-sm">
            <Calendar className="h-4 w-4 text-gray-400" />
            <span className="text-gray-600">Date:</span>
            <span className="font-medium">{formatDate(event.date)}</span>
          </div>

          {/* Description */}
          {event.description && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-gray-700">Description</h4>
              <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                {event.description}
              </p>
            </div>
          )}

          {/* Created By */}
          {event.createdBy && (
            <div className="flex items-center gap-3 text-sm">
              <User className="h-4 w-4 text-gray-400" />
              <span className="text-gray-600">Created by:</span>
              <span className="font-medium">{event.createdBy}</span>
            </div>
          )}

          {/* Created At */}
          {event.createdAt && (
            <div className="flex items-center gap-3 text-sm">
              <Clock className="h-4 w-4 text-gray-400" />
              <span className="text-gray-600">Created:</span>
              <span className="font-medium">
                {new Date(event.createdAt).toLocaleString()}
              </span>
            </div>
          )}

          {/* Metadata */}
          {event.metadata && Object.keys(event.metadata).length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-gray-700">Additional Details</h4>
              <div className="bg-gray-50 p-3 rounded-lg space-y-2">
                {Object.entries(event.metadata).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-sm">
                    <span className="text-gray-600 capitalize">
                      {key.replace(/_/g, ' ')}:
                    </span>
                    <span className="font-medium">{String(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="outline" onClick={onClose}>
            <X className="h-4 w-4 mr-1" />
            Close
          </Button>
          {onEdit && (
            <Button
              variant="outline"
              onClick={() => onEdit(event)}
              style={{ color: '#1A365D', borderColor: '#1A365D' }}
            >
              <Pencil className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
          {onDelete && (
            <Button
              variant="outline"
              onClick={() => onDelete(event)}
              className="text-red-600 border-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Delete
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
