import { notFound } from 'next/navigation';
import { IntakePreviewPage } from '../../../../_components/setup/intake-preview-page';
import { PRACTICES } from '../../../../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadIntakeForm } from '@/lib/v2/repo/intake';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string; clientId: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) {
    if (!PRACTICES.some(p => p.id === params.clientId)) notFound();
    return <IntakePreviewPage role="admin" clientId={params.clientId} />;
  }
  const v = await pageViewer(['admin']);
  const live = await loadIntakeForm(v, decodeURIComponent(params.clientId));
  if (!live) notFound();
  return <IntakePreviewPage role="admin" clientId={live.clientId} live={live} />;
}
