'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DashboardFormModal } from '@/components/admin/dashboard-form-modal';
import { EmptyState } from '@/components/layout/page-kit';
import { P } from '../../_mock/nav';
import { boardsForPractice, toFormData, type SetupDashboard } from '../../_mock/setup';
import { dashboardFromForm, readDashboards, writeDashboards } from '../../_mock/dashboard-store';

/** Full-page dashboard builder (create when no id, edit otherwise). */
export function DashboardBuilderPage({ role, id }: { role: 'admin' | 'medical'; id?: string }) {
  const isAdmin = role === 'admin';
  const router = useRouter();
  const params = useSearchParams();
  const clientId = isAdmin ? params.get('client') || 'c1' : 'c1';
  const listHref = `${P(role, '/custom-dashboards')}${isAdmin ? `?client=${clientId}` : ''}`;
  const boards = React.useMemo(() => boardsForPractice(clientId), [clientId]);
  const [list, setList] = React.useState<SetupDashboard[] | null>(null);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => setList(readDashboards(clientId)), [clientId]);

  if (!list) return null;
  const current = id ? list.find(d => d.id === id) ?? null : null;

  if (id && !current) {
    return (
      <EmptyState
        icon={LayoutDashboard}
        title="This dashboard no longer exists"
        description="It may have been deleted. Go back to the list to pick another one."
        action={<Button onClick={() => router.push(listHref)}>Back to custom dashboards</Button>}
      />
    );
  }

  const onSave = (data: any) => {
    if (!data.name || !data.userRole) {
      toast.error('Please fill in all required fields');
      return;
    }
    setSaving(true);
    setTimeout(() => {
      const next = dashboardFromForm(current, data, clientId, isAdmin ? 'Morgan Hale' : 'Dr. Priya Raman');
      const updated = current ? list.map(x => (x.id === current.id ? next : x)) : [next, ...list];
      writeDashboards(clientId, updated);
      toast.success(current ? `Updated "${next.name}"` : `Created "${next.name}"`);
      router.push(listHref);
    }, 500);
  };

  return (
    <DashboardFormModal
      variant="page"
      backLabel="Custom dashboards"
      isEdit={!!current}
      initialData={current ? toFormData(current, boards) : undefined}
      clientBoards={boards as any}
      clientId={clientId}
      apiBasePath={isAdmin ? '/api/admin' : '/api/medical'}
      savingDashboard={saving}
      onSave={onSave}
      onCancel={() => router.push(listHref)}
    />
  );
}
