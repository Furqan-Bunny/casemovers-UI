'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/layout/page-kit';
import { ROLE_BOARDS } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { boardsForPractice, reportsForPractice, type SetupReport } from '../../_mock/setup';
import { readReports, writeReports } from '../../_mock/dashboard-store';
import { ReportBuilder, blankReport, type LiveField, type ReportBoardDef } from './report-builder';
import { useLiveAction } from '../live-api';

export interface LiveReportBuilder { clientId: string; defs: ReportBoardDef[]; boardsAvailable: string[]; report: SetupReport | null; found: boolean; portalFields: LiveField[] }

/** Live mode: saves custom_reports through /api/preview-data/reports. */
function LiveReportBuilderPage({ role, id, live }: { role: 'admin' | 'medical'; id?: string; live: LiveReportBuilder }) {
  const router = useRouter();
  const run = useLiveAction();
  const [saving, setSaving] = React.useState(false);
  const listHref = `${P(role, '/custom-reports')}${role === 'admin' && live.clientId ? `?client=${encodeURIComponent(live.clientId)}` : ''}`;
  const initial = React.useMemo(() => live.report ?? blankReport(live.clientId), [live]);
  const liveCtx = React.useMemo(() => ({ clientId: live.clientId, portalFields: live.portalFields }), [live.clientId, live.portalFields]);
  if (!live.found || !live.clientId) {
    return (
      <EmptyState
        icon={FileText}
        title={live.clientId ? 'This report no longer exists' : 'Choose a practice first'}
        description={live.clientId ? 'It may have been deleted. Go back to the list to pick another one.' : 'Reports belong to a practice. Pick one on the list page.'}
        action={<Button onClick={() => router.push(listHref)}>Back to custom reports</Button>}
      />
    );
  }
  const onSave = async (r: SetupReport) => {
    const { defs: _d, ...report } = r as SetupReport & { defs?: unknown };
    setSaving(true);
    const ok = id
      ? await run(`/reports/${encodeURIComponent(id)}`, 'PUT', { report }, `Updated "${r.name}"`)
      : await run('/reports', 'POST', { clientId: live.clientId, report }, `Created "${r.name}"`);
    setSaving(false);
    if (ok) router.push(listHref);
  };
  return (
    <ReportBuilder
      variant="page"
      initial={initial}
      isEdit={!!id}
      role={role}
      boardsAvailable={live.boardsAvailable}
      boardDefs={live.defs}
      live={liveCtx}
      saving={saving}
      onSave={onSave}
      onCancel={() => router.push(listHref)}
    />
  );
}

function boardsAvailableFor(clientId: string) {
  return clientId === 'c4' ? [] : clientId === 'c3' ? boardsForPractice('c3').map(b => b.boardSlug) : ROLE_BOARDS.medical;
}

/** Full-page report builder (create when no id, edit otherwise). */
export function ReportBuilderPage({ role, id, live }: { role: 'admin' | 'medical'; id?: string; live?: LiveReportBuilder }) {
  if (live) return <LiveReportBuilderPage role={role} id={id} live={live} />;
  return <MockReportBuilderPage role={role} id={id} />;
}

function MockReportBuilderPage({ role, id }: { role: 'admin' | 'medical'; id?: string }) {
  const isAdmin = role === 'admin';
  const router = useRouter();
  const params = useSearchParams();
  const clientId = isAdmin ? params.get('client') || 'c1' : 'c1';
  const listHref = `${P(role, '/custom-reports')}${isAdmin ? `?client=${clientId}` : ''}`;
  const [list, setList] = React.useState<SetupReport[] | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => setList(readReports<SetupReport>(clientId, () => reportsForPractice(clientId))), [clientId]);
  const initial = React.useMemo(() => (list ? (id ? list.find(r => r.id === id) ?? null : blankReport(clientId)) : null), [list, id, clientId]);

  if (!list) return null;
  if (!initial) {
    return (
      <EmptyState
        icon={FileText}
        title="This report no longer exists"
        description="It may have been deleted. Go back to the list to pick another one."
        action={<Button onClick={() => router.push(listHref)}>Back to custom reports</Button>}
      />
    );
  }

  const onSave = (r: SetupReport) => {
    setSaving(true);
    setTimeout(() => {
      const next = id
        ? list.map(x => (x.id === r.id ? r : x))
        : [{ ...r, id: `new-${Date.now()}`, createdBy: isAdmin ? { name: 'Morgan Hale', type: 'admin' } : { name: 'Dr. Priya Raman', type: 'medical_practice' } } as SetupReport, ...list];
      writeReports(clientId, next);
      toast.success(id ? `Updated "${r.name}"` : `Created "${r.name}"`);
      router.push(listHref);
    }, 500);
  };

  return (
    <ReportBuilder
      variant="page"
      initial={initial}
      isEdit={!!id}
      role={role}
      boardsAvailable={boardsAvailableFor(clientId)}
      saving={saving}
      onSave={onSave}
      onCancel={() => router.push(listHref)}
    />
  );
}
