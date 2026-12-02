import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { apiRequiredPerm } from '@/lib/admin-permissions';

const SIGNING_KEY = process.env.JWT_SECRET || process.env.ENCRYPTION_KEY || 'fallback-signing-key';

// Edge-compatible HMAC verification using Web Crypto API
async function verifySignature(sessionId: string, signature: string): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(SIGNING_KEY),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(sessionId));
    const expectedHex = Array.from(new Uint8Array(sigBytes))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    return expectedHex === signature;
  } catch {
    return false;
  }
}

// Verify the signed admin-perms cookie. The value is bound to the session id,
// matching setAdminPermsCookies() (signs `${value}.${sessionId}`).
async function verifyPermsSignature(value: string, sessionId: string, signature: string): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(SIGNING_KEY),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(`${value}.${sessionId}`));
    const expectedHex = Array.from(new Uint8Array(sigBytes))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    return expectedHex === signature;
  } catch {
    return false;
  }
}

// Verify session cookie + signature. Returns true if valid, false if invalid/missing.
async function isSessionValid(request: NextRequest, cookieName: string): Promise<boolean> {
  const sessionCookie = request.cookies.get(cookieName);
  if (!sessionCookie?.value) return false;

  const sigCookie = request.cookies.get(`${cookieName}-sig`);
  if (!sigCookie?.value) return false;

  return verifySignature(sessionCookie.value, sigCookie.value);
}

// Read-only POST endpoints the dashboard needs to render its data. These are
// allowed to run during a read-only preview, and — because they never mutate
// state — are also exempt from CSRF while previewing (the preview session's
// csrf-token can differ from the admin's browser-wide cookie).
const PREVIEW_READ_POST_ALLOWLIST = [
  '/api/stakeholder/widgets/data',
  '/api/stakeholder/mirror-columns/resolve',
];

const PROTECTED_API_ROUTES: { prefix: string; cookies: string[] }[] = [
  { prefix: '/api/stakeholder', cookies: ['attorney-session', 'practice-session', 'external-user-session', 'internal-user-session'] },
  { prefix: '/api/company-admin', cookies: ['external-user-session'] },
  { prefix: '/api/internal-user', cookies: ['internal-user-session'] },
  { prefix: '/api/medical', cookies: ['practice-session', 'internal-user-session'] },
  { prefix: '/api/attorney', cookies: ['attorney-session'] },
  { prefix: '/api/practice', cookies: ['practice-session', 'internal-user-session'] },
];

export async function middleware(request: NextRequest) {
  if (request.method === 'OPTIONS') {
    return NextResponse.next();
  }

  const path = request.nextUrl.pathname;

  // Force password change: if the flag cookie is set, keep the user on the
  // change-password page and block every dashboard route. The session cookie is
  // created at login even for temp-password users, so without this a user could
  // hit Back (or type a dashboard URL) and bypass the forced reset entirely.
  if (path.startsWith('/dashboard') && request.cookies.get('must-change-pw')?.value === '1') {
    return NextResponse.redirect(new URL('/auth/change-password', request.url));
  }

  // --- Orphaned preview guard ---
  // A read-only preview is only legitimate while the admin who started it is still
  // signed in (admin-session is browser-wide, so it is present in the preview tab
  // too). If the admin has logged out — or their session cookie is otherwise gone —
  // but the preview cookies linger, the previewed user's session would keep
  // auto-authenticating in preview mode (and reset its own idle timer on every page
  // load). Detect that orphan, clear every preview + stakeholder cookie, and send
  // the user to sign-in. The admin's own tab always carries a valid admin-session,
  // so it is never affected.
  if (request.cookies.get('preview-mode')?.value === '1' && !(await isSessionValid(request, 'admin-session'))) {
    const res = path.startsWith('/api/')
      ? NextResponse.json({ error: 'Preview session ended' }, { status: 401 })
      : NextResponse.redirect(new URL('/auth/signin', request.url));
    const orphanCookies = [
      'preview-mode', 'preview-user',
      'external-user-session', 'external-user-session-sig',
      'attorney-session', 'attorney-session-sig',
      'internal-user-session', 'internal-user-session-sig',
      'practice-session', 'practice-session-sig',
    ];
    for (const name of orphanCookies) {
      res.cookies.set({ name, value: '', maxAge: 0, path: '/' });
    }
    return res;
  }

  // Check if it's an admin dashboard route
  if (path.startsWith('/dashboard/admin')) {
    const valid = await isSessionValid(request, 'admin-session');
    if (!valid) {
      return NextResponse.redirect(new URL('/auth/signin', request.url));
    }
  }

  // Check if it's a medical practice dashboard route
  if (path.startsWith('/dashboard/medical')) {
    const practiceValid = await isSessionValid(request, 'practice-session');
    const internalValid = await isSessionValid(request, 'internal-user-session');

    if (!practiceValid && !internalValid) {
      return NextResponse.redirect(new URL('/auth/signin', request.url));
    }
  }

  // Check if it's provider dashboard route
  if (path.startsWith('/dashboard/provider') || path.startsWith('/dashboard/non-provider')) {
    const externalValid = await isSessionValid(request, 'external-user-session');
    const internalValid = await isSessionValid(request, 'internal-user-session');

    if (!externalValid && !internalValid) {
      return NextResponse.redirect(new URL('/auth/signin', request.url));
    }
  }

  // Check if it's company admin dashboard route
  if (path.startsWith('/dashboard/company-admin')) {
    const valid = await isSessionValid(request, 'external-user-session');
    if (!valid) {
      return NextResponse.redirect(new URL('/auth/signin', request.url));
    }
  }

  // Check attorney dashboard route
  if (path.startsWith('/dashboard/attorney')) {
    const attorneyValid = await isSessionValid(request, 'attorney-session');
    const externalValid = await isSessionValid(request, 'external-user-session');

    if (!attorneyValid && !externalValid) {
      return NextResponse.redirect(new URL('/auth/signin', request.url));
    }
  }

  // --- Read-only preview (admin impersonation) enforcement ---
  // When an admin previews a user's account, a `preview-mode` cookie is set. In
  // that mode every write to a USER-FACING API namespace is blocked so the admin
  // can never mutate the previewed user's data. `/api/admin/*` is intentionally
  // NOT blocked: the preview session grants no admin rights, and the cookie is
  // browser-wide, so the admin's own management tab must keep working.
  const isPreviewMode = request.cookies.get('preview-mode')?.value === '1';
  const isPreviewReadEndpoint = PREVIEW_READ_POST_ALLOWLIST.some(p => path === p || path.startsWith(p + '/'));

  if (isPreviewMode && request.method !== 'GET') {
    const PREVIEW_WRITE_BLOCKED_PREFIXES = [
      '/api/stakeholder',
      '/api/medical',
      '/api/company-admin',
      '/api/attorney',
      '/api/practice',
      '/api/internal-user',
    ];
    const isBlockedNamespace = PREVIEW_WRITE_BLOCKED_PREFIXES.some(p => path.startsWith(p));
    if (isBlockedNamespace && !isPreviewReadEndpoint) {
      return NextResponse.json(
        { error: 'Read-only preview: write actions are disabled while previewing a user account.' },
        { status: 403 }
      );
    }
  }

  // --- Unified CSRF protection for all cookie-authenticated API routes ---
  const CSRF_PROTECTED_PREFIXES = [
    '/api/admin',
    '/api/stakeholder',
    '/api/attorney',
    '/api/company-admin',
    '/api/medical',
    '/api/internal-user',
    '/api/practice',
    '/api/audit',
  ];

  const CSRF_PROTECTED_EXACT = [
    '/api/auth/mfa/setup',
    '/api/auth/practice/change-password',
    '/api/auth/external-user/change-password',
    '/api/auth/internal-user/change-password',
  ];

  const isCsrfProtectedPrefix = CSRF_PROTECTED_PREFIXES.some(p => path.startsWith(p));
  const isCsrfProtectedExact = CSRF_PROTECTED_EXACT.includes(path);
  const isCsrfExcluded = path.includes('/login') || path.includes('/logout') || path.includes('/verify-session');

  if (
    request.method !== 'GET' &&
    (isCsrfProtectedPrefix || isCsrfProtectedExact) &&
    !isCsrfExcluded &&
    // During a read-only preview, the allowlisted read endpoints are exempt from
    // CSRF: they never mutate state, and the preview session's csrf-token may not
    // match the admin's browser-wide cookie, which would otherwise 403 the widget
    // data fetch and leave the previewed dashboard empty.
    !(isPreviewMode && isPreviewReadEndpoint)
  ) {
    const csrfToken = request.cookies.get('csrf-token');
    const requestCsrf = request.headers.get('x-csrf-token');

    if (!requestCsrf || requestCsrf !== csrfToken?.value) {
      return NextResponse.json(
        { error: 'CSRF token validation failed' },
        { status: 403 }
      );
    }
  }

  // Check if it's an admin API route (excluding login) — session check only
  if (path.startsWith('/api/admin') && !path.includes('/login')) {
    const sessionCookie = request.cookies.get('admin-session');

    if (!sessionCookie && !path.includes('/verify-session')) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }
  }

  // Per-admin page permission enforcement for /api/admin/*. A non-primary admin
  // may be scoped to a subset of admin pages; block the API routes that back the
  // pages they weren't granted. Reads its permissions from the signed admin-perms
  // cookie (no DB call needed). super_admin => 'all' => always allowed. Fails
  // closed: a mapped route with a missing/forged cookie is denied.
  if (path.startsWith('/api/admin')) {
    const requiredKey = apiRequiredPerm(path, request.method);
    if (requiredKey) {
      const sessionId = request.cookies.get('admin-session')?.value;
      const permsValue = request.cookies.get('admin-perms')?.value;
      const permsSig = request.cookies.get('admin-perms-sig')?.value;

      let allowed = false;
      if (sessionId && permsValue !== undefined && permsSig) {
        if (await verifyPermsSignature(permsValue, sessionId, permsSig)) {
          allowed = permsValue === 'all' || permsValue.split(',').filter(Boolean).includes(requiredKey);
        }
      }

      if (!allowed) {
        return NextResponse.json(
          { error: 'You do not have permission to perform this action.' },
          { status: 403 }
        );
      }
    }
  }

  // HMAC session verification for protected API routes (defense-in-depth)
  for (const route of PROTECTED_API_ROUTES) {
    if (path.startsWith(route.prefix)) {
      // Skip session enforcement for verify-session endpoints — they need to
      // run without a valid session so the client can check auth status.
      if (path.includes('/verify-session')) break;

      let hasValidSession = false;
      for (const cookieName of route.cookies) {
        if (await isSessionValid(request, cookieName)) {
          hasValidSession = true;
          break;
        }
      }
      if (!hasValidSession) {
        return NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        );
      }
      break;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/admin/:path*',
    '/dashboard/medical/:path*',
    '/dashboard/provider/:path*',
    '/dashboard/non-provider/:path*',
    '/dashboard/company-admin/:path*',
    '/dashboard/attorney/:path*',
    '/api/:path*'
  ]
};
