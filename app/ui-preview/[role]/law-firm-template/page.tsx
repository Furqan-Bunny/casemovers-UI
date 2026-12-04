import { notFound } from 'next/navigation';
import { LawFirmTemplatePage } from '../../_components/setup/law-firm-template';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadTemplate } from '@/lib/v2/repo/templates';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <LawFirmTemplatePage />;
  await pageViewer(['admin']);
  return <LawFirmTemplatePage live={await loadTemplate()} />;
}
