import { notFound } from 'next/navigation';
import { ExternalCompanyDetail } from '../../../_components/admin/external-companies';
import { companyById } from '../../../_mock/admin';

export default function Page({ params }: { params: { role: string; id: string } }) {
  if (params.role !== 'medical' || !companyById(params.id)) notFound();
  return <ExternalCompanyDetail id={params.id} />;
}
