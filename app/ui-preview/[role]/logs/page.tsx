import { notFound } from 'next/navigation';
import { ActivityLogs } from '../../_components/admin/activity-logs';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { queryLogs } from '@/lib/v2/repo/logs';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  if (!liveData()) return <ActivityLogs scope={params.role} />;
  const viewer = await pageViewer(['admin', 'medical']);
  // Same default as the client: last 7 days, first page of 25, newest first.
  const initial = await queryLogs(viewer, { from: new Date(Date.now() - 7 * 86_400_000).toISOString(), page: 1, pageSize: 25 });
  return <ActivityLogs scope={params.role} live={{ initial }} />;
}
