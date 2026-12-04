import { route } from '@/lib/v2/guard';
import { searchCompanies } from '@/lib/v2/repo/directory';

export const dynamic = 'force-dynamic';

// Invite dialog company directory. ?q=search&practices=<clientId>,<clientId> (max 20 rows, scoped to the viewer)
export const GET = route(['admin', 'medical'], ({ req, viewer }) => searchCompanies(viewer, new URL(req.url).searchParams));
