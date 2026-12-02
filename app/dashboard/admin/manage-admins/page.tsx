'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  Shield,
  UserPlus,
  CheckCircle,
  XCircle,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  ToggleLeft,
  ToggleRight,
  Crown,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { ADMIN_PAGE_CATALOG, ALL_ADMIN_PERM_KEYS } from '@/lib/admin-permissions';

import { Loader, BrandLoader } from '@/components/ui/loader';
interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: string;
  isActive: boolean;
  isEnvAdmin: boolean;
  hasPassword: boolean;
  createdBy: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  loginCount: number;
  mfaEnabled: boolean;
  permissions: string[];
}

// Grouped checkbox list for granting admin page access. `value` is a list of
// permission keys (never 'all' — full access is handled by the parent toggle).
function PermissionsPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const set = new Set(value);
  const orderKeys = (keys: string[]) => ALL_ADMIN_PERM_KEYS.filter(k => keys.includes(k));

  const toggleKey = (key: string) => {
    const next = new Set(set);
    next.has(key) ? next.delete(key) : next.add(key);
    onChange(orderKeys(Array.from(next)));
  };

  const toggleGroup = (keys: string[], allOn: boolean) => {
    const next = new Set(set);
    keys.forEach(k => (allOn ? next.delete(k) : next.add(k)));
    onChange(orderKeys(Array.from(next)));
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Pages this admin can access</span>
        <div className="flex gap-3 text-xs">
          <button type="button" className="text-primary hover:underline" onClick={() => onChange([...ALL_ADMIN_PERM_KEYS])}>Select all</button>
          <button type="button" className="text-muted-foreground hover:underline" onClick={() => onChange([])}>Clear</button>
        </div>
      </div>
      {ADMIN_PAGE_CATALOG.map((group) => {
        const groupKeys = group.children ? group.children.map(c => c.key) : group.key ? [group.key] : [];
        const allOn = groupKeys.length > 0 && groupKeys.every(k => set.has(k));
        return (
          <div key={group.label} className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={allOn}
                onChange={() => toggleGroup(groupKeys, allOn)}
              />
              {group.label}
            </label>
            {group.children && (
              <div className="ml-6 grid gap-1">
                {group.children.map((child) => (
                  <label key={child.key} className="flex items-center gap-2 text-sm cursor-pointer text-muted-foreground">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={set.has(child.key)}
                      onChange={() => toggleKey(child.key)}
                    />
                    {child.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// Short human summary of an admin's granted access, for the list card.
function accessSummary(permissions: string[]): string {
  if (!permissions || permissions.length === 0) return 'No access';
  if (permissions.includes('all')) return 'Full access';
  const labels = ADMIN_PAGE_CATALOG
    .filter(g => (g.children ? g.children.some(c => permissions.includes(c.key)) : g.key ? permissions.includes(g.key) : false))
    .map(g => g.label);
  return labels.length ? labels.join(', ') : 'No access';
}

function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export default function ManageAdminsPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Create admin dialog
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createForm, setCreateForm] = useState({ email: '', password: '', displayName: '', role: 'admin' });
  const [creating, setCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [createFullAccess, setCreateFullAccess] = useState(true);
  const [createPerms, setCreatePerms] = useState<string[]>([]);

  // Edit access dialog
  const [showAccessDialog, setShowAccessDialog] = useState(false);
  const [accessTarget, setAccessTarget] = useState<AdminUser | null>(null);
  const [accessFullAccess, setAccessFullAccess] = useState(true);
  const [accessPerms, setAccessPerms] = useState<string[]>([]);
  const [savingAccess, setSavingAccess] = useState(false);

  // Reset password dialog
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Delete confirmation dialog
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Toggle loading state per admin
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchAdmins = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/manage', { credentials: 'include' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to fetch admins');
      }
      const data = await res.json();
      setAdmins(data.admins || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdmins();
  }, [fetchAdmins]);

  const handleCreate = async () => {
    if (!createForm.email || !createForm.password) return;
    try {
      setCreating(true);
      setError(null);
      const permissions = createFullAccess ? ['all'] : createPerms;
      const res = await fetch('/api/admin/manage', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify({ ...createForm, permissions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create admin');
      setSuccess(`Admin "${createForm.email}" created successfully`);
      setShowCreateDialog(false);
      setCreateForm({ email: '', password: '', displayName: '', role: 'admin' });
      setCreateFullAccess(true);
      setCreatePerms([]);
      setShowPassword(false);
      fetchAdmins();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (admin: AdminUser) => {
    try {
      setTogglingId(admin.id);
      setError(null);
      const res = await fetch(`/api/admin/manage/${encodeURIComponent(admin.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify({ action: 'toggle' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to toggle admin');
      const action = data.isActive ? 'enabled' : 'disabled';
      setSuccess(`Admin "${admin.email}" ${action}${data.sessionsInvalidated > 0 ? ` (${data.sessionsInvalidated} sessions invalidated)` : ''}`);
      fetchAdmins();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget || !newPassword) return;
    try {
      setResetting(true);
      setError(null);
      const res = await fetch(`/api/admin/manage/${encodeURIComponent(resetTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify({ action: 'reset-password', newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      setSuccess(`Password reset for "${resetTarget.email}"${data.sessionsInvalidated > 0 ? ` (${data.sessionsInvalidated} sessions invalidated)` : ''}`);
      setShowResetDialog(false);
      setResetTarget(null);
      setNewPassword('');
      setShowNewPassword(false);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setResetting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setError(null);
      const res = await fetch(`/api/admin/manage/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'x-csrf-token': getCsrfToken() },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete admin');
      setSuccess(`Admin "${deleteTarget.email}" deleted`);
      setShowDeleteDialog(false);
      setDeleteTarget(null);
      fetchAdmins();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const openAccessDialog = (admin: AdminUser) => {
    const perms = admin.permissions || [];
    const isFull = perms.includes('all');
    setAccessTarget(admin);
    setAccessFullAccess(isFull);
    setAccessPerms(isFull ? [] : perms);
    setShowAccessDialog(true);
  };

  const handleSaveAccess = async () => {
    if (!accessTarget) return;
    try {
      setSavingAccess(true);
      setError(null);
      const permissions = accessFullAccess ? ['all'] : accessPerms;
      const res = await fetch(`/api/admin/manage/${encodeURIComponent(accessTarget.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() },
        body: JSON.stringify({ action: 'update-permissions', permissions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update access');
      setSuccess(`Access updated for "${accessTarget.email}"`);
      setShowAccessDialog(false);
      setAccessTarget(null);
      fetchAdmins();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingAccess(false);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Auto-clear success/error messages
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => setSuccess(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => setError(null), 8000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="h-6 w-6" />
            Manage Admins
          </h1>
          <p className="text-muted-foreground mt-1">
            Create and manage administrator accounts
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={fetchAdmins} disabled={loading}>
            {loading ? <Loader className="h-4 w-4 mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            Refresh
          </Button>
          <Button onClick={() => setShowCreateDialog(true)}>
            <UserPlus className="h-4 w-4 mr-2" />
            Create Admin
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="mb-4 border-green-500 bg-green-50 dark:bg-green-950">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-700 dark:text-green-300">{success}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <BrandLoader />
        </div>
      ) : (
        <div className="grid gap-4">
          {admins.map((admin) => (
            <Card key={admin.id} className={!admin.isActive ? 'opacity-60' : ''}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center h-10 w-10 rounded-full bg-primary/10">
                      {admin.isEnvAdmin ? (
                        <Crown className="h-5 w-5 text-yellow-600" />
                      ) : (
                        <Shield className="h-5 w-5 text-primary" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{admin.displayName}</span>
                        {admin.isEnvAdmin && (
                          <Badge variant="default" className="text-xs bg-yellow-600">Primary</Badge>
                        )}
                        <Badge variant={admin.isActive ? 'default' : 'destructive'} className="text-xs">
                          {admin.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                        <Badge variant="outline" className="text-xs capitalize">{admin.role}</Badge>
                        {admin.mfaEnabled && (
                          <Badge variant="outline" className="text-xs text-green-600 border-green-600">MFA</Badge>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">{admin.email}</p>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span>Last login: {formatDate(admin.lastLoginAt)}</span>
                        <span>Logins: {admin.loginCount}</span>
                        {admin.createdBy && <span>Created by: {admin.createdBy}</span>}
                      </div>
                      <div className="mt-1 text-xs">
                        <span className="text-muted-foreground">Access: </span>
                        <span className="font-medium">
                          {admin.isEnvAdmin ? 'Full access' : accessSummary(admin.permissions)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!admin.isEnvAdmin && admin.hasPassword && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openAccessDialog(admin)}
                      >
                        <SlidersHorizontal className="h-4 w-4 mr-1" />
                        Edit Access
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggle(admin)}
                        disabled={togglingId === admin.id}
                      >
                        {togglingId === admin.id ? (
                          <Loader className="h-4 w-4" />
                        ) : admin.isActive ? (
                          <>
                            <ToggleRight className="h-4 w-4 mr-1" />
                            Disable
                          </>
                        ) : (
                          <>
                            <ToggleLeft className="h-4 w-4 mr-1" />
                            Enable
                          </>
                        )}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setResetTarget(admin);
                          setNewPassword('');
                          setShowNewPassword(false);
                          setShowResetDialog(true);
                        }}
                      >
                        <KeyRound className="h-4 w-4 mr-1" />
                        Reset Password
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setDeleteTarget(admin);
                          setShowDeleteDialog(true);
                        }}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {admins.length === 0 && (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No admin accounts found. Create one to get started.
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Create Admin Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Admin</DialogTitle>
            <DialogDescription>
              Create a new administrator account. They will be able to login with these credentials.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="admin-email">Email</Label>
              <Input
                id="admin-email"
                type="email"
                placeholder="admin@example.com"
                value={createForm.email}
                onChange={(e) => setCreateForm(prev => ({ ...prev, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-name">Display Name</Label>
              <Input
                id="admin-name"
                placeholder="John Doe"
                value={createForm.displayName}
                onChange={(e) => setCreateForm(prev => ({ ...prev, displayName: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-password">Password</Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minimum 8 characters"
                  value={createForm.password}
                  onChange={(e) => setCreateForm(prev => ({ ...prev, password: e.target.value }))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-role">Role</Label>
              <Select
                value={createForm.role}
                onValueChange={(value) => setCreateForm(prev => ({ ...prev, role: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="auditor">Auditor</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Page Access</Label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={createFullAccess}
                  onChange={(e) => setCreateFullAccess(e.target.checked)}
                />
                Full access (all pages)
              </label>
              {!createFullAccess && (
                <PermissionsPicker value={createPerms} onChange={setCreatePerms} />
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
            <Button
              onClick={handleCreate}
              disabled={
                creating || !createForm.email || !createForm.password || createForm.password.length < 8 ||
                (!createFullAccess && createPerms.length === 0)
              }
            >
              {creating ? <Loader className="h-4 w-4 mr-2" /> : <UserPlus className="h-4 w-4 mr-2" />}
              Create Admin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={showResetDialog} onOpenChange={setShowResetDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Reset password for <strong>{resetTarget?.email}</strong>. This will invalidate all their active sessions.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowResetDialog(false)}>Cancel</Button>
            <Button
              onClick={handleResetPassword}
              disabled={resetting || !newPassword || newPassword.length < 8}
            >
              {resetting ? <Loader className="h-4 w-4 mr-2" /> : <KeyRound className="h-4 w-4 mr-2" />}
              Reset Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Admin</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.email}</strong>? This will invalidate all their active sessions and permanently remove their admin account.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? <Loader className="h-4 w-4 mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Delete Admin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Access Dialog */}
      <Dialog open={showAccessDialog} onOpenChange={setShowAccessDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Page Access</DialogTitle>
            <DialogDescription>
              Choose which pages <strong>{accessTarget?.email}</strong> can access. Changes take effect the next time they load a page.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={accessFullAccess}
                onChange={(e) => setAccessFullAccess(e.target.checked)}
              />
              Full access (all pages)
            </label>
            {!accessFullAccess && (
              <PermissionsPicker value={accessPerms} onChange={setAccessPerms} />
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAccessDialog(false)}>Cancel</Button>
            <Button
              onClick={handleSaveAccess}
              disabled={savingAccess || (!accessFullAccess && accessPerms.length === 0)}
            >
              {savingAccess ? <Loader className="h-4 w-4 mr-2" /> : <SlidersHorizontal className="h-4 w-4 mr-2" />}
              Save Access
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
