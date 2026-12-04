import { NextResponse } from 'next/server';
import { liveData } from '@/lib/v2/db';
import { login, requestMeta, sameOrigin } from '@/lib/v2/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.slice(0, 320) : '';
  const password = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';
  if (!email || !password) return NextResponse.json({ error: 'Enter your email and password.' }, { status: 400 });
  const r = await login(email, password, requestMeta(req));
  if ('error' in r) return NextResponse.json({ error: r.error, mustChange: r.mustChange, token: r.token, name: r.name }, { status: r.status });
  return NextResponse.json({ role: r.viewer.role, name: r.viewer.name });
}
