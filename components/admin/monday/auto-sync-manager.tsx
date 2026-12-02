'use client';

import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { 
  RefreshCw, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Clock, 
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { useAutoSync } from '@/components/providers/auto-sync-provider';

import { Loader } from '@/components/ui/loader';
interface AutoSyncManagerProps {
  clientId: string;
  apiKey: string;
  selectedBoards: Array<{ boardId: string; boardName: string; }>;
}

export function AutoSyncManager({ clientId, apiKey, selectedBoards }: AutoSyncManagerProps) {
  // Use global auto-sync context
  const globalSync = useAutoSync();
  
  // Local state for this component
  const [localSyncInterval, setLocalSyncInterval] = useState<number>(10);
  const [syncStats, setSyncStats] = useState<any>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const [countdown, setCountdown] = useState<string>('');
  
  // Use global sync state
  const { 
    isAutoSyncEnabled: autoSyncEnabled,
    isSyncing,
    syncStatus,
    lastSyncTime,
    nextSyncTime,
    enableAutoSync,
    disableAutoSync
  } = globalSync;

  // Load saved settings
  useEffect(() => {
    const savedSettings = localStorage.getItem(`autoSync_${clientId}`);
    if (savedSettings) {
      const settings = JSON.parse(savedSettings);
      // Set local interval from saved settings
      setLocalSyncInterval(settings.interval || 10);
      // If auto-sync was enabled, enable it globally
      if (settings.enabled) {
        enableAutoSync(clientId, settings.interval || 10);
      }
    }
  }, [clientId]);

  // Save settings
  useEffect(() => {
    localStorage.setItem(`autoSync_${clientId}`, JSON.stringify({
      enabled: autoSyncEnabled,
      interval: localSyncInterval,
      lastSync: lastSyncTime
    }));
  }, [autoSyncEnabled, localSyncInterval, lastSyncTime, clientId]);

  // Perform sync
  const performSync = async () => {
    if (isSyncing) return;
    
    setIsSyncing(true);
    setSyncStatus('syncing');
    
    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/monday/sync-data?clientId=${clientId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        body: JSON.stringify({
          clientId,
          syncType: 'incremental'
        })
      });

      if (!response.ok) {
        throw new Error('Sync failed');
      }

      const result = await response.json();
      
      setSyncStatus('success');
      setLastSyncTime(new Date());
      setSyncStats(result);
      
      // Show success notification
      toast.success('Auto-sync completed', {
        description: `Synced ${Object.values(result.itemsSynced || {}).reduce((a: any, b: any) => a + b, 0)} items`
      });
      
    } catch (error: any) {
      setSyncStatus('error');
      toast.error('Auto-sync failed', {
        description: error.message
      });
    } finally {
      setIsSyncing(false);
      
      // Reset status after 5 seconds
      setTimeout(() => {
        setSyncStatus('idle');
      }, 5000);
    }
  };

  // Update countdown
  useEffect(() => {
    if (autoSyncEnabled && nextSyncTime) {
      const updateCountdown = () => {
        const now = new Date();
        const diff = nextSyncTime.getTime() - now.getTime();
        
        if (diff <= 0) {
          setCountdown('Syncing...');
          performSync();
        } else {
          const minutes = Math.floor(diff / 60000);
          const seconds = Math.floor((diff % 60000) / 1000);
          setCountdown(`${minutes}:${seconds.toString().padStart(2, '0')}`);
        }
      };

      // Update immediately
      updateCountdown();
      
      // Update every second
      countdownRef.current = setInterval(updateCountdown, 1000);
      
      return () => {
        if (countdownRef.current) {
          clearInterval(countdownRef.current);
        }
      };
    }
  }, [autoSyncEnabled, nextSyncTime]);

  // Sync is now handled by global provider
  useEffect(() => {
    // Auto-sync state is managed globally
  }, [autoSyncEnabled, localSyncInterval]);

  const toggleAutoSync = () => {
    if (!autoSyncEnabled) {
      // Enable global auto-sync
      enableAutoSync(clientId, localSyncInterval);
    } else {
      // Disable global auto-sync
      disableAutoSync();
      setCountdown('');
    }
  };

  const formatTime = (date: Date | null) => {
    if (!date) return 'Never';
    return date.toLocaleTimeString();
  };

  if (!apiKey || selectedBoards.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Auto-Sync Configuration</CardTitle>
          <CardDescription>Automatically sync Monday.com data at regular intervals</CardDescription>
        </CardHeader>
        <CardContent>
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Please configure your Monday.com connection and select boards first.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5" />
              Auto-Sync Configuration
            </CardTitle>
            <CardDescription>
              Automatically sync Monday.com data without webhooks
            </CardDescription>
          </div>
          <Badge variant={autoSyncEnabled ? "default" : "secondary"}>
            {autoSyncEnabled ? 'Active' : 'Inactive'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Enable/Disable Toggle */}
        <div className="flex items-center justify-between p-4 border rounded-lg">
          <div className="space-y-1">
            <div className="font-medium">Enable Auto-Sync</div>
            <div className="text-sm text-gray-500">
              Sync data automatically every {localSyncInterval < 1 ? `${localSyncInterval * 60} seconds` : `${localSyncInterval} minutes`}
            </div>
          </div>
          <Switch
            checked={autoSyncEnabled}
            onCheckedChange={toggleAutoSync}
            disabled={isSyncing}
          />
        </div>

        {/* Sync Interval */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Sync Interval</label>
          <select
            value={localSyncInterval}
            onChange={(e) => {
              const newInterval = parseFloat(e.target.value);
              setLocalSyncInterval(newInterval);
              // If auto-sync is enabled, update it with new interval
              if (autoSyncEnabled) {
                enableAutoSync(clientId, newInterval);
              }
            }}
            className="w-full p-2 border rounded-md"
          >
            <option value={0.5}>Every 30 seconds (Testing)</option>
            <option value={1}>Every 1 minute (Testing)</option>
            <option value={5}>Every 5 minutes</option>
            <option value={10}>Every 10 minutes</option>
            <option value={15}>Every 15 minutes</option>
            <option value={30}>Every 30 minutes</option>
            <option value={60}>Every hour</option>
          </select>
          <p className="text-xs text-gray-500">
            {autoSyncEnabled ? 
              'Changing interval will restart the sync timer' : 
              'Note: Browser tab must remain open for auto-sync to work'}
          </p>
        </div>

        {/* Status Display */}
        {autoSyncEnabled && (
          <div className="space-y-3 p-4 bg-gray-50 rounded-lg">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Status</span>
              <div className="flex items-center gap-2">
                {syncStatus === 'syncing' && (
                  <>
                    <Loader className="h-4 w-4 text-blue-500" />
                    <span className="text-sm text-blue-500">Syncing...</span>
                  </>
                )}
                {syncStatus === 'success' && (
                  <>
                    <CheckCircle className="h-4 w-4 text-green-500" />
                    <span className="text-sm text-green-500">Success</span>
                  </>
                )}
                {syncStatus === 'error' && (
                  <>
                    <XCircle className="h-4 w-4 text-red-500" />
                    <span className="text-sm text-red-500">Error</span>
                  </>
                )}
                {syncStatus === 'idle' && (
                  <>
                    <Clock className="h-4 w-4 text-gray-500" />
                    <span className="text-sm text-gray-500">Waiting</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Last Sync</span>
              <span className="text-sm text-gray-600">{formatTime(lastSyncTime)}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Next Sync</span>
              <span className="text-sm text-gray-600">
                {nextSyncTime ? countdown : 'Not scheduled'}
              </span>
            </div>

            {syncStats && (
              <div className="pt-2 border-t">
                <div className="text-xs text-gray-500">
                  Last sync: {Object.values(syncStats.itemsSynced || {}).reduce((a: any, b: any) => a + b, 0)} items
                </div>
              </div>
            )}
          </div>
        )}

        {/* Manual Sync Button */}
        <Button
          onClick={performSync}
          disabled={isSyncing}
          variant="outline"
          className="w-full"
        >
          {isSyncing ? (
            <>
              <Loader className="h-4 w-4 mr-2" />
              Syncing...
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4 mr-2" />
              Sync Now
            </>
          )}
        </Button>

        {/* Important Note */}
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>Important:</strong> Keep this browser tab open for auto-sync to work. 
            The sync will pause if you close the tab or navigate away from the admin panel.
          </AlertDescription>
        </Alert>
      </CardContent>
    </Card>
  );
}