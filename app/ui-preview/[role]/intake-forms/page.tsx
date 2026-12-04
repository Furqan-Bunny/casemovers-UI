import { notFound } from 'next/navigation';
import { IntakeFormsList } from '../../_components/setup/intake-forms';
import { IntakeBuilder } from '../../_components/setup/intake-builder';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadIntakeForm, loadIntakeList } from '@/lib/v2/repo/intake';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  if (!liveData()) return params.role === 'admin' ? <IntakeFormsList /> : <IntakeBuilder role="medical" clientId="c1" />;
  const v = await pageViewer([params.role]);
  if (params.role === 'admin') return <IntakeFormsList live={await loadIntakeList(v)} />;
  const live = await loadIntakeForm(v, v.clientId);
  if (!live) notFound();
  return <IntakeBuilder role="medical" clientId={live.clientId} live={live} />;
}
