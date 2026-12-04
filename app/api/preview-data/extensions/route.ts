import { route } from '@/lib/v2/guard';
import { createConfig, loadExtensions } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

export const GET = route(['admin'], () => loadExtensions());
// { clientId, name, description?, notes?, minExt?, json: string }
export const POST = route(['admin'], ({ viewer, body, meta }) => createConfig(viewer, body, meta));
