import { notFound } from 'next/navigation';
import { UsersDirectory } from '../../_components/users/users-directory';
import { CompanyUsers } from '../../_components/users/company-users';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { dashboardSources, listCompanyUsers, listDirectory } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical' && params.role !== 'company-admin') notFound();
  if (!liveData()) {
    if (params.role === 'company-admin') return <CompanyUsers />;
    return <UsersDirectory scope={params.role as 'admin' | 'medical'} />;
  }
  if (params.role === 'company-admin') {
    const v = await pageViewer(['company-admin']);
    return <CompanyUsers live={await listCompanyUsers(v)} />;
  }
  const v = await pageViewer([params.role as 'admin' | 'medical']);
  const dir = await listDirectory(v);
  return <UsersDirectory scope={params.role as 'admin' | 'medical'} live={{ ...dir, sources: dashboardSources(dir, v.role === 'admin') }} />;
}
