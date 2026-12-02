'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';

import { BrandLoader } from '@/components/ui/loader';
export default function DashboardRedirect() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && user) {
      // Check if user has custom claims for medical practice
      const checkUserRole = async () => {
        try {
          // Get the ID token to check custom claims
          const idTokenResult = await user.getIdTokenResult();
          const customClaims = idTokenResult.claims;

          // Check if this is an internal user (provider or non-provider)
          if (customClaims.role === 'internal') {
            // Check if password needs to be changed
            if (customClaims.mustChangePassword) {
              router.replace('/auth/change-password');
              return;
            }
            // Redirect based on internal role
            const internalRole = customClaims.internalRole;
            if (internalRole === 'provider') {
              router.replace('/dashboard/provider');
              return;
            } else if (internalRole === 'non-provider') {
              router.replace('/dashboard/non-provider');
              return;
            }
          }

          // Check if this is an external user (provider or non-provider)
          if (customClaims.role === 'external') {
            // Check if password needs to be changed
            if (customClaims.mustChangePassword) {
              router.replace('/auth/change-password');
              return;
            }
            // Redirect based on external role
            const externalRole = customClaims.externalRole;
            if (externalRole === 'provider') {
              router.replace('/dashboard/provider');
              return;
            } else if (externalRole === 'non-provider') {
              router.replace('/dashboard/non-provider');
              return;
            }
          }

          // Check if this is a medical practice user
          if (customClaims.role === 'practice_admin' || customClaims.role === 'admin') {
            router.replace('/dashboard/medical');
            return;
          }
        } catch (error) {
        }

        // Check if user is super admin
        if (user.isSuperAdmin) {
          router.replace('/dashboard/admin');
          return;
        }

        // Check user profile role
        if (user.profile?.role) {
          switch (user.profile.role) {
            case 'medical':
              router.replace('/dashboard/medical');
              break;
            case 'attorney':
              router.replace('/dashboard/attorney');
              break;
            case 'case_manager':
              router.replace('/dashboard/case-manager');
              break;
            case 'funding':
              router.replace('/dashboard/funding');
              break;
            case 'provider':
              router.replace('/dashboard/provider');
              break;
            case 'non-provider':
              router.replace('/dashboard/non-provider');
              break;
            default:
              // Unknown role - redirect to login with error
              router.replace('/auth/signin?error=unknown_role');
          }
        } else {
          // No role found - redirect to login
          router.replace('/auth/signin?error=no_role');
        }
      };

      checkUserRole();
    } else if (!loading && !user) {
      // Not authenticated, redirect to signin
      router.replace('/auth/signin');
    }
  }, [user, loading, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <BrandLoader label="Redirecting to your dashboard" />
      </div>
    </div>
  );
}