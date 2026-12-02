import { notFound } from 'next/navigation';
import { IntakePreviewPage } from '../../../../_components/setup/intake-preview-page';
import { PRACTICES } from '../../../../_mock/data';

export default function Page({ params }: { params: { role: string; clientId: string } }) {
  if (params.role !== 'admin' || !PRACTICES.some(p => p.id === params.clientId)) notFound();
  return <IntakePreviewPage role="admin" clientId={params.clientId} />;
}
