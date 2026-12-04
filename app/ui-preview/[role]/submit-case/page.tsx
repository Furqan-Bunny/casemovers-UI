import { notFound } from 'next/navigation';
import { SubmitCaseSetup } from '../../_components/setup/submit-case-setup';
import { SubmitCaseForm } from '../../_components/patient/submit-case-form';
import { liveData } from '@/lib/v2/db';
import { pageViewer, type ViewerRole } from '@/lib/v2/guard';
import { loadSubmitCase } from '@/lib/v2/repo/submit-case-setup';
import { submitCaseData } from '@/lib/v2/repo/submissions';

export const dynamic = 'force-dynamic';

const FORM_ROLES = ['attorney', 'provider', 'non-provider', 'company-admin'];

export default async function Page({ params }: { params: { role: string } }) {
  if (params.role === 'admin') {
    if (!liveData()) return <SubmitCaseSetup />;
    await pageViewer(['admin']);
    return <SubmitCaseSetup live={await loadSubmitCase()} />;
  }
  if (!FORM_ROLES.includes(params.role)) notFound();
  if (!liveData()) return <SubmitCaseForm role={params.role} />;
  // Live (non-admin form): practices this viewer may submit to, from the AWS database.
  const v = await pageViewer(FORM_ROLES as ViewerRole[]);
  if (v.role !== params.role) notFound();
  return <SubmitCaseForm role={params.role} live={await submitCaseData(v)} />;
}
