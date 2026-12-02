import { notFound } from 'next/navigation';
import { ManageAdmins } from '../../_components/admin/manage-admins';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <ManageAdmins />;
}
