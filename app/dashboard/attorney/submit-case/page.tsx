'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { csrfHeaders } from '@/lib/csrf';
import { Sidebar } from '@/components/dashboard/sidebar';
import { Header } from '@/components/dashboard/header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  FileText,
  Send,
  AlertCircle,
  CheckCircle2,
  Building2,
  User,
  Calendar,
  Phone,
  MapPin,
  Mail,
  ClipboardList
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PHONE_REGIONS,
  CaseSubmissionRequest,
  CaseSubmissionResponse
} from '@/lib/case-submission-types';

import { Loader } from '@/components/ui/loader';
interface AvailableClient {
  clientId: string;
  clientName: string;
}

interface ReferralOption {
  value: string;
  label: string;
}

interface SubmitConfigField {
  columnId: string;
  label: string;
  type: string;
  options: string[];
  required: boolean;
  isName: boolean;
  // Present when the admin set an autofill source (fixed/today/etc.) AND "Show on form" is on.
  // Such fields render pre-filled + read-only; the value is applied server-side at submit.
  autofill?: { source: string; value: string } | null;
}

interface ClientFormConfig {
  enabled: boolean;
  dynamic: boolean;
  nameTemplate: string;
  fields: SubmitConfigField[];
}

export default function SubmitCasePage() {
  const router = useRouter();

  // Form state
  const [selectedClient, setSelectedClient] = useState<string>('');
  const [patientName, setPatientName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [dateOfInjury, setDateOfInjury] = useState('');
  const [referralType, setReferralType] = useState<string>('');
  const [phoneRegion, setPhoneRegion] = useState('+1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [patientEmail, setPatientEmail] = useState('');

  // UI state
  // Start in the loading state so the form isn't painted before the submit-config loads —
  // otherwise a refresh briefly flashes the old standard (non-dynamic) form.
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  // Multi-client state
  const [availableClients, setAvailableClients] = useState<AvailableClient[]>([]);
  const [isMultiClient, setIsMultiClient] = useState(false);

  // Dynamic submit-config: per-target extra fields keyed by clientId
  const [formConfigByClient, setFormConfigByClient] = useState<Record<string, ClientFormConfig>>({});
  const [extraFields, setExtraFields] = useState<Record<string, string>>({});
  // Whether the Submit Case page is enabled for this org (super-admin toggle)
  const [pageEnabled, setPageEnabled] = useState(true);

  // Attorney info (from session - read only)
  const [attorneyEmail, setAttorneyEmail] = useState<string>('');
  const [attorneyName, setAttorneyName] = useState<string>('');

  // Dynamic referral types from Monday.com
  const [referralOptions, setReferralOptions] = useState<ReferralOption[]>([]);
  const [loadingReferralTypes, setLoadingReferralTypes] = useState(false);

  // Fetch available clients and attorney info on mount
  useEffect(() => {
    loadTargets();
    fetchAttorneyInfo();
  }, []);

  // Prefer the dynamic submit-config for routing/targets; fall back to the
  // existing dashboard-config resolution if it fails or returns no targets.
  const loadTargets = async () => {
    setLoading(true);
    const ok = await fetchSubmitConfig();
    if (ok) {
      setLoading(false);
    } else {
      await fetchAvailableClients();
    }
  };

  const fetchSubmitConfig = async (): Promise<boolean> => {
    try {
      const response = await fetch('/api/stakeholder/cases/submit-config', {
        credentials: 'include'
      });
      if (!response.ok) return false;

      const data = await response.json();
      setPageEnabled(data.pageEnabled !== false);
      const targets: AvailableClient[] = Array.isArray(data.targets) ? data.targets : [];
      if (!data.success || targets.length === 0) return false;

      setAvailableClients(targets);
      setFormConfigByClient(data.formConfigByClient || {});
      // Only surface a picker when the user may choose among multiple targets.
      setIsMultiClient(data.userSelectable === true && targets.length > 1);
      setSelectedClient(data.defaultClientId || targets[0].clientId);
      return true;
    } catch (err) {
      console.error('Error fetching submit config:', err);
      return false;
    }
  };

  const fetchAttorneyInfo = async () => {
    try {
      const response = await fetch('/api/stakeholder/me', { credentials: 'include' });
      if (response.ok) {
        const data = await response.json();
        setAttorneyEmail(data.email || '');
        setAttorneyName(data.name || '');
      }
    } catch (err) {
      console.error('Error fetching attorney info:', err);
    }
  };

  const fetchAvailableClients = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/stakeholder/dashboard-config', {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();

        // Check if multi-client attorney
        // API returns availableClients array for multi-client attorneys
        if (data.multiClient && data.availableClients && data.availableClients.length > 0) {
          const clients: AvailableClient[] = data.availableClients.map((c: any) => ({
            clientId: c.clientId,
            clientName: c.clientName
          }));

          setAvailableClients(clients);
          setIsMultiClient(clients.length > 1);

          // If single client, auto-select it
          if (clients.length === 1) {
            setSelectedClient(clients[0].clientId);
          }
        } else if (data.clientDashboards && data.clientDashboards.length > 0) {
          // Fallback: Extract from clientDashboards if availableClients not present
          const clients: AvailableClient[] = data.clientDashboards.map((cd: any) => ({
            clientId: cd.clientId,
            clientName: cd.clientName
          }));

          setAvailableClients(clients);
          setIsMultiClient(clients.length > 1);

          if (clients.length === 1) {
            setSelectedClient(clients[0].clientId);
          }
        } else if (data.dashboards?.[0]?.clientId) {
          // Single client scenario - extract from dashboards
          const clientInfo = {
            clientId: data.dashboards[0].clientId,
            clientName: data.dashboards[0].clientName || data.dashboards[0].clientId
          };
          setAvailableClients([clientInfo]);
          setSelectedClient(clientInfo.clientId);
          setIsMultiClient(false);
        } else {
          // Fallback: Try to get from first dashboard
          const firstDashboard = data.dashboards?.[0];
          if (firstDashboard) {
            const clientInfo = {
              clientId: firstDashboard.clientId || 'unknown',
              clientName: firstDashboard.clientName || 'Default Client'
            };
            setAvailableClients([clientInfo]);
            setSelectedClient(clientInfo.clientId);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching clients:', err);
      setError('Failed to load client information');
    } finally {
      setLoading(false);
    }
  };

  // Fetch referral types when client changes
  useEffect(() => {
    if (selectedClient) {
      fetchReferralTypes(selectedClient);
    }
  }, [selectedClient]);

  // --- Autofill helpers: fields the admin set to auto-fill (fixed/today/copy/etc.) are
  // shown pre-filled + read-only; the actual value is applied server-side at submit. ---
  const isAutofillField = (field: SubmitConfigField): boolean =>
    !!field.autofill && !!field.autofill.source && field.autofill.source !== 'none';

  const resolveAutofillValue = (field: SubmitConfigField): string => {
    const af = field.autofill;
    if (!af || !af.source || af.source === 'none') return '';
    if (af.source === 'today') return new Date().toISOString().slice(0, 10);
    if (af.source === 'copyFromField') {
      const key = af.value || '';
      const std: Record<string, string> = {
        patientName, dateOfBirth, dateOfInjury, referralType, phoneNumber, address, patientEmail,
      };
      return std[key] ?? extraFields[key] ?? '';
    }
    // fixed / statusDefault / anything else
    return af.value || '';
  };

  // Reset dynamic extra fields when the target practice changes (different practice →
  // different extra fields). Pre-fill any autofill fields (e.g. a fixed "Law Firm" value)
  // so they display their value and pass validation.
  useEffect(() => {
    const cfg = formConfigByClient[selectedClient];
    if (cfg?.dynamic && Array.isArray(cfg.fields)) {
      const initial: Record<string, string> = {};
      for (const f of cfg.fields) {
        if (isAutofillField(f)) {
          const v = resolveAutofillValue(f);
          if (v) initial[f.columnId] = v;
        }
      }
      setExtraFields(initial);
    } else {
      setExtraFields({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClient, formConfigByClient]);

  const fetchReferralTypes = async (clientId: string) => {
    try {
      setLoadingReferralTypes(true);
      setReferralOptions([]); // Clear previous options
      setReferralType(''); // Reset selection

      const response = await fetch(`/api/stakeholder/cases/referral-types?clientId=${clientId}`, {
        credentials: 'include'
      });

      if (response.ok) {
        const data = await response.json();
        if (data.referralOptions && data.referralOptions.length > 0) {
          setReferralOptions(data.referralOptions);
        }
      } else {
        console.error('Failed to fetch referral types');
      }
    } catch (err) {
      console.error('Error fetching referral types:', err);
    } finally {
      setLoadingReferralTypes(false);
    }
  };

  // Check for duplicate case
  const checkForDuplicate = async () => {
    if (!patientName.trim() || !dateOfBirth) return;

    const clientToCheck = selectedClient || availableClients[0]?.clientId;
    if (!clientToCheck) return;

    try {
      setCheckingDuplicate(true);
      setDuplicateWarning(null);

      const response = await fetch('/api/stakeholder/cases/check-duplicate', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          clientId: clientToCheck,
          patientName: patientName.trim(),
          dateOfBirth
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.isDuplicate) {
          const sources: string[] = [];
          if (data.portalDuplicate) sources.push('Portal');
          if (data.mondayDuplicate) sources.push('Monday.com');

          const warningMsg = `Case already exists in ${sources.join(' and ')}!`;
          setDuplicateWarning(warningMsg);
          toast.warning(warningMsg, {
            description: 'A case with this patient name and date of birth already exists.',
            duration: 5000
          });
        }
      }
    } catch (err) {
      console.error('Error checking duplicate:', err);
    } finally {
      setCheckingDuplicate(false);
    }
  };

  // Check for duplicate when patient name or DOB changes
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (patientName.trim() && dateOfBirth) {
        checkForDuplicate();
      } else {
        setDuplicateWarning(null);
      }
    }, 500); // Debounce 500ms

    return () => clearTimeout(timeoutId);
  }, [patientName, dateOfBirth, selectedClient]);

  const formatPhoneNumber = (value: string) => {
    // Remove all non-digits
    const digits = value.replace(/\D/g, '');

    // Format as (XXX) XXX-XXXX for US numbers
    if (digits.length <= 3) {
      return digits;
    } else if (digits.length <= 6) {
      return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
    } else {
      return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhoneNumber(formatted);
  };

  const validateForm = (): string | null => {
    if (isMultiClient && !selectedClient) {
      return 'Please select a client/practice';
    }
    // Fully dynamic form: validate only the configured fields.
    if (formConfigByClient[selectedClient]?.dynamic === true) {
      const fields = formConfigByClient[selectedClient]?.fields || [];
      for (const field of fields) {
        // Autofill fields are set automatically at submit — don't require user input.
        if (isAutofillField(field)) continue;
        if (field.required && !(extraFields[field.columnId] || '').trim()) {
          return `${field.label} is required`;
        }
      }
      return null;
    }
    if (!patientName.trim()) {
      return 'Patient name is required';
    }
    if (!dateOfBirth) {
      return 'Date of birth is required';
    }
    if (!dateOfInjury) {
      return 'Date of injury is required';
    }
    if (!referralType) {
      return 'Referral type is required';
    }
    if (!phoneNumber || phoneNumber.replace(/\D/g, '').length < 10) {
      return 'Valid phone number is required (10 digits)';
    }
    if (!address.trim()) {
      return 'Address is required';
    }
    if (patientEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patientEmail)) {
      return 'Please enter a valid email address';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate
    const validationError = validateForm();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    // Confirm if duplicate exists
    if (duplicateWarning) {
      const confirmed = window.confirm(
        'Warning: A case with this patient name and date of birth already exists in the system.\n\nAre you sure you want to create another case?'
      );
      if (!confirmed) {
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      const targetClientId = selectedClient || availableClients[0]?.clientId;
      const cfg = formConfigByClient[selectedClient];

      let body: Record<string, any>;
      if (cfg?.dynamic === true) {
        // Fully dynamic form: send only the configured fields.
        const nameField = (cfg.fields || []).find((f) => f.isName);
        body = {
          clientId: targetClientId,
          dynamicSubmit: true,
          itemName: nameField ? (extraFields[nameField.columnId] || '').trim() : '',
          extraFields
        };
      } else {
        // Standard form (current behavior).
        const requestData: CaseSubmissionRequest = {
          clientId: targetClientId,
          patientName: patientName.trim(),
          dateOfBirth,
          dateOfInjury,
          referralType,
          phoneRegion,
          phoneNumber: phoneNumber.replace(/\D/g, ''),
          address: address.trim(),
          patientEmail: patientEmail.trim() || undefined
        };
        body = { ...requestData, clientId: targetClientId };
      }

      const response = await fetch('/api/stakeholder/cases/submit', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(body)
      });

      const result: CaseSubmissionResponse = await response.json();

      if (result.success) {
        setSuccess(true);
        toast.success('Case submitted successfully!');

        // Reset form after short delay
        setTimeout(() => {
          resetForm();
          setSuccess(false);
        }, 3000);
      } else {
        throw new Error(result.error || 'Failed to submit case');
      }
    } catch (err: any) {
      console.error('Error submitting case:', err);
      setError(err.message || 'Failed to submit case');
      toast.error(err.message || 'Failed to submit case');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setPatientName('');
    setDateOfBirth('');
    setDateOfInjury('');
    setReferralType('');
    setPhoneNumber('');
    setAddress('');
    setPatientEmail('');
    setExtraFields({});
    setDuplicateWarning(null);
    // Keep client selection and phone region
  };

  // Submit-config for the currently selected target practice.
  const cfg = formConfigByClient[selectedClient];
  const isDynamic = cfg?.dynamic === true;
  const dynamicFields: SubmitConfigField[] = cfg?.fields || [];

  const selectClassName =
    'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

  // Render a single fully-dynamic field based on its Monday column type.
  const renderDynamicField = (field: SubmitConfigField) => {
    const id = `dyn-${field.columnId}`;
    // Autofill fields show their auto value and can't be edited (the server applies it).
    const autofilled = isAutofillField(field);
    const value = autofilled ? resolveAutofillValue(field) : (extraFields[field.columnId] || '');
    const setValue = (v: string) =>
      setExtraFields((prev) => ({ ...prev, [field.columnId]: v }));
    const type = field.type;
    const isNameField = field.isName || type === 'name';

    let control: React.ReactNode;
    if (type === 'status' || type === 'color' || type === 'dropdown') {
      control = (
        <select
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required={field.required && !autofilled}
          disabled={autofilled}
          className={selectClassName}
        >
          <option value="">Select…</option>
          {(field.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    } else if (type === 'long_text') {
      control = (
        <Textarea
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={3}
          required={field.required && !autofilled}
          disabled={autofilled}
        />
      );
    } else {
      const inputType = isNameField
        ? 'text'
        : type === 'date'
          ? 'date'
          : type === 'email'
            ? 'email'
            : type === 'phone'
              ? 'tel'
              : type === 'numbers' || type === 'numeric'
                ? 'number'
                : 'text';
      control = (
        <Input
          id={id}
          type={inputType}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          required={field.required && !autofilled}
          disabled={autofilled}
        />
      );
    }

    return (
      <div key={field.columnId} className="space-y-2">
        <Label htmlFor={id} className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-neutral-500" />
          {field.label} {field.required && '*'}
          {autofilled && <span className="text-xs font-normal text-neutral-400">(auto-filled)</span>}
        </Label>
        {control}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex h-screen bg-neutral-50">
        <Sidebar userRole="attorney" />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 flex items-center justify-center">
            <div className="flex items-center gap-2 text-neutral-600">
              <Loader className="h-5 w-5" />
              <span>Loading...</span>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-neutral-50">
      <Sidebar userRole="attorney" />

      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto">
            {/* Page Header */}
            <div className="mb-6">
              <h1 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
                <FileText className="h-6 w-6 text-primary" />
                Submit New Case
              </h1>
              <p className="text-neutral-600 mt-1">
                Submit a new patient referral to the case management system
              </p>
            </div>

            {/* Page disabled by super admin: show unavailable notice instead of the form */}
            {pageEnabled === false ? (
              <Card>
                <CardContent className="pt-6 text-center">
                  <AlertCircle className="h-10 w-10 text-neutral-400 mx-auto mb-4" />
                  <h2 className="text-lg font-semibold text-neutral-900 mb-2">
                    Submit Case Unavailable
                  </h2>
                  <p className="text-neutral-600">
                    Submitting cases is not enabled for your organization. Please contact your administrator.
                  </p>
                </CardContent>
              </Card>
            ) : (
            <>
            {/* Success Message */}
            {success && (
              <Alert className="mb-6 border-green-200 bg-green-50">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  Case submitted successfully! The patient has been added to the Case Management board.
                </AlertDescription>
              </Alert>
            )}

            {/* Error Message */}
            {error && (
              <Alert variant="destructive" className="mb-6">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Duplicate Warning */}
            {duplicateWarning && (
              <Alert className="mb-6 border-amber-200 bg-amber-50">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800">
                  <strong>Warning:</strong> {duplicateWarning}
                  <br />
                  <span className="text-sm">A case with this patient name and date of birth already exists. Please verify before submitting.</span>
                </AlertDescription>
              </Alert>
            )}

            {/* Form Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5" />
                  Patient Information
                </CardTitle>
                <CardDescription>
                  Fill in the patient details below. All fields marked with * are required.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Client Selection (for multi-client attorneys) */}
                  {/* Attorney Info (Read-only) */}
                  {attorneyEmail && (
                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg space-y-2">
                      <p className="text-sm font-medium text-blue-800">Submitting As:</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-blue-600">Attorney Name</Label>
                          <p className="text-sm font-medium text-blue-900">{attorneyName || 'N/A'}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-blue-600">Attorney Email</Label>
                          <p className="text-sm font-medium text-blue-900">{attorneyEmail}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Client Selection (for multi-client attorneys) */}
                  {isMultiClient && (
                    <div className="space-y-2">
                      <Label htmlFor="client" className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-neutral-500" />
                        Select Practice *
                      </Label>
                      <Select value={selectedClient} onValueChange={setSelectedClient}>
                        <SelectTrigger id="client">
                          <SelectValue placeholder="Select a practice..." />
                        </SelectTrigger>
                        <SelectContent>
                          {availableClients.map((client) => (
                            <SelectItem key={client.clientId} value={client.clientId}>
                              {client.clientName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {/* Standard Patient Information fields (non-dynamic practices) */}
                  {!isDynamic && (
                  <>
                  {/* Patient Name */}
                  <div className="space-y-2">
                    <Label htmlFor="patientName" className="flex items-center gap-2">
                      <User className="h-4 w-4 text-neutral-500" />
                      Patient Name *
                      {checkingDuplicate && (
                        <Loader className="h-3 w-3 text-neutral-400" />
                      )}
                      {duplicateWarning && !checkingDuplicate && (
                        <span className="text-amber-600 text-xs">(Duplicate found)</span>
                      )}
                    </Label>
                    <Input
                      id="patientName"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Enter patient's full name"
                      required
                      className={duplicateWarning ? 'border-amber-400 focus:ring-amber-400' : ''}
                    />
                  </div>

                  {/* Date Fields Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Date of Birth */}
                    <div className="space-y-2">
                      <Label htmlFor="dob" className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-neutral-500" />
                        Date of Birth *
                      </Label>
                      <Input
                        id="dob"
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        required
                      />
                    </div>

                    {/* Date of Injury */}
                    <div className="space-y-2">
                      <Label htmlFor="doi" className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-neutral-500" />
                        Date of Injury *
                      </Label>
                      <Input
                        id="doi"
                        type="date"
                        value={dateOfInjury}
                        onChange={(e) => setDateOfInjury(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {/* Referral Type */}
                  {/* Referral Type - Dynamic from Monday.com */}
                  <div className="space-y-2">
                    <Label htmlFor="referralType" className="flex items-center gap-2">
                      <ClipboardList className="h-4 w-4 text-neutral-500" />
                      Referral Type *
                      {loadingReferralTypes && (
                        <Loader className="h-3 w-3 text-neutral-400" />
                      )}
                    </Label>
                    <Select
                      value={referralType}
                      onValueChange={setReferralType}
                      disabled={loadingReferralTypes || referralOptions.length === 0}
                    >
                      <SelectTrigger id="referralType">
                        <SelectValue placeholder={
                          loadingReferralTypes
                            ? "Loading options..."
                            : referralOptions.length === 0
                              ? "Select a client first"
                              : "Select referral type..."
                        } />
                      </SelectTrigger>
                      <SelectContent>
                        {referralOptions.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Phone Number with Region */}
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-neutral-500" />
                      Phone Number *
                    </Label>
                    <div className="flex gap-2">
                      <Select value={phoneRegion} onValueChange={setPhoneRegion}>
                        <SelectTrigger className="w-[180px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PHONE_REGIONS.map((region) => (
                            <SelectItem key={`${region.code}-${region.country}`} value={region.code}>
                              {region.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        id="phone"
                        type="tel"
                        value={phoneNumber}
                        onChange={handlePhoneChange}
                        placeholder="(555) 123-4567"
                        className="flex-1"
                        required
                      />
                    </div>
                  </div>

                  {/* Address */}
                  <div className="space-y-2">
                    <Label htmlFor="address" className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-neutral-500" />
                      Address *
                    </Label>
                    <Textarea
                      id="address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Enter full address (street, city, state, ZIP)"
                      rows={3}
                      required
                    />
                  </div>

                  {/* Patient Email (Optional) */}
                  <div className="space-y-2">
                    <Label htmlFor="email" className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-neutral-500" />
                      Patient Email <span className="text-neutral-400 text-sm">(Optional)</span>
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      value={patientEmail}
                      onChange={(e) => setPatientEmail(e.target.value)}
                      placeholder="patient@email.com"
                    />
                  </div>

                  </>
                  )}

                  {/* Fully dynamic form fields (configured practices) */}
                  {isDynamic && dynamicFields.map(renderDynamicField)}

                  {/* Submit Button */}
                  <div className="pt-4 flex gap-3">
                    <Button
                      type="submit"
                      disabled={submitting}
                      className="flex-1"
                    >
                      {submitting ? (
                        <>
                          <Loader className="h-4 w-4 mr-2" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4 mr-2" />
                          Submit Case
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetForm}
                      disabled={submitting}
                    >
                      Clear Form
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Info Card */}
            <Card className="mt-6 bg-blue-50 border-blue-200">
              <CardContent className="pt-6">
                <div className="flex gap-3">
                  <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-800">
                    <p className="font-medium mb-1">What happens next?</p>
                    <ul className="list-disc list-inside space-y-1 text-blue-700">
                      <li>The case will be created in the Monday.com Case Management board</li>
                      <li>Status will be set to "New Referral"</li>
                      <li>Your attorney profile will be automatically linked to the case</li>
                      <li>You can view the case in your Case Management dashboard</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
            </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
