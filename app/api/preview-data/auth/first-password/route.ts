import { NextResponse } from 'next/server';
import { liveData } from '@/lib/v2/db';
import { requestMeta, sameOrigin, setFirstPassword } from '@/lib/v2/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const b = await req.json().catch(() => null);
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const r = await setFirstPassword(s(b?.token, 64), s(b?.current, 200), s(b?.password, 200), requestMeta(req));
  if ('error' in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ role: r.viewer.role, name: r.viewer.name });
}
