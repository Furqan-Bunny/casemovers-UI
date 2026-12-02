'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { toast } from 'sonner';
import {
  User,
  Mail,
  Phone,
  Building2,
  Scale,
  Calendar,
  MapPin,
  Briefcase,
  Shield,
  CheckCircle
} from 'lucide-react';

import { Loader, BrandLoader } from '@/components/ui/loader';
export default function AttorneyProfilePage() {
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);

  // MFA state
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaPhone, setMfaPhone] = useState('');
  const [newMfaPhone, setNewMfaPhone] = useState('');
  const [mfaLoading, setMfaLoading] = useState(false);
  const [showMfaSetup, setShowMfaSetup] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [mfaSessionId, setMfaSessionId] = useState('');
  const [mfaStep, setMfaStep] = useState<'phone' | 'verify'>('phone');

  useEffect(() => {
    if (user) {
      setIsLoading(false);
      fetchMfaStatus();
    }
  }, [user]);

  const fetchMfaStatus = async () => {
    try {
      const response = await fetch('/api/auth/mfa/setup', {
        credentials: 'include'
      });
      if (response.ok) {
        const data = await response.json();
        setMfaEnabled(data.mfaEnabled);
        setMfaPhone(data.mfaPhone || '');
      }
    } catch (error) {
      console.error('Failed to fetch MFA status:', error);
    }
  };

  const handleEnableMfa = async () => {
    if (!newMfaPhone || newMfaPhone.length < 10) {
      toast.error('Please enter a valid phone number');
      return;
    }

    // Ensure phone number starts with +
    let formattedPhone = newMfaPhone;
    if (!formattedPhone.startsWith('+')) {
      formattedPhone = '+' + formattedPhone.replace(/\D/g, '');
    }

    setMfaLoading(true);
    try {
      // Send verification code via API (Twilio)
      const response = await fetch('/api/auth/mfa/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user?.email,
          userType: 'attorney',
          phoneNumber: formattedPhone
        })
      });

      if (response.ok) {
        const data = await response.json();
        setMfaSessionId(data.mfaSessionId);
        setMfaStep('verify');
        toast.success('Verification code sent to your phone');
      } else {
        const error = await response.json();
        toast.error(error.error || 'Failed to send code');
      }
    } catch (error: any) {
      console.error('MFA setup error:', error);
      toast.error(error.message || 'Failed to send verification code');
    }
    setMfaLoading(false);
  };

  const handleVerifyMfa = async () => {
    if (verificationCode.length !== 6) {
      toast.error('Please enter a valid 6-digit code');
      return;
    }

    setMfaLoading(true);
    try {
      // Verify code via API
      const verifyResponse = await fetch('/api/auth/mfa/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user?.email,
          userType: 'attorney',
          code: verificationCode,
          mfaSessionId
        })
      });

      if (!verifyResponse.ok) {
        const error = await verifyResponse.json();
        toast.error(error.error || 'Invalid code');
        setMfaLoading(false);
        return;
      }

      // Save MFA status to database
      const enableResponse = await fetch('/api/auth/mfa/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'enable',
          phoneNumber: newMfaPhone
        })
      });

      if (enableResponse.ok) {
        setMfaEnabled(true);
        setMfaPhone(newMfaPhone.replace(/(\+?\d{1,3})?(\d{3})(\d+)(\d{4})/, '$1***$4'));
        setShowMfaSetup(false);
        setMfaStep('phone');
        setNewMfaPhone('');
        setVerificationCode('');
        toast.success('Two-factor authentication enabled');
      } else {
        toast.error('Failed to enable MFA');
      }
    } catch (error: any) {
      console.error('MFA verify error:', error);
      toast.error(error.message || 'Failed to verify code');
    }
    setMfaLoading(false);
  };

  const handleDisableMfa = async () => {
    if (!confirm('Are you sure you want to disable two-factor authentication?')) {
      return;
    }

    setMfaLoading(true);
    try {
      const response = await fetch('/api/auth/mfa/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'disable' })
      });

      if (response.ok) {
        setMfaEnabled(false);
        setMfaPhone('');
        toast.success('Two-factor authentication disabled');
      } else {
        toast.error('Failed to disable MFA');
      }
    } catch (error) {
      toast.error('Failed to disable MFA');
    }
    setMfaLoading(false);
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <BrandLoader />
      </div>
    );
  }

  const displayName = user?.displayName || user?.profile?.displayName || 'Attorney';
  const email = user?.email || '';
  const phone = user?.phone || user?.profile?.phone || '';
  const lawFirm = user?.lawFirm || user?.profile?.lawFirm || '';
  const practiceArea = user?.practiceArea || user?.profile?.practiceArea || '';
  const barNumber = user?.barNumber || user?.profile?.barNumber || '';
  const location = user?.location || user?.profile?.location || '';

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar userRole="attorney" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-gray-900">My Profile</h1>
            <p className="text-gray-500 text-sm mt-1">Your account information</p>
          </div>

          <Card>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row gap-8">
            {/* Profile Picture */}
            <div className="flex flex-col items-center">
              <Avatar className="h-32 w-32">
                <AvatarImage src="/images/default-avatar.png" />
                <AvatarFallback className="text-2xl bg-gray-100 text-gray-600">
                  {getInitials(displayName)}
                </AvatarFallback>
              </Avatar>
              <Badge className="mt-3 bg-amber-100 text-amber-700 border-0">
                <Scale className="h-3 w-3 mr-1" />
                Attorney
              </Badge>
            </div>

            {/* Profile Information */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <User className="h-4 w-4" />
                  Full Name
                </label>
                <p className="text-gray-900 font-medium">{displayName}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Email Address
                </label>
                <p className="text-gray-900 font-medium">{email}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  Phone Number
                </label>
                <p className="text-gray-900 font-medium">{phone || '—'}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Building2 className="h-4 w-4" />
                  Law Firm
                </label>
                <p className="text-gray-900 font-medium">{lawFirm || '—'}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Briefcase className="h-4 w-4" />
                  Practice Area
                </label>
                <p className="text-gray-900 font-medium">{practiceArea || '—'}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Scale className="h-4 w-4" />
                  Bar Number
                </label>
                <p className="text-gray-900 font-medium">{barNumber || '—'}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <MapPin className="h-4 w-4" />
                  Location
                </label>
                <p className="text-gray-900 font-medium">{location || '—'}</p>
              </div>

              <div className="space-y-1">
                <label className="text-sm text-gray-500 flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  Account Type
                </label>
                <p className="text-gray-900 font-medium">Attorney Portal</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Two-Factor Authentication */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Two-Factor Authentication
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!showMfaSetup ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">SMS Verification</p>
                  <p className="text-sm text-gray-500">
                    {mfaEnabled
                      ? `Enabled - Code will be sent to ${mfaPhone}`
                      : 'Add an extra layer of security to your account'}
                  </p>
                </div>
                {mfaEnabled ? (
                  <div className="flex items-center gap-3">
                    <Badge className="bg-green-100 text-green-700 border-0">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Enabled
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDisableMfa}
                      disabled={mfaLoading}
                    >
                      {mfaLoading ? <Loader className="h-4 w-4" /> : 'Disable'}
                    </Button>
                  </div>
                ) : (
                  <Button
                    onClick={() => setShowMfaSetup(true)}
                    className="bg-[#2B8C82] hover:bg-[#247a71]"
                  >
                    Enable 2FA
                  </Button>
                )}
              </div>

              {mfaEnabled && (
                <Alert className="bg-blue-50 border-blue-200">
                  <Shield className="h-4 w-4 text-blue-600" />
                  <AlertDescription className="text-blue-700">
                    Your account is protected with two-factor authentication. You will be asked for a verification code when signing in from a new device.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          ) : (
            <div className="space-y-4 max-w-md">
              {mfaStep === 'phone' ? (
                <>
                  <div>
                    <Label htmlFor="mfa-phone">Phone Number</Label>
                    <Input
                      id="mfa-phone"
                      type="tel"
                      placeholder="+1 (555) 123-4567"
                      value={newMfaPhone}
                      onChange={(e) => setNewMfaPhone(e.target.value)}
                      className="mt-1"
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      Enter the phone number where you want to receive verification codes
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setShowMfaSetup(false);
                        setNewMfaPhone('');
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleEnableMfa}
                      disabled={mfaLoading || !newMfaPhone}
                      className="bg-[#2B8C82] hover:bg-[#247a71]"
                    >
                      {mfaLoading ? (
                        <>
                          <Loader className="h-4 w-4 mr-2" />
                          Sending...
                        </>
                      ) : (
                        'Send Code'
                      )}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <Label htmlFor="verification-code">Verification Code</Label>
                    <Input
                      id="verification-code"
                      type="text"
                      placeholder="123456"
                      maxLength={6}
                      value={verificationCode}
                      onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                      className="mt-1"
                    />
                    <p className="text-sm text-gray-500 mt-1">
                      Enter the 6-digit code sent to {newMfaPhone}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setMfaStep('phone');
                        setVerificationCode('');
                      }}
                    >
                      Back
                    </Button>
                    <Button
                      onClick={handleVerifyMfa}
                      disabled={mfaLoading || verificationCode.length !== 6}
                      className="bg-[#2B8C82] hover:bg-[#247a71]"
                    >
                      {mfaLoading ? (
                        <>
                          <Loader className="h-4 w-4 mr-2" />
                          Verifying...
                        </>
                      ) : (
                        'Verify & Enable'
                      )}
                    </Button>
                  </div>
                  <button
                    onClick={handleEnableMfa}
                    className="text-sm text-[#2B8C82] hover:underline"
                    disabled={mfaLoading}
                  >
                    Resend code
                  </button>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
        </main>
      </div>
    </div>
  );
}
