'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/auth-context';
import { UserProfile } from '@/lib/firebase';

import { BrandLoader } from '@/components/ui/loader';
interface RoleGuardProps {
  children: React.ReactNode;
  allowedRoles: UserProfile['role'][];
  redirectTo?: string;
}

export function RoleGuard({ children, allowedRoles, redirectTo = '/unauthorized' }: RoleGuardProps) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading) {
      if (!user) {
        router.push('/auth/signin');
      } else if (user.profile && !allowedRoles.includes(user.profile.role)) {
        router.push(redirectTo);
      }
    }
  }, [user, loading, allowedRoles, redirectTo, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <BrandLoader />
      </div>
    );
  }

  if (!user || (user.profile && !allowedRoles.includes(user.profile.role))) {
    return null;
  }

  return <>{children}</>;
}