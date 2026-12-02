'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Shield, Lock, Mail, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { PhoneNumberInput } from '@/components/ui/phone-input';
import { OTPFormInput } from '@/components/ui/otp-input';
import { signInWithEmail, getUserProfile, auth } from '@/lib/firebase';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';

export default function SignIn() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [trustDevice, setTrustDevice] = useState(true);
  const [step, setStep] = useState<'credentials' | 'phone-2fa' | 'otp-2fa' | 'mfa-verify'>('credentials');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [mfaSessionId, setMfaSessionId] = useState('');
  const [mfaUserType, setMfaUserType] = useState('');
  const [mfaPreAuthToken, setMfaPreAuthToken] = useState('');
  // Start at 0 on both server and client, then restore any persisted cooldown
  // after mount — reading localStorage in the initializer makes the first client
  // render differ from the server HTML and breaks hydration.
  const [rateLimitedUntil, setRateLimitedUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('rateLimitedUntil');
      if (stored) {
        const val = parseInt(stored, 10);
        if (val > Date.now()) {
          setRateLimitedUntil(val);
        } else {
          localStorage.removeItem('rateLimitedUntil');
        }
      }
    } catch {}
  }, []);
  // Note: Phone number for MFA is looked up server-side to avoid leaking it to the client

  // Cooldown countdown timer
  useEffect(() => {
    if (rateLimitedUntil <= Date.now()) {
      setCooldownSeconds(0);
      localStorage.removeItem('rateLimitedUntil');
      return;
    }
    // Persist to localStorage so refresh doesn't lose countdown
    localStorage.setItem('rateLimitedUntil', String(rateLimitedUntil));
    const tick = () => {
      const remaining = Math.ceil((rateLimitedUntil - Date.now()) / 1000);
      if (remaining <= 0) {
        setCooldownSeconds(0);
        setRateLimitedUntil(0);
        setError('');
        localStorage.removeItem('rateLimitedUntil');
      } else {
        setCooldownSeconds(remaining);
        const minutes = Math.ceil(remaining / 60);
        setError(`Too many login attempts. Please try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [rateLimitedUntil]);

  // Show toast if redirected due to session expiry
  useEffect(() => {
    const reason = searchParams.get('reason');
    if (reason === 'idle') {
      toast.error('Your session expired due to inactivity. Please sign in again.');
    } else if (reason === 'expired') {
      toast.error('Your session has expired. Please sign in again.');
    }
  }, [searchParams]);

  // Helper function to notify extension about login
  const notifyExtensionLogin = (userData: any) => {
    try {
      // Check if extension is installed by looking for the extension ID in the page
      if (typeof window !== 'undefined' && window.chrome && window.chrome.runtime) {
        // Send message to extension for SSO
        const extensionId = 'YOUR_EXTENSION_ID_HERE'; // This will be dynamic
        
        // Try to communicate with extension via postMessage
        window.postMessage({
          type: 'CASEMOVER_SSO_LOGIN',
          data: {
            user: userData,
            timestamp: Date.now()
          }
        }, window.location.origin);
        
        // SSO login notification sent to extension
      }
    } catch (error) {
      // Extension SSO notification failed (extension may not be installed)
    }
  };

  useEffect(() => {
    let hasRedirected = false;

    // If we were sent here BECAUSE a session just expired / idled out, do NOT
    // auto-redirect back to a dashboard. The server session can briefly still look
    // "valid" to verify-session (e.g. its lastActivityAt was just refreshed) while a
    // data route still 401s — bouncing back to the dashboard then immediately bounces
    // back here, producing an infinite signin<->dashboard loop. When arriving with an
    // expiry reason, always show the login form so the user re-authenticates cleanly.
    const expiryReason = searchParams.get('reason');
    if (expiryReason === 'expired' || expiryReason === 'idle') {
      return;
    }

    // Check if already authenticated (from SSO or existing session)
    const checkAuth = async () => {
      if (hasRedirected) return;

      try {
        // Check for admin session
        const adminResponse = await fetch('/api/admin/verify-session', {
          method: 'GET',
          credentials: 'include'
        });

        if (adminResponse.ok) {
          const data = await adminResponse.json();
          if (data.valid) {
            // Admin is logged in, redirect to dashboard
            router.push('/dashboard/admin');
            return;
          }
        }

        // Check for medical practice session
        const practiceResponse = await fetch('/api/practice/verify-session', {
          method: 'GET',
          credentials: 'include'
        });

        if (practiceResponse.ok) {
          const data = await practiceResponse.json();
          if (data.valid) {
            // Medical practice is logged in - check if password change is required
            if (data.mustChangePassword) {
              router.push('/auth/change-password');
            } else {
              router.push('/dashboard/medical');
            }
            return;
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
          if (data.valid) {
            // Internal users always go to /dashboard/internal
            router.push('/dashboard/internal');
            return;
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
          if (data.valid) {
            // External user is logged in, redirect based on role
            const role = data.user?.role || data.user?.externalRole;
            if (role === 'company_admin') {
              router.push('/dashboard/company-admin');
            } else if (role === 'attorney') {
              router.push('/dashboard/attorney');
            } else if (role === 'provider') {
              router.push('/dashboard/provider');
            } else if (role === 'non-provider') {
              router.push('/dashboard/non-provider');
            }
            return;
          }
        }

        // Check for Firebase auth
        const unsubscribe = auth.onAuthStateChanged(async (user) => {
          if (user) {
            // User is logged in
            const profileResult = await getUserProfile(user.uid);
            if (profileResult.profile) {
              // Redirect based on user type
              if (profileResult.profile.practiceId) {
                router.push('/dashboard/medical');
              } else if (profileResult.profile.role === 'attorney') {
                router.push('/dashboard/attorney');
              } else if (profileResult.profile.role === 'case_manager') {
                router.push('/dashboard/case-manager');
              } else if (profileResult.profile.role === 'funding') {
                router.push('/dashboard/funding');
              } else {
                // Unknown role - stay on login
              }
            } else {
              // Check if it's a Medical Practice user (they might not have a profile in users collection)
              // For now, stay on login if no profile found
            }
          }
        });
        
        return () => unsubscribe();
      } catch (error) {
      }
    };
    
    checkAuth();
  }, [router, searchParams]);

  // Handle rate-limited (429) responses
  const handleRateLimited = (response: Response) => {
    const retryAfter = parseInt(response.headers.get('Retry-After') || '900', 10);
    setRateLimitedUntil(Date.now() + retryAfter * 1000);
    const minutes = Math.ceil(retryAfter / 60);
    const msg = `Too many login attempts. Please try again in ${minutes} minute${minutes > 1 ? 's' : ''}.`;
    setError(msg);
    toast.error(msg);
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter email and password');
      return;
    }

    if (cooldownSeconds > 0) {
      toast.error(`Please wait ${cooldownSeconds} seconds before trying again.`);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // First, detect user type
      const typeResponse = await fetch('/api/auth/check-user-type', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });

      if (typeResponse.status === 429) {
        handleRateLimited(typeResponse);
        setIsLoading(false);
        return;
      }

      if (!typeResponse.ok) {
        setError('Failed to verify user');
        setIsLoading(false);
        return;
      }

      const typeData = await typeResponse.json();

      // If user doesn't exist (userType 'regular' means not found)
      if (typeData.userType === 'regular' || typeData.userType === 'none') {
        setError('Invalid email or password');
        toast.error('Invalid email or password');
        setIsLoading(false);
        return;
      }

      // Now login based on user type
      switch (typeData.userType) {
        case 'admin': {
          const response = await fetch('/api/admin/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password })
          });

          const data = await response.json();

          if (response.ok && data.success) {
            // Check if MFA is required
            if (data.requiresMfa) {
              setMfaUserType(data.userType);
              setPhoneNumber(data.mfaPhone);
              setMfaPreAuthToken(data.mfaPreAuthToken);

              // Send OTP via Twilio (phone looked up server-side)
              try {
                const otpResponse = await fetch('/api/auth/mfa/send-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    userType: 'admin',
                    mfaPreAuthToken: data.mfaPreAuthToken
                  })
                });

                if (otpResponse.ok) {
                  const otpData = await otpResponse.json();
                  setMfaSessionId(otpData.mfaSessionId);
                  setStep('mfa-verify');
                  toast.info('Verification code sent to your phone');
                } else {
                  const otpError = await otpResponse.json();
                  setError(otpError.error || 'Failed to send verification code');
                  toast.error(otpError.error || 'Failed to send verification code');
                }
              } catch (otpErr: any) {
                setError('Failed to send verification code');
                toast.error('Failed to send verification code');
              }
              setIsLoading(false);
              return;
            }

            notifyExtensionLogin({
              email: email,
              role: 'admin',
              isAdmin: true
            });

            toast.success('Welcome back, Admin!');

            setTimeout(() => {
              window.location.href = '/dashboard/admin';
            }, 100);
          } else if (response.status === 429) {
            handleRateLimited(response);
          } else {
            setError(data.error || 'Invalid email or password');
            toast.error(data.error || 'Invalid email or password');
          }
          break;
        }

        case 'internal': {
          const response = await fetch('/api/auth/internal-user/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password })
          });

          if (response.ok) {
            const data = await response.json();

            // Check if MFA is required
            if (data.requiresMfa) {
              setMfaUserType(data.userType);
              setPhoneNumber(data.mfaPhone);
              setMfaPreAuthToken(data.mfaPreAuthToken);

              // Send OTP via Twilio (phone looked up server-side)
              try {
                const otpResponse = await fetch('/api/auth/mfa/send-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    userType: 'internal',
                    mfaPreAuthToken: data.mfaPreAuthToken
                  })
                });

                if (otpResponse.ok) {
                  const otpData = await otpResponse.json();
                  setMfaSessionId(otpData.mfaSessionId);
                  setStep('mfa-verify');
                  toast.info('Verification code sent to your phone');
                } else {
                  const otpError = await otpResponse.json();
                  setError(otpError.error || 'Failed to send verification code');
                  toast.error(otpError.error || 'Failed to send verification code');
                }
              } catch (otpErr: any) {
                setError('Failed to send verification code');
                toast.error('Failed to send verification code');
              }
              setIsLoading(false);
              return;
            }

            const { signInWithCustomToken } = await import('firebase/auth');
            await signInWithCustomToken(auth, data.token);

            notifyExtensionLogin({
              email: email,
              role: data.user.role,
              clientName: data.user.clientName
            });

            if (data.mustChangePassword) {
              toast.info('Please change your password to continue');
              window.location.href = '/auth/change-password';
            } else {
              toast.success('Welcome back!');
              setTimeout(() => {
                window.location.href = data.redirectTo || '/dashboard/internal';
              }, 100);
            }
          } else if (response.status === 429) {
            handleRateLimited(response);
          } else {
            const data = await response.json();
            setError(data.error || 'Invalid email or password');
            toast.error(data.error || 'Invalid email or password');
          }
          break;
        }

        case 'attorney':
        case 'external': {
          const response = await fetch('/api/auth/external-user/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password })
          });

          if (response.ok) {
            const data = await response.json();

            // Check if MFA is required
            if (data.requiresMfa) {
              setMfaUserType(data.userType);
              setPhoneNumber(data.mfaPhone); // Masked for display
              setMfaPreAuthToken(data.mfaPreAuthToken);

              // Send OTP via Twilio (phone looked up server-side)
              try {
                const otpResponse = await fetch('/api/auth/mfa/send-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    userType: data.userType || 'external',
                    mfaPreAuthToken: data.mfaPreAuthToken
                  })
                });

                if (otpResponse.ok) {
                  const otpData = await otpResponse.json();
                  setMfaSessionId(otpData.mfaSessionId);
                  setStep('mfa-verify');
                  toast.info('Verification code sent to your phone');
                } else {
                  const otpError = await otpResponse.json();
                  setError(otpError.error || 'Failed to send verification code');
                  toast.error(otpError.error || 'Failed to send verification code');
                }
              } catch (otpErr: any) {
                setError('Failed to send verification code');
                toast.error('Failed to send verification code');
              }
              setIsLoading(false);
              return;
            }

            const { signInWithCustomToken } = await import('firebase/auth');
            await signInWithCustomToken(auth, data.token);

            notifyExtensionLogin({
              email: email,
              role: data.user.role,
              clientName: data.user.clientName
            });

            if (data.mustChangePassword) {
              toast.info('Please change your password to continue');
              window.location.href = '/auth/change-password';
            } else {
              toast.success('Welcome back!');
              setTimeout(() => {
                window.location.href = data.redirectTo || `/dashboard/${data.user.role}`;
              }, 100);
            }
          } else if (response.status === 429) {
            handleRateLimited(response);
          } else {
            const data = await response.json();
            setError(data.error || 'Invalid email or password');
            toast.error(data.error || 'Invalid email or password');
          }
          break;
        }

        case 'medical_practice': {
          const response = await fetch('/api/auth/practice/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password })
          });

          if (response.ok) {
            const data = await response.json();

            // Check if MFA is required
            if (data.requiresMfa) {
              setMfaUserType(data.userType);
              setPhoneNumber(data.mfaPhone);
              setMfaPreAuthToken(data.mfaPreAuthToken);

              // Send OTP via Twilio (phone looked up server-side)
              try {
                const otpResponse = await fetch('/api/auth/mfa/send-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email,
                    userType: 'medical_practice',
                    mfaPreAuthToken: data.mfaPreAuthToken
                  })
                });

                if (otpResponse.ok) {
                  const otpData = await otpResponse.json();
                  setMfaSessionId(otpData.mfaSessionId);
                  setStep('mfa-verify');
                  toast.info('Verification code sent to your phone');
                } else {
                  const otpError = await otpResponse.json();
                  setError(otpError.error || 'Failed to send verification code');
                  toast.error(otpError.error || 'Failed to send verification code');
                }
              } catch (otpErr: any) {
                setError('Failed to send verification code');
                toast.error('Failed to send verification code');
              }
              setIsLoading(false);
              return;
            }

            // Check password change requirement BEFORE signing in with Firebase
            // to prevent auth state listeners from racing with the redirect
            const needsPasswordChange = data.requiresPasswordChange === true;

            const { signInWithCustomToken } = await import('firebase/auth');
            await signInWithCustomToken(auth, data.token);

            notifyExtensionLogin({
              email: email,
              role: 'medical_practice',
              clientName: data.user.practiceName
            });

            if (needsPasswordChange) {
              window.location.href = '/auth/change-password';
            } else {
              toast.success('Welcome back!');
              setTimeout(() => {
                window.location.href = data.redirectTo || '/dashboard/medical';
              }, 100);
            }
          } else if (response.status === 429) {
            handleRateLimited(response);
          } else {
            const data = await response.json();
            setError(data.error || 'Invalid email or password');
            toast.error(data.error || 'Invalid email or password');
          }
          break;
        }

        case 'regular':
        default: {
          // Regular Firebase login
          const result = await signInWithEmail(email, password);

          if (result.success && result.user) {
            setCurrentUser(result.user);

            // Fetch user profile from Firestore
            const profileResult = await getUserProfile(result.user.uid);

            if (profileResult.success && profileResult.data) {
              const userProfile = profileResult.data;

              // Check if user has 2FA enabled
              if (userProfile.has2FA && userProfile.phoneNumber) {
                setPhoneNumber(userProfile.phoneNumber);
                setStep('phone-2fa');
                toast.info('Please complete two-factor authentication');
              } else {
                // No 2FA, proceed to dashboard based on role
                toast.success('Welcome back!');
                switch (userProfile.role) {
                  case 'attorney':
                    router.push('/dashboard/attorney');
                    break;
                  case 'medical':
                    router.push('/dashboard/medical');
                    break;
                  case 'case_manager':
                    router.push('/dashboard/case-manager');
                    break;
                  case 'funding':
                    router.push('/dashboard/funding');
                    break;
                  default:
                    // Unknown role - redirect to dashboard for auto-detection
                    router.push('/dashboard');
                }
              }
            } else {
              // If profile fetch fails, redirect to dashboard for auto-detection
              router.push('/dashboard');
            }
          } else {
            setError(result.error || 'Invalid email or password');
            toast.error('Invalid email or password');
          }
          break;
        }
      }
    } catch (error) {
      console.error('Login error:', error);
      setError('An error occurred during login');
      toast.error('An error occurred during login');
    }

    setIsLoading(false);
  };

  const handleSend2FAOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || phoneNumber.length < 10) {
      setError('Please enter a valid phone number');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const otpResponse = await fetch('/api/auth/mfa/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          userType: 'regular',
          phoneNumber
        })
      });

      if (otpResponse.ok) {
        const otpData = await otpResponse.json();
        setMfaSessionId(otpData.mfaSessionId);
        setStep('otp-2fa');
      } else {
        const otpError = await otpResponse.json();
        setError(otpError.error || 'Failed to send OTP. Please try again.');
      }
    } catch (error) {
      setError('Failed to send OTP. Please try again.');
    }

    setIsLoading(false);
  };

  const handleVerify2FAOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      setError('Please enter a valid 6-digit OTP');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Verify OTP with Twilio
      const verifyResponse = await fetch('/api/auth/mfa/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          userType: 'regular',
          code: otp,
          mfaSessionId
        })
      });

      if (!verifyResponse.ok) {
        const verifyError = await verifyResponse.json();
        setError(verifyError.error || 'Invalid OTP. Please try again.');
        setIsLoading(false);
        return;
      }

      if (currentUser) {
        // 2FA verified, fetch user profile and route based on role
        const profileResult = await getUserProfile(currentUser.uid);

        if (profileResult.success && profileResult.data) {
          const userProfile = profileResult.data;

          // Route based on role
          switch (userProfile.role) {
            case 'attorney':
              router.push('/dashboard/attorney');
              break;
            case 'medical':
              router.push('/dashboard/medical');
              break;
            case 'case_manager':
              router.push('/dashboard/case-manager');
              break;
            case 'funding':
              router.push('/dashboard/funding');
              break;
            default:
              toast.error('Unable to determine user type. Please contact support.');
              setStep('credentials');
              setIsLoading(false);
              return;
          }
        } else {
          setError('Failed to fetch user profile');
        }
      } else {
        setError('User session not found');
      }
    } catch (error) {
      setError('Verification failed. Please try again.');
    }

    setIsLoading(false);
  };

  // Handle MFA verification using Twilio
  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length !== 6) {
      setError('Please enter a valid 6-digit code');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Verify OTP with Twilio via API route
      const verifyResponse = await fetch('/api/auth/mfa/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          userType: mfaUserType,
          code: otp,
          mfaSessionId
        })
      });

      if (!verifyResponse.ok) {
        const verifyError = await verifyResponse.json();
        setError(verifyError.error || 'Invalid verification code');
        toast.error(verifyError.error || 'Invalid verification code');
        setIsLoading(false);
        return;
      }

      // OTP verified, now complete the login on backend
      const response = await fetch('/api/auth/mfa/complete-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          userType: mfaUserType,
          mfaSessionId,
          trustDevice,
          mfaPreAuthToken
        })
      });

      if (response.ok) {
        const data = await response.json();

        // Only sign in with Firebase for non-admin users (admin doesn't use Firebase Auth)
        if (data.token && mfaUserType !== 'admin') {
          const { signInWithCustomToken } = await import('firebase/auth');
          await signInWithCustomToken(auth, data.token);
        }

        notifyExtensionLogin({
          email: email,
          role: data.user.role
        });

        toast.success('Welcome back!');
        setTimeout(() => {
          window.location.href = data.redirectTo || '/dashboard';
        }, 100);
      } else {
        const data = await response.json();
        setError(data.error || 'Login failed');
        toast.error(data.error || 'Login failed');
      }
    } catch (error) {
      console.error('MFA verify error:', error);
      setError('Verification failed. Please try again.');
      toast.error('Verification failed');
    }

    setIsLoading(false);
  };

  // Resend MFA code using Twilio
  const handleResendMfaCode = async () => {
    setIsLoading(true);
    setError('');

    try {
      // Resend OTP via Twilio (phone looked up server-side)
      const otpResponse = await fetch('/api/auth/mfa/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          userType: mfaUserType,
          mfaPreAuthToken
        })
      });

      if (otpResponse.ok) {
        const otpData = await otpResponse.json();
        setMfaSessionId(otpData.mfaSessionId);
        toast.success('New verification code sent');
      } else {
        const otpError = await otpResponse.json();
        setError(otpError.error || 'Failed to resend code');
        toast.error(otpError.error || 'Failed to resend code');
      }
    } catch (error: any) {
      console.error('Resend OTP error:', error);
      setError('Failed to resend code. Please wait a moment and try again.');
      toast.error('Failed to resend code');
    }

    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-neutral-200 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto mb-6">
            <Image
              src="/logo.png"
              alt="CaseMovers Logo"
              width={300}
              height={80}
              className="mx-auto object-contain"
            />
          </div>
          <p className="text-sm text-neutral-700">
            HIPAA-Compliant Case Management Portal
          </p>
        </div>

        {/* Security Badge */}
        <div className="bg-secondary-50 border border-secondary-200 rounded-lg p-3 flex items-center space-x-2">
          <Lock className="h-4 w-4 text-secondary-600" />
          <span className="text-sm text-secondary-700 font-medium">
            256-bit SSL Encrypted Connection
          </span>
        </div>

        {/* Sign In Form */}
        <div className="bg-white shadow-xl rounded-lg p-8">
          {error && (
            <Alert className="mb-4" variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleEmailSignIn} className="space-y-6">
              <div>
                <Label htmlFor="email">Email Address</Label>
                <div className="relative mt-1">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="john.smith@lawfirm.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4 text-neutral-500" />
                    ) : (
                      <Eye className="h-4 w-4 text-neutral-500" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                  />
                  <Label htmlFor="remember" className="text-sm">
                    Remember me
                  </Label>
                </div>
                <Link
                  href="/auth/forgot-password"
                  className="text-sm text-secondary hover:text-secondary-600"
                >
                  Forgot password?
                </Link>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading || cooldownSeconds > 0}
              >
                {cooldownSeconds > 0
                  ? `Try again in ${cooldownSeconds}s`
                  : isLoading
                    ? 'Signing in...'
                    : 'Sign In'}
              </Button>

            </form>
          ) : step === 'phone-2fa' ? (
            <form onSubmit={handleSend2FAOTP} className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  setError('');
                }}
                className="flex items-center gap-2 text-sm text-neutral-700 hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to sign in
              </button>

              <div className="text-center">
                <h2 className="text-lg font-semibold text-primary">Two-Factor Authentication</h2>
                <p className="text-sm text-neutral-700 mt-1">
                  Enter your phone number to receive a verification code
                </p>
              </div>

              <div>
                <Label htmlFor="phone">Phone Number</Label>
                <PhoneNumberInput
                  value={phoneNumber}
                  onChange={(value) => setPhoneNumber(value || '')}
                  placeholder="Enter your phone number"
                  error={!!error}
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading}
              >
                {isLoading ? 'Sending code...' : 'Send Verification Code'}
              </Button>
            </form>
          ) : step === 'otp-2fa' ? (
            <form onSubmit={handleVerify2FAOTP} className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  setStep('phone-2fa');
                  setOtp('');
                  setError('');
                }}
                className="flex items-center gap-2 text-sm text-neutral-700 hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to phone number
              </button>

              <div>
                <Label htmlFor="otp" className="block mb-2">
                  Enter Verification Code
                </Label>
                <p className="text-sm text-neutral-700 mb-4">
                  We've sent a 6-digit code to {phoneNumber}
                </p>
                <OTPFormInput
                  value={otp}
                  onChange={setOtp}
                  disabled={isLoading}
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading || otp.length !== 6}
              >
                {isLoading ? 'Verifying...' : 'Verify & Sign In'}
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={handleSend2FAOTP}
                  className="text-sm text-secondary hover:text-secondary-600"
                  disabled={isLoading}
                >
                  Resend OTP
                </button>
              </div>
            </form>
          ) : step === 'mfa-verify' ? (
            <form onSubmit={handleMfaVerify} className="space-y-6">
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  setOtp('');
                  setError('');
                  setMfaSessionId('');
                  setMfaPreAuthToken('');
                }}
                className="flex items-center gap-2 text-sm text-neutral-700 hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to sign in
              </button>

              <div className="text-center">
                <Shield className="h-12 w-12 text-primary mx-auto mb-3" />
                <h2 className="text-lg font-semibold text-primary">Two-Factor Authentication</h2>
                <p className="text-sm text-neutral-700 mt-1">
                  Enter the verification code sent to {phoneNumber}
                </p>
              </div>

              <div>
                <Label htmlFor="mfa-otp" className="block mb-2">
                  Verification Code
                </Label>
                <OTPFormInput
                  value={otp}
                  onChange={setOtp}
                  disabled={isLoading}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="trust-device"
                  checked={trustDevice}
                  onCheckedChange={(checked) => setTrustDevice(checked as boolean)}
                />
                <Label htmlFor="trust-device" className="text-sm">
                  Trust this device for 30 days
                </Label>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading || otp.length !== 6}
              >
                {isLoading ? 'Verifying...' : 'Verify & Sign In'}
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={handleResendMfaCode}
                  className="text-sm text-secondary hover:text-secondary-600"
                  disabled={isLoading}
                >
                  Resend Code
                </button>
              </div>
            </form>
          ) : null}
        </div>

        {/* HIPAA Compliance Footer */}
        <div className="text-center text-xs text-neutral-600">
          <p>This system is HIPAA compliant and maintains audit logs</p>
          <p>for all user activities and data access.</p>
          <div className="mt-3 flex items-center justify-center gap-3">
            <Link
              href="/privacy-policy"
              target="_blank"
              className="text-secondary hover:text-secondary-600 underline underline-offset-2"
            >
              Privacy Policy
            </Link>
            <span className="text-neutral-400">|</span>
            <Link
              href="/terms-of-service"
              target="_blank"
              className="text-secondary hover:text-secondary-600 underline underline-offset-2"
            >
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}