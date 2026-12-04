import { route } from '@/lib/v2/guard';
import { createSubmission } from '@/lib/v2/repo/submissions';

export const dynamic = 'force-dynamic';

// Same roles that get the patient-facing Submit case form.
export const POST = route(['attorney', 'provider', 'non-provider', 'company-admin'], ({ viewer, body, meta }) => createSubmission(viewer, body, meta));
