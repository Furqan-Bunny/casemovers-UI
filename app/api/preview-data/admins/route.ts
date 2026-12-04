import { route } from '@/lib/v2/guard';
import { createAdmin } from '@/lib/v2/repo/admins';

export const dynamic = 'force-dynamic';

export const POST = route(['admin'], ({ viewer, body, meta }) => createAdmin(viewer, body, meta));
