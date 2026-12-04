import { notFound } from 'next/navigation';
import { EntityDetail } from '../../../../_components/admin/entity-detail';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { getCompanyDetail, getUserDetail } from '@/lib/v2/repo/entity-detail';

export const dynamic = 'force-dynamic';

type EntityType = 'company' | 'external' | 'internal' | 'attorney';

export default async function Page({ params }: { params: { role: string; type: string; id: string } }) {
  if (params.role !== 'admin' || !['company', 'external', 'internal', 'attorney'].includes(params.type)) notFound();
  const type = params.type as EntityType;
  if (!liveData()) return <EntityDetail type={type} id={params.id} />;
  await pageViewer(['admin']);
  const id = decodeURIComponent(params.id);
  const live = type === 'company' ? await getCompanyDetail(id) : await getUserDetail(type, id);
  if (!live) notFound();
  return <EntityDetail type={type} id={id} live={live} />;
}
