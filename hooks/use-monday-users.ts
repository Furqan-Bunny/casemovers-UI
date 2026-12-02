'use client';

import { useState, useCallback, useRef } from 'react';

interface MondayUser {
  id: string;
  name: string;
  email: string;
  photo?: string;
}

export function useMondayUsers(clientId?: string | null) {
  const [users, setUsers] = useState<MondayUser[]>([]);
  const [clientName, setClientName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const loadedRef = useRef(false);

  const fetchUsers = useCallback(async () => {
    if (loadedRef.current || loading) return;

    setLoading(true);
    try {
      const url = clientId
        ? `/api/stakeholder/monday-users?clientId=${clientId}`
        : '/api/stakeholder/monday-users';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.users) {
          setUsers(data.users);
          if (data.clientName) setClientName(data.clientName);
          loadedRef.current = true;
        }
      }
    } catch (err) {
      console.error('Failed to fetch Monday.com users:', err);
    } finally {
      setLoading(false);
    }
  }, [clientId, loading]);

  return { users, clientName, loading, fetchUsers };
}
