/**
 * CSRF protection utilities for frontend fetch calls.
 * Reads the csrf-token cookie (set during login) and injects it
 * as the x-csrf-token header so the middleware can validate it.
 */

export function getCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export function csrfHeaders(
  additionalHeaders?: Record<string, string>
): Record<string, string> {
  return {
    ...additionalHeaders,
    'x-csrf-token': getCsrfToken(),
  };
}
