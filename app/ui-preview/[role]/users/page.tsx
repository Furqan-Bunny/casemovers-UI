import { notFound } from 'next/navigation';
import { UsersDirectory } from '../../_components/users/users-directory';
import { CompanyUsers } from '../../_components/users/company-users';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role === 'admin' || params.role === 'medical') return <UsersDirectory scope={params.role} />;
  if (params.role === 'company-admin') return <CompanyUsers />;
  notFound();
}
