import { AdminHome, RoleHome } from '../_components/home-views';
import type { PreviewRole } from '../_mock/data';

export default function Page({ params }: { params: { role: string } }) {
  return params.role === 'admin' ? <AdminHome /> : <RoleHome role={params.role as PreviewRole} />;
}
