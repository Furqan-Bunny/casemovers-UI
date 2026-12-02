'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';

import { BrandLoader } from '@/components/ui/loader';
interface AuthGuardProps {
  children: React.ReactNode;
  requiredRole?: string;
  requiredPermissions?: string[];
}

export function AuthGuard({ 
  children, 
  requiredRole,
  requiredPermissions = []
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, isAuthenticated, hasRole, hasPermission, canAccessRoute } = useAuth();

  useEffect(() => {
    if (!loading) {
      // Redirect to signin if not authenticated
      if (!isAuthenticated) {
        router.push(`/auth/signin?redirect=${encodeURIComponent(pathname)}`);
        return;
      }

      // Check role requirement
      if (requiredRole && !hasRole(requiredRole)) {
        router.push('/unauthorized');
        return;
      }

      // Check permissions
      const hasAllPermissions = requiredPermissions.every(permission => 
        hasPermission(permission)
      );
      
      if (requiredPermissions.length > 0 && !hasAllPermissions) {
        router.push('/unauthorized');
        return;
      }

      // Check route access based on role
      if (!canAccessRoute(pathname)) {
        router.push('/unauthorized');
        return;
      }
    }
  }, [loading, isAuthenticated, pathname, router, requiredRole, requiredPermissions, hasRole, hasPermission, canAccessRoute]);

  // Show loading state while checking authentication
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <BrandLoader />
      </div>
    );
  }

  // Don't render children until authentication is verified
  if (!isAuthenticated || (requiredRole && !hasRole(requiredRole))) {
    return null;
  }

  return <>{children}</>;
}