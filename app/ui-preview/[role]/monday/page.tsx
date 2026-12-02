import { notFound } from 'next/navigation';
import { MondayConfig } from '../../_components/admin/monday-config';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <MondayConfig />;
}
