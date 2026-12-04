import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { liveData } from '@/lib/v2/db';
import { COOKIE, requestMeta, sameOrigin } from '@/lib/v2/auth';
import { exitPreview, RETURN_COOKIE } from '@/lib/v2/repo/impersonate';

export const dynamic = 'force-dynamic';

// "Exit preview". Not wrapped in route(): read-only sessions may not POST there, and this must also work after the
// preview session has expired. Ends the preview session and restores the admin cookie when it is still valid.
export async function POST(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const jar = cookies();
  const r = await exitPreview(jar.get(COOKIE)?.value, jar.get(RETURN_COOKIE)?.value, requestMeta(req));
  if (!r.ended) return NextResponse.json({ error: 'You are not in a live preview.' }, { status: 400 });
  const res = NextResponse.json({ ok: true, restored: !!r.restore, redirect: r.restore ? '/ui-preview/admin/users' : '/ui-preview/auth/signin' });
  res.cookies.set({ name: RETURN_COOKIE, value: '', path: '/', maxAge: 0 });
  if (r.restore) {
    res.cookies.set({ name: COOKIE, value: r.restore, httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' && process.env.PREVIEW_COOKIE_INSECURE !== '1', path: '/', maxAge: 24 * 3600 });
  } else {
    res.cookies.set({ name: COOKIE, value: '', path: '/', maxAge: 0 });
  }
  return res;
}
