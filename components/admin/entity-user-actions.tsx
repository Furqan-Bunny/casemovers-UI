'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  MoreVertical,
  Settings,
  Eye,
  Smartphone,
  Send,
  UserX,
  UserCheck,
  KeyRound,
  Trash2,
  } from 'lucide-react';
import { ConfirmActionDialog, type ConfirmActionConfig } from '@/components/admin/confirm-action-dialog';
import { resetPasswords, unlockMember } from '@/lib/admin-user-actions-client';

import { Loader } from '@/components/ui/loader';
type EntityUserType = 'external' | 'internal' | 'attorney';
// The admin portal manages users across every client; the medical portal manages
// only its own practice. They use parallel /api/admin/* vs /api/medical/* routes,
// and only admins can impersonate (Live Preview).
type Variant = 'admin' | 'medical';

function getCSRFToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : '';
}

// Resolve the clientId the admin mutation endpoints expect for a given user type.
// External stores it as clientDocId; internal uses clientId; attorneys have none.
// The medical endpoints are session-scoped and take no clientId at all.
function clientIdFor(user: any, userType: EntityUserType): string {
  if (userType === 'external') return user.clientDocId || user.clientId || '';
  if (userType === 'internal') return user.clientId || '';
  return '';
}

interface VariantConfig {
  apiBase: string;          // e.g. /api/admin or /api/medical
  settingsBase: string;     // e.g. /dashboard/admin/users
  withClientId: boolean;    // admin endpoints take clientId; medical are session-scoped
  canImpersonate: boolean;  // Live Preview is admin-only
  attorneyResendPath: string;
}

function configFor(variant: Variant): VariantConfig {
  if (variant === 'medical') {
    return {
      apiBase: '/api/medical',
      settingsBase: '/dashboard/medical/users',
      withClientId: false,
      canImpersonate: false,
      attorneyResendPath: '/api/medical/attorneys',
    };
  }
  return {
    apiBase: '/api/admin',
    settingsBase: '/dashboard/admin/users',
    withClientId: true,
    canImpersonate: true,
    attorneyResendPath: '/api/admin/attorneys/invite',
  };
}

/**
 * The same row-level admin actions available on the user directory (User Settings,
 * Live Preview, 2FA, Resend Invite, Revoke, Delete), packaged as a self-contained ⋮
 * menu so they can be reused on the entity details page. Works for both the admin and
 * medical portals via `variant`. Performs the mutations directly against the matching
 * /api/{admin|medical}/* routes and calls `onChanged` afterwards so the caller refetches.
 */
export function EntityUserActions({
  user,
  userType,
  variant = 'admin',
  onChanged,
}: {
  user: any;
  userType: EntityUserType;
  variant?: Variant;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const cfg = configFor(variant);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [is2FAOpen, setIs2FAOpen] = useState(false);
  const [mfaPhone, setMfaPhone] = useState('');
  const [is2FASubmitting, setIs2FASubmitting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionConfig | null>(null);

  const status = (user.status || '').toLowerCase();
  const isAttorney = userType === 'attorney';
  const who = user.name || user.email || 'this user';
  // Admin-portal only: the medical portal keeps its existing menu.
  const canRestore = variant === 'admin' && userType !== 'internal' && status === 'revoked';
  const canResetPassword = variant === 'admin' && userType !== 'internal' && status === 'active';

  const askRestore = () => setConfirmAction({
    title: `Restore access for ${who}?`,
    description: <p>They can sign in again with their existing password.</p>,
    confirmLabel: 'Restore access',
    onConfirm: async () => {
      try {
        await unlockMember(user, isAttorney ? 'attorney' : 'external');
        toast.success('Access restored');
        onChanged?.();
      } catch (err: any) {
        toast.error(err.message || 'Failed to restore access');
      }
    },
  });

  const askResetPassword = () => setConfirmAction({
    title: `Reset password for ${who}?`,
    description: (
      <>
        <p>They get a temporary password by email. You won&apos;t see it.</p>
        <ul className="list-disc pl-5 text-xs text-gray-600 space-y-0.5">
          <li>Their current password stops working and they are signed out of the portal.</li>
          <li>They must choose a new password when they next sign in (the temporary one expires in 24 hours).</li>
          <li>They are signed out of the Chrome extension too, within a minute.</li>
        </ul>
      </>
    ),
    confirmLabel: 'Reset and email',
    onConfirm: async () => {
      try {
        const r = await resetPasswords([{ userId: user.id, userType: isAttorney ? 'attorney' : 'external' }]);
        if (r.success.length) toast.success(`Temporary password emailed to ${who}`);
        else if (r.skipped.length) toast.warning(r.skipped[0].reason || 'Password was not reset');
        else toast.error(r.failed[0]?.reason || 'Failed to reset password');
        onChanged?.();
      } catch (err: any) {
        toast.error(err.message || 'Failed to reset password');
      }
    },
  });
  // Admin uses "expired" for external/internal re-invites; the medical portal (and
  // attorneys everywhere) surface Resend while the invite is still "pending".
  const canResend = isAttorney || variant === 'medical' ? status === 'pending' : status === 'expired';
  const usersPath = userType === 'internal' ? 'internal-users' : 'external-users';

  // Append clientId only for the admin (multi-client) endpoints.
  const clientQuery = cfg.withClientId ? `&clientId=${clientIdFor(user, userType)}` : '';

  // Live Preview (impersonation) — opens the user's account read-only in a new tab.
  const handleImpersonate = async () => {
    setPreviewLoading(true);
    try {
      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCSRFToken() },
        credentials: 'include',
        body: JSON.stringify({ userId: user.id, userType }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to start preview');
        return;
      }
      window.open(data.redirectTo || '/dashboard', '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Failed to start preview');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      let res: Response;
      if (isAttorney) {
        res = await fetch(cfg.attorneyResendPath, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCSRFToken() },
          credentials: 'include',
          body: JSON.stringify({ attorneyId: user.id, action: 'resend' }),
        });
      } else {
        const idKey = userType === 'internal' ? 'internalUserId' : 'externalUserId';
        res = await fetch(`${cfg.apiBase}/${usersPath}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCSRFToken() },
          credentials: 'include',
          body: JSON.stringify({
            [idKey]: user.id,
            ...(cfg.withClientId ? { clientId: clientIdFor(user, userType) } : {}),
            action: 'resend',
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resend invitation');
      toast.success('Invitation resent successfully');
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to resend invitation');
    }
  };

  const mutate = async (action: 'revoke' | 'delete') => {
    const url = isAttorney
      ? `${cfg.apiBase}/attorneys?id=${user.id}&action=${action}`
      : `${cfg.apiBase}/${usersPath}?id=${user.id}${clientQuery}&action=${action}`;
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCSRFToken() },
      credentials: 'include',
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Failed to ${action} user`);
    return data;
  };

  const handleRevoke = async () => {
    if (!confirm('Are you sure you want to revoke access?')) return;
    try {
      await mutate('revoke');
      toast.success('Access revoked successfully');
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to revoke access');
    }
  };

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to permanently delete this user?')) return;
    try {
      await mutate('delete');
      toast.success('User deleted successfully');
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete user');
    }
  };

  const openManage2FA = () => {
    setMfaPhone(user.phone || user.mfaPhone || '');
    setIs2FAOpen(true);
  };

  const submit2FA = async (action: 'enable' | 'disable') => {
    if (action === 'enable' && (!mfaPhone || mfaPhone.length < 10)) {
      toast.error('Please enter a valid phone number');
      return;
    }
    setIs2FASubmitting(true);
    try {
      const res = await fetch(`${cfg.apiBase}/users/enable-mfa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCSRFToken() },
        credentials: 'include',
        body: JSON.stringify({
          userId: user.id,
          userType,
          phoneNumber: action === 'enable' ? mfaPhone : null,
          action,
          ...(cfg.withClientId ? { clientId: clientIdFor(user, userType) || undefined } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update 2FA settings');
      setIs2FAOpen(false);
      toast.success(`2FA has been ${action === 'enable' ? 'enabled' : 'disabled'} for ${user.name || user.email}.`);
      onChanged?.();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update 2FA settings');
    } finally {
      setIs2FASubmitting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="gap-2"
            onClick={() => router.push(`${cfg.settingsBase}/${user.id}/settings?type=${userType}`)}
          >
            <Settings className="h-4 w-4" />
            User Settings
          </DropdownMenuItem>
          {cfg.canImpersonate && status !== 'revoked' && (
            <DropdownMenuItem
              className="gap-2 text-indigo-600"
              disabled={previewLoading}
              onClick={handleImpersonate}
            >
              <Eye className="h-4 w-4" />
              {previewLoading ? 'Opening…' : 'Live Preview'}
            </DropdownMenuItem>
          )}
          {status === 'active' && (
            <DropdownMenuItem className="gap-2 text-teal-600" onClick={openManage2FA}>
              <Smartphone className="h-4 w-4" />
              {user.mfaEnabled ? 'Manage 2FA' : 'Enable 2FA'}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {canResend && (
            <DropdownMenuItem className="gap-2 text-blue-600" onClick={handleResend}>
              <Send className="h-4 w-4" />
              Resend Invite
            </DropdownMenuItem>
          )}
          {canResetPassword && (
            <DropdownMenuItem
              className="gap-2 text-blue-600"
              onClick={user.mfaEnabled
                ? () => toast.warning('2FA is on for this user. Password reset is blocked for 2FA users until signing in with a temporary password also asks for the 2FA code.')
                : askResetPassword}
            >
              <KeyRound className="h-4 w-4" />
              Reset Password
            </DropdownMenuItem>
          )}
          {status === 'active' && (
            <DropdownMenuItem className="gap-2 text-orange-600" onClick={handleRevoke}>
              <UserX className="h-4 w-4" />
              Revoke Access
            </DropdownMenuItem>
          )}
          {canRestore && (
            <DropdownMenuItem className="gap-2 text-green-700" onClick={askRestore}>
              <UserCheck className="h-4 w-4" />
              Restore Access
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className="gap-2 text-red-600" onClick={handleDelete}>
            <Trash2 className="h-4 w-4" />
            Delete Permanently
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={is2FAOpen} onOpenChange={setIs2FAOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {user.mfaEnabled ? 'Manage Two-Factor Authentication' : 'Enable Two-Factor Authentication'}
            </DialogTitle>
            <DialogDescription>
              {user.mfaEnabled
                ? `Manage 2FA settings for ${user.name || user.email}.`
                : `Enable SMS verification for ${user.name || user.email}. They will receive a verification code on their phone when logging in.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="entity-mfa-phone">Phone number</Label>
            <Input
              id="entity-mfa-phone"
              type="tel"
              placeholder="+1 555 123 4567"
              value={mfaPhone}
              onChange={(e) => setMfaPhone(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            {user.mfaEnabled && (
              <Button
                variant="outline"
                className="text-red-600"
                disabled={is2FASubmitting}
                onClick={() => submit2FA('disable')}
              >
                Disable 2FA
              </Button>
            )}
            <Button disabled={is2FASubmitting} onClick={() => submit2FA('enable')}>
              {is2FASubmitting && <Loader className="h-4 w-4 mr-2" />}
              {user.mfaEnabled ? 'Update 2FA' : 'Enable 2FA'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog config={confirmAction} onClose={() => setConfirmAction(null)} />
    </>
  );
}
