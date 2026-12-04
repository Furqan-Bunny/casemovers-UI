import { route } from '@/lib/v2/guard';
import { adminHome, roleHome } from '@/lib/v2/repo/home';
import { ROLE_BOARDS } from '@/app/ui-preview/_mock/data';

export const dynamic = 'force-dynamic';

// The viewer's home dashboard numbers (refresh button). Same data the server page loads.
export const GET = route('any', ({ viewer }) => (viewer.role === 'admin' ? adminHome(viewer) : roleHome(viewer, ROLE_BOARDS[viewer.role])));
