import { notFound } from 'next/navigation';
import { CustomDashboardsPage } from '../../_components/setup/custom-dashboards';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadDashboards } from '@/lib/v2/repo/dashboards';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string }; searchParams: { client?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  if (!liveData()) return <CustomDashboardsPage role={params.role} />;
  const v = await pageViewer([params.role]);
  return <CustomDashboardsPage role={params.role} live={await loadDashboards(v, searchParams.client)} />;
}
