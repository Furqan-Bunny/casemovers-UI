import { notFound } from 'next/navigation';
import { UserSettings } from '../../../../_components/users/user-settings';

export default function Page({ params, searchParams }: { params: { role: string; userId: string }; searchParams: { type?: string } }) {
  if (params.role !== 'admin' && params.role !== 'medical') notFound();
  return <UserSettings scope={params.role} userId={params.userId} type={searchParams.type} />;
}
