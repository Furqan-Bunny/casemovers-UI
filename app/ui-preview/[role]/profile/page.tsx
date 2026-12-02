import { ProfileView } from '../../_components/admin/profile-view';
import type { PreviewRole } from '../../_mock/data';

export default function Page({ params }: { params: { role: string } }) {
  return <ProfileView role={params.role as PreviewRole} />;
}
