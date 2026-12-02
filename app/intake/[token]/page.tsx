'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import { Card, CardContent } from '@/components/ui/card';
import { DynamicFormRenderer } from '@/components/intake';
import type { IntakeFormConfig } from '@/types/intake';
import {
  CheckCircle2,
  AlertCircle,
  Clock
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
export default function PatientIntakeForm() {
  const params = useParams();
  const token = params.token as string;

  // Token validation states
  const [loading, setLoading] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [tokenErrorType, setTokenErrorType] = useState('');
  const [patientName, setPatientName] = useState('');
  const [clientId, setClientId] = useState<string | null>(null);

  // Form config state
  const [formConfig, setFormConfig] = useState<IntakeFormConfig | null>(null);
  const [configLoading, setConfigLoading] = useState(false);

  // Initial form data (pre-filled from token)
  const [initialData, setInitialData] = useState<Record<string, any>>({});

  // Validate token on mount
  useEffect(() => {
    async function validateToken() {
      try {
        const res = await fetch(`/api/intake/${token}`);
        const data = await res.json();
        if (data.valid) {
          setTokenValid(true);
          setClientId(data.clientId);

          // Pre-fill name if available
          if (data.patientName) {
            setPatientName(data.patientName);
            const nameParts = data.patientName.trim().split(' ');
            setInitialData({
              firstName: nameParts[0] || '',
              lastName: nameParts.slice(1).join(' ') || '',
            });
          }
        } else {
          setTokenError(data.error || 'This link is not valid.');
          setTokenErrorType(data.errorType || 'invalid');
        }
      } catch (err) {
        setTokenError('Unable to verify this link. Please try again later.');
        setTokenErrorType('error');
      } finally {
        setLoading(false);
      }
    }
    validateToken();
  }, [token]);

  // Fetch form config when clientId is available
  useEffect(() => {
    async function fetchFormConfig() {
      if (!clientId) return;

      try {
        setConfigLoading(true);
        console.log('[Patient Intake] Fetching form config for clientId:', clientId);
        // Fetch config from public endpoint (no auth required) with cache-busting
        const res = await fetch(`/api/intake/form-config/${clientId}?t=${Date.now()}`, {
          cache: 'no-store'
        });
        if (res.ok) {
          const data = await res.json();
          console.log('[Patient Intake] Received config:', {
            isDefault: data.isDefault,
            pagesCount: data.config?.pages?.length || 0,
            formName: data.config?.formName
          });
          setFormConfig(data.config);
        } else {
          // If fetch fails, we'll use a fallback approach
          console.error('[Patient Intake] Failed to fetch form config:', res.status);
        }
      } catch (err) {
        console.error('[Patient Intake] Error fetching form config:', err);
      } finally {
        setConfigLoading(false);
      }
    }

    if (tokenValid && clientId) {
      fetchFormConfig();
    }
  }, [tokenValid, clientId]);

  // Handle form submission
  const handleSubmit = async (formData: Record<string, any>) => {
    const res = await fetch(`/api/intake/${token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formData }),
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Failed to submit form. Please try again.');
    }
  };

  // Loading state
  if (loading || configLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 flex items-center justify-center p-4">
        <div className="text-center">
          <Loader className="w-10 h-10 mx-auto mb-4" style={{ color: '#2B8C82' }} />
          <p className="text-gray-500 font-medium">Loading your intake form...</p>
        </div>
      </div>
    );
  }

  // Token error state
  if (!tokenValid) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center shadow-2xl border-0 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2" style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }} />
          <CardContent className="pt-12 pb-10 px-8">
            {tokenErrorType === 'completed' ? (
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 bg-green-100">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
            ) : tokenErrorType === 'expired' ? (
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 bg-amber-100">
                <Clock className="w-8 h-8 text-amber-600" />
              </div>
            ) : (
              <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 bg-red-100">
                <AlertCircle className="w-8 h-8 text-red-600" />
              </div>
            )}
            <h1 className="text-2xl font-bold text-gray-900 mb-3">
              {tokenErrorType === 'completed' ? 'Already Submitted' : tokenErrorType === 'expired' ? 'Link Expired' : 'Invalid Link'}
            </h1>
            <p className="text-gray-600 leading-relaxed">{tokenError}</p>
            <div className="mt-8 pt-6 border-t border-gray-100">
              <Image
                src="/logo.png"
                alt="CaseMovers"
                width={180}
                height={50}
                className="mx-auto opacity-60 h-12 w-auto"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // No form config available
  if (!formConfig) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md text-center shadow-2xl border-0 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2" style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }} />
          <CardContent className="pt-12 pb-10 px-8">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 bg-red-100">
              <AlertCircle className="w-8 h-8 text-red-600" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3">Form Unavailable</h1>
            <p className="text-gray-600 leading-relaxed">
              The intake form is currently unavailable. Please contact your medical provider.
            </p>
            <div className="mt-8 pt-6 border-t border-gray-100">
              <Image
                src="/logo.png"
                alt="CaseMovers"
                width={180}
                height={50}
                className="mx-auto opacity-60 h-12 w-auto"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Render dynamic form
  return (
    <DynamicFormRenderer
      config={formConfig}
      language={formConfig.defaultLanguage || 'en'}
      initialData={initialData}
      onSubmit={handleSubmit}
      patientName={patientName}
    />
  );
}
