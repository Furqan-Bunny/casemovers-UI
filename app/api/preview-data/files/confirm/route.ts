import { route } from '@/lib/v2/guard';
import { confirmUpload } from '@/lib/v2/repo/files';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

// Step 2 of an upload: checks the object in S3 and records it on the item.
export const POST = route([...ROLES], ({ viewer, body, meta }) => confirmUpload(viewer, body, meta));
