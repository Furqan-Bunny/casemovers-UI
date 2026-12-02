import { notFound } from 'next/navigation';
import { IntakeFormsList } from '../../_components/setup/intake-forms';
import { IntakeBuilder } from '../../_components/setup/intake-builder';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role === 'admin') return <IntakeFormsList />;
  if (params.role === 'medical') return <IntakeBuilder role="medical" clientId="c1" />;
  notFound();
}
