'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { Loader } from '@/components/ui/loader';
export interface ConfirmActionConfig {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  /** When set, the admin must type this exactly before confirming (used for permanent actions). */
  requireText?: string;
  onConfirm: () => Promise<void>;
}

/** A confirmation step for actions that affect many users or can't be undone. */
export function ConfirmActionDialog({ config, onClose }: { config: ConfirmActionConfig | null; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setTyped(''); setBusy(false); }, [config]);

  const blocked = !!config?.requireText && typed.trim() !== config.requireText;

  const run = async () => {
    if (!config || blocked) return;
    setBusy(true);
    try {
      await config.onConfirm();
    } finally {
      setBusy(false);
      onClose();
    }
  };

  return (
    <Dialog open={!!config} onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{config?.title}</DialogTitle>
          <DialogDescription asChild>
            <div className="text-sm text-gray-600 space-y-2">{config?.description}</div>
          </DialogDescription>
        </DialogHeader>
        {config?.requireText && (
          <div className="space-y-1.5">
            <Label htmlFor="confirm-action-text" className="text-xs text-gray-600">
              Type <span className="font-mono font-semibold">{config.requireText}</span> to confirm
            </Label>
            <Input id="confirm-action-text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            onClick={run}
            disabled={busy || blocked}
            className={config?.destructive ? 'bg-red-600 hover:bg-red-700 text-white' : undefined}
          >
            {busy && <Loader className="h-4 w-4 mr-2" />}
            {config?.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
