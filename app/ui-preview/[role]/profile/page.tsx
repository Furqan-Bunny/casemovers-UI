import { ProfileView } from '../../_components/admin/profile-view';
import type { PreviewRole } from '../../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadAccount } from '@/lib/v2/repo/account';
import { avatarUrl } from '@/lib/v2/repo/avatars';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (!liveData()) return <ProfileView role={params.role as PreviewRole} />;
  // The layout already checked that the URL role is the viewer's own.
  const viewer = await pageViewer();
  const [account, avatar] = await Promise.all([loadAccount(viewer), avatarUrl(viewer).catch(() => ({ url: null }))]);
  return <ProfileView role={params.role as PreviewRole} live={account} liveAvatar={avatar.url} />;
}
