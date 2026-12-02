'use client';

import { useState, useEffect, useCallback, useMemo, useRef, type FormEvent, type ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Plus,
  Trash2,
  KeyRound,
  Pencil,
  AlertCircle,
  CheckCircle,
  Eye,
  EyeOff,
  ChevronDown,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  validateOAuthApp,
  splitList,
  type OAuthAppField,
  type OAuthAppFieldErrors,
} from '@/lib/monday-oauth-app-validation';

import { Loader } from '@/components/ui/loader';
/**
 * Super-admin management of a practice's Monday.com OAuth apps.
 *
 * These are the per-client app credentials the CaseMovers extension needs in
 * order to run per-user OAuth: with them stored here, a user signs into Monday
 * with their own login and never has to type an App ID, Client ID or Client
 * Secret. The secret is encrypted server-side and never read back, so an
 * existing app shows "Secret on file" rather than a value.
 *
 * Form rules (kept deliberately):
 *  - Inputs carry NO example values as placeholders. Realistic-looking examples read
 *    as "already filled in"; guidance lives in the hint under each field instead.
 *  - Validation is lib/monday-oauth-app-validation.ts, the same rules the API route
 *    enforces, shown next to the field rather than only in a toast.
 *  - "Add" can never overwrite an existing app (the route answers 409).
 */

interface OAuthApp {
  appId: string;
  name: string;
  clientId: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
  redirectUris: string[];
  isDefault: boolean;
  hasSecret: boolean;
}

interface OAuthAppsManagerProps {
  clientId: string;
  csrfToken: string;
}

const DEFAULT_TOKEN_URL = 'https://auth.monday.com/oauth2/token';

const BLANK_FORM = {
  appId: '',
  name: '',
  clientId_oauth: '',
  clientSecret: '',
  redirectUris: '',
  scopes: '',
  tokenUrl: '',
  isDefault: false,
};
type FormState = typeof BLANK_FORM;

/** Which form key backs each validated field, and the element to focus on error. */
const FIELD_ORDER: { field: OAuthAppField; inputId: string; advanced?: boolean }[] = [
  { field: 'appId', inputId: 'oauth-app-id' },
  { field: 'clientId', inputId: 'oauth-client-id' },
  { field: 'clientSecret', inputId: 'oauth-client-secret' },
  { field: 'name', inputId: 'oauth-app-name' },
  { field: 'redirectUris', inputId: 'oauth-redirects' },
  { field: 'scopes', inputId: 'oauth-scopes', advanced: true },
  { field: 'tokenUrl', inputId: 'oauth-token-url', advanced: true },
];

/** Keeps browsers and password managers from pre-filling credential-looking fields. */
const NO_AUTOFILL = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-form-type': 'other',
} as const;

function Field({
  inputId,
  label,
  tag,
  hint,
  error,
  className,
  children,
}: {
  inputId: string;
  label: string;
  tag?: 'required' | 'optional' | 'recommended';
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={inputId}>
          {label}
          {tag === 'required' && (
            <span className="text-red-600" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </Label>
        {tag && tag !== 'required' && (
          <span className="text-xs text-gray-500">{tag === 'optional' ? 'Optional' : 'Recommended'}</span>
        )}
      </div>
      <div className="mt-1.5">{children}</div>
      {error ? (
        <p id={`${inputId}-error`} role="alert" className="mt-1.5 flex items-start gap-1 text-xs text-red-600">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="mt-1.5 text-xs text-gray-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function OAuthAppsManager({ clientId, csrfToken }: OAuthAppsManagerProps) {
  const [apps, setApps] = useState<OAuthApp[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>({ ...BLANK_FORM });
  const [touched, setTouched] = useState<Partial<Record<OAuthAppField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<OAuthAppFieldErrors>({});
  const [showSecret, setShowSecret] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<OAuthApp | null>(null);
  const [deleting, setDeleting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const resetForm = useCallback(() => {
    setShowForm(false);
    setEditingAppId(null);
    setForm({ ...BLANK_FORM });
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
    setShowSecret(false);
    setAdvancedOpen(false);
  }, []);

  const fetchApps = useCallback(async () => {
    if (!clientId || !csrfToken) return;
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await fetch(`/api/admin/monday/oauth-apps?clientId=${encodeURIComponent(clientId)}`, {
        headers: { 'x-csrf-token': csrfToken },
      });
      if (res.ok) {
        const data = await res.json();
        setApps(Array.isArray(data.apps) ? data.apps : []);
      } else {
        const err = await res.json().catch(() => ({}));
        setLoadFailed(true);
        toast.error(err.error || 'Failed to load OAuth apps');
      }
    } catch {
      setLoadFailed(true);
      toast.error('Failed to load OAuth apps');
    } finally {
      setLoading(false);
    }
  }, [clientId, csrfToken]);

  // A different practice: never carry a half-typed form (or secret) across.
  useEffect(() => {
    resetForm();
    setApps([]);
    fetchApps();
  }, [fetchApps, resetForm]);

  // Bring the form into view and put the cursor in the first field to fill.
  useEffect(() => {
    if (!showForm) return;
    const target = document.getElementById(editingAppId ? 'oauth-app-name' : 'oauth-app-id');
    formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    target?.focus({ preventScroll: true });
  }, [showForm, editingAppId]);

  const startAdd = () => {
    resetForm();
    setShowForm(true);
  };

  const startEdit = (app: OAuthApp) => {
    resetForm();
    setEditingAppId(app.appId);
    const customTokenUrl = app.tokenUrl && app.tokenUrl !== DEFAULT_TOKEN_URL ? app.tokenUrl : '';
    setForm({
      appId: app.appId,
      name: app.name || '',
      clientId_oauth: app.clientId || '',
      // Always blank: the stored secret is never returned. Leaving it empty on
      // save preserves it.
      clientSecret: '',
      redirectUris: (app.redirectUris || []).join('\n'),
      scopes: (app.scopes || []).join(', '),
      tokenUrl: customTokenUrl,
      isDefault: app.isDefault,
    });
    setAdvancedOpen((app.scopes || []).length > 0 || !!customTokenUrl);
    setShowForm(true);
  };

  const parsed = useMemo(
    () => ({
      appId: form.appId.trim(),
      name: form.name.trim(),
      clientId: form.clientId_oauth.trim(),
      clientSecret: form.clientSecret.trim(),
      redirectUris: form.redirectUris.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      scopes: splitList(form.scopes),
      tokenUrl: form.tokenUrl.trim(),
    }),
    [form]
  );

  const clientErrors = useMemo(() => {
    const errors = validateOAuthApp(parsed, { requireSecret: !editingAppId });
    if (!editingAppId && !errors.appId && apps.some((a) => a.appId === parsed.appId)) {
      errors.appId = 'This app is already set up for this practice. Use Edit on it in the list above.';
    }
    return errors;
  }, [parsed, editingAppId, apps]);

  /** The message to show under a field right now (nothing until it has been visited). */
  const errorFor = (field: OAuthAppField): string | undefined =>
    serverErrors[field] || (submitted || touched[field] ? clientErrors[field] : undefined);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K], field?: OAuthAppField) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (field && serverErrors[field]) {
      setServerErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const markTouched = (field: OAuthAppField) => setTouched((prev) => ({ ...prev, [field]: true }));

  const a11y = (inputId: string, field: OAuthAppField) => {
    const error = errorFor(field);
    return {
      id: inputId,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${inputId}-error` : `${inputId}-hint`,
      onBlur: () => markTouched(field),
    };
  };
  const invalidClass = (field: OAuthAppField) =>
    errorFor(field) ? 'border-red-500 focus-visible:ring-red-500' : '';

  const focusFirstError = (errors: OAuthAppFieldErrors) => {
    const first = FIELD_ORDER.find((f) => errors[f.field]);
    if (!first) return;
    if (first.advanced) setAdvancedOpen(true);
    // After the advanced section (if any) has rendered.
    setTimeout(() => document.getElementById(first.inputId)?.focus(), 0);
  };

  const handleSave = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) return;
    setSubmitted(true);
    if (Object.keys(clientErrors).length > 0) {
      focusFirstError(clientErrors);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/monday/oauth-apps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        body: JSON.stringify({
          clientId,
          // Tells the server this is an add, so it refuses to replace an existing app.
          create: !editingAppId,
          appId: parsed.appId,
          clientId_oauth: parsed.clientId,
          // Omitted when blank so an edit keeps the stored secret
          clientSecret: parsed.clientSecret || undefined,
          name: parsed.name || undefined,
          tokenUrl: parsed.tokenUrl || undefined,
          // Always sent, so clearing the box on an edit really clears the list.
          scopes: parsed.scopes,
          redirectUris: parsed.redirectUris,
          isDefault: form.isDefault,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success(editingAppId ? 'OAuth app updated' : 'OAuth app added');
        setApps(Array.isArray(data.apps) ? data.apps : []);
        resetForm();
      } else {
        const fieldErrors: OAuthAppFieldErrors =
          data.fieldErrors && typeof data.fieldErrors === 'object' ? data.fieldErrors : {};
        setServerErrors(fieldErrors);
        focusFirstError(fieldErrors);
        toast.error(data.error || 'Failed to save OAuth app');
      }
    } catch {
      toast.error('Could not reach the server. Nothing was saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const app = pendingDelete;
    if (!app || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/admin/monday/oauth-apps?clientId=${encodeURIComponent(clientId)}&appId=${encodeURIComponent(app.appId)}`,
        { method: 'DELETE', headers: { 'x-csrf-token': csrfToken } }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('OAuth app removed');
        setApps(Array.isArray(data.apps) ? data.apps : []);
        if (editingAppId === app.appId) resetForm();
      } else {
        toast.error(data.error || 'Failed to remove OAuth app');
      }
    } catch {
      toast.error('Could not reach the server. Nothing was removed.');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const isAdding = showForm && !editingAppId;
  const editingApp = editingAppId ? apps.find((a) => a.appId === editingAppId) : undefined;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" />
              Extension OAuth Apps
            </CardTitle>
            <CardDescription>
              Monday.com app credentials for the CaseMovers extension. With these saved,
              users sign in with their own Monday login and never enter an App ID,
              Client ID or Secret.
            </CardDescription>
          </div>
          <Button onClick={startAdd} size="sm" disabled={!clientId || isAdding} className="shrink-0">
            <Plus className="h-4 w-4 mr-1" />
            Add App
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500 py-4">
            <Loader className="h-4 w-4" />
            Loading OAuth apps…
          </div>
        ) : loadFailed ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>The saved apps could not be loaded, so this list may be incomplete.</span>
              <Button variant="outline" size="sm" onClick={fetchApps}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : apps.length === 0 ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              No OAuth apps configured. Extension users for this practice will be prompted
              to enter a Client ID and Secret themselves before they can connect to Monday.
            </AlertDescription>
          </Alert>
        ) : (
          <ul className="space-y-3">
            {apps.map((app) => (
              <li
                key={app.appId}
                className={`flex items-start justify-between gap-4 rounded-md border p-3 ${
                  editingAppId === app.appId ? 'border-blue-400 bg-blue-50/40' : ''
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">{app.name}</span>
                    {app.isDefault && <Badge variant="secondary">Default</Badge>}
                    {app.hasSecret ? (
                      <Badge variant="outline" className="text-green-700 border-green-300">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Secret on file
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-amber-700 border-amber-300">
                        No secret
                      </Badge>
                    )}
                    {editingAppId === app.appId && <Badge variant="outline">Editing</Badge>}
                  </div>
                  <div className="text-xs text-gray-500 font-mono break-all">
                    App ID {app.appId} · Client ID {app.clientId}
                  </div>
                  {app.redirectUris.length > 0 ? (
                    <div className="text-xs text-gray-500 break-all">
                      Redirect: {app.redirectUris.join(', ')}
                    </div>
                  ) : (
                    <div className="text-xs text-amber-700">
                      No redirect URLs saved, so extension sign-in through the portal is refused.
                    </div>
                  )}
                  {app.scopes.length > 0 && (
                    <div className="text-xs text-gray-500 break-all">
                      Scopes: {app.scopes.join(' ')}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => startEdit(app)}
                    aria-label={`Edit ${app.name}`}
                    title="Edit"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingDelete(app)}
                    className="text-red-600 hover:text-red-700"
                    aria-label={`Remove ${app.name}`}
                    title="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {showForm && (
          <form
            ref={formRef}
            onSubmit={handleSave}
            noValidate
            autoComplete="off"
            aria-labelledby="oauth-form-title"
            className="rounded-lg border bg-gray-50/70 p-4 sm:p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 id="oauth-form-title" className="font-semibold text-sm">
                  {editingAppId ? `Edit ${editingApp?.name || `app ${editingAppId}`}` : 'Add a Monday OAuth app'}
                </h4>
                <p className="mt-1 text-xs text-gray-500">
                  {editingAppId
                    ? 'Change what you need and save. The stored secret stays as it is unless you enter a new one.'
                    : 'Copy each value from the app’s Basic Information page in Monday’s Developer Center. Nothing is saved until you choose Add app.'}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetForm}
                disabled={saving}
                aria-label="Close form"
                className="-mr-2 -mt-1 shrink-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                inputId="oauth-app-id"
                label="App ID"
                tag="required"
                error={errorFor('appId')}
                hint={editingAppId ? 'The App ID identifies this app and cannot be changed.' : 'Numbers only.'}
              >
                <Input
                  {...NO_AUTOFILL}
                  {...a11y('oauth-app-id', 'appId')}
                  name="monday-app-id"
                  inputMode="numeric"
                  className={`bg-white font-mono ${invalidClass('appId')}`}
                  value={form.appId}
                  disabled={!!editingAppId}
                  onChange={(e) => setField('appId', e.target.value.replace(/\s+/g, ''), 'appId')}
                />
              </Field>

              <Field
                inputId="oauth-client-id"
                label="Client ID"
                tag="required"
                error={errorFor('clientId')}
                hint="Not secret. The extension sends it when a user signs in."
              >
                <Input
                  {...NO_AUTOFILL}
                  {...a11y('oauth-client-id', 'clientId')}
                  name="monday-oauth-client-id"
                  className={`bg-white font-mono ${invalidClass('clientId')}`}
                  value={form.clientId_oauth}
                  onChange={(e) => setField('clientId_oauth', e.target.value.replace(/\s+/g, ''), 'clientId')}
                />
              </Field>

              <Field
                className="sm:col-span-2"
                inputId="oauth-client-secret"
                label={editingAppId ? 'New Client Secret' : 'Client Secret'}
                tag={editingAppId ? 'optional' : 'required'}
                error={errorFor('clientSecret')}
                hint={
                  editingAppId
                    ? editingApp?.hasSecret
                      ? 'A secret is on file. Leave this empty to keep it, or enter a new one to replace it.'
                      : 'No secret is on file for this app. Enter one so users can sign in.'
                    : 'Stored encrypted and never shown again after saving.'
                }
              >
                <div className="relative">
                  <Input
                    {...NO_AUTOFILL}
                    {...a11y('oauth-client-secret', 'clientSecret')}
                    name="monday-oauth-client-secret"
                    type={showSecret ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`bg-white pr-10 font-mono ${invalidClass('clientSecret')}`}
                    value={form.clientSecret}
                    onChange={(e) => setField('clientSecret', e.target.value.trim(), 'clientSecret')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecret((v) => !v)}
                    aria-label={showSecret ? 'Hide secret' : 'Show secret'}
                    aria-pressed={showSecret}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-gray-500 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              <Field
                className="sm:col-span-2"
                inputId="oauth-app-name"
                label="Name"
                tag="optional"
                error={errorFor('name')}
                hint="A label for this list, such as the practice or Monday account it belongs to."
              >
                <Input
                  {...NO_AUTOFILL}
                  {...a11y('oauth-app-name', 'name')}
                  name="monday-app-label"
                  maxLength={120}
                  className={`bg-white ${invalidClass('name')}`}
                  value={form.name}
                  onChange={(e) => setField('name', e.target.value, 'name')}
                />
              </Field>
            </div>

            <Field
              inputId="oauth-redirects"
              label="Redirect URLs"
              tag="recommended"
              error={errorFor('redirectUris')}
              hint="One per line, exactly as listed under OAuth → Redirect URLs on the Monday app. Only the extension’s https://<extension id>.chromiumapp.org/ address or the CaseMovers callback page is accepted. A sign-in from any other address is refused, and with none saved every sign-in through the portal is refused."
            >
              <Textarea
                {...NO_AUTOFILL}
                {...a11y('oauth-redirects', 'redirectUris')}
                name="monday-redirect-urls"
                rows={3}
                wrap="off"
                className={`bg-white font-mono text-xs ${invalidClass('redirectUris')}`}
                value={form.redirectUris}
                onChange={(e) => setField('redirectUris', e.target.value, 'redirectUris')}
              />
            </Field>

            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-1 rounded text-sm font-medium text-gray-700 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform ${advancedOpen ? '' : '-rotate-90'}`} />
                  Advanced
                  <span className="font-normal text-gray-500">· scopes and token address, rarely needed</span>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field
                    inputId="oauth-scopes"
                    label="Scopes"
                    tag="optional"
                    error={errorFor('scopes')}
                    hint="Separate with commas, for example boards:read, boards:write. Empty uses the extension’s defaults. Each one must be enabled on the Monday app."
                  >
                    <Input
                      {...NO_AUTOFILL}
                      {...a11y('oauth-scopes', 'scopes')}
                      name="monday-scopes"
                      className={`bg-white font-mono text-xs ${invalidClass('scopes')}`}
                      value={form.scopes}
                      onChange={(e) => setField('scopes', e.target.value, 'scopes')}
                    />
                  </Field>
                  <Field
                    inputId="oauth-token-url"
                    label="Token URL"
                    tag="optional"
                    error={errorFor('tokenUrl')}
                    hint="Only for apps on Monday’s newer sign-in flow. Must be an https address on monday.com; empty uses the standard one."
                  >
                    <Input
                      {...NO_AUTOFILL}
                      {...a11y('oauth-token-url', 'tokenUrl')}
                      name="monday-token-url"
                      inputMode="url"
                      className={`bg-white font-mono text-xs ${invalidClass('tokenUrl')}`}
                      value={form.tokenUrl}
                      onChange={(e) => setField('tokenUrl', e.target.value.trim(), 'tokenUrl')}
                    />
                  </Field>
                </div>
              </CollapsibleContent>
            </Collapsible>

            <div className="flex items-center gap-2">
              <Checkbox
                id="oauth-is-default"
                checked={form.isDefault}
                onCheckedChange={(checked) => setField('isDefault', checked === true)}
              />
              <Label htmlFor="oauth-is-default" className="text-sm font-normal">
                Use as this practice&apos;s default Monday app
              </Label>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t pt-4">
              <Button type="submit" disabled={saving}>
                {saving && <Loader className="h-4 w-4 mr-1" />}
                {saving ? 'Saving…' : editingAppId ? 'Save changes' : 'Add app'}
              </Button>
              <Button type="button" variant="outline" onClick={resetForm} disabled={saving}>
                Cancel
              </Button>
              {submitted && Object.keys(clientErrors).length > 0 ? (
                <span role="status" className="text-xs text-red-600">
                  Fix the highlighted {Object.keys(clientErrors).length === 1 ? 'field' : 'fields'} to continue.
                </span>
              ) : (
                <span className="text-xs text-gray-500">
                  <span className="text-red-600">*</span> Required
                </span>
              )}
            </div>
          </form>
        )}
      </CardContent>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => {
          if (!open && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {pendingDelete?.name || 'this app'}?</AlertDialogTitle>
            <AlertDialogDescription>
              Monday app {pendingDelete?.appId} and its stored secret will be deleted for this
              practice. Extension users on this app will be asked for a Client ID and Secret
              the next time they connect to Monday. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Keep app</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 focus-visible:ring-red-600"
            >
              {deleting && <Loader className="h-4 w-4 mr-1" />}
              Remove app
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
