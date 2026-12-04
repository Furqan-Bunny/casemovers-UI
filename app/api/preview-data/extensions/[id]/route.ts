import { route } from '@/lib/v2/guard';
import { deleteConfig, updateConfig } from '@/lib/v2/repo/extensions';

export const dynamic = 'force-dynamic';

// { active?: true, assignedToCompany?: boolean, assigned?: string[] }
export const PATCH = route(['admin'], ({ viewer, body, params, meta }) => updateConfig(viewer, decodeURIComponent(params.id), body, meta));
export const DELETE = route(['admin'], ({ viewer, params, meta }) => deleteConfig(viewer, decodeURIComponent(params.id), meta));
