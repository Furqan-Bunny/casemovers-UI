import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { PreviewShell } from '../_components/preview-shell';
import { ViewerProvider, type LiveViewer } from '../_components/viewer';
import { ROLE_LABELS, type PreviewRole } from '../_mock/data';
import { liveData } from '@/lib/v2/db';
import { currentViewer } from '@/lib/v2/auth';
import { actorFor, practiceConfigs, viewerSlugs } from '@/lib/v2/repo/boards';

export const dynamic = 'force-dynamic';

export default async function RoleLayout({ children, params }: { children: React.ReactNode; params: { role: string } }) {
  if (!(params.role in ROLE_LABELS)) notFound();

  // Live mode: pages require a real session from the AWS database, and the URL role must be yours.
  let viewer: LiveViewer | null = null;
  if (liveData()) {
    const v = await currentViewer();
    if (!v) redirect('/ui-preview/auth/signin');
    if (v.role !== params.role) redirect(`/ui-preview/${v.role}`);
    // Sidebar boards come from the person's effective dashboard config, not the sample list.
    let boards: { slug: string; name: string }[] = [];
    if (v.role !== 'admin') {
      const pcs = await practiceConfigs(await actorFor(v));
      const label = (slug: string) => {
        for (const p of pcs) for (const b of p.boards) if (String(b.boardSlug) === slug) return String(b.boardLabel || b.boardName || slug);
        return slug;
      };
      boards = (await viewerSlugs(await actorFor(v), pcs)).map(slug => ({ slug, name: label(slug) }));
    }
    viewer = { kind: v.kind, id: v.id, name: v.name, email: v.email, role: v.role, clientId: v.clientId, companyId: v.companyId, boards };
  }

  return (
    <ViewerProvider viewer={viewer}>
      <Suspense>
        <PreviewShell role={params.role as PreviewRole}>{children}</PreviewShell>
      </Suspense>
    </ViewerProvider>
  );
}
