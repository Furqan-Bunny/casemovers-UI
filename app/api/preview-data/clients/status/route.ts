import { route } from '@/lib/v2/guard';
import { setClientsActive } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

// Deactivate / reactivate one or more practices: { ids: string[], active: boolean }
export const POST = route(['admin'], ({ viewer, body, meta }) => setClientsActive(viewer, body, meta));
