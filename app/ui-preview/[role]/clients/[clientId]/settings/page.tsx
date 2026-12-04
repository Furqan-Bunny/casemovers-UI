import { notFound } from 'next/navigation';
import { ClientSettings } from '../../../../_components/admin/client-settings';
import { clientById } from '../../../../_mock/admin';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { getClientSettings } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string; clientId: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) {
    if (!clientById(params.clientId)) notFound();
    return <ClientSettings clientId={params.clientId} />;
  }
  await pageViewer(['admin']);
  const live = await getClientSettings(decodeURIComponent(params.clientId));
  if (!live) notFound();
  return <ClientSettings clientId={live.client.id} live={live} />;
}
