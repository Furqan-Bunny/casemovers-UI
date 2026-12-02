'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { auth } from '@/lib/firebase';
import { signOut } from 'firebase/auth';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes — matches server INACTIVITY_TIMEOUT_MS
const WARNING_MS = 13 * 60 * 1000; // Show warning at 13 min (2 min before timeout)
const COUNTDOWN_SEC = Math.ceil((IDLE_TIMEOUT_MS - WARNING_MS) / 1000);

function getLogoutUrl(): string {
  return '/auth/signin';
}

function getLogoutApi(pathname: string): string {
  if (pathname.startsWith('/dashboard/admin')) return '/api/admin/logout';
  if (pathname.startsWith('/dashboard/medical')) return '/api/practice/logout';
  if (pathname.startsWith('/dashboard/attorney')) return '/api/auth/attorney/logout';
  if (pathname.startsWith('/dashboard/company-admin')) return '/api/auth/internal-user/logout';
  if (pathname.startsWith('/dashboard/internal')) return '/api/auth/internal-user/logout';
  if (pathname.startsWith('/dashboard/provider')) return '/api/auth/external-user/logout';
  if (pathname.startsWith('/dashboard/non-provider')) return '/api/auth/external-user/logout';
  return '/api/auth/external-user/logout';
}

export function IdleDetector() {
  const [showWarning, setShowWarning] = useState(false);
  const [countdown, setCountdown] = useState(COUNTDOWN_SEC);
  const showWarningRef = useRef(false);
  const warningTimerRef = useRef<NodeJS.Timeout | null>(null);
  const logoutTimerRef = useRef<NodeJS.Timeout | null>(null);
  const countdownRef = useRef<NodeJS.Timeout | null>(null);
  const lastHeartbeatRef = useRef(0);
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const performLogout = useCallback(async () => {
    try {
      await fetch(getLogoutApi(pathnameRef.current), { method: 'POST' });
    } catch {}
    // Sign out of Firebase too — otherwise the persisted Firebase session
    // (IndexedDB) keeps re-hydrating a "logged-in" user via onAuthStateChanged,
    // producing the login/logout loop after the cookie session is invalidated.
    try { await signOut(auth); } catch {}
    localStorage.clear();
    sessionStorage.clear();
    router.push(getLogoutUrl() + '?reason=idle');
  }, [router]);

  const clearAllTimers = useCallback(() => {
    if (warningTimerRef.current) clearTimeout(warningTimerRef.current);
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
  }, []);

  const resetTimers = useCallback(() => {
    showWarningRef.current = false;
    setShowWarning(false);
    clearAllTimers();

    warningTimerRef.current = setTimeout(() => {
      showWarningRef.current = true;
      setShowWarning(true);
      setCountdown(COUNTDOWN_SEC);
      countdownRef.current = setInterval(() => {
        setCountdown(prev => {
          if (prev <= 1) {
            if (countdownRef.current) clearInterval(countdownRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }, WARNING_MS);

    logoutTimerRef.current = setTimeout(() => {
      performLogout();
    }, IDLE_TIMEOUT_MS);
  }, [clearAllTimers, performLogout]);

  const handleStayLoggedIn = useCallback(() => {
    resetTimers();
    fetch('/api/auth/heartbeat', { method: 'POST' }).catch(() => {});
  }, [resetTimers]);

  useEffect(() => {
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];

    const onActivity = () => {
      // Once warning shows, user must click the button
      if (!showWarningRef.current) {
        resetTimers();
        // Keep the SERVER session's lastActivityAt in sync with genuine client
        // activity (throttled to once/min) so an actively-working user isn't
        // silently idled out server-side while the client still looks logged in.
        const now = Date.now();
        if (now - lastHeartbeatRef.current > 60_000) {
          lastHeartbeatRef.current = now;
          fetch('/api/auth/heartbeat', { method: 'POST' }).catch(() => {});
          // Broadcast activity to this app's OTHER tabs (e.g. the admin tab while
          // the user is working in a Live Preview tab). A user active in ANY tab
          // must not be idled out of the others. Storage events fire only in other
          // tabs, so this never loops back into the current one.
          try { localStorage.setItem('cm-last-activity', String(now)); } catch {}
        }
      }
    };

    // Another tab reported activity — treat it as our own so this tab does not
    // idle out (and dismiss the warning modal if it is showing). This is what
    // keeps the admin tab alive while the admin works inside a preview tab.
    const onCrossTabActivity = (e: StorageEvent) => {
      if (e.key === 'cm-last-activity' && e.newValue) {
        resetTimers();
      }
    };

    events.forEach(e => window.addEventListener(e, onActivity, { passive: true }));
    window.addEventListener('storage', onCrossTabActivity);
    resetTimers();

    return () => {
      events.forEach(e => window.removeEventListener(e, onActivity));
      window.removeEventListener('storage', onCrossTabActivity);
      clearAllTimers();
    };
  }, [resetTimers, clearAllTimers]);

  // Rendered as a Radix AlertDialog (not a plain fixed div) so it joins Radix's
  // modal layer stack. An open Radix Dialog/Sheet/Drawer sets
  // `pointer-events: none` on <body> and traps focus inside itself, which made a
  // plain overlay unclickable whenever another modal was open underneath. As the
  // top-most layer this dialog gets pointer events + focus, and clicking it does
  // not count as an "outside click" that would dismiss the modal below.
  return (
    <AlertDialogPrimitive.Root open={showWarning}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[9999] bg-black/50" />
        <AlertDialogPrimitive.Content
          onEscapeKeyDown={e => e.preventDefault()}
          className="fixed inset-0 z-[9999] flex items-center justify-center focus:outline-none"
        >
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md mx-4">
            <AlertDialogPrimitive.Title className="text-lg font-semibold text-gray-900 mb-2">
              Session Timeout Warning
            </AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description className="text-gray-600 mb-4">
              Your session will expire due to inactivity in{' '}
              <span className="font-bold text-red-600">{countdown} seconds</span>.
            </AlertDialogPrimitive.Description>
            <div className="flex gap-3">
              {/* Cancel = the safe action; Radix auto-focuses it on open */}
              <AlertDialogPrimitive.Cancel
                onClick={handleStayLoggedIn}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 font-medium"
              >
                Stay Logged In
              </AlertDialogPrimitive.Cancel>
              <button
                onClick={performLogout}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 font-medium"
              >
                Log Out Now
              </button>
            </div>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
