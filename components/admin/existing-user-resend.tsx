'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';

import { Loader } from '@/components/ui/loader';
export interface ExistingUser {
  type: 'external' | 'attorney';
  id: string;
  name: string;
  email: string;
  status: string;
  clientId: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  expired: 'Expired',
  active: 'Active',
  revoked: 'Revoked',
};

// Shown in an invite form when the email already belongs to a portal user. Instead of
// creating a duplicate, an expired/pending user can be sent a fresh temporary password
// (the same "Resend Invite" action the user list offers).
export function ExistingUserResend({ user, side = 'admin', onResent }: {
  user: ExistingUser;
  side?: 'admin' | 'medical';
  onResent?: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const canResend = user.status === 'expired' || user.status === 'pending';
  const label = STATUS_LABEL[user.status] || user.status || 'Unknown';

  const resend = async () => {
    setSending(true);
    try {
      let url: string;
      let body: Record<string, any>;
      if (user.type === 'attorney') {
        url = side === 'medical' ? '/api/medical/attorneys' : '/api/admin/attorneys/invite';
        body = { attorneyId: user.id, action: 'resend' };
      } else {
        url = side === 'medical' ? '/api/medical/external-users' : '/api/admin/external-users';
        body = { externalUserId: user.id, action: 'resend', ...(side === 'admin' ? { clientId: user.clientId } : {}) };
      }
      const res = await fetch(url, {
        method: 'PATCH',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.error || 'Failed to resend invitation');
      toast.success(data.message || 'New temporary password sent');
      setSent(true);
      onResent?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to resend invitation');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p>
        <span className="font-medium">{user.name || user.email}</span>
        {user.name && user.email ? ` (${user.email})` : ''} already has a portal account
        {' '}— status: <span className="font-medium">{label}</span>.
      </p>
      {canResend ? (
        sent ? (
          <p className="mt-2 text-green-700">A new temporary password was emailed to them.</p>
        ) : (
          <Button type="button" size="sm" className="mt-2" onClick={resend} disabled={sending}>
            {sending ? <Loader className="mr-2 h-3.5 w-3.5" /> : <KeyRound className="mr-2 h-3.5 w-3.5" />}
            Send new temporary password
          </Button>
        )
      ) : user.status === 'active' ? (
        <p className="mt-1">They can already log in. Use “Forgot password” or the user’s menu if they need a reset.</p>
      ) : (
        <p className="mt-1">Restore their access from the user list instead of inviting them again.</p>
      )}
    </div>
  );
}
