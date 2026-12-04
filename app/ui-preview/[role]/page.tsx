import { AdminHome, RoleHome } from '../_components/home-views';
import { ROLE_BOARDS, type PreviewRole } from '../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { adminHome, homeLayout, roleHome } from '@/lib/v2/repo/home';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (!liveData()) return params.role === 'admin' ? <AdminHome /> : <RoleHome role={params.role as PreviewRole} />;
  // The layout already sent anyone whose role is not this URL's role to their own home.
  const viewer = await pageViewer();
  if (viewer.role === 'admin') {
    const [data, layout] = await Promise.all([adminHome(viewer), homeLayout(viewer)]);
    return <AdminHome live={data} layout={layout} />;
  }
  const [data, layout] = await Promise.all([roleHome(viewer, ROLE_BOARDS[viewer.role as PreviewRole]), homeLayout(viewer)]);
  return <RoleHome role={viewer.role as PreviewRole} live={data} layout={layout} />;
}
