import { route } from '@/lib/v2/guard';
import { getSourceConfig, saveSettings } from '@/lib/v2/repo/users';

export const dynamic = 'force-dynamic';

// Dashboard config of a user or company, used as a "copy from" source. ?type=internal|external|attorney|company
export const GET = route(['admin', 'medical'], ({ req, viewer, params }) => getSourceConfig(viewer, new URL(req.url).searchParams.get('type'), decodeURIComponent(params.id)));
// { type, config, syncLinked? } — saves custom_dashboard_config (type: internal|external|attorney|company|template)
export const PUT = route(['admin', 'medical'], ({ viewer, body, params, meta }) => saveSettings(viewer, body?.type, decodeURIComponent(params.id), body, meta));
