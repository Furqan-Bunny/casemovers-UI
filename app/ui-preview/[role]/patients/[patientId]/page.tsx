import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { PatientView } from '../../../_components/patient/patient-view';
import type { PreviewRole } from '../../../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadPatient } from '@/lib/v2/repo/patients';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export default async function Page({ params }: { params: { role: string; patientId: string } }) {
  if (params.role === 'admin') notFound();
  if (!liveData()) return <PatientView role={params.role as PreviewRole} patientId={params.patientId} />;
  const v = await pageViewer([...ROLES]);
  if (params.role !== v.role) redirect(`/ui-preview/${v.role}/patients/${encodeURIComponent(params.patientId)}`);
  const h = headers();
  const meta = { ip: (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown', ua: h.get('user-agent') || 'unknown' };
  const live = await loadPatient(v, decodeURIComponent(params.patientId), meta);
  if (!live) notFound();
  return <PatientView role={params.role as PreviewRole} patientId={params.patientId} live={live} />;
}
