import { route } from '@/lib/v2/guard';
import { saveTemplate } from '@/lib/v2/repo/templates';

export const dynamic = 'force-dynamic';

// PUT { form, change? } saves the law firm template (id 'lawFirm').
export const PUT = route(['admin'], ({ viewer, body, params, meta }) => saveTemplate(viewer, decodeURIComponent(params.id), body, meta));
