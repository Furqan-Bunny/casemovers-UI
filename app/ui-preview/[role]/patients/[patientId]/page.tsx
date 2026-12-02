import { notFound } from 'next/navigation';
import { PatientView } from '../../../_components/patient/patient-view';
import type { PreviewRole } from '../../../_mock/data';

export default function Page({ params }: { params: { role: string; patientId: string } }) {
  if (params.role === 'admin') notFound();
  return <PatientView role={params.role as PreviewRole} patientId={params.patientId} />;
}
