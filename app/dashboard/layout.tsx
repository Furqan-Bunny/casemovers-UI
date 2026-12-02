import { cookies } from 'next/headers';
import { IdleDetector } from '@/components/auth/idle-detector';
import { SessionExpiredHandler } from '@/components/auth/session-expired-handler';
import { PreviewBanner, type PreviewInfo } from '@/components/admin/preview-banner';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Resolve the read-only preview banner server-side so it renders reliably
  // regardless of client cookie timing.
  let previewInfo: PreviewInfo | null = null;
  const cookieStore = cookies();
  if (cookieStore.get('preview-mode')?.value === '1') {
    const raw = cookieStore.get('preview-user')?.value;
    if (raw) {
      try {
        previewInfo = JSON.parse(decodeURIComponent(raw)) as PreviewInfo;
      } catch {
        previewInfo = {};
      }
    } else {
      previewInfo = {};
    }
  }

  return (
    <>
      <IdleDetector />
      <SessionExpiredHandler />
      <PreviewBanner info={previewInfo} />
      {children}
    </>
  );
}
