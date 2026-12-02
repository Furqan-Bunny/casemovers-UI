import { notFound } from 'next/navigation';
import { ExternalCompaniesList } from '../../_components/admin/external-companies';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'medical') notFound();
  return <ExternalCompaniesList />;
}
