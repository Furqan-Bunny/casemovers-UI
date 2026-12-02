import { notFound } from 'next/navigation';
import { IntakeBuilder } from '../../../_components/setup/intake-builder';
import { PRACTICES } from '../../../_mock/data';

export default function Page({ params }: { params: { role: string; clientId: string } }) {
  if (params.role !== 'admin' || !PRACTICES.some(p => p.id === params.clientId)) notFound();
  return <IntakeBuilder role="admin" clientId={params.clientId} />;
}
