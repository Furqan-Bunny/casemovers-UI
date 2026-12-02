import { notFound } from 'next/navigation';
import { ReportBuilderPage } from '../../../../_components/setup/report-builder-page';

export default function Page({ params }: { params: { role: string; id: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <ReportBuilderPage role={params.role} id={decodeURIComponent(params.id)} />;
}
