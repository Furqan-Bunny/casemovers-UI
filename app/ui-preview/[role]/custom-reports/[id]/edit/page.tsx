import { notFound } from 'next/navigation';
import { ReportBuilderPage } from '../../../../_components/setup/report-builder-page';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadReportForm } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string; id: string }; searchParams: { client?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  const id = decodeURIComponent(params.id);
  if (!liveData()) return <ReportBuilderPage role={params.role} id={id} />;
  const v = await pageViewer([params.role]);
  return <ReportBuilderPage role={params.role} id={id} live={await loadReportForm(v, searchParams.client, id)} />;
}
