import { SettingsView } from '../../_components/admin/settings-view';
import type { PreviewRole } from '../../_mock/data';

export default function Page({ params }: { params: { role: string } }) {
  return <SettingsView role={params.role as PreviewRole} />;
}
