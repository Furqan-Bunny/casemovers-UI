import { bad, route } from '@/lib/v2/guard';
import { companyPractice, userAction } from '@/lib/v2/repo/entity-detail';

export const dynamic = 'force-dynamic';

// company:                     { action: 'link' | 'unlink', clientId }
// external | internal | attorney: { action: 'revoke' | 'restore' | 'mfa-on' | 'mfa-off' | 'reset' | 'resend' | 'delete', phone? }
export const POST = route(['admin'], ({ viewer, body, params, meta }) => {
  const id = decodeURIComponent(params.id);
  if (params.type === 'company') return companyPractice(viewer, id, body, meta);
  if (params.type === 'external' || params.type === 'internal' || params.type === 'attorney') return userAction(viewer, params.type, id, body, meta);
  throw bad('Unknown entity type.');
});
