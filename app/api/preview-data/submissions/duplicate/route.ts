import { route } from '@/lib/v2/guard';
import { checkDuplicate } from '@/lib/v2/repo/submissions';

export const dynamic = 'force-dynamic';

export const GET = route(['attorney', 'provider', 'non-provider', 'company-admin'], ({ req, viewer }) => checkDuplicate(viewer, new URL(req.url).searchParams));
