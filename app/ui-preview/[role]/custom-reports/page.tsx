import { notFound } from 'next/navigation';
import { CustomReportsPage } from '../../_components/setup/custom-reports';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadReports } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string }; searchParams: { client?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  if (!liveData()) return <CustomReportsPage role={params.role} />;
  const v = await pageViewer([params.role]);
  return <CustomReportsPage role={params.role} live={await loadReports(v, searchParams.client)} />;
}
