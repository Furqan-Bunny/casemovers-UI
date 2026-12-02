'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Eye, X } from 'lucide-react';

const BANNER_HEIGHT = 40;

export interface PreviewInfo {
  name?: string;
  email?: string;
  type?: string;
}

/**
 * Fixed banner shown while an admin is viewing a user's account in read-only
 * preview mode. The `info` is resolved server-side (from the preview-user
 * cookie) in the dashboard layout and passed in; renders nothing otherwise.
 */
export function PreviewBanner({ info }: { info: PreviewInfo | null }) {
  const [exiting, setExiting] = useState(false);
  const pathname = usePathname();

  // The preview-mode cookie is browser-wide, so it is also present in the
  // admin's own management tab. Never show the banner there — only on the
  // previewed user's dashboard.
  if (!info || (pathname && pathname.startsWith('/dashboard/admin'))) return null;

  const label = info.name || info.email || 'user';

  const handleExit = async () => {
    setExiting(true);
    try {
      const csrf = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
      await fetch('/api/admin/impersonate/exit', {
        method: 'POST',
        headers: { 'x-csrf-token': csrf ? decodeURIComponent(csrf[1]) : '' },
      });
    } catch {
      // ignore — cookies are cleared best-effort server-side
    }
    // Close the preview tab if it was opened by the admin page; otherwise
    // fall back to the admin users list.
    window.close();
    window.location.href = '/dashboard/admin/users';
  };

  return (
    <>
    {/* The dashboards are full-viewport layouts (h-screen / min-h-screen) that scroll their
        own <main>. Shrink them by the banner's height so the banner doesn't push the page
        past the viewport and add a second, window-level scrollbar. */}
    <style>{`
      .h-screen { height: calc(100vh - ${BANNER_HEIGHT}px); }
      .min-h-screen { min-height: calc(100vh - ${BANNER_HEIGHT}px); }
    `}</style>
    <div
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 2147483647,
        width: '100%',
        height: `${BANNER_HEIGHT}px`,
        boxSizing: 'border-box',
        background: '#b91c1c',
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '12px',
        padding: '8px 16px',
        fontSize: '13px',
        fontWeight: 500,
        boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
      }}
    >
      <Eye className="h-4 w-4" />
      <span>
        Preview Mode — viewing as <strong>{label}</strong>
        {info.email && info.email !== label ? ` (${info.email})` : ''} · read-only
      </span>
      <button
        onClick={handleExit}
        disabled={exiting}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          background: 'rgba(255,255,255,0.15)',
          border: '1px solid rgba(255,255,255,0.4)',
          borderRadius: '4px',
          color: '#fff',
          padding: '2px 10px',
          cursor: exiting ? 'default' : 'pointer',
          fontSize: '12px',
        }}
      >
        <X className="h-3 w-3" />
        {exiting ? 'Exiting…' : 'Exit Preview'}
      </button>
    </div>
    </>
  );
}
