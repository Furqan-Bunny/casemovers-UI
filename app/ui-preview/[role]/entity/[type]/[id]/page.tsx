import { notFound } from 'next/navigation';
import { EntityDetail } from '../../../../_components/admin/entity-detail';

export default function Page({ params }: { params: { role: string; type: string; id: string } }) {
  if (params.role !== 'admin' || !['company', 'external', 'internal', 'attorney'].includes(params.type)) notFound();
  return <EntityDetail type={params.type as 'company' | 'external' | 'internal' | 'attorney'} id={params.id} />;
}
