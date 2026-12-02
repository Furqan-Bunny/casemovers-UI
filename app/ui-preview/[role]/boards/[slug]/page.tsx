import { BoardView } from '../../../_components/board-view';
import type { PreviewRole } from '../../../_mock/data';

export default function Page({ params }: { params: { role: string; slug: string } }) {
  return <BoardView role={params.role as PreviewRole} slug={params.slug} />;
}
