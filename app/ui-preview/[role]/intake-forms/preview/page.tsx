import { notFound } from 'next/navigation';
import { IntakePreviewPage } from '../../../_components/setup/intake-preview-page';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadIntakeForm } from '@/lib/v2/repo/intake';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'medical') notFound();
  if (!liveData()) return <IntakePreviewPage role="medical" clientId="c1" />;
  const v = await pageViewer(['medical']);
  const live = await loadIntakeForm(v, v.clientId);
  if (!live) notFound();
  return <IntakePreviewPage role="medical" clientId={live.clientId} live={live} />;
}
