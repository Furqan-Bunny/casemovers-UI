'use client';

import { useEffect, useRef, useCallback } from 'react';
import { auth } from '@/lib/firebase';
import { signOut } from 'firebase/auth';

/**
 * Global fetch interceptor that detects 401 responses from API routes
 * and auto-redirects to the login page.
 *
 * When the server marks a session as inactive/expired (idle_timeout, expired,
 * session_limit, etc.), API routes return 401. Without this component the
 * frontend just shows the error message on the page — the user stays on the
 * dashboard with no indication that they need to re-authenticate.
 *
 * This component patches window.fetch so that ANY 401 from /api/* triggers
 * a redirect to /auth/signin?reason=expired. A ref-guard prevents duplicate
 * redirects.
 */
export function SessionExpiredHandler() {
  const redirectingRef = useRef(false);

  const handleSessionExpired = useCallback(async () => {
    if (redirectingRef.current) return;
    redirectingRef.current = true;

    // Actively tear down the SERVER session too. A 401 means one route rejected the
    // session, but the httpOnly session cookie is still in the browser and its
    // Firestore doc may still look "valid" to verify-session (its lastActivityAt can
    // be refreshed by a parallel verify call). If we only redirect, signin's checkAuth
    // sees that cookie, verify-session says "valid", and bounces right back to the
    // dashboard — an infinite signin<->dashboard loop. Hitting the role-appropriate
    // logout invalidates the doc and clears the cookie so re-auth is clean.
    const path = typeof window !== 'undefined' ? window.location.pathname : '';
    const logoutApi =
      path.startsWith('/dashboard/admin') ? '/api/admin/logout' :
      path.startsWith('/dashboard/medical') ? '/api/practice/logout' :
      path.startsWith('/dashboard/attorney') ? '/api/auth/attorney/logout' :
      path.startsWith('/dashboard/company-admin') ? '/api/auth/internal-user/logout' :
      path.startsWith('/dashboard/internal') ? '/api/auth/internal-user/logout' :
      path.startsWith('/dashboard/provider') ? '/api/auth/external-user/logout' :
      path.startsWith('/dashboard/non-provider') ? '/api/auth/external-user/logout' :
      null;
    if (logoutApi) {
      try { await fetch(logoutApi, { method: 'POST', credentials: 'include' }); } catch {}
    }

    // Sign out of Firebase BEFORE redirecting. The cookie session is already
    // dead, but the persisted Firebase session would otherwise re-hydrate an
    // authenticated user via onAuthStateChanged — causing the login/logout loop.
    try { await signOut(auth); } catch {}
    try { localStorage.clear(); } catch {}
    try { sessionStorage.clear(); } catch {}

    // Hard redirect — avoids stale React state
    window.location.href = '/auth/signin?reason=expired';
  }, []);

  useEffect(() => {
    const originalFetch = window.fetch.bind(window);

    window.fetch = async function (...args: Parameters<typeof fetch>) {
      const response = await originalFetch(...args);

      // Derive the URL string from the first argument
      let url = '';
      if (typeof args[0] === 'string') {
        url = args[0];
      } else if (args[0] instanceof Request) {
        url = args[0].url;
      } else if (args[0] instanceof URL) {
        url = args[0].toString();
      }

      const isApiRoute = url.includes('/api/');
      const isAuthRoute = url.includes('/logout') || url.includes('/login') || url.includes('/verify-session');
      if (response.status === 401 && isApiRoute && !isAuthRoute) {
        handleSessionExpired();
      }

      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, [handleSessionExpired]);

  return null;
}
