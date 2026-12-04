import { route } from '@/lib/v2/guard';
import { previewReport } from '@/lib/v2/repo/reports';

export const dynamic = 'force-dynamic';

// GET ?client=<clientId>&spec=<json> runs an unsaved report on the practice's data (builder preview, first 100 rows).
// A GET so read-only preview sessions can use it too; nothing is written.
export const GET = route(['admin', 'medical'], ({ req, viewer }) => {
  const sp = new URL(req.url).searchParams;
  return previewReport(viewer, sp.get('client'), sp.get('spec'));
});
