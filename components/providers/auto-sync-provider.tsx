'use client';

import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';

interface AutoSyncContextType {
  isAutoSyncEnabled: boolean;
  syncInterval: number;
  lastSyncTime: Date | null;
  nextSyncTime: Date | null;
  isSyncing: boolean;
  syncStatus: 'idle' | 'syncing' | 'success' | 'error';
  enableAutoSync: (clientId: string, interval: number) => void;
  disableAutoSync: () => void;
}

const AutoSyncContext = createContext<AutoSyncContextType | undefined>(undefined);

export function useAutoSync() {
  const context = useContext(AutoSyncContext);
  if (!context) {
    throw new Error('useAutoSync must be used within AutoSyncProvider');
  }
  return context;
}

interface AutoSyncProviderProps {
  children: React.ReactNode;
}

export function AutoSyncProvider({ children }: AutoSyncProviderProps) {
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState(false);
  const [syncInterval, setSyncInterval] = useState(10); // minutes
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [nextSyncTime, setNextSyncTime] = useState<Date | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [activeClientId, setActiveClientId] = useState<string | null>(null);
  
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load settings from localStorage on mount
  useEffect(() => {
    const savedSettings = localStorage.getItem('globalAutoSync');
    if (savedSettings) {
      try {
        const settings = JSON.parse(savedSettings);
        if (settings.enabled && settings.clientId) {
          setIsAutoSyncEnabled(settings.enabled);
          setSyncInterval(settings.interval || 10);
          setActiveClientId(settings.clientId);
          if (settings.lastSync) {
            setLastSyncTime(new Date(settings.lastSync));
          }
        }
      } catch (e) {
        // Failed to load settings
      }
    }
  }, []);

  // Save settings to localStorage
  useEffect(() => {
    localStorage.setItem('globalAutoSync', JSON.stringify({
      enabled: isAutoSyncEnabled,
      interval: syncInterval,
      clientId: activeClientId,
      lastSync: lastSyncTime
    }));
  }, [isAutoSyncEnabled, syncInterval, activeClientId, lastSyncTime]);

  // Perform sync
  const performSync = async () => {
    if (!activeClientId || isSyncing) return;
    
    // Global auto-sync triggered
    setIsSyncing(true);
    setSyncStatus('syncing');
    
    try {
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/admin/monday/sync-data?clientId=${activeClientId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        body: JSON.stringify({
          clientId: activeClientId,
          syncType: 'incremental'
        })
      });

      if (!response.ok) {
        throw new Error('Sync failed');
      }

      const result = await response.json();
      
      setSyncStatus('success');
      setLastSyncTime(new Date());
      
      // Show subtle notification
      const itemCount = Object.values(result.itemsSynced || {}).reduce((a: any, b: any) => a + b, 0);
      // Auto-sync completed
      
      // Only show toast for significant updates
      if (itemCount > 0) {
        toast.success(`Auto-sync: ${itemCount} items updated`, {
          duration: 2000,
          position: 'bottom-right'
        });
      }
      
    } catch (error: any) {
      // Auto-sync error occurred
      setSyncStatus('error');
      
      // Only show error toast if it's a real error (not network idle)
      if (error.message !== 'Failed to fetch') {
        toast.error('Auto-sync failed', {
          description: 'Will retry at next interval',
          duration: 3000,
          position: 'bottom-right'
        });
      }
    } finally {
      setIsSyncing(false);
      
      // Reset status after 5 seconds
      setTimeout(() => {
        setSyncStatus('idle');
      }, 5000);
    }
  };

  // Setup auto-sync interval
  useEffect(() => {
    // Clear any existing interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    
    if (isAutoSyncEnabled && activeClientId) {
      // Global auto-sync enabled
      
      // Perform initial sync after a short delay
      setTimeout(performSync, 2000);
      
      // Calculate next sync time
      const next = new Date();
      if (syncInterval < 1) {
        next.setSeconds(next.getSeconds() + (syncInterval * 60));
      } else {
        next.setMinutes(next.getMinutes() + syncInterval);
      }
      setNextSyncTime(next);
      
      // Setup interval
      const intervalMs = syncInterval * 60 * 1000;
      intervalRef.current = setInterval(() => {
        performSync();
        
        // Update next sync time
        const next = new Date();
        if (syncInterval < 1) {
          next.setSeconds(next.getSeconds() + (syncInterval * 60));
        } else {
          next.setMinutes(next.getMinutes() + syncInterval);
        }
        setNextSyncTime(next);
      }, intervalMs);
      
      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };
    } else {
      setNextSyncTime(null);
    }
  }, [isAutoSyncEnabled, syncInterval, activeClientId]);

  const enableAutoSync = (clientId: string, interval: number) => {
    setActiveClientId(clientId);
    setSyncInterval(interval);
    setIsAutoSyncEnabled(true);
    
    const intervalText = interval < 1 ? `${interval * 60} seconds` : `${interval} minutes`;
    toast.success('Global auto-sync enabled', {
      description: `Syncing every ${intervalText} across all pages`,
      duration: 3000,
      position: 'bottom-right'
    });
  };

  const disableAutoSync = () => {
    setIsAutoSyncEnabled(false);
    setNextSyncTime(null);
    
    toast.info('Global auto-sync disabled', {
      duration: 2000,
      position: 'bottom-right'
    });
  };

  return (
    <AutoSyncContext.Provider
      value={{
        isAutoSyncEnabled,
        syncInterval,
        lastSyncTime,
        nextSyncTime,
        isSyncing,
        syncStatus,
        enableAutoSync,
        disableAutoSync
      }}
    >
      {children}
    </AutoSyncContext.Provider>
  );
}