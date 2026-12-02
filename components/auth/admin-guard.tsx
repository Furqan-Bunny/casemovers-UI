'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AdminAuthService } from '@/lib/admin-auth';
import {
  pageRequiredPerm,
  hasAdminPerm,
  firstAllowedAdminPath,
  ADMIN_MANAGE_PATH,
} from '@/lib/admin-permissions';

import { BrandLoader } from '@/components/ui/loader';
interface AdminGuardProps {
  children: React.ReactNode;
  requiredPermissions?: string[];
}

export function AdminGuard({ children, requiredPermissions = [] }: AdminGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);

  // Enforce that the current admin may open `pathname`. Returns true if allowed;
  // otherwise redirects (to their first allowed page, or /unauthorized) and
  // returns false. Uses in-memory admin info — no network call.
  const enforcePageAccess = (): boolean => {
    const admin = AdminAuthService.getAdmin();
    const role = admin?.role;
    const permissions = admin?.permissions;

    // super_admin (primary) always has full access.
    if (role === 'super_admin' || (permissions && permissions.includes('all'))) return true;

    // Manage Admins is reserved for the super_admin.
    if (pathname === ADMIN_MANAGE_PATH || pathname.startsWith(ADMIN_MANAGE_PATH + '/')) {
      router.replace(firstAllowedAdminPath(permissions) || '/unauthorized');
      return false;
    }

    const requiredKey = pageRequiredPerm(pathname);
    if (requiredKey && !hasAdminPerm(permissions, requiredKey)) {
      router.replace(firstAllowedAdminPath(permissions) || '/unauthorized');
      return false;
    }
    return true;
  };

  const checkAuth = async () => {
    try {
      // Verify session with backend (will check cookie automatically)
      const result = await AdminAuthService.verifySession();

      if (!result.valid) {
        router.push('/auth/signin');
        return;
      }

      // Check explicit permissions if the page passed any
      if (requiredPermissions.length > 0) {
        const hasAllPermissions = requiredPermissions.every(permission =>
          AdminAuthService.hasPermission(permission)
        );

        if (!hasAllPermissions) {
          router.push('/unauthorized');
          return;
        }
      }

      // Enforce per-admin page access for the current route
      if (!enforcePageAccess()) return;

      setIsAuthorized(true);
    } catch (error) {
      router.push('/auth/signin');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-check page access on client-side navigation between admin pages (the
  // layout/guard is not remounted, so a Link/router nav would otherwise skip the
  // check). Uses cached admin info — no extra network request.
  useEffect(() => {
    if (isAuthorized) enforcePageAccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <BrandLoader />
      </div>
    );
  }

  if (!isAuthorized) {
    return null;
  }

  return <>{children}</>;
}
