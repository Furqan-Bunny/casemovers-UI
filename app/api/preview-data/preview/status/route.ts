import { cookies } from 'next/headers';
import { route } from '@/lib/v2/guard';
import { previewStatus, RETURN_COOKIE } from '@/lib/v2/repo/impersonate';

export const dynamic = 'force-dynamic';

// For the shell banner: { preview: false } or who is being previewed and until when.
export const GET = route('any', ({ viewer }) => previewStatus(viewer, cookies().get(RETURN_COOKIE)?.value));
