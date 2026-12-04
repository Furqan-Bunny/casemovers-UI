import { route } from '@/lib/v2/guard';
import { startPreview } from '@/lib/v2/repo/impersonate';

export const dynamic = 'force-dynamic';

// Admin only. { type: practice|internal|external|attorney, id } -> { url } one-time link (2 minutes) that opens
// a 30-minute read-only session as that user. The admin's own cookie is not changed by this call.
export const POST = route(['admin'], ({ viewer, body, meta }) => startPreview(viewer, body, meta));
