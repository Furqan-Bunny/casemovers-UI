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
import { ReportBuilder, blankReport } from './report-builder';

function boardsAvailableFor(clientId: string) {
  return clientId === 'c4' ? [] : clientId === 'c3' ? boardsForPractice('c3').map(b => b.boardSlug) : ROLE_BOARDS.medical;
}

/** Full-page report builder (create when no id, edit otherwise). */
export function ReportBuilderPage({ role, id }: { role: 'admin' | 'medical'; id?: string }) {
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
