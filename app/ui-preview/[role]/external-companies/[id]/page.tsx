import { notFound } from 'next/navigation';
import { ExternalCompanyDetail } from '../../../_components/admin/external-companies';
import { companyById } from '../../../_mock/admin';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { companyDetail } from '@/lib/v2/repo/companies';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string; id: string } }) {
  if (params.role !== 'medical') notFound();
  if (!liveData()) {
    if (!companyById(params.id)) notFound();
    return <ExternalCompanyDetail id={params.id} />;
  }
  const v = await pageViewer(['medical']);
  const detail = await companyDetail(v, decodeURIComponent(params.id));
  if (!detail) notFound();
  return <ExternalCompanyDetail id={params.id} live={detail} />;
}
