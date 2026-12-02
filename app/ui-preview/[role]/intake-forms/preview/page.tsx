import { notFound } from 'next/navigation';
import { IntakePreviewPage } from '../../../_components/setup/intake-preview-page';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'medical') notFound();
  return <IntakePreviewPage role="medical" clientId="c1" />;
}
