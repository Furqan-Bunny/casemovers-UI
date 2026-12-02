import { notFound } from 'next/navigation';
import { ExtensionConfigs } from '../../_components/admin/extension-configs';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <ExtensionConfigs />;
}
