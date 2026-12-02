'use client';

import { useEffect, useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Building2, User as UserIcon, Users, Activity, Shield, Clock } from 'lucide-react';
import { EntityUserActions } from '@/components/admin/entity-user-actions';
import { CompanyMembersTable } from '@/components/admin/company-members-table';
import { UserDashboardsCell } from '@/components/admin/user-dashboards-cell';

import { Loader } from '@/components/ui/loader';
// Shared entity shape used by both the (legacy) modal and the full-page details view.
export type DetailsEntity =
  | { kind: 'company'; company: any; externalMembers: any[]; internalMembers: any[]; attorneyMembers?: any[] }
  | { kind: 'user'; user: any; userType: 'external' | 'internal' | 'attorney' };

// Resolve the "which dashboard is assigned" label for a user row (mirrors the
// user-directory badge precedence: custom name → independent → copied → custom → assigned).
function dashboardLabel(u: any): { text: string; tone: string } {
  const cfg = u?.customDashboardConfig || {};
  const customName = u?.customDashboardName || cfg.customName;
  const isIndependent = u?.isIndependentDashboard || cfg.isIndependent;
  const copiedFrom = u?.copiedFromName || cfg.copiedFromName;
  const hasCustom = u?.hasCustomDashboard || cfg.enabled;
  if (customName) return { text: customName, tone: 'emerald' };
  if (isIndependent) return { text: 'Independent', tone: 'emerald' };
  if (copiedFrom) return { text: `Copied from ${copiedFrom}`, tone: 'purple' };
  if (hasCustom) return { text: 'Custom', tone: 'purple' };
  if (u?.assignedDashboardName) return { text: u.assignedDashboardName, tone: 'blue' };
  return { text: 'Not Assigned', tone: 'gray' };
}

function DashboardBadge({ u }: { u: any }) {
  const { text, tone } = dashboardLabel(u);
  const cls: Record<string, string> = {
    emerald: 'bg-emerald-100 text-emerald-800',
    purple: 'bg-purple-100 text-purple-800',
    blue: 'bg-blue-100 text-blue-800',
    gray: 'text-gray-400',
  };
  return <Badge className={cls[tone]} variant={tone === 'gray' ? 'outline' : undefined}>{text}</Badge>;
}

function StatusBadge({ status }: { status?: string }) {
  const s = (status || '').toLowerCase();
  const map: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    pending: 'bg-amber-100 text-amber-800',
    revoked: 'bg-red-100 text-red-800',
    expired: 'bg-gray-200 text-gray-600',
    inactive: 'bg-gray-200 text-gray-600',
  };
  return <Badge className={map[s] || 'bg-gray-100 text-gray-700'}>{status || 'Unknown'}</Badge>;
}

function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (!then) return '';
  const diff = Date.now() - then;
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

function ActivityTab({ query, endpoint }: { query: string; endpoint: string }) {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const csrf = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
        const res = await fetch(`${endpoint}?${query}`, {
          credentials: 'include',
          headers: { 'x-csrf-token': csrf ? decodeURIComponent(csrf[1]) : '' },
        });
        const data = await res.json();
        if (!cancelled) {
          if (!res.ok) setError(data.error || 'Failed to load activity');
          else setLogs(data.logs || []);
        }
      } catch {
        if (!cancelled) setError('Failed to load activity');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [query, endpoint]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-gray-500">
        <Loader className="h-5 w-5 mr-2" /> Loading activity…
      </div>
    );
  }
  if (error) return <div className="py-8 text-center text-sm text-red-600">{error}</div>;
  if (logs.length === 0) return <div className="py-10 text-center text-sm text-gray-500">No recent activity found.</div>;

  return (
    <div className="overflow-y-auto divide-y rounded-md border">
      {logs.map((log) => (
        <div key={`${log.source}-${log.id}`} className="flex items-start gap-3 px-3 py-2.5">
          <div className="mt-0.5 h-7 w-7 rounded-full bg-indigo-50 flex items-center justify-center shrink-0">
            <Activity className="h-3.5 w-3.5 text-indigo-500" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-800">{log.label}</span>
              {log.status && <Badge variant="outline" className="text-[10px]">{log.status}</Badge>}
            </div>
            {log.description && <p className="text-xs text-gray-600 mt-0.5">{log.description}</p>}
            <p className="text-[11px] text-gray-400 mt-0.5">
              {log.performedBy}{log.ipAddress ? ` • ${log.ipAddress}` : ''}
            </p>
          </div>
          <div className="text-[11px] text-gray-400 whitespace-nowrap flex items-center gap-1 shrink-0">
            <Clock className="h-3 w-3" /> {timeAgo(log.timestamp)}
          </div>
        </div>
      ))}
    </div>
  );
}

function UserRow({ u, renderActions }: { u: any; renderActions?: (u: any) => React.ReactNode }) {
  return (
    <tr className="border-t">
      <td className="px-3 py-2">
        <div className="text-sm font-medium text-gray-900">{u.name || '—'}</div>
        <div className="text-xs text-gray-500">{u.email}</div>
      </td>
      <td className="px-3 py-2">
        <Badge variant="outline" className="capitalize text-[11px]">
          {(u.displayRole || u.role || '').toString().replace(/_/g, ' ') || '—'}
        </Badge>
      </td>
      <td className="px-3 py-2"><StatusBadge status={u.status} /></td>
      <td className="px-3 py-2"><DashboardBadge u={u} /></td>
      {renderActions && <td className="px-3 py-2 text-right">{renderActions(u)}</td>}
    </tr>
  );
}

function UsersTable({ title, rows, renderActions }: { title?: string; rows: any[]; renderActions?: (u: any) => React.ReactNode }) {
  return (
    <div>
      {title && <p className="text-xs font-semibold text-gray-600 mb-1">{title} ({rows.length})</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400 mb-4">No users.</p>
      ) : (
        <div className="rounded-md border overflow-hidden mb-4">
          <table className="w-full">
            <thead className="bg-gray-50 text-left text-[11px] uppercase text-gray-500">
              <tr>
                <th className="px-3 py-1.5 font-medium">User</th>
                <th className="px-3 py-1.5 font-medium">Role</th>
                <th className="px-3 py-1.5 font-medium">Status</th>
                <th className="px-3 py-1.5 font-medium">Dashboard</th>
                {renderActions && <th className="px-3 py-1.5 font-medium text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>{rows.map((u) => <UserRow key={u.id} u={u} renderActions={renderActions} />)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b last:border-b-0">
      <span className="text-xs text-gray-500">{label}</span>
      <span className="text-sm text-gray-800 text-right">{children}</span>
    </div>
  );
}

// Build the activity query from the entity (emails + clientIds + companyId).
export function buildActivityQuery(entity: DetailsEntity): string {
  const params = new URLSearchParams();
  if (entity.kind === 'company') {
    const c = entity.company;
    const emails = [
      c.adminEmail,
      ...entity.externalMembers.map((u) => u.email),
      ...entity.internalMembers.map((u) => u.email),
    ].filter(Boolean);
    // Scope company activity to THIS company only: its own events (companyId) plus
    // its members' actions (emails). We deliberately do NOT send clientIds — a
    // client/practice is shared by many companies and users, so matching on it
    // pulls in unrelated activity (other companies, scheduled reports, etc.).
    if (emails.length) params.set('emails', Array.from(new Set(emails)).join(','));
    if (c.companyId) params.set('companyId', c.companyId);
  } else {
    if (entity.user.email) params.set('emails', entity.user.email);
  }
  params.set('limit', '80');
  return params.toString();
}

/**
 * Full-page details view for a company or user, with the same tabs the modal used.
 * Rendered inside a normal page layout (no Dialog wrapper) so clicking an entity
 * name navigates to a dedicated, shareable URL instead of a popup.
 */
export function EntityDetailsView({ entity, headerAction, companyPanel, activityEndpoint = '/api/admin/activity-logs/entity', onUserChanged, actionsVariant = 'admin' }: { entity: DetailsEntity; headerAction?: React.ReactNode; companyPanel?: React.ReactNode; activityEndpoint?: string; onUserChanged?: () => void; actionsVariant?: 'admin' | 'medical' }) {
  const query = useMemo(() => buildActivityQuery(entity), [entity]);

  const isCompany = entity.kind === 'company';
  const title = isCompany ? (entity.company.companyName || 'Company') : (entity.user.name || entity.user.email || 'User');
  const subtitle = isCompany
    ? (entity.company.adminEmail || entity.company.companyDomain || '')
    : (entity.user.email || '');
  const status = isCompany ? entity.company.status : entity.user.status;

  return (
    <div className="bg-white rounded-lg border shadow-sm p-5">
      {/* Header */}
      <div className="flex items-start gap-3 pb-4 border-b">
        <span className="h-11 w-11 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
          {isCompany ? <Building2 className="h-6 w-6 text-indigo-600" /> : <UserIcon className="h-6 w-6 text-indigo-600" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
            <StatusBadge status={status} />
          </div>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
          <p className="text-xs text-gray-400 mt-1">
            {isCompany
              ? 'Company members with their assigned dashboards, and recent activity.'
              : 'User details, assigned dashboard, and recent activity.'}
          </p>
        </div>
        {entity.kind === 'user' && (
          <div className="shrink-0">
            <EntityUserActions user={entity.user} userType={entity.userType} variant={actionsVariant} onChanged={onUserChanged} />
          </div>
        )}
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {isCompany && companyPanel}

      <Tabs defaultValue={isCompany ? 'users' : 'details'} className="w-full mt-4">
        <TabsList>
          {isCompany ? (
            <TabsTrigger value="users" className="gap-1.5"><Users className="h-4 w-4" /> Users &amp; Dashboards</TabsTrigger>
          ) : (
            <TabsTrigger value="details" className="gap-1.5"><UserIcon className="h-4 w-4" /> Details</TabsTrigger>
          )}
          <TabsTrigger value="activity" className="gap-1.5"><Activity className="h-4 w-4" /> {isCompany ? 'Company Activity' : 'Activity'}</TabsTrigger>
        </TabsList>

        {isCompany ? (
          <TabsContent value="users" className="mt-3">
            {/* A company's members are its external users. Internal users belong to
                medical practices (they have no company link), so they are not listed
                here even when the company is linked to those practices. */}
            {/* External users AND attorneys (a separate collection, but still company members)
                are shown in one combined list; each row keeps its own type for row actions. */}
            {actionsVariant === 'admin' ? (
              // Admin portal: sortable, multi-select, bulk actions, clickable dashboards.
              <CompanyMembersTable
                rows={[
                  ...entity.externalMembers.map((u) => ({ ...u, __memberType: 'external' as const })),
                  ...(entity.attorneyMembers || []).map((u) => ({ ...u, __memberType: 'attorney' as const })),
                ]}
                onChanged={onUserChanged}
              />
            ) : (
              <UsersTable
                rows={[
                  ...entity.externalMembers.map((u) => ({ ...u, __memberType: 'external' as const })),
                  ...(entity.attorneyMembers || []).map((u) => ({ ...u, __memberType: 'attorney' as const })),
                ]}
                renderActions={(u) => <EntityUserActions user={u} userType={u.__memberType || 'external'} variant={actionsVariant} onChanged={onUserChanged} />}
              />
            )}
          </TabsContent>
        ) : (
          <TabsContent value="details" className="mt-3">
            <div className="rounded-md border p-3 max-w-2xl">
              <InfoRow label="Email">{entity.user.email || '—'}</InfoRow>
              <InfoRow label="Role">
                <span className="capitalize">{(entity.user.displayRole || entity.user.role || '').toString().replace(/_/g, ' ') || '—'}</span>
              </InfoRow>
              <InfoRow label="Status"><StatusBadge status={entity.user.status} /></InfoRow>
              <InfoRow label="Practice / Client">{entity.user.clientName || entity.user.lawFirmName || '—'}</InfoRow>
              {entity.user.companyName && <InfoRow label="Company">{entity.user.companyName}</InfoRow>}
              <InfoRow label="Assigned Dashboard">
                {actionsVariant === 'admin'
                  ? <UserDashboardsCell row={entity.user} rowType={entity.userType} />
                  : <DashboardBadge u={entity.user} />}
              </InfoRow>
              <InfoRow label="2FA">
                {entity.user.mfaEnabled
                  ? <Badge className="bg-green-100 text-green-800 gap-1"><Shield className="h-3 w-3" /> Enabled</Badge>
                  : <Badge variant="outline" className="text-gray-500 gap-1"><Shield className="h-3 w-3" /> Disabled</Badge>}
              </InfoRow>
              <InfoRow label="Last portal access">{entity.user.lastPortalAccess || '—'}</InfoRow>
              <InfoRow label="Last extension access">{entity.user.lastExtensionAccess || '—'}</InfoRow>
            </div>
          </TabsContent>
        )}

        <TabsContent value="activity" className="mt-3">
          <ActivityTab query={query} endpoint={activityEndpoint} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
