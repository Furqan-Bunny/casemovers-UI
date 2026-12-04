import { notFound } from 'next/navigation';
import { ClientsPage } from '../../_components/admin/clients';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { listClients } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <ClientsPage />;
  await pageViewer(['admin']);
  return <ClientsPage live={{ clients: await listClients() }} />;
}
