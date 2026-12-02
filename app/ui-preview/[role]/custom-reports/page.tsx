import { notFound } from 'next/navigation';
import { CustomReportsPage } from '../../_components/setup/custom-reports';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <CustomReportsPage role={params.role} />;
}
