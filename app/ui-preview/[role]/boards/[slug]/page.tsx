import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { BoardView } from '../../../_components/board-view';
import type { PreviewRole } from '../../../_mock/data';
import { liveData } from '@/lib/v2/db';
import { pageViewer } from '@/lib/v2/guard';
import { loadBoard } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

const ROLES = ['medical', 'internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as const;

export default async function Page({ params }: { params: { role: string; slug: string } }) {
  if (!liveData()) return <BoardView role={params.role as PreviewRole} slug={params.slug} />;
  const v = await pageViewer([...ROLES]);
  if (params.role !== v.role) redirect(`/ui-preview/${v.role}/boards/${encodeURIComponent(params.slug)}`);
  const h = headers();
  const meta = { ip: (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown', ua: h.get('user-agent') || 'unknown' };
  const live = await loadBoard(v, params.slug, meta);
  if (!live) notFound();
  return <BoardView role={params.role as PreviewRole} slug={params.slug} live={live} />;
}
