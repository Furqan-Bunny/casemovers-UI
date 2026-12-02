'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth, getUserProfile, UserProfile } from '@/lib/firebase';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';

interface UserRole {
  type: 'case_manager' | 'attorney' | 'medical' | 'funding' | 'super_admin' | 'provider' | 'non-provider' | 'company_admin';
  permissions: string[];
}

interface AuthUser extends User {
  profile?: UserProfile;
  isSuperAdmin?: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  signOutUser: () => Promise<void>;
  updateUserProfile: (data: Partial<AuthUser>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    let isMounted = true;
    let sessionCheckComplete = false;

    // First check for existing sessions (admin, practice, or external user)
    const checkExistingSessions = async () => {
      try {
        // Read-only preview (admin impersonation): the preview tab shares the
        // admin's browser cookies, so the admin-session is still present. Without
        // this guard auth-context would resolve the admin (super_admin) instead of
        // the previewed user, and role-gated dashboards (e.g. /dashboard/medical)
        // would deny access with /unauthorized. The preview-user cookie is
        // JS-readable and only exists during a preview; the admin's own management
        // tab stays on /dashboard/admin and must keep its admin session.
        const isPreview = typeof document !== 'undefined' &&
          document.cookie.split('; ').some(c => c.startsWith('preview-user='));
        const onAdminRoute = typeof window !== 'undefined' &&
          window.location.pathname.startsWith('/dashboard/admin');
        const skipAdminSession = isPreview && !onAdminRoute;

        // Check for admin session
        const adminResponse = skipAdminSession
          ? null
          : await fetch('/api/admin/verify-session', {
              method: 'GET',
              credentials: 'include'
            });

        if (adminResponse && adminResponse.ok) {
          const data = await adminResponse.json();
          if (data.valid && data.admin) {
            // Admin session is valid
            const authUser: AuthUser = {
              uid: `admin-${data.admin.email}`,
              email: data.admin.email,
              displayName: data.admin.displayName || 'Administrator',
              isSuperAdmin: true,
              profile: {
                uid: `admin-${data.admin.email}`,
                email: data.admin.email,
                displayName: data.admin.displayName || 'Administrator',
                role: 'super_admin' as any,
                organization: 'CaseMovers',
                has2FA: false,
                createdAt: new Date(),
                updatedAt: new Date()
              }
            } as AuthUser;
            setUser(authUser);
            setLoading(false);
            sessionCheckComplete = true;
            return true;
          }
        }

        // Check for medical practice session
        const practiceResponse = await fetch('/api/practice/verify-session', {
          method: 'GET',
          credentials: 'include'
        });

        if (practiceResponse.ok) {
          const data = await practiceResponse.json();
          if (data.valid && data.practice) {
            // Practice session is valid
            const authUser: AuthUser = {
              uid: data.practice.clientId,
              email: data.practice.email,
              displayName: data.practice.displayName || data.practice.practiceName,
              profile: {
                uid: data.practice.clientId,
                email: data.practice.email,
                displayName: data.practice.displayName || data.practice.practiceName,
                role: 'medical' as const,
                organization: data.practice.practiceName || 'Medical Practice',
                has2FA: false,
                createdAt: new Date(),
                updatedAt: new Date(),
                clientId: data.practice.clientId
              }
            } as AuthUser;
            setUser(authUser);
            setLoading(false);
            sessionCheckComplete = true;
            return true;
          }
        }

        // Check for internal user session
        const internalResponse = await fetch('/api/auth/internal-user/verify-session', {
          method: 'GET',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' }
        });

        if (internalResponse.ok) {
          const data = await internalResponse.json();
          if (data.valid && data.user) {
            // Internal user session is valid, set user data
            const authUser: AuthUser = {
              uid: data.user.userId || `internal-${data.user.email}`,
              email: data.user.email,
              displayName: data.user.name || data.user.displayName,
              profile: {
                uid: data.user.userId || `internal-${data.user.email}`,
                email: data.user.email,
                displayName: data.user.name || data.user.displayName,
                role: 'internal_user' as any,
                internalRole: data.user.role,
                organization: data.user.clientName || 'Medical Practice',
                has2FA: false,
                createdAt: new Date(),
                updatedAt: new Date(),
                clientId: data.user.clientId,
                isMedicalPracticeAdmin: data.user.isMedicalPracticeAdmin || false
              }
            } as AuthUser;

            setUser(authUser);
            setLoading(false);
            sessionCheckComplete = true;
            return true;
          }
        }

        // Check for external user session
        const externalResponse = await fetch('/api/auth/external-user/verify-session', {
          method: 'GET',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' }
        });

        if (externalResponse.ok) {
          const data = await externalResponse.json();
          if (data.valid && data.user) {
            // External user session is valid, set user data
            const authUser: AuthUser = {
              uid: data.user.userId,
              email: data.user.email,
              displayName: data.user.displayName || data.user.name,
              profile: {
                uid: data.user.userId,
                email: data.user.email,
                displayName: data.user.displayName || data.user.name,
                role: data.user.role as any,
                organization: data.user.role === 'company_admin' ? data.user.companyName : (data.user.clientName || 'Medical Practice'),
                has2FA: false,
                createdAt: new Date(),
                updatedAt: new Date(),
                clientId: data.user.clientId
              }
            } as AuthUser;

            // Add company-specific fields for company admin
            if (data.user.role === 'company_admin') {
              (authUser as any).companyId = data.user.companyId;
              (authUser as any).companyName = data.user.companyName;
              (authUser as any).companyDomain = data.user.companyDomain;
              (authUser as any).isCompanyAdmin = data.user.isCompanyAdmin;
            }

            setUser(authUser);
            setLoading(false);
            sessionCheckComplete = true;
            return true;
          }
        }

        sessionCheckComplete = true;
        return false;
      } catch (error) {
        console.error('Session check error:', error);
        sessionCheckComplete = true;
        return false;
      }
    };

    // Initialize auth check
    const initializeAuth = async () => {
      const hasSession = await checkExistingSessions();

      // Only proceed with Firebase auth check if no session was found
      if (!hasSession && isMounted) {
        // Set up Firebase auth listener
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          if (firebaseUser) {
            try {
              // Get the ID token to check custom claims
              const idTokenResult = await firebaseUser.getIdTokenResult();
              const customClaims = idTokenResult.claims;

              // Check if this is an external user (provider, non-provider, company_admin, or attorney)
              if (customClaims.role === 'external') {
                // This is an external user. Map the externalRole claim faithfully —
                // collapsing everything except 'provider' to 'non-provider' would
                // mis-route a company_admin (externalRole === 'company_admin') and
                // surface an empty/wrong dashboard.
                const externalRole =
                  customClaims.externalRole === 'provider' ? 'provider' :
                  customClaims.externalRole === 'company_admin' ? 'company_admin' :
                  customClaims.externalRole === 'attorney' ? 'attorney' :
                  'non-provider';
                const authUser: AuthUser = {
                  ...firebaseUser,
                  profile: {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email || '',
                    displayName: firebaseUser.displayName || 'External User',
                    role: externalRole as any,
                    organization: customClaims.clientName || 'Medical Practice',
                    has2FA: false,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    mustChangePassword: customClaims.mustChangePassword || false,
                    clientId: customClaims.clientId
                  }
                };
                setUser(authUser);
              } else if (customClaims.role === 'admin' || customClaims.role === 'practice_admin') {
                // This is a medical practice user
                const authUser: AuthUser = {
                  ...firebaseUser,
                  profile: {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email || '',
                    displayName: firebaseUser.displayName || 'Medical Practice',
                    role: 'medical' as const,
                    organization: firebaseUser.displayName || 'Medical Practice',
                    has2FA: false,
                    createdAt: new Date(),
                    updatedAt: new Date()
                  }
                };
                setUser(authUser);
              } else {
                // Regular user - fetch profile from Firestore
                const profileResult = await getUserProfile(firebaseUser.uid);

                if (profileResult.success && profileResult.data) {
                  const authUser: AuthUser = {
                    ...firebaseUser,
                    profile: profileResult.data
                  };
                  setUser(authUser);
                } else {
                  // If profile doesn't exist, just set Firebase user
                  setUser(firebaseUser as AuthUser);
                }
              }
            } catch (error) {
              if (process.env.NODE_ENV === 'development') {
              }
              setUser(firebaseUser as AuthUser);
            }
          } else {
            setUser(null);
          }
          setLoading(false);
        });

        return unsubscribe;
      }

      return () => {};
    };

    // Start auth initialization
    let unsubscribe: (() => void) | undefined;
    initializeAuth().then((cleanup) => {
      unsubscribe = cleanup;
    });

    return () => {
      isMounted = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  const signOutUser = async () => {
    try {
      // Determine which type of user is logged in and only logout from that session
      if (user) {
        // Check if it's an admin user
        if (user.isSuperAdmin || user.profile?.role === 'super_admin') {
          try {
            await fetch('/api/admin/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include'
            });
          } catch (adminLogoutError) {
            if (process.env.NODE_ENV === 'development') {
              console.error('Admin logout error:', adminLogoutError);
            }
          }
        }
        // Check if it's a medical practice user. A "medical" role can come from EITHER a
        // direct practice login (practice-session cookie) OR a promoted internal user with
        // isMedicalPracticeAdmin (internal-user-session cookie). Clear BOTH so the promoted
        // admin doesn't get auto-logged-back-in from a lingering internal-user-session.
        else if (user.profile?.role === 'medical') {
          try {
            await Promise.all([
              fetch('/api/practice/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
              }),
              fetch('/api/auth/internal-user/logout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
              })
            ]);
          } catch (practiceLogoutError) {
            if (process.env.NODE_ENV === 'development') {
              console.error('Practice logout error:', practiceLogoutError);
            }
          }
        }
        // Check if it's an attorney
        else if (user.profile?.role === 'attorney') {
          try {
            await fetch('/api/auth/attorney/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include'
            });
          } catch (attorneyLogoutError) {
            if (process.env.NODE_ENV === 'development') {
              console.error('Attorney logout error:', attorneyLogoutError);
            }
          }
        }
        // Check if it's an external user (provider, non-provider, or company_admin)
        else if (user.profile?.role === 'provider' || user.profile?.role === 'non-provider' || user.profile?.role === 'company_admin') {
          try {
            await fetch('/api/auth/external-user/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include'
            });
          } catch (externalLogoutError) {
            if (process.env.NODE_ENV === 'development') {
              console.error('External user logout error:', externalLogoutError);
            }
          }
        }
        // Check if it's an internal user
        else if (user.profile?.role === 'internal_user') {
          try {
            await fetch('/api/auth/internal-user/logout', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include'
            });
          } catch (internalLogoutError) {
            if (process.env.NODE_ENV === 'development') {
              console.error('Internal user logout error:', internalLogoutError);
            }
          }
        }
      }

      // Then sign out from Firebase (if applicable)
      if (auth.currentUser) {
        await signOut(auth);
      }
      
      // Clear all browser storage on logout (H-5 fix)
      localStorage.clear();
      sessionStorage.clear();

      // Broadcast logout event to extension (if installed)
      if (typeof window !== 'undefined') {
        window.postMessage({
          type: 'CASEMOVER_SSO_LOGOUT',
          timestamp: Date.now()
        }, window.location.origin);

        // Also notify extension directly via chrome API
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          try {
            chrome.runtime.sendMessage({
              action: 'PORTAL_LOGOUT',
              timestamp: Date.now()
            }, function(response) {
              if (chrome.runtime.lastError) {
                console.log('[Auth] Extension not responding to logout');
              } else {
                console.log('[Auth] Extension logout successful');
              }
            });
          } catch (e) {
            console.log('[Auth] Could not notify extension of logout');
          }
        }
      }

      router.push('/auth/signin');
    } catch (error) {
      if (process.env.NODE_ENV === 'development') {
      }
    }
  };

  const updateUserProfile = async (data: Partial<AuthUser>) => {
    // TODO: Update user profile in Firestore
    if (user) {
      setUser({ ...user, ...data });
    }
  };

  const value = {
    user,
    loading,
    signOutUser,
    updateUserProfile
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}