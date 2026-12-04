import { route } from '@/lib/v2/guard';
import { clientDrawer } from '@/lib/v2/repo/clients';

export const dynamic = 'force-dynamic';

// Users and recent activity of one practice, for the Clients page side panel.
export const GET = route(['admin'], ({ params }) => clientDrawer(decodeURIComponent(params.id)));
