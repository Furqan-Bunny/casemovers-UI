import { SettingsView } from '../../_components/admin/settings-view';
import type { PreviewRole } from '../../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadAccount } from '@/lib/v2/repo/account';
import { getSecurityPolicy } from '@/lib/v2/repo/settings';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: { role: string } }) {
  if (!liveData()) return <SettingsView role={params.role as PreviewRole} />;
  // The layout already checked that the URL role is the viewer's own.
  const viewer = await pageViewer();
  const [account, policy] = await Promise.all([loadAccount(viewer), viewer.kind === 'admin' ? getSecurityPolicy(viewer) : Promise.resolve(null)]);
  return <SettingsView role={params.role as PreviewRole} live={account} livePolicy={policy} />;
}
