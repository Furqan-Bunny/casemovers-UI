'use client';

import { useEffect } from 'react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { prefetchAttorneyCases } from '@/lib/prefetch-cases';

export default function AttorneyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Pre-fetch only when sessionStorage already has data (warm revisit).
  // On cold start, let the dashboard page handle the single API call to avoid duplicates.
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem('attorney_dashboard_cases');
      if (cached) {
        prefetchAttorneyCases();
      }
    } catch {}
  }, []);

  return (
    <AuthGuard requiredRole="attorney">
      {children}
    </AuthGuard>
  );
}
