import { notFound } from 'next/navigation';

// Design preview: every page with sample data, no sign-in, no API calls.
// Off in production unless NEXT_PUBLIC_UI_PREVIEW=1 (used for the standalone design-preview deploy).
const UI_PREVIEW_ENABLED = process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_UI_PREVIEW === '1';

export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  if (!UI_PREVIEW_ENABLED) notFound();
  return <>{children}</>;
}
