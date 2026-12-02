'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock, Eye, EyeOff, CheckCircle, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

import { BrandLoader } from '@/components/ui/loader';
export default function ResetPassword() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);
  const [userEmail, setUserEmail] = useState('');

  // Password strength validation
  const [passwordStrength, setPasswordStrength] = useState({
    minLength: false,
    hasUppercase: false,
    hasLowercase: false,
    hasNumber: false,
    hasSpecial: false,
  });

  // Verify token on mount
  useEffect(() => {
    if (!token) {
      setError('Invalid reset link. Please request a new password reset.');
      setIsVerifying(false);
      return;
    }

    verifyToken();
  }, [token]);

  const verifyToken = async () => {
    try {
      const response = await fetch('/api/auth/verify-reset-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });

      const data = await response.json();

      if (data.success) {
        setTokenValid(true);
        setUserEmail(data.email);
      } else {
        setError(data.error || 'Invalid or expired reset link');
      }
    } catch (err) {
      setError('Failed to verify reset link');
    } finally {
      setIsVerifying(false);
    }
  };

  // Update password strength indicators
  useEffect(() => {
    setPasswordStrength({
      minLength: newPassword.length >= 8,
      hasUppercase: /[A-Z]/.test(newPassword),
      hasLowercase: /[a-z]/.test(newPassword),
      hasNumber: /[0-9]/.test(newPassword),
      hasSpecial: /[!@#$%^&*(),.?":{}|<>]/.test(newPassword),
    });
  }, [newPassword]);

  const validatePassword = (): boolean => {
    if (!newPassword) {
      setError('Please enter a new password');
      return false;
    }

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long');
      return false;
    }

    if (!Object.values(passwordStrength).every(Boolean)) {
      setError('Password must meet all security requirements');
      return false;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!validatePassword()) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          newPassword,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(true);
        // Redirect to login after 3 seconds
        setTimeout(() => {
          router.push('/auth/signin');
        }, 3000);
      } else {
        setError(data.error || 'Failed to reset password');
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isVerifying) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-neutral-200 flex items-center justify-center p-4">
        <div className="text-center">
          <BrandLoader label="Verifying reset link" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 via-white to-neutral-200 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        {/* Header */}
        <div className="text-center">
          <div className="mx-auto mb-4">
            <Image
              src="/logo.png"
              alt="CaseMovers Logo"
              width={60}
              height={60}
              className="mx-auto object-contain"
            />
          </div>
          <h1 className="text-3xl font-bold text-primary">Create New Password</h1>
          <p className="mt-2 text-sm text-neutral-700">
            {tokenValid ? 'Enter your new password below' : 'Unable to reset password'}
          </p>
        </div>

        {/* Security Badge */}
        <div className="bg-secondary-50 border border-secondary-200 rounded-lg p-3 flex items-center space-x-2">
          <Lock className="h-4 w-4 text-secondary-600" />
          <span className="text-sm text-secondary-700 font-medium">
            256-bit SSL Encrypted Connection
          </span>
        </div>

        {/* Reset Form */}
        <div className="bg-white shadow-xl rounded-lg p-8">
          {error && !tokenValid && (
            <Alert className="mb-4" variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {!tokenValid ? (
            <div className="text-center space-y-4">
              <div className="mx-auto h-16 w-16 bg-red-100 rounded-full flex items-center justify-center">
                <AlertCircle className="h-8 w-8 text-red-600" />
              </div>
              <h2 className="text-xl font-semibold text-primary">Invalid Reset Link</h2>
              <p className="text-neutral-700">
                This password reset link is invalid or has expired.
              </p>
              <Button
                onClick={() => router.push('/auth/forgot-password')}
                className="w-full bg-primary hover:bg-primary-600"
              >
                Request New Reset Link
              </Button>
            </div>
          ) : success ? (
            <div className="text-center space-y-4">
              <div className="mx-auto h-16 w-16 bg-secondary-100 rounded-full flex items-center justify-center">
                <CheckCircle className="h-8 w-8 text-secondary-600" />
              </div>
              <h2 className="text-xl font-semibold text-primary">Password Reset Successful!</h2>
              <p className="text-neutral-700">
                Your password has been successfully updated.
              </p>
              <p className="text-sm text-neutral-600">
                Redirecting to sign in page...
              </p>
              <Button
                onClick={() => router.push('/auth/signin')}
                className="w-full bg-primary hover:bg-primary-600"
              >
                Go to Sign In
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {userEmail && (
                <div className="bg-neutral-50 p-3 rounded-lg">
                  <p className="text-sm text-neutral-600">Resetting password for:</p>
                  <p className="font-semibold text-neutral-800">{userEmail}</p>
                </div>
              )}

              {error && (
                <Alert className="mb-4" variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {/* New Password */}
              <div>
                <Label htmlFor="newPassword">New Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-500 hover:text-neutral-700"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Password Strength Indicators */}
              {newPassword && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-neutral-700">Password must contain:</p>
                  <ul className="space-y-1 text-sm">
                    <li className={passwordStrength.minLength ? 'text-green-600' : 'text-neutral-500'}>
                      {passwordStrength.minLength ? '✓' : '○'} At least 8 characters
                    </li>
                    <li className={passwordStrength.hasUppercase ? 'text-green-600' : 'text-neutral-500'}>
                      {passwordStrength.hasUppercase ? '✓' : '○'} One uppercase letter
                    </li>
                    <li className={passwordStrength.hasLowercase ? 'text-green-600' : 'text-neutral-500'}>
                      {passwordStrength.hasLowercase ? '✓' : '○'} One lowercase letter
                    </li>
                    <li className={passwordStrength.hasNumber ? 'text-green-600' : 'text-neutral-500'}>
                      {passwordStrength.hasNumber ? '✓' : '○'} One number
                    </li>
                    <li className={passwordStrength.hasSpecial ? 'text-green-600' : 'text-neutral-500'}>
                      {passwordStrength.hasSpecial ? '✓' : '○'} One special character (!@#$%^&*)
                    </li>
                  </ul>
                </div>
              )}

              {/* Confirm Password */}
              <div>
                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-neutral-500" />
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-neutral-500 hover:text-neutral-700"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading}
              >
                {isLoading ? 'Resetting Password...' : 'Reset Password'}
              </Button>

              <div className="text-center">
                <Link
                  href="/auth/signin"
                  className="text-sm text-secondary hover:text-secondary-600 font-medium"
                >
                  Back to sign in
                </Link>
              </div>
            </form>
          )}
        </div>

        {/* HIPAA Compliance Footer */}
        <div className="text-center text-xs text-neutral-600">
          <p>This system is HIPAA compliant and maintains audit logs</p>
          <p>for all user activities and data access.</p>
        </div>
      </div>
    </div>
  );
}
