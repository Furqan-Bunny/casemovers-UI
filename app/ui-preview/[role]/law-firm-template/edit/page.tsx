import { notFound } from 'next/navigation';
import { LawFirmTemplateBuilder } from '../../../_components/setup/law-firm-template-builder';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadTemplate } from '@/lib/v2/repo/templates';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <LawFirmTemplateBuilder />;
  await pageViewer(['admin']);
  return <LawFirmTemplateBuilder live={await loadTemplate()} />;
}
