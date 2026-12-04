import { notFound } from 'next/navigation';
import { MondayConfig } from '../../_components/admin/monday-config';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { mondayPageData } from '@/lib/v2/repo/clients-monday';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string }; searchParams?: { client?: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <MondayConfig />;
  await pageViewer(['admin']);
  return <MondayConfig live={await mondayPageData()} initialClient={typeof searchParams?.client === 'string' ? searchParams.client : undefined} />;
}
