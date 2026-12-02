'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LayoutDashboard } from 'lucide-react';
import { CopyDashboardPicker } from '@/components/admin/copy-dashboard-picker';
import { csrfHeaders } from '@/lib/csrf';

import { Loader } from '@/components/ui/loader';
export type AssignTargetType = 'external' | 'internal' | 'attorney' | 'company_admin' | 'company';

// Per-request target limit of /api/admin/users/bulk-assign-dashboard (MAX_BULK_TARGETS).
const ASSIGN_CHUNK = 100;

export interface AssignTarget {
  userId: string;
  userType: AssignTargetType;
  email?: string;
}

export interface AssignDashboardResult {
  sourceName: string;
  mode: 'linked' | 'independent';
  customName: string;
  results: {
    success: Array<{ email: string; userId?: string; userType?: string }>;
    skipped: Array<{ email: string; userId?: string; userType?: string; reason: string }>;
    failed: Array<{ email: string; userId?: string; userType?: string; reason: string }>;
  };
}

/**
 * "Copy from another user" as a quick action: pick a source user and their custom dashboard is
 * copied onto every target, replacing the dashboard each target sees now. The same mode the
 * user settings page offers, via the same server route (/api/admin/users/bulk-assign-dashboard),
 * which skips targets on a different practice than the source.
 */
export function AssignDashboardDialog({
  open,
  onOpenChange,
  targets,
  title,
  onDone,
  onError,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targets: AssignTarget[];
  /** Defaults to "Assign Dashboard to N user(s)". */
  title?: string;
  onDone: (result: AssignDashboardResult) => void;
  onError: (message: string) => void;
}) {
  const [mode, setMode] = useState<'linked' | 'independent'>('linked');
  const [customName, setCustomName] = useState('');
  const [assigning, setAssigning] = useState(false);

  useEffect(() => {
    if (!open) { setMode('linked'); setCustomName(''); }
  }, [open]);

  const assign = async (source: { id: string; userType: string }) => {
    if (targets.length === 0) return;
    setAssigning(true);
    const name = customName.trim();
    const results: AssignDashboardResult['results'] = { success: [], skipped: [], failed: [] };
    let sourceName = '';
    let sent = 0;
    try {
      // The route takes at most ASSIGN_CHUNK targets per request; bigger selections go in turns.
      for (; sent < targets.length; sent += ASSIGN_CHUNK) {
        const response = await fetch('/api/admin/users/bulk-assign-dashboard', {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            sourceUserId: source.id,
            sourceUserType: source.userType,
            targets: targets.slice(sent, sent + ASSIGN_CHUNK).map((t) => ({ userId: t.userId, userType: t.userType, email: t.email })),
            mode,
            customName: mode === 'independent' ? name : undefined,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Failed to assign dashboards');
        sourceName = data.sourceName || sourceName;
        results.success.push(...(data.results?.success || []));
        results.skipped.push(...(data.results?.skipped || []));
        results.failed.push(...(data.results?.failed || []));
      }
    } catch (err: any) {
      const message = err?.message || 'Failed to assign dashboards';
      if (sent === 0) {
        // Nothing was changed: keep the dialog open so the admin can retry.
        onError(message);
        setAssigning(false);
        return;
      }
      // Earlier batches were applied; report them and list the rest as not done.
      targets.slice(sent).forEach((t) => results.failed.push({ email: t.email || t.userId, userId: t.userId, userType: t.userType, reason: message }));
    }
    setAssigning(false);
    onOpenChange(false);
    onDone({ sourceName, mode, customName: name, results });
  };

  const n = targets.length;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!assigning) onOpenChange(o); }}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutDashboard className="h-5 w-5 text-indigo-600" />
            {title || `Assign Dashboard to ${n} user${n === 1 ? '' : 's'}`}
          </DialogTitle>
          <DialogDescription>
            Pick a user whose dashboard you want to copy. It replaces the dashboard {n === 1 ? 'this user sees' : 'each selected user sees'} now.
            Users on a different client/practice than the source are skipped.
          </DialogDescription>
        </DialogHeader>
        {!assigning && (
          <div className="rounded-lg border p-3 bg-gray-50/60 space-y-2">
            <p className="text-xs font-medium text-gray-700">Copy type</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('linked')}
                className={`text-left rounded-md border p-2.5 text-xs transition-colors ${mode === 'linked' ? 'border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300' : 'border-gray-200 hover:bg-gray-100'}`}
              >
                <span className="block font-medium text-gray-800">🔗 Linked copy</span>
                <span className="block text-gray-500 mt-0.5">Stays in sync with the source. Editing the source can push changes to all.</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('independent')}
                className={`text-left rounded-md border p-2.5 text-xs transition-colors ${mode === 'independent' ? 'border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300' : 'border-gray-200 hover:bg-gray-100'}`}
              >
                <span className="block font-medium text-gray-800">📄 Independent copy</span>
                <span className="block text-gray-500 mt-0.5">A standalone copy. Renameable, never synced, no “Copied from” label.</span>
              </button>
            </div>
            {mode === 'independent' && (
              <div className="pt-1">
                <Label className="text-xs text-gray-600">Dashboard name (optional)</Label>
                <Input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Intake Team Dashboard"
                  className="h-8 text-sm mt-1"
                />
              </div>
            )}
          </div>
        )}
        {assigning ? (
          <div className="flex items-center justify-center py-12 text-gray-600">
            <Loader className="h-6 w-6 mr-2" />
            Assigning dashboard…
          </div>
        ) : (
          <CopyDashboardPicker
            externalUsersUrl="/api/admin/external-users/all"
            internalUsersUrl="/api/admin/internal-users"
            companiesUrl="/api/admin/external-companies/all"
            attorneysUrl="/api/admin/attorneys"
            buildUserConfigUrl={(id, type) => `/api/admin/users/${id}?type=${type}`}
            excludeUserId={n === 1 ? targets[0].userId : undefined}
            getAuthHeaders={() => csrfHeaders()}
            onCopied={(_config, _sourceName, source) => assign(source)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
