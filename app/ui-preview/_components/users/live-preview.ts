'use client';

// Admin "live preview" (read-only impersonation) and account lock helpers shared by the Users pages
// and the admin entity detail page (live mode only).
import { toast } from 'sonner';
import { liveFetch } from '../live-api';

export type PreviewKind = 'practice' | 'internal' | 'external' | 'attorney';

/**
 * Asks the server for a one-time preview link and opens it in a new tab. The tab is opened before the request
 * (in the click) so the browser does not block it as a pop-up.
 * The preview signs this browser in as the user (read-only) until "Exit preview" is used.
 */
export async function openLivePreview(kind: PreviewKind, id: string, name: string): Promise<boolean> {
  const w = window.open('', '_blank');
  try {
    const r = await liveFetch<{ url: string }>('/preview', 'POST', { type: kind, id });
    if (w) { w.opener = null; w.location.href = r.url; } else window.location.assign(r.url);
    toast.success(`Read-only preview of ${name} opened in a new tab`, { description: 'Use "Exit preview" in that tab to return to your admin session.' });
    return true;
  } catch (e) {
    w?.close();
    toast.error(e instanceof Error ? e.message : 'Could not open the preview.');
    return false;
  }
}
