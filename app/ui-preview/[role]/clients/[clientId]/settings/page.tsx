import { notFound } from 'next/navigation';
import { ClientSettings } from '../../../../_components/admin/client-settings';
import { clientById } from '../../../../_mock/admin';

export default function Page({ params }: { params: { role: string; clientId: string } }) {
  if (params.role !== 'admin' || !clientById(params.clientId)) notFound();
  return <ClientSettings clientId={params.clientId} />;
}
