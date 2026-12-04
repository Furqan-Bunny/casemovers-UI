import { route } from '@/lib/v2/guard';
import { saveIntakeForm, setIntakeSms } from '@/lib/v2/repo/intake';

export const dynamic = 'force-dynamic';

const id = (p: Record<string, string>) => decodeURIComponent(p.clientId);

// PUT { form } saves the builder, or { copyFrom } copies another practice's form.
// PATCH { sms, clientIds? } turns the intake text message on or off (bulk for admins).
export const PUT = route(['admin', 'medical'], ({ viewer, body, params, meta }) => saveIntakeForm(viewer, id(params), body, meta));
export const PATCH = route(['admin', 'medical'], ({ viewer, body, params, meta }) => setIntakeSms(viewer, id(params), body, meta));
