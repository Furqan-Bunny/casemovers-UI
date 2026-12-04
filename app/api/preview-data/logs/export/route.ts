// CSV of the filtered log set. Same checks as route() in lib/v2/guard, but answers text/csv instead of JSON.
import { NextResponse } from 'next/server';
import { liveData } from '@/lib/v2/db';
import { currentViewer, requestMeta } from '@/lib/v2/auth';
import { HttpError, audit } from '@/lib/v2/guard';
import { exportLogs, logsCsv, parseFilters } from '@/lib/v2/repo/logs';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!liveData()) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const viewer = await currentViewer();
  if (!viewer) return NextResponse.json({ error: 'Your session ended. Please sign in again.' }, { status: 401 });
  if (viewer.role !== 'admin' && viewer.role !== 'medical') return NextResponse.json({ error: 'You do not have access to this.' }, { status: 403 });
  try {
    const { page: _p, pageSize: _s, ...filters } = parseFilters(new URL(req.url).searchParams);
    const { rows, capped } = await exportLogs(viewer, filters);
    await audit(viewer, 'export_activity_logs', `Exported ${rows.length} activity log record(s) as CSV`, { recordCount: rows.length, capped, filters }, requestMeta(req));
    const day = new Date().toISOString().slice(0, 10);
    return new NextResponse('﻿' + logsCsv(viewer, rows), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="activity-logs-${day}.csv"`,
        'Cache-Control': 'no-store',
        'X-Record-Count': String(rows.length),
        'X-Capped': capped ? '1' : '0',
      },
    });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error('[preview-data] logs export', e);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
