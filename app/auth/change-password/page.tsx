'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { csrfHeaders } from '@/lib/csrf';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from 'sonner';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Shield
} from 'lucide-react';

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [practiceName, setPracticeName] = useState('');
  
  // Password strength indicators
  const [passwordStrength, setPasswordStrength] = useState({
    hasMinLength: false,
    hasUpperCase: false,
    hasLowerCase: false,
    hasNumber: false,
    hasSpecialChar: false
  });

  useEffect(() => {
    // Get user info from Firebase Auth
    const getCurrentUser = async () => {
      const { auth } = await import('@/lib/firebase');
      const user = auth.currentUser;
      if (user) {
        // Get custom claims to determine user type
        const idTokenResult = await user.getIdTokenResult();
        const customClaims = idTokenResult.claims;

        if (customClaims.role === 'attorney' || customClaims.role === 'external' || customClaims.role === 'internal') {
          // Attorney, external or internal user - use their actual name
          setPracticeName(user.displayName || 'User');
        } else {
          // Medical practice user
          setPracticeName(user.displayName || 'there');
        }
      }
    };

    getCurrentUser();
  }, []);

  useEffect(() => {
    // Check password strength
    setPasswordStrength({
      hasMinLength: newPassword.length >= 8,
      hasUpperCase: /[A-Z]/.test(newPassword),
      hasLowerCase: /[a-z]/.test(newPassword),
      hasNumber: /[0-9]/.test(newPassword),
      hasSpecialChar: /[!@#$%^&*(),.?":{}|<>]/.test(newPassword)
    });
  }, [newPassword]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate passwords
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    if (!Object.values(passwordStrength).every(Boolean)) {
      setError('Please meet all password requirements');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Get current user from Firebase Auth
      const { auth } = await import('@/lib/firebase');
      const user = auth.currentUser;
      
      if (!user) {
        setError('Session expired. Please login again.');
        router.push('/auth/signin');
        return;
      }
      
      // Get custom claims to determine user type and correct API endpoint
      const idTokenResult = await user.getIdTokenResult();
      const customClaims = idTokenResult.claims;

      // Choose the correct API endpoint based on user type
      let apiEndpoint = '/api/auth/practice/change-password';
      if (customClaims.role === 'attorney') {
        apiEndpoint = '/api/auth/external-user/change-password';
      } else if (customClaims.role === 'external') {
        apiEndpoint = '/api/auth/external-user/change-password';
      } else if (customClaims.role === 'internal') {
        apiEndpoint = '/api/auth/internal-user/change-password';
      }

      const response = await fetch(apiEndpoint, {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          userId: user.uid,
          currentPassword,
          newPassword
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setSuccess(true);

        // Redirect to appropriate dashboard after 2 seconds
        const redirectPath = data.redirectTo || '/dashboard/medical';
        setTimeout(() => {
          router.push(redirectPath);
        }, 2000);
      } else {
        setError(data.error || 'Failed to change password');
      }
    } catch (error) {
      if (process.env.NODE_ENV === 'development') {
      }
      toast.error('Failed to change password. Please try again.');
      setError('Failed to change password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Leave the forced-reset screen without changing the password: end the session
  // server-side (each logout route clears its own session cookie and the
  // must-change-pw flag), sign out of Firebase, then go back to sign-in.
  const handleCancel = async () => {
    setIsLoading(true);
    setError('');

    const logoutEndpoints = [
      '/api/practice/logout',
      '/api/auth/internal-user/logout',
      '/api/auth/external-user/logout',
      '/api/auth/attorney/logout'
    ];

    await Promise.allSettled(
      logoutEndpoints.map(endpoint =>
        fetch(endpoint, { method: 'POST', credentials: 'include' })
      )
    );

    try {
      const { auth } = await import('@/lib/firebase');
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
    } catch {
      // Server sessions are already cleared; nothing else to do.
    }

    window.location.href = '/auth/signin';
  };

  const PasswordRequirement = ({ met, text }: { met: boolean; text: string }) => (
    <div className="flex items-center gap-2 text-sm">
      {met ? (
        <CheckCircle2 className="h-4 w-4 text-secondary-500" />
      ) : (
        <XCircle className="h-4 w-4 text-neutral-400" />
      )}
      <span className={met ? 'text-secondary-700' : 'text-neutral-600'}>{text}</span>
    </div>
  );

  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-secondary-50 via-white to-primary-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="mx-auto h-16 w-16 bg-secondary-100 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="h-10 w-10 text-secondary-600" />
              </div>
              <h2 className="text-2xl font-bold text-primary mb-2">Password Changed Successfully!</h2>
              <p className="text-neutral-700">Redirecting to your dashboard...</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-primary-50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full space-y-6">
        {/* Welcome Card */}
        <Card className="border-0 shadow-xl bg-primary text-white">
          <CardContent className="pt-6">
            <div className="text-center space-y-4">
              <div className="flex justify-center mb-4">
                <Image
                  src="/logo.png"
                  alt="CaseMovers Logo"
                  width={60}
                  height={60}
                  className="object-contain"
                />
              </div>
              <h1 className="text-3xl font-bold">Welcome to CaseMovers!</h1>
              <p className="text-lg opacity-90">
                Hello {practiceName}! We're thrilled to have you on board.
              </p>
              <p className="text-sm opacity-80">
                For your security, please create a new password to continue.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Password Change Form */}
        <Card className="border-0 shadow-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Create Your Secure Password
            </CardTitle>
            <CardDescription>
              Choose a strong password to protect your medical practice account
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert className="mb-4" variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Current Password */}
              <div>
                <Label htmlFor="current-password">Temporary Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    placeholder="Enter your temporary password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-4 w-4 text-neutral-500" />
                    ) : (
                      <Eye className="h-4 w-4 text-neutral-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <Label htmlFor="new-password">New Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="Create a strong password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4 text-neutral-500" />
                    ) : (
                      <Eye className="h-4 w-4 text-neutral-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4 text-neutral-500" />
                    ) : (
                      <Eye className="h-4 w-4 text-neutral-500" />
                    )}
                  </button>
                </div>
              </div>

              {/* Password Requirements */}
              {newPassword && (
                <div className="bg-neutral-100 rounded-lg p-4 space-y-2">
                  <p className="text-sm font-medium text-neutral-800 mb-2">Password Requirements:</p>
                  <PasswordRequirement met={passwordStrength.hasMinLength} text="At least 8 characters" />
                  <PasswordRequirement met={passwordStrength.hasUpperCase} text="One uppercase letter" />
                  <PasswordRequirement met={passwordStrength.hasLowerCase} text="One lowercase letter" />
                  <PasswordRequirement met={passwordStrength.hasNumber} text="One number" />
                  <PasswordRequirement met={passwordStrength.hasSpecialChar} text="One special character" />
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-700"
                disabled={isLoading || !Object.values(passwordStrength).every(Boolean) || !confirmPassword}
              >
                {isLoading ? 'Updating Password...' : 'Set New Password'}
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={handleCancel}
                disabled={isLoading}
              >
                Cancel and sign out
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Security Note */}
        <div className="text-center text-xs text-neutral-600">
          <p className="flex items-center justify-center gap-1">
            <Lock className="h-3 w-3" />
            Your password is encrypted and stored securely
          </p>
        </div>
      </div>
    </div>
  );
}