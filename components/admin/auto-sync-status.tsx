'use client';

import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { RefreshCw, CheckCircle, AlertCircle } from 'lucide-react';
import { useAutoSync } from '@/components/providers/auto-sync-provider';

import { Loader } from '@/components/ui/loader';
export function AutoSyncStatus() {
  const { isAutoSyncEnabled, syncStatus, lastSyncTime, nextSyncTime, isSyncing } = useAutoSync();
  const [countdown, setCountdown] = useState<string>('');

  useEffect(() => {
    if (isAutoSyncEnabled && nextSyncTime) {
      const updateCountdown = () => {
        const now = new Date();
        const diff = nextSyncTime.getTime() - now.getTime();
        
        if (diff <= 0) {
          setCountdown('Syncing...');
        } else {
          const minutes = Math.floor(diff / 60000);
          const seconds = Math.floor((diff % 60000) / 1000);
          setCountdown(`${minutes}:${seconds.toString().padStart(2, '0')}`);
        }
      };

      updateCountdown();
      const interval = setInterval(updateCountdown, 1000);
      
      return () => clearInterval(interval);
    }
  }, [isAutoSyncEnabled, nextSyncTime]);

  if (!isAutoSyncEnabled) {
    return null;
  }

  return (
    <div className="flex items-center gap-2">
      {isSyncing ? (
        <Badge variant="secondary" className="gap-1">
          <Loader className="h-3 w-3" />
          Syncing...
        </Badge>
      ) : syncStatus === 'success' ? (
        <Badge variant="default" className="gap-1 bg-green-600">
          <CheckCircle className="h-3 w-3" />
          Synced
        </Badge>
      ) : (
        <Badge variant="outline" className="gap-1">
          <AlertCircle className="h-3 w-3" />
          Next: {countdown}
        </Badge>
      )}
    </div>
  );
}