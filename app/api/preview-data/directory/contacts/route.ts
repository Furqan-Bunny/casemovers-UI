import { route } from '@/lib/v2/guard';
import { searchContacts } from '@/lib/v2/repo/directory';

export const dynamic = 'force-dynamic';

// Invite dialog contact picker. ?q=search&practice=<clientId>&for=external|attorney|internal (max 20 rows, scoped to the viewer)
export const GET = route(['admin', 'medical'], ({ req, viewer }) => searchContacts(viewer, new URL(req.url).searchParams));
