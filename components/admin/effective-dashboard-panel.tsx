'use client';

import Link from 'next/link';
import { ExternalLink, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { EffectiveDashboard } from '@/lib/effective-dashboard';

const SOURCE_LABEL: Record<EffectiveDashboard['source'], string> = {
  own: 'Their own custom dashboard, set on this page',
  company: 'Inherited from their company',
  role: 'The role-based dashboard for their role',
  none: 'No dashboard applies',
};

/** The dashboard a user actually gets right now, and a link to where it is edited. */
export function EffectiveDashboardPanel({ effective }: { effective: EffectiveDashboard | null }) {
  if (!effective) return null;
  const source = effective.source === 'company' && effective.company
    ? `Inherited from the company ${effective.company.name}`
    : SOURCE_LABEL[effective.source];

  return (
    <div className="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-blue-700">Edit now</p>
          <p className="mt-1 flex items-center gap-2 font-medium text-gray-900">
            <LayoutDashboard className="h-4 w-4 shrink-0 text-blue-600" />
            {effective.editHref ? (
              <Link href={effective.editHref} className="truncate text-blue-700 hover:underline" title="Edit this dashboard">
                {effective.name || 'Nothing'}
              </Link>
            ) : (
              <span className="truncate">{effective.name || 'Nothing'}</span>
            )}
          </p>
          <p className="mt-1 text-sm text-gray-600">{source}</p>
          {effective.boardNames.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {effective.boardNames.map((b, i) => (
                <Badge key={`${b}-${i}`} variant="secondary" className="bg-white text-gray-700">{b}</Badge>
              ))}
            </div>
          )}
          {effective.unusedOwnConfig && (
            <p className="mt-2 text-sm text-amber-700">
              A custom dashboard is also saved on this user, but company admins always get the company&apos;s, so it is never shown.
            </p>
          )}
        </div>
        {effective.editHref && (
          <Button asChild size="sm" variant="outline" className="shrink-0 bg-white">
            <Link href={effective.editHref}>
              Edit this dashboard
              <ExternalLink className="ml-2 h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
