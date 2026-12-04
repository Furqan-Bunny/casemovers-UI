import { notFound } from 'next/navigation';
import { ExtensionConfigs } from '../../_components/admin/extension-configs';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadExtensions } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <ExtensionConfigs />;
  await pageViewer(['admin']);
  return <ExtensionConfigs live={await loadExtensions()} />;
}
