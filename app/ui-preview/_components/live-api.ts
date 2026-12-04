'use client';

// Client helper for the new UI's live mode: calls /api/preview-data/* and turns errors into messages.
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

export class LiveError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function liveFetch<T = any>(path: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/preview-data${path}`, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.assign('/ui-preview/auth/signin?reason=expired');
    throw new LiveError(401, data.error || 'Your session ended.');
  }
  if (!res.ok) throw new LiveError(res.status, data.error || 'Something went wrong. Please try again.');
  return data as T;
}

/**
 * Run a write against the AWS database, show the result, and reload the page's server data.
 * Returns the response, or null when it failed (an error toast is already shown).
 */
export function useLiveAction() {
  const router = useRouter();
  return async function run<T = any>(
    path: string,
    method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body: unknown,
    success?: string | ((r: T) => string),
  ): Promise<T | null> {
    try {
      const r = await liveFetch<T>(path, method, body);
      if (success) toast.success(typeof success === 'function' ? success(r) : success);
      router.refresh();
      return r;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Something went wrong.');
      return null;
    }
  };
}
