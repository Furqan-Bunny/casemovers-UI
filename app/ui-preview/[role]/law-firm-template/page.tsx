import { notFound } from 'next/navigation';
import { LawFirmTemplatePage } from '../../_components/setup/law-firm-template';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <LawFirmTemplatePage />;
}
