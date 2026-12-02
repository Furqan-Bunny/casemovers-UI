'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  KeyRound,
  LayoutDashboard,
  Lock,
  Send,
  Shield,
  ShieldOff,
  Trash2,
  Undo2,
  Unlock,
} from 'lucide-react';
import { EntityUserActions } from '@/components/admin/entity-user-actions';
import { UserDashboardsCell, hasOwnDashboard, primaryDashboardBadge } from '@/components/admin/user-dashboards-cell';
import { AssignDashboardDialog, type AssignDashboardResult, type AssignTarget } from '@/components/admin/assign-dashboard-dialog';
import { ConfirmActionDialog, type ConfirmActionConfig } from '@/components/admin/confirm-action-dialog';
import { BulkResultsDialog, type BulkResultsView } from '@/components/admin/bulk-results-dialog';
import {
  type BulkResults,
  type MemberType,
  canResendInvite,
  deleteMember,
  lockMember,
  removeCustomDashboards,
  resendMemberInvite,
  resetPasswords,
  runPerUser,
  setTwoFactor,
  unlockMember,
} from '@/lib/admin-user-actions-client';

import { Loader } from '@/components/ui/loader';
type SortKey = 'name' | 'role' | 'status' | 'dashboard' | 'lastActive';
const STATUS_ORDER: Record<string, number> = { active: 0, pending: 1, expired: 2, revoked: 3 };

const keyOf = (u: any) => `${u.__memberType}:${u.id}`;
const typeOf = (u: any): MemberType => (u.__memberType === 'attorney' ? 'attorney' : 'external');
const roleText = (u: any) =>
  u.__memberType === 'attorney' ? 'attorney' : (u.displayRole || u.role || '').toString().replace(/_/g, ' ');
const labelOf = (u: any) => (u ? `${u.name || u.email}${u.name && u.email ? ` (${u.email})` : ''}` : 'Unknown user');

function StatusBadge({ status }: { status?: string }) {
  const s = (status || '').toLowerCase();
  const map: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    pending: 'bg-amber-100 text-amber-800',
    revoked: 'bg-red-100 text-red-800',
    expired: 'bg-gray-200 text-gray-600',
  };
  return <Badge className={map[s] || 'bg-gray-100 text-gray-700'}>{status || 'Unknown'}</Badge>;
}

/**
 * A company's members (external users and attorneys) with sorting, multi-select and bulk
 * actions: the same actions as each row's ⋮ menu, run on every selected user at once. Every
 * action goes through the server routes, which check the admin session, permissions and CSRF;
 * actions that affect access ask for confirmation first and report per-user results.
 */
export function CompanyMembersTable({ rows, onChanged }: { rows: any[]; onChanged?: () => void }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmActionConfig | null>(null);
  const [results, setResults] = useState<BulkResultsView | null>(null);
  // Who the Assign dialog is for: the selection (bulk bar) or one row (its Dashboard menu).
  const [assignFor, setAssignFor] = useState<{ users: any[]; fromSelection: boolean } | null>(null);

  const byKey = useMemo(() => new Map(rows.map((u) => [keyOf(u), u])), [rows]);

  const sorted = useMemo(() => {
    const value = (u: any): string | number => {
      switch (sort.key) {
        case 'role': return roleText(u).toLowerCase();
        case 'status': return STATUS_ORDER[(u.status || '').toLowerCase()] ?? 9;
        case 'dashboard': return primaryDashboardBadge(u).text.toLowerCase();
        case 'lastActive': return u.lastAccessTs || 0;
        default: return (u.name || u.email || '').toLowerCase();
      }
    };
    const out = [...rows].sort((a, b) => {
      const va = value(a);
      const vb = value(b);
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return cmp !== 0 ? cmp : (a.name || a.email || '').localeCompare(b.name || b.email || '');
    });
    return sort.dir === 'asc' ? out : out.reverse();
  }, [rows, sort]);

  // Selection survives refetches; rows that disappeared (e.g. deleted) drop out.
  const selectedRows = useMemo(
    () => Array.from(selected).map((k) => byKey.get(k)).filter(Boolean) as any[],
    [selected, byKey]
  );
  const allChecked = rows.length > 0 && selectedRows.length === rows.length;
  const someChecked = selectedRows.length > 0 && !allChecked;

  const toggle = (u: any) => setSelected((prev) => {
    const next = new Set(prev);
    const k = keyOf(u);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map(keyOf)));
  const clear = () => setSelected(new Set());

  const header = (key: SortKey, label: string) => {
    const active = sort.key === key;
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }))}
        className={`inline-flex items-center gap-1 uppercase hover:text-gray-800 ${active ? 'text-gray-800' : ''}`}
        aria-label={`Sort by ${label}`}
      >
        {label}
        <Icon className="h-3 w-3" />
      </button>
    );
  };

  // ---- Results ---------------------------------------------------------------------------
  const labelFor = (userId: string, userType?: string) => {
    const u = byKey.get(`${userType === 'attorney' ? 'attorney' : 'external'}:${userId}`)
      || rows.find((r) => r.id === userId);
    return labelOf(u);
  };
  const showResults = (title: string, r: BulkResults, preSkipped: Array<{ u: any; reason: string }> = [], successHeading?: string) => {
    const view: BulkResultsView = {
      title,
      successHeading,
      success: r.success.map((o) => ({ label: labelFor(o.userId, o.userType) })),
      skipped: [
        ...preSkipped.map(({ u, reason }) => ({ label: labelOf(u), reason })),
        ...r.skipped.map((o) => ({ label: labelFor(o.userId, o.userType), reason: o.reason })),
      ],
      failed: r.failed.map((o) => ({ label: labelFor(o.userId, o.userType), reason: o.reason })),
    };
    if (view.skipped.length === 0 && view.failed.length === 0) {
      toast.success(`${title}: done for ${view.success.length} user${view.success.length === 1 ? '' : 's'}.`);
    } else {
      setResults(view);
    }
  };

  // Runs one bulk action: splits off users it doesn't apply to, calls the server, refreshes.
  const run = async (
    name: string,
    users: any[],
    eligible: (u: any) => string | null,
    exec: (users: any[]) => Promise<BulkResults>,
    successHeading?: string
  ) => {
    const preSkipped: Array<{ u: any; reason: string }> = [];
    const todo: any[] = [];
    users.forEach((u) => {
      const reason = eligible(u);
      if (reason) preSkipped.push({ u, reason }); else todo.push(u);
    });
    // The bulk bar passes selectedRows itself; a row's own Dashboard menu passes a new
    // one-element array, which must not clear what the admin has selected.
    const fromSelection = users === selectedRows;
    setBusy(name);
    try {
      const r = todo.length > 0 ? await exec(todo) : { success: [], skipped: [], failed: [] };
      showResults(name, r, preSkipped, successHeading);
      if (fromSelection) clear();
      onChanged?.();
    } catch (e: any) {
      toast.error(e?.message || `${name} failed`);
    } finally {
      setBusy(null);
    }
  };

  const ask = (config: ConfirmActionConfig) => setConfirm(config);
  const n = selectedRows.length;
  const plural = (k: number) => `${k} user${k === 1 ? '' : 's'}`;

  // ---- Actions ---------------------------------------------------------------------------
  const removeDashboards = (users: any[]) => ask({
    title: `Remove custom dashboard${users.length === 1 ? '' : 's'}?`,
    description: (
      <>
        <p>{users.length === 1 ? labelOf(users[0]) : plural(users.length)} will go back to the default dashboard: the company&apos;s dashboard if it has one, otherwise the practice&apos;s role-based dashboards.</p>
        <p className="text-xs text-gray-500">The removed dashboard is saved in the audit log, so it can be recovered.</p>
      </>
    ),
    confirmLabel: 'Remove',
    destructive: true,
    onConfirm: () => run(
      'Remove dashboard',
      users,
      (u) => (u.__memberType !== 'attorney' && u.role === 'company_admin')
        ? "Company admins always see the company's dashboard"
        : hasOwnDashboard(u) ? null : 'No custom dashboard to remove',
      (todo) => removeCustomDashboards(todo.map((u) => ({ userId: u.id, userType: typeOf(u) }))),
      'Removed'
    ),
  });

  const resetPasswordsFor = (users: any[]) => ask({
    title: `Reset password for ${plural(users.length)}?`,
    description: (
      <>
        <p>Each user gets a temporary password by email. You won&apos;t see it.</p>
        <ul className="list-disc pl-5 text-xs text-gray-600 space-y-0.5">
          <li>Their current password stops working and they are signed out of the portal.</li>
          <li>They must choose a new password when they next sign in (the temporary one expires in 24 hours).</li>
          <li>They are signed out of the Chrome extension too, within a minute.</li>
          <li>Users with 2FA turned on are skipped for now: signing in with a temporary password doesn&apos;t ask for the 2FA code yet.</li>
        </ul>
      </>
    ),
    confirmLabel: 'Reset and email',
    onConfirm: () => run(
      'Reset password',
      users,
      () => null, // the server decides who is eligible and says why
      (todo) => resetPasswords(todo.map((u) => ({ userId: u.id, userType: typeOf(u) }))),
      'Temporary password emailed'
    ),
  });

  const lock = (users: any[]) => ask({
    title: `Lock ${plural(users.length)}?`,
    description: (
      <>
        <p>Locked users can&apos;t sign in until you unlock them. Their data and settings are kept.</p>
        <p className="text-xs text-gray-500">Anyone signed in right now stays signed in until their current session ends (up to 24 hours).</p>
      </>
    ),
    confirmLabel: 'Lock',
    destructive: true,
    onConfirm: () => run(
      'Lock account',
      users,
      (u) => ((u.status || '').toLowerCase() === 'active' ? null : 'Only active accounts can be locked'),
      (todo) => runPerUser(todo, typeOf, (u) => lockMember(u, typeOf(u))),
      'Locked'
    ),
  });

  const unlock = (users: any[]) => ask({
    title: `Unlock ${plural(users.length)}?`,
    description: <p>They can sign in again with their existing password.</p>,
    confirmLabel: 'Unlock',
    onConfirm: () => run(
      'Unlock account',
      users,
      (u) => ((u.status || '').toLowerCase() === 'revoked' ? null : 'Not locked'),
      (todo) => runPerUser(todo, typeOf, (u) => unlockMember(u, typeOf(u))),
      'Unlocked'
    ),
  });

  const resend = (users: any[]) => ask({
    title: `Resend invitation to ${plural(users.length)}?`,
    description: <p>Each user gets a new invitation email with a new temporary password.</p>,
    confirmLabel: 'Resend',
    onConfirm: () => run(
      'Resend invite',
      users,
      (u) => (canResendInvite(u, typeOf(u)) ? null : typeOf(u) === 'attorney' ? 'Invite is not pending' : 'Invite has not expired'),
      (todo) => runPerUser(todo, typeOf, (u) => resendMemberInvite(u, typeOf(u))),
      'Invitation sent'
    ),
  });

  const twoFactor = (users: any[], action: 'enable' | 'disable') => {
    const go = () => run(
      action === 'enable' ? 'Enable 2FA' : 'Disable 2FA',
      users,
      () => null,
      (todo) => setTwoFactor(
        todo.map((u) => ({ userId: u.id, email: u.email, userType: typeOf(u), phone: u.phone || u.mfaPhone || null, mfaEnabled: !!u.mfaEnabled })),
        action
      ),
      action === 'enable' ? '2FA enabled' : '2FA disabled'
    );
    if (action === 'enable') { void go(); return; }
    ask({
      title: `Turn off 2FA for ${plural(users.length)}?`,
      description: <p>They will sign in with their password only.</p>,
      confirmLabel: 'Turn off 2FA',
      destructive: true,
      onConfirm: go,
    });
  };

  const remove = (users: any[]) => ask({
    title: `Permanently delete ${plural(users.length)}?`,
    description: (
      <>
        <p>Their accounts and portal access are removed. This can&apos;t be undone.</p>
        <p className="text-xs text-gray-500">To stop access but keep the account, lock it instead.</p>
      </>
    ),
    confirmLabel: 'Delete permanently',
    destructive: true,
    requireText: 'DELETE',
    onConfirm: () => run(
      'Delete user',
      users,
      () => null,
      (todo) => runPerUser(todo, typeOf, (u) => deleteMember(u, typeOf(u))),
      'Deleted'
    ),
  });

  const assignTargets: AssignTarget[] = (assignFor?.users || []).map((u) => ({ userId: u.id, userType: typeOf(u), email: u.email }));
  const onAssigned = ({ sourceName, results: r }: AssignDashboardResult) => {
    const toBulk = (list: any[]): BulkResults['success'] => list.map((x) => ({ userId: x.userId || '', userType: x.userType || '', reason: x.reason }));
    showResults(`Assign dashboard${sourceName ? ` (copy of ${sourceName})` : ''}`, { success: toBulk(r.success), skipped: toBulk(r.skipped), failed: toBulk(r.failed) }, [], 'Assigned');
    if (assignFor?.fromSelection) clear();
    onChanged?.();
  };

  if (rows.length === 0) return <p className="text-sm text-gray-400 mb-4">No users.</p>;

  const disabled = busy !== null;
  const btn = 'h-8 gap-1.5 text-xs';

  return (
    <div>
      {n > 0 && (
        <div className="sticky top-0 z-10 mb-2 rounded-md border border-indigo-200 bg-indigo-50/90 backdrop-blur px-3 py-2 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-indigo-900 mr-1">{n} selected</span>
          {busy && <span className="inline-flex items-center gap-1 text-xs text-indigo-700"><Loader className="h-3.5 w-3.5" />{busy}…</span>}
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => setAssignFor({ users: selectedRows, fromSelection: true })}>
            <LayoutDashboard className="h-3.5 w-3.5" /> Assign dashboard
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => removeDashboards(selectedRows)}>
            <Undo2 className="h-3.5 w-3.5" /> Remove dashboard
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => resetPasswordsFor(selectedRows)}>
            <KeyRound className="h-3.5 w-3.5" /> Reset password
          </Button>
          <Button size="sm" variant="outline" className={`${btn} text-orange-700`} disabled={disabled} onClick={() => lock(selectedRows)}>
            <Lock className="h-3.5 w-3.5" /> Lock
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => unlock(selectedRows)}>
            <Unlock className="h-3.5 w-3.5" /> Unlock
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => twoFactor(selectedRows, 'enable')}>
            <Shield className="h-3.5 w-3.5" /> Enable 2FA
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => twoFactor(selectedRows, 'disable')}>
            <ShieldOff className="h-3.5 w-3.5" /> Disable 2FA
          </Button>
          <Button size="sm" variant="outline" className={btn} disabled={disabled} onClick={() => resend(selectedRows)}>
            <Send className="h-3.5 w-3.5" /> Resend invite
          </Button>
          <Button size="sm" variant="outline" className={`${btn} text-red-600`} disabled={disabled} onClick={() => remove(selectedRows)}>
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
          <Button size="sm" variant="ghost" className={btn} disabled={disabled} onClick={clear}>Clear</Button>
        </div>
      )}

      <div className="rounded-md border overflow-x-auto mb-4">
        <table className="w-full">
          <thead className="bg-gray-50 text-left text-[11px] uppercase text-gray-500">
            <tr>
              <th className="px-3 py-1.5 w-8">
                <Checkbox
                  checked={allChecked ? true : someChecked ? 'indeterminate' : false}
                  onCheckedChange={toggleAll}
                  aria-label="Select all users"
                />
              </th>
              <th className="px-3 py-1.5 font-medium">{header('name', 'User')}</th>
              <th className="px-3 py-1.5 font-medium">{header('role', 'Role')}</th>
              <th className="px-3 py-1.5 font-medium">{header('status', 'Status')}</th>
              <th className="px-3 py-1.5 font-medium">{header('dashboard', 'Dashboard')}</th>
              <th className="px-3 py-1.5 font-medium">{header('lastActive', 'Last active')}</th>
              <th className="px-3 py-1.5 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((u) => {
              const k = keyOf(u);
              const isSel = selected.has(k);
              return (
                <tr key={k} className={`border-t ${isSel ? 'bg-indigo-50/50' : ''}`}>
                  <td className="px-3 py-2 align-middle">
                    <Checkbox checked={isSel} onCheckedChange={() => toggle(u)} aria-label={`Select ${u.name || u.email}`} />
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-sm font-medium text-gray-900">{u.name || '—'}</div>
                    <div className="text-xs text-gray-500">{u.email}</div>
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="outline" className="capitalize text-[11px]">{roleText(u) || '—'}</Badge>
                  </td>
                  <td className="px-3 py-2"><StatusBadge status={u.status} /></td>
                  <td className="px-3 py-2">
                    <UserDashboardsCell
                      row={u}
                      rowType={typeOf(u)}
                      onAssign={(row) => setAssignFor({ users: [row], fromSelection: false })}
                      onRemove={(row) => removeDashboards([row])}
                    />
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-500 whitespace-nowrap">
                    {u.lastAccessTs ? new Date(u.lastAccessTs).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <EntityUserActions user={u} userType={typeOf(u)} variant="admin" onChanged={onChanged} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <AssignDashboardDialog
        open={assignFor !== null}
        onOpenChange={(open) => { if (!open) setAssignFor(null); }}
        targets={assignTargets}
        title={assignFor && assignFor.users.length === 1 ? `Assign a dashboard to ${assignFor.users[0].name || assignFor.users[0].email}` : undefined}
        onDone={onAssigned}
        onError={(m) => toast.error(m)}
      />
      <ConfirmActionDialog config={confirm} onClose={() => setConfirm(null)} />
      <BulkResultsDialog view={results} onClose={() => setResults(null)} />
    </div>
  );
}
