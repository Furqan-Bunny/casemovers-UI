/**
 * Shared request checks for the admin bulk-user routes (app/api/admin/users/bulk-*).
 *
 * The middleware already enforces CSRF on /api/admin; the routes check it again so they
 * still fail closed if the middleware matcher ever changes (SECURITY-DESIGN §5).
 */
import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import type { AdminPermKey } from './admin-permissions';

export const MAX_BULK_TARGETS = 100;

// Firestore auto ids (and every id this app generates) match this. It also rules out "/",
// which would let a caller address a document outside the intended collection.
const DOC_ID = /^[A-Za-z0-9_-]{1,128}$/;

export function hasValidCsrf(request: NextRequest): boolean {
  const cookie = request.cookies.get('csrf-token')?.value || '';
  const header = request.headers.get('x-csrf-token') || '';
  if (!cookie || !header || cookie.length !== header.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header));
}

/**
 * Handler-level page-permission check (F-08). The middleware gates /api/admin/users/* with the
 * signed admin-perms cookie; the routes check again against the stored admin record of the
 * verified session, so they still fail closed if the middleware rule or cookie ever goes wrong.
 * `admin` is the `admins/{email}` document data, or null when there is none: no record, a
 * deactivated admin or a missing grant all mean "deny". super_admin always has every page.
 */
export function adminRecordHasPerm(admin: Record<string, any> | null | undefined, key: AdminPermKey): boolean {
  if (!admin || admin.isActive === false) return false;
  if (admin.role === 'super_admin') return true;
  const perms: unknown[] = Array.isArray(admin.permissions) ? admin.permissions : [];
  return perms.includes('all') || perms.includes(key);
}

/**
 * Write a bulk action's audit entry after the per-user changes (and e-mails) have happened.
 * A failed write must not turn the response into an error: the admin would retry and repeat
 * every change. Returns false when it failed; only the error code is logged, never the entry.
 */
export async function writeBulkAudit(route: string, write: () => Promise<unknown>): Promise<boolean> {
  try {
    await write();
    return true;
  } catch (e: any) {
    console.error(`[${route}] audit log write failed:`, e?.code || e?.name || 'unknown error');
    return false;
  }
}

export interface BulkTarget<T extends string> {
  userId: string;
  userType: T;
}

/** Validate `targets` from a request body: a bounded, de-duplicated list of known user types. */
export function parseBulkTargets<T extends string>(
  raw: unknown,
  allowedTypes: readonly T[],
  max: number = MAX_BULK_TARGETS
): { targets: BulkTarget<T>[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: 'Select at least one user' };
  if (raw.length > max) return { error: `Select at most ${max} users at a time` };
  const seen = new Set<string>();
  const targets: BulkTarget<T>[] = [];
  for (const t of raw as any[]) {
    const userId = typeof t?.userId === 'string' ? t.userId : '';
    const userType = t?.userType as T;
    if (!DOC_ID.test(userId) || !allowedTypes.includes(userType)) {
      return { error: 'The request contains an invalid user' };
    }
    const key = `${userType}:${userId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    targets.push({ userId, userType });
  }
  return { targets };
}

export function requestMeta(request: NextRequest): { ipAddress: string; userAgent: string } {
  return {
    ipAddress: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown',
    userAgent: request.headers.get('user-agent') || 'unknown',
  };
}

export function newLogId(): string {
  return `LOG-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
}

/** Run `fn` over `items` with at most `limit` in flight; results keep the input order. */
export async function mapWithConcurrency<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>): Promise<O[]> {
  const out: O[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}
