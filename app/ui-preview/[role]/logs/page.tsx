import { notFound } from 'next/navigation';
import { ActivityLogs } from '../../_components/admin/activity-logs';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <ActivityLogs scope={params.role} />;
}
