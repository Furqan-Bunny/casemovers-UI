import { notFound } from 'next/navigation';
import { SubmitCaseSetup } from '../../_components/setup/submit-case-setup';
import { SubmitCaseForm } from '../../_components/patient/submit-case-form';

const FORM_ROLES = ['attorney', 'provider', 'non-provider', 'company-admin'];

export default function Page({ params }: { params: { role: string } }) {
  if (params.role === 'admin') return <SubmitCaseSetup />;
  if (!FORM_ROLES.includes(params.role)) notFound();
  return <SubmitCaseForm role={params.role} />;
}
