import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { liveData } from '@/lib/v2/db';
import { COOKIE } from '@/lib/v2/auth';
import { enterPreview, PREVIEW_MINUTES, RETURN_COOKIE } from '@/lib/v2/repo/impersonate';

export const dynamic = 'force-dynamic';

const cookieOpts = { httpOnly: true, sameSite: 'strict' as const, secure: process.env.NODE_ENV === 'production' && process.env.PREVIEW_COOKIE_INSECURE !== '1', path: '/', maxAge: PREVIEW_MINUTES * 60 };

// Opened in a new tab from the admin's "Live preview". Uses the one-time token, keeps the admin cookie aside
// (cm2-admin-return, httpOnly) and signs this browser in as the previewed user, read-only.
export async function GET(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const url = new URL(req.url);
  const r = await enterPreview(url.searchParams.get('t'), cookies().get(COOKIE)?.value);
  if (!r.ok || !r.cookie || !r.home || !r.returnCookie) return NextResponse.redirect(new URL(`/ui-preview/auth/signin?reason=preview-${r.reason}`, url), 303);
  const res = NextResponse.redirect(new URL(r.home, url), 303);
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  res.cookies.set({ name: RETURN_COOKIE, value: r.returnCookie, ...cookieOpts });
  res.cookies.set({ name: COOKIE, value: r.cookie, ...cookieOpts });
  return res;
}
