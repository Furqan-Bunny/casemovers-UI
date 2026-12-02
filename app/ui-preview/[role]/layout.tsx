import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { PreviewShell } from '../_components/preview-shell';
import { ROLE_LABELS, type PreviewRole } from '../_mock/data';

export default function RoleLayout({ children, params }: { children: React.ReactNode; params: { role: string } }) {
  if (!(params.role in ROLE_LABELS)) notFound();
  return (
    <Suspense>
      <PreviewShell role={params.role as PreviewRole}>{children}</PreviewShell>
    </Suspense>
  );
}
