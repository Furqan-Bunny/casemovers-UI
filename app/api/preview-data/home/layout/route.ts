import { route } from '@/lib/v2/guard';
import { homeLayout, saveHomeLayout } from '@/lib/v2/repo/home';

export const dynamic = 'force-dynamic';

// The signed-in person's home page layout (extra.homeLayout on their own account row).
export const GET = route('any', async ({ viewer }) => ({ layout: await homeLayout(viewer) }));
// { order: string[], hidden: string[] } or { reset: true }
export const PUT = route('any', ({ viewer, body, meta }) => saveHomeLayout(viewer, body, meta));
