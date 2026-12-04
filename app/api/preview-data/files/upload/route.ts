import { route } from '@/lib/v2/guard';
import { requestUpload } from '@/lib/v2/repo/files';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

// Step 1 of an upload: a presigned PUT (5 minutes) for a new object. Nothing is recorded until /files/confirm.
export const POST = route([...ROLES], ({ viewer, body }) => requestUpload(viewer, body));
