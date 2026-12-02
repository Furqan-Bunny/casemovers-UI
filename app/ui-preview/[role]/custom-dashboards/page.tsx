import { notFound } from 'next/navigation';
import { CustomDashboardsPage } from '../../_components/setup/custom-dashboards';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <CustomDashboardsPage role={params.role} />;
}
