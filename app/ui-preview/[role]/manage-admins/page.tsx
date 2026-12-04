import { notFound } from 'next/navigation';
import { ManageAdmins } from '../../_components/admin/manage-admins';
import { ALL_PERMISSIONS } from '../../_mock/admin';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { listAdmins } from '@/lib/v2/repo/admins';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  if (!liveData()) return <ManageAdmins />;
  await pageViewer(['admin']);
  return <ManageAdmins live={{ admins: await listAdmins(ALL_PERMISSIONS) }} />;
}
