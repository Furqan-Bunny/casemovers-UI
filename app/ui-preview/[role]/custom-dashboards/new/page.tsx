import { notFound } from 'next/navigation';
import { DashboardBuilderPage } from '../../../_components/setup/dashboard-builder-page';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadDashboardForm } from '@/lib/v2/repo/dashboards';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string }; searchParams: { client?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  if (!liveData()) return <DashboardBuilderPage role={params.role} />;
  const v = await pageViewer([params.role]);
  return <DashboardBuilderPage role={params.role} live={await loadDashboardForm(v, searchParams.client)} />;
}
