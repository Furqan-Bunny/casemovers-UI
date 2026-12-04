import { notFound } from 'next/navigation';
import { ExternalCompaniesList } from '../../_components/admin/external-companies';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { listCompanies } from '@/lib/v2/repo/companies';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'medical') notFound();
  if (!liveData()) return <ExternalCompaniesList />;
  const v = await pageViewer(['medical']);
  return <ExternalCompaniesList live={{ companies: await listCompanies(v) }} />;
}
