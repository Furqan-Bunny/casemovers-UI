import { route } from '@/lib/v2/guard';
import { updatePractice } from '@/lib/v2/repo/account';

export const dynamic = 'force-dynamic';

// Practice admin's own practice row: { name?, phone?, address?, tz?, intakeSms? }
export const PATCH = route(['medical'], ({ viewer, body, meta }) => updatePractice(viewer, body, meta));
