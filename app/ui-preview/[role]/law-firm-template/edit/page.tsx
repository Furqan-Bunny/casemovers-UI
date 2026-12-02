import { notFound } from 'next/navigation';
import { LawFirmTemplateBuilder } from '../../../_components/setup/law-firm-template-builder';

export default function Page({ params }: { params: { role: string } }) {
  if (params.role !== 'admin') notFound();
  return <LawFirmTemplateBuilder />;
}
