import { notFound } from 'next/navigation';
import { DashboardBuilderPage } from '../../../../_components/setup/dashboard-builder-page';

export default function Page({ params }: { params: { role: string; id: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <DashboardBuilderPage role={params.role} id={decodeURIComponent(params.id)} />;
}
