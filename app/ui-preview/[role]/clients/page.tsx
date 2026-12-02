import { notFound } from 'next/navigation';
import { ClientsPage } from '../../_components/admin/clients';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <ClientsPage />;
}
