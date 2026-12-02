'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Copy, LayoutDashboard, Pencil, SlidersHorizontal, Undo2 } from 'lucide-react';
import type { DashboardListItem } from '@/lib/user-dashboard-list';

export type DashboardRowType = 'external' | 'internal' | 'attorney' | 'company';

type Tone = 'emerald' | 'purple' | 'blue' | 'gray';
const TONE_CLASS: Record<Tone, string> = {
  emerald: 'bg-emerald-100 text-emerald-800',
  purple: 'bg-purple-100 text-purple-800',
  blue: 'bg-blue-100 text-blue-800',
  gray: 'text-gray-400',
};

/** True when the row's own custom dashboard is what the portal shows (not a company admin's unused one). */
export function hasOwnDashboard(row: any): boolean {
  return Boolean(row?.hasCustomDashboard) && !row?.ownDashboardUnused;
}

/** The dashboard shown first in the Dashboard column (same precedence the directory badge always used). */
export function primaryDashboardBadge(row: any): { text: string; tone: Tone; href: string | null } {
  const items: DashboardListItem[] = Array.isArray(row?.dashboards) ? row.dashboards : [];
  if (hasOwnDashboard(row)) {
    const href = items[0]?.source === 'own' ? items[0].href : (row.dashboardHref || null);
    if (row.customDashboardName) return { text: row.customDashboardName, tone: 'emerald', href };
    if (row.isIndependentDashboard) return { text: 'Independent', tone: 'emerald', href };
    if (row.copiedFromName) return { text: `Copied from ${row.copiedFromName}`, tone: 'purple', href };
    return { text: 'Custom', tone: 'purple', href };
  }
  if (items.length > 0) return { text: items[0].name, tone: 'blue', href: items[0].href };
  if (row?.assignedDashboardName) return { text: row.assignedDashboardName, tone: 'blue', href: row.dashboardHref || null };
  return { text: 'Not Assigned', tone: 'gray', href: null };
}

function sourceLabel(d: DashboardListItem, rowType: DashboardRowType): string {
  if (d.source === 'own') return rowType === 'company' ? "Company's own dashboard" : 'Custom dashboard';
  if (d.source === 'company') return 'From the company';
  return 'Role-based';
}

/**
 * Dashboard column cell: the first dashboard (linked to where it's edited), "+N dashboards"
 * when the user sees more than one, and a small menu to assign or remove a dashboard.
 */
export function UserDashboardsCell({
  row,
  rowType,
  onAssign,
  onRemove,
}: {
  row: any;
  rowType: DashboardRowType;
  /** Copy another user's dashboard onto this row (replaces what it sees now). */
  onAssign?: (row: any) => void;
  /** Remove this row's own custom dashboard (back to the default). */
  onRemove?: (row: any) => void;
}) {
  const items: DashboardListItem[] = Array.isArray(row?.dashboards) ? row.dashboards : [];
  const primary = primaryDashboardBadge(row);
  const extra = items.length > 1 ? items.length - 1 : 0;
  const isCompanyAdmin = rowType === 'external' && row?.role === 'company_admin';
  const own = hasOwnDashboard(row);
  const settingsHref = `/dashboard/admin/users/${row.id}/settings?type=${rowType}`;
  const companySettingsHref = row?.companyDocId ? `/dashboard/admin/users/${row.companyDocId}/settings?type=company` : null;
  const who = row?.name || row?.companyName || row?.email || 'this user';

  const badge = (
    <Badge
      className={`${TONE_CLASS[primary.tone]} max-w-[200px]`}
      variant={primary.tone === 'gray' ? 'outline' : undefined}
      title={primary.text}
    >
      <span className="truncate">{primary.text}</span>
    </Badge>
  );

  return (
    <div className="flex items-center gap-1.5">
      {primary.href ? (
        <Link href={primary.href} title={`Edit: ${primary.text}`} className="inline-flex min-w-0 hover:opacity-80">
          {badge}
        </Link>
      ) : badge}

      {extra > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="text-xs font-medium text-indigo-600 hover:underline whitespace-nowrap">
              +{extra} dashboard{extra === 1 ? '' : 's'}
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-0">
            <div className="px-3 py-2 border-b text-xs font-semibold text-gray-700 flex items-center gap-1.5">
              <LayoutDashboard className="h-3.5 w-3.5 text-indigo-600" />
              {items.length} dashboards for {who}
            </div>
            <ul className="max-h-72 overflow-y-auto divide-y">
              {items.map((d, i) => (
                <li key={`${d.href || d.name}-${i}`} className="px-3 py-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 break-words">{d.name}</p>
                    <p className="text-[11px] text-gray-500">
                      {sourceLabel(d, rowType)}
                      {d.clientName ? ` · ${d.clientName}` : ''}
                      {` · ${d.boardCount} board${d.boardCount === 1 ? '' : 's'}`}
                    </p>
                  </div>
                  {d.href && (
                    <Link href={d.href} className="text-xs text-indigo-600 hover:underline shrink-0">Edit</Link>
                  )}
                </li>
              ))}
            </ul>
            {items.some((d) => d.source === 'role') && (
              <p className="px-3 py-2 border-t text-[11px] text-gray-500">
                Role-based dashboards come from the practice and apply to everyone in this role there.
                To change them for just this user, assign a dashboard or customize it in their settings.
              </p>
            )}
          </PopoverContent>
        </Popover>
      )}

      {(onAssign || onRemove) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0 text-gray-400 hover:text-indigo-600" title="Add or remove dashboards" aria-label={`Add or remove dashboards for ${who}`}>
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel className="text-xs">Dashboard for {who}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {isCompanyAdmin ? (
              <>
                <p className="px-2 py-1.5 text-xs text-gray-500">
                  Company admins always see the company&apos;s dashboard.
                </p>
                {companySettingsHref && (
                  <DropdownMenuItem asChild className="gap-2">
                    <Link href={companySettingsHref}><Pencil className="h-4 w-4" /> Edit the company&apos;s dashboard</Link>
                  </DropdownMenuItem>
                )}
              </>
            ) : (
              <>
                {onAssign && (
                  <DropdownMenuItem className="gap-2" onClick={() => onAssign(row)}>
                    <Copy className="h-4 w-4" />
                    <span>
                      {own ? 'Replace with a copy of another user’s' : 'Assign a copy of another user’s'}
                      <span className="block text-[11px] text-gray-500">Replaces what {rowType === 'company' ? 'the company and its members see' : 'they see'} now</span>
                    </span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild className="gap-2">
                  <Link href={settingsHref}><Pencil className="h-4 w-4" /> Add or remove boards in settings</Link>
                </DropdownMenuItem>
                {onRemove && own && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="gap-2 text-red-600" onClick={() => onRemove(row)}>
                      <Undo2 className="h-4 w-4" />
                      <span>
                        Remove custom dashboard
                        <span className="block text-[11px] text-gray-500">
                          {rowType === 'company' ? 'Members fall back to their role-based dashboards' : 'Back to the default dashboard'}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  </>
                )}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
