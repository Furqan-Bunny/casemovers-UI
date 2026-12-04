import { route } from '@/lib/v2/guard';
import { createClient } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

// Create (invite) a practice. Returns the temporary password once.
export const POST = route(['admin'], ({ viewer, body, meta }) => createClient(viewer, body, meta));
