'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield, Phone, AlertCircle } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { PhoneNumberInput } from '@/components/ui/phone-input';
import { OTPFormInput } from '@/components/ui/otp-input';
import { setupPhoneFor2FA, verifyPhoneFor2FA, sendOTP, verifyOTP, setupRecaptcha } from '@/lib/firebase';

export function TwoFactorSetup() {
  const { user, updateUserProfile } = useAuth();
  const [isEnabled, setIsEnabled] = useState(user?.profile?.has2FA || false);
  const [showSetup, setShowSetup] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(user?.profile?.phoneNumber || '');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'verify'>('phone');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Setup reCAPTCHA when component mounts
    try {
      setupRecaptcha('recaptcha-container-2fa');
    } catch (err) {
    }
  }, []);

  const handleToggle = async (checked: boolean) => {
    if (checked && !user?.profile?.phoneNumber) {
      setShowSetup(true);
    } else {
      setIsEnabled(checked);
      // TODO: Update user profile in Firestore
      await updateUserProfile({ profile: { ...user?.profile, has2FA: checked } } as any);
    }
  };

  const handleSendOTP = async () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      setError('Please enter a valid phone number');
      return;
    }

    setLoading(true);
    setError('');
    
    // For users with email auth, use setupPhoneFor2FA
    if (user?.email && !user?.profile?.phoneNumber) {
      const result = await setupPhoneFor2FA(phoneNumber);
      if (result.success) {
        setStep('verify');
      } else {
        setError(result.error || 'Failed to send verification code. Please try again.');
      }
    } else {
      // For phone-only auth, use regular sendOTP
      const result = await sendOTP(phoneNumber);
      if (result.success) {
        setStep('verify');
      } else {
        setError('Failed to send verification code. Please try again.');
      }
    }
    
    setLoading(false);
  };

  const handleVerifyOTP = async () => {
    if (otp.length !== 6) {
      setError('Please enter a valid 6-digit code');
      return;
    }

    setLoading(true);
    setError('');
    
    // For users with email auth, use verifyPhoneFor2FA
    if (user?.email && !user?.profile?.phoneNumber) {
      const result = await verifyPhoneFor2FA(otp);
      if (result.success) {
        // Update user profile in Firestore
        if (user?.uid) {
          const { updateUserProfile: updateFirestoreProfile } = await import('@/lib/firebase');
          await updateFirestoreProfile(user.uid, {
            phoneNumber,
            has2FA: true
          });
        }
        setIsEnabled(true);
        setShowSetup(false);
        setStep('phone');
        setOtp('');
      } else {
        setError(result.error || 'Invalid verification code. Please try again.');
      }
    } else {
      // For phone-only auth, use regular verifyOTP
      const result = await verifyOTP(otp);
      if (result.success) {
        // Update user profile in Firestore
        if (user?.uid) {
          const { updateUserProfile: updateFirestoreProfile } = await import('@/lib/firebase');
          await updateFirestoreProfile(user.uid, {
            phoneNumber,
            has2FA: true
          });
        }
        setIsEnabled(true);
        setShowSetup(false);
        setStep('phone');
        setOtp('');
      } else {
        setError('Invalid verification code. Please try again.');
      }
    }
    
    setLoading(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shield className="h-5 w-5" />
          Two-Factor Authentication
        </CardTitle>
        <CardDescription>
          Add an extra layer of security to your account with SMS verification
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!showSetup ? (
          <>
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Label htmlFor="2fa-toggle">Enable 2FA</Label>
                <p className="text-sm text-muted-foreground">
                  Require verification code on sign in
                </p>
              </div>
              <Switch
                id="2fa-toggle"
                checked={isEnabled}
                onCheckedChange={handleToggle}
              />
            </div>

            {user?.profile?.phoneNumber && (
              <Alert>
                <Phone className="h-4 w-4" />
                <AlertDescription>
                  2FA codes will be sent to: {user.profile.phoneNumber}
                </AlertDescription>
              </Alert>
            )}
          </>
        ) : (
          <div className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {step === 'phone' ? (
              <>
                <div>
                  <Label>Phone Number</Label>
                  <PhoneNumberInput
                    value={phoneNumber}
                    onChange={(value) => setPhoneNumber(value || '')}
                    placeholder="Enter your phone number"
                    className="mt-2"
                  />
                </div>
                
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setShowSetup(false);
                      setError('');
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSendOTP}
                    disabled={loading}
                  >
                    {loading ? 'Sending...' : 'Send Code'}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <Label>Verification Code</Label>
                  <p className="text-sm text-muted-foreground mb-2">
                    Enter the 6-digit code sent to {phoneNumber}
                  </p>
                  <OTPFormInput
                    value={otp}
                    onChange={setOtp}
                    disabled={loading}
                  />
                </div>
                
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setStep('phone');
                      setOtp('');
                      setError('');
                    }}
                  >
                    Back
                  </Button>
                  <Button
                    onClick={handleVerifyOTP}
                    disabled={loading || otp.length !== 6}
                  >
                    {loading ? 'Verifying...' : 'Verify & Enable'}
                  </Button>
                </div>
                
                <button
                  onClick={handleSendOTP}
                  className="text-sm text-blue-600 hover:text-blue-500"
                  disabled={loading}
                >
                  Resend code
                </button>
              </>
            )}
          </div>
        )}
        
        {/* Hidden recaptcha container */}
        <div id="recaptcha-container-2fa" style={{ display: 'none' }}></div>
      </CardContent>
    </Card>
  );
}