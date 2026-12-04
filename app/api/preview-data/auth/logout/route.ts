import { NextResponse } from 'next/server';
import { liveData } from '@/lib/v2/db';
import { logout, requestMeta, sameOrigin } from '@/lib/v2/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  await logout(requestMeta(req));
  return NextResponse.json({ ok: true });
}
