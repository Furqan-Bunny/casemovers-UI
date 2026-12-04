import { notFound } from 'next/navigation';
import { UserSettings } from '../../../../_components/users/user-settings';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { getSettings } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

export default async function Page({ params, searchParams }: { params: { role: string; userId: string }; searchParams: { type?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  const scope = params.role as 'admin' | 'medical';
  if (!liveData()) return <UserSettings scope={scope} userId={params.userId} type={searchParams.type} />;
  const v = await pageViewer([scope]);
  const id = decodeURIComponent(params.userId);
  const type = searchParams.type || (id === 'lawFirm' ? 'template' : 'external');
  const data = await getSettings(v, type, id);
  return <UserSettings scope={scope} userId={id} type={searchParams.type} live={data ?? { notFound: true }} />;
}
