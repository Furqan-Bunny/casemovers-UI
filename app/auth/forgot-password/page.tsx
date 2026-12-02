'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Shield, Lock, Mail, ArrowLeft, CheckCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(true);
      } else {
        setError(data.error || 'Failed to send password reset email');
      }
    } catch (err) {
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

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
          <h1 className="text-3xl font-bold text-primary">Reset Password</h1>
          <p className="mt-2 text-sm text-neutral-700">
            Enter your email to receive reset instructions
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
          {error && (
            <Alert className="mb-4" variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {success ? (
            <div className="text-center space-y-4">
              <div className="mx-auto h-16 w-16 bg-secondary-100 rounded-full flex items-center justify-center">
                <CheckCircle className="h-8 w-8 text-secondary-600" />
              </div>
              <h2 className="text-xl font-semibold text-primary">Check Your Email</h2>
              <p className="text-neutral-700">
                We've sent password reset instructions to <strong>{email}</strong>
              </p>
              <p className="text-sm text-neutral-600">
                If you don't see the email, check your spam folder.
              </p>
              <Button
                onClick={() => router.push('/auth/signin')}
                className="w-full bg-primary hover:bg-primary-600"
              >
                Back to Sign In
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <button
                type="button"
                onClick={() => router.push('/auth/signin')}
                className="flex items-center gap-2 text-sm text-neutral-700 hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to sign in
              </button>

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

              <Button
                type="submit"
                className="w-full bg-primary hover:bg-primary-600"
                disabled={isLoading}
              >
                {isLoading ? 'Sending...' : 'Send Reset Instructions'}
              </Button>

              <div className="text-center space-y-2">
                <p className="text-sm text-neutral-700">
                  Remember your password?{' '}
                  <Link
                    href="/auth/signin"
                    className="text-secondary hover:text-secondary-600 font-medium"
                  >
                    Sign in
                  </Link>
                </p>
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