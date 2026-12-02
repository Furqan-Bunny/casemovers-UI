'use client';

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

export interface BulkResultRow {
  label: string;
  reason?: string;
}

export interface BulkResultsView {
  title: string;
  description?: string;
  successHeading?: string;
  success: BulkResultRow[];
  skipped: BulkResultRow[];
  failed: BulkResultRow[];
}

/** Lists which users an action worked for, which were skipped and why, and which failed. */
export function BulkResultsDialog({ view, onClose }: { view: BulkResultsView | null; onClose: () => void }) {
  const section = (
    rows: BulkResultRow[],
    heading: string,
    icon: React.ReactNode,
    tone: string
  ) =>
    rows.length > 0 && (
      <div>
        <p className={`text-sm font-medium mb-1 flex items-center gap-1 ${tone}`}>
          {icon} {heading} ({rows.length})
        </p>
        <ul className="text-sm text-gray-600 space-y-0.5">
          {rows.map((r, i) => (
            <li key={i}>
              <span className="font-medium">{r.label}</span>
              {r.reason ? <> — {r.reason}</> : null}
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <Dialog open={!!view} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{view?.title}</DialogTitle>
          {view?.description && <DialogDescription>{view.description}</DialogDescription>}
        </DialogHeader>
        <div className="space-y-4 max-h-[55vh] overflow-y-auto">
          {view && section(view.success, view.successHeading || 'Done', <CheckCircle className="h-4 w-4" />, 'text-green-700')}
          {view && section(view.skipped, 'Skipped', <AlertTriangle className="h-4 w-4" />, 'text-amber-700')}
          {view && section(view.failed, 'Failed', <XCircle className="h-4 w-4" />, 'text-red-700')}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
