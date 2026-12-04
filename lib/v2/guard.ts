// Access checks shared by every live (AWS database) page loader and API route of the new UI.
import { NextResponse } from 'next/server';
import { notFound, redirect } from 'next/navigation';
import crypto from 'node:crypto';
import { liveData, q } from './db';
import { currentViewer, requestMeta, sameOrigin, type Viewer, type ViewerRole } from './auth';

export type { Viewer, ViewerRole };

/** For server pages: the signed-in viewer, or a redirect/404. Only call when liveData() is true. */
export async function pageViewer(roles?: ViewerRole[]): Promise<Viewer> {
  const v = await currentViewer();
  if (!v) redirect('/ui-preview/auth/signin');
  if (roles && !roles.includes(v.role)) notFound();
  return v;
}

/** Practices the viewer may see. null = all (admins). */
export function clientScope(v: Viewer): string[] | null {
  if (v.role === 'admin') return null;
  return v.clientId ? [v.clientId] : [];
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const bad = (msg: string) => new HttpError(400, msg);
export const forbidden = (msg = 'You do not have access to this.') => new HttpError(403, msg);
export const missing = (what = 'Item') => new HttpError(404, `${what} not found.`);

type Handler = (ctx: { req: Request; viewer: Viewer; body: any; params: Record<string, string>; meta: { ip: string; ua: string } }) => Promise<unknown>;

/**
 * Wraps a route handler: live mode only, same-origin for writes, signed-in viewer with an allowed role,
 * JSON body parsing and consistent JSON errors.
 */
export function route(roles: ViewerRole[] | 'any', fn: Handler) {
  return async (req: Request, ctx?: { params?: Record<string, string> }) => {
    if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
    if (req.method !== 'GET' && !sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
    const viewer = await currentViewer();
    if (!viewer) return NextResponse.json({ error: 'Your session ended. Please sign in again.' }, { status: 401 });
    if (roles !== 'any' && !roles.includes(viewer.role)) return NextResponse.json({ error: 'You do not have access to this.' }, { status: 403 });
    // Admin live preview sessions are read-only: no writes of any kind.
    if (viewer.readOnly && req.method !== 'GET') return NextResponse.json({ error: 'This is a read-only preview. Changes are not allowed.' }, { status: 403 });
    let body: any = null;
    if (req.method !== 'GET' && req.method !== 'DELETE') {
      body = await req.json().catch(() => null);
      if (body === null) return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
    }
    try {
      const out = await fn({ req, viewer, body, params: ctx?.params ?? {}, meta: requestMeta(req) });
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error('[preview-data]', req.method, new URL(req.url).pathname, e);
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
  };
}

/** Writes an audit row in the log table that matches who did it (same tables the portal uses). */
export async function audit(v: Viewer, action: string, description: string, metadata: Record<string, unknown> = {}, meta?: { ip: string; ua: string }) {
  const id = crypto.randomUUID();
  const logId = `LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
  const md = JSON.stringify({ ...metadata, source: 'new-ui' });
  switch (v.kind) {
    case 'admin':
      await q(`INSERT INTO admin_activity_logs (id, admin_email, action, status, ip_address, user_agent, details, "timestamp") VALUES ($1,$2,$3,'SUCCESS',$4,$5,$6,now())`,
        [id, v.email, action.toUpperCase(), meta?.ip ?? null, meta?.ua ?? null, JSON.stringify({ description, ...metadata, source: 'new-ui' })]);
      return;
    case 'practice':
      await q(`INSERT INTO medical_practice_logs (id, log_id, client_id, action, description, performed_by, metadata, "timestamp") VALUES ($1,$2,$3,$4,$5,$6,$7,now())`,
        [id, logId, v.clientId, action, description, v.email, md]);
      return;
    case 'internal':
      await q(`INSERT INTO internal_user_logs (id, log_id, internal_user_id, client_id, action, description, performed_by, metadata, "timestamp") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())`,
        [id, logId, v.id, v.clientId, action, description, v.email, md]);
      return;
    case 'external':
      await q(`INSERT INTO external_user_logs (id, log_id, external_user_id, client_id, company_id, action, description, performed_by, metadata, "timestamp") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
        [id, logId, v.id, v.clientId, v.companyId, action, description, v.email, md]);
      return;
    case 'attorney':
      await q(`INSERT INTO attorney_logs (id, log_id, attorney_id, client_id, action, description, performed_by, metadata, "timestamp") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())`,
        [id, logId, v.id, v.clientId, action, description, v.email, md]);
      return;
  }
}

/** ISO string or null, for timestamptz columns going to the client. */
export const iso = (d: unknown): string | null => (d ? new Date(d as string).toISOString() : null);
export const newId = () => crypto.randomBytes(10).toString('base64url');
