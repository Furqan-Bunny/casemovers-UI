'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { csrfHeaders } from '@/lib/csrf';
import { ItemNameTemplateBuilder, TemplateVariable } from '@/components/admin/item-name-template-builder';
import { toast } from 'sonner';
import {
  FileInput,
  Save,
  AlertCircle,
  Building2,
  Info,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// ---------- Types ----------

interface LinkedClient {
  clientId: string;
  clientName: string;
}

interface SubmitCaseConfig {
  enabled: boolean;
  allowedClientIds: string[];
  defaultClientId: string;
  userSelectable: boolean;
}

interface CompanyRow {
  id: string;
  companyId: string;
  companyName: string;
  companyType: string;
  status: string;
  linkedClients: LinkedClient[];
  submitCaseConfig: SubmitCaseConfig | null;
  submitCasePageEnabled?: boolean;
}

interface ClientOption {
  id: string;
  name: string;
}

interface BoardColumn {
  id: string;
  title: string;
  type: string;
  options?: string[];
}

interface FieldAutofill {
  source: 'none' | 'fixed' | 'copyFromField' | 'statusDefault' | 'today';
  value: string;
}

interface FormField {
  columnId: string;
  label: string;
  type: string;
  visible: boolean;
  required: boolean;
  autofill: FieldAutofill;
  options?: string[];
  order?: number;
}

interface FormConfig {
  enabled: boolean;
  nameTemplate: string;
  fields: FormField[];
}

// Editable row that mirrors a board column + whether it is included in the saved config
interface EditableFieldRow {
  columnId: string;
  title: string;
  type: string;
  options?: string[];
  included: boolean;
  label: string;
  visible: boolean;
  required: boolean;
  autofillSource: FieldAutofill['source'];
  autofillValue: string;
}

const AUTOFILL_SOURCES: { id: FieldAutofill['source']; name: string }[] = [
  { id: 'none', name: 'None (user fills in)' },
  { id: 'fixed', name: 'Fixed value' },
  { id: 'copyFromField', name: 'Copy from patient field' },
  { id: 'statusDefault', name: 'Status default' },
  { id: 'today', name: "Today's date" },
];

// Patient field keys available for copyFromField autofill
const COPY_FROM_FIELD_KEYS = [
  'patientName',
  'dateOfBirth',
  'dateOfInjury',
  'referralType',
  'phone',
  'phoneNumber',
  'address',
  'patientEmail',
  'mrn',
];

export default function SubmitCaseSetupPage() {
  const [topView, setTopView] = useState<'routing' | 'formBuilder'>('routing');

  // Shared data
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ---------- Routing tab state ----------
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('');
  const [routingConfig, setRoutingConfig] = useState<SubmitCaseConfig>({
    enabled: false,
    allowedClientIds: [],
    defaultClientId: '',
    userSelectable: false,
  });
  const [savingRouting, setSavingRouting] = useState(false);
  // Company-level: whether this firm's users see the Submit Case page at all.
  const [pageEnabled, setPageEnabled] = useState(true);

  // ---------- Form builder tab state ----------
  // The form now belongs to a COMPANY: pick a company first, then one of its allowed practices.
  const [formCompanyId, setFormCompanyId] = useState<string>('');
  const [formClientId, setFormClientId] = useState<string>('');
  const [loadingForm, setLoadingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [boardName, setBoardName] = useState<string>('');
  const [boardId, setBoardId] = useState<string>('');
  const [formEnabled, setFormEnabled] = useState(false);
  const [nameTemplate, setNameTemplate] = useState('');
  const [fieldRows, setFieldRows] = useState<EditableFieldRow[]>([]);
  const [savingForm, setSavingForm] = useState(false);

  // Variables offered by the item-name-template builder: the fixed patient fields plus
  // this board's own columns (so the name can be built from any selected column, like the extension).
  const nameVariables: TemplateVariable[] = [
    { token: 'patientName', label: 'Patient Name', group: 'Patient fields' },
    { token: 'dateOfBirth', label: 'Date of Birth', group: 'Patient fields' },
    { token: 'dateOfInjury', label: 'Date of Injury', group: 'Patient fields' },
    { token: 'mrn', label: 'MRN', group: 'Patient fields' },
    { token: 'referralType', label: 'Referral Type', group: 'Patient fields' },
    { token: 'phone', label: 'Phone', group: 'Patient fields' },
    { token: 'address', label: 'Address', group: 'Patient fields' },
    { token: 'patientEmail', label: 'Patient Email', group: 'Patient fields' },
    ...fieldRows
      .filter((r) => r.included && r.columnId !== 'name' && r.type !== 'name')
      .map((r) => ({ token: r.columnId, label: r.label || r.title, group: 'Board columns' })),
  ];

  // ---------- Load companies + clients ----------
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/admin/submit-case', {
        credentials: 'include',
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load submit case configuration');
      }
      setCompanies(data.companies || []);
      setClients(data.clients || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
      setCompanies([]);
      setClients([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ---------- Routing: sync config panel when a company is selected ----------
  useEffect(() => {
    if (!selectedCompanyId) return;
    const company = companies.find((c) => c.companyId === selectedCompanyId);
    const cfg = company?.submitCaseConfig;
    setRoutingConfig({
      enabled: cfg?.enabled ?? false,
      allowedClientIds: cfg?.allowedClientIds ?? [],
      defaultClientId: cfg?.defaultClientId ?? '',
      userSelectable: cfg?.userSelectable ?? false,
    });
    setPageEnabled(company?.submitCasePageEnabled !== false);
  }, [selectedCompanyId, companies]);

  const selectedCompany = companies.find((c) => c.companyId === selectedCompanyId) || null;

  const toggleAllowedClient = (clientId: string, checked: boolean) => {
    setRoutingConfig((prev) => {
      const allowed = checked
        ? [...prev.allowedClientIds, clientId]
        : prev.allowedClientIds.filter((id) => id !== clientId);
      // If the default is no longer allowed, clear it
      const defaultClientId = allowed.includes(prev.defaultClientId)
        ? prev.defaultClientId
        : '';
      return { ...prev, allowedClientIds: allowed, defaultClientId };
    });
  };

  const handleSaveRouting = async () => {
    if (!selectedCompanyId) {
      toast.error('Please select a company first');
      return;
    }
    setSavingRouting(true);
    try {
      const res = await fetch('/api/admin/submit-case', {
        method: 'PUT',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          companyId: selectedCompanyId,
          submitCasePageEnabled: pageEnabled,
          submitCaseConfig: {
            enabled: routingConfig.enabled,
            allowedClientIds: routingConfig.allowedClientIds,
            defaultClientId: routingConfig.defaultClientId,
            userSelectable: routingConfig.userSelectable,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save configuration');
      }
      // Update local company state so the panel stays in sync
      setCompanies((prev) =>
        prev.map((c) =>
          c.companyId === selectedCompanyId
            ? { ...c, submitCaseConfig: { ...routingConfig }, submitCasePageEnabled: pageEnabled }
            : c
        )
      );
      toast.success('Routing configuration saved');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save configuration');
    } finally {
      setSavingRouting(false);
    }
  };

  // ---------- Form builder: load the company's config for the picked practice ----------
  const fetchFormConfig = useCallback(async (companyId: string, clientId: string) => {
    if (!companyId || !clientId) return;
    try {
      setLoadingForm(true);
      setFormError(null);
      const res = await fetch(
        `/api/admin/submit-case/form-config?companyId=${encodeURIComponent(companyId)}&clientId=${encodeURIComponent(clientId)}`,
        {
          credentials: 'include',
          headers: csrfHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load form configuration');
      }

      const columns: BoardColumn[] = data.columns || [];
      const config: FormConfig | null = data.config || null;
      const configuredByColumn = new Map<string, FormField>();
      (config?.fields || []).forEach((f) => configuredByColumn.set(f.columnId, f));

      const rows: EditableFieldRow[] = columns.map((col) => {
        const existing = configuredByColumn.get(col.id);
        return {
          columnId: col.id,
          title: col.title,
          type: col.type,
          // Keep the column's options on the row so save can persist them
          options: col.options,
          included: !!existing,
          label: existing?.label ?? col.title,
          visible: existing?.visible ?? true,
          required: existing?.required ?? false,
          autofillSource: existing?.autofill?.source ?? 'none',
          autofillValue: existing?.autofill?.value ?? '',
        };
      });

      // Included (already-configured) fields first in their saved order,
      // followed by the remaining un-configured columns (stable sort keeps
      // their original board-column order).
      rows.sort((a, b) => {
        if (a.included && b.included) {
          const oa = configuredByColumn.get(a.columnId)?.order ?? 0;
          const ob = configuredByColumn.get(b.columnId)?.order ?? 0;
          return oa - ob;
        }
        if (a.included) return -1;
        if (b.included) return 1;
        return 0;
      });

      setBoardId(data.boardId || '');
      setBoardName(data.boardName || '');
      setFormEnabled(config?.enabled ?? false);
      setNameTemplate(config?.nameTemplate ?? '');
      setFieldRows(rows);
      // Non-fatal: the config still loads, but surface why no columns were returned
      // (e.g. Monday not configured / no case board / API error) so it's actionable.
      setFormError(data.boardError || null);
    } catch (err: any) {
      setFormError(err.message || 'Failed to load form configuration');
      setBoardId('');
      setBoardName('');
      setFieldRows([]);
    } finally {
      setLoadingForm(false);
    }
  }, []);

  useEffect(() => {
    if (topView === 'formBuilder' && formCompanyId && formClientId) {
      fetchFormConfig(formCompanyId, formClientId);
    }
  }, [topView, formCompanyId, formClientId, fetchFormConfig]);

  // Practices a chosen company may build a form for: only the practices this company actually
  // works with — the union of its routing-allowed practices and its linked practices. Falls back
  // to all practices only if the company has neither (so it isn't a dead end).
  const formCompany = companies.find((c) => c.companyId === formCompanyId) || null;
  const formPracticeOptions: ClientOption[] = (() => {
    if (!formCompany) return [];
    const ids = new Set<string>();
    (formCompany.submitCaseConfig?.allowedClientIds || []).forEach((id) => id && ids.add(id));
    (formCompany.linkedClients || []).forEach((lc) => lc.clientId && ids.add(lc.clientId));
    if (ids.size === 0) return clients;
    return Array.from(ids).map((id) => {
      const client = clients.find((c) => c.id === id);
      const linked = formCompany.linkedClients.find((lc) => lc.clientId === id);
      return { id, name: client?.name || linked?.clientName || id };
    }).sort((a, b) => a.name.localeCompare(b.name));
  })();

  // Reset the practice pick (and loaded board) whenever the company changes so a stale
  // practice from a different company can't leak into the builder.
  useEffect(() => {
    setFormClientId('');
    setFieldRows([]);
    setBoardId('');
    setBoardName('');
    setFormError(null);
  }, [formCompanyId]);

  const updateFieldRow = (columnId: string, updates: Partial<EditableFieldRow>) => {
    setFieldRows((prev) =>
      prev.map((row) => (row.columnId === columnId ? { ...row, ...updates } : row))
    );
  };

  // Reorder an included field by swapping it with the adjacent included field.
  // Non-included rows are skipped so their position is unaffected.
  const moveField = (columnId: string, direction: 'up' | 'down') => {
    setFieldRows((prev) => {
      const idx = prev.findIndex((r) => r.columnId === columnId);
      if (idx === -1 || !prev[idx].included) return prev;
      let target = -1;
      if (direction === 'up') {
        for (let i = idx - 1; i >= 0; i--) {
          if (prev[i].included) {
            target = i;
            break;
          }
        }
      } else {
        for (let i = idx + 1; i < prev.length; i++) {
          if (prev[i].included) {
            target = i;
            break;
          }
        }
      }
      if (target === -1) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleSaveForm = async () => {
    if (!formCompanyId) {
      toast.error('Please select a company first');
      return;
    }
    if (!formClientId) {
      toast.error('Please select a practice first');
      return;
    }
    setSavingForm(true);
    try {
      const fields: FormField[] = fieldRows
        .filter((row) => row.included && row.columnId)
        .map((row, index) => ({
          columnId: row.columnId,
          label: row.label,
          type: row.type,
          visible: row.visible,
          required: row.required,
          autofill: {
            source: row.autofillSource,
            value:
              row.autofillSource === 'none' || row.autofillSource === 'today'
                ? ''
                : row.autofillValue,
          },
          // Persist the column's selectable labels so the runtime form can
          // render status/dropdown pickers without calling Monday.
          options: row.options || [],
          // 0-based position among included fields, in display order.
          order: index,
        }));

      const res = await fetch('/api/admin/submit-case/form-config', {
        method: 'PUT',
        credentials: 'include',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          companyId: formCompanyId,
          clientId: formClientId,
          config: {
            enabled: formEnabled,
            nameTemplate,
            fields,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save form configuration');
      }
      toast.success('Form configuration saved');
    } catch (err: any) {
      toast.error(err.message || 'Failed to save form configuration');
    } finally {
      setSavingForm(false);
    }
  };

  const includedCount = fieldRows.filter((r) => r.included).length;

  // ---------- Render ----------
  return (
    <div className="p-4 md:p-6">
      {/* Page Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <FileInput className="h-8 w-8 text-purple-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Submit Case Setup</h1>
            <p className="text-gray-600">
              Configure where firms submit cases and how the dynamic submit form is built.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-gray-200">
        <button
          onClick={() => setTopView('routing')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            topView === 'routing'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Company Routing
        </button>
        <button
          onClick={() => setTopView('formBuilder')}
          className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
            topView === 'formBuilder'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Form Builder
        </button>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* ---------------- Company Routing ---------------- */}
      {topView === 'routing' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Company Routing</CardTitle>
              <p className="text-sm text-gray-500 mt-0.5">
                Choose which practices a firm can submit cases to and set the default destination.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {loading ? (
                <div className="flex items-center justify-center py-10 text-gray-500">
                  <Loader className="h-6 w-6 mr-2" />
                  Loading companies...
                </div>
              ) : (
                <>
                  <div className="max-w-md">
                    <Label className="mb-1.5 block">Company</Label>
                    <Select
                      value={selectedCompanyId}
                      onValueChange={setSelectedCompanyId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select a company" />
                      </SelectTrigger>
                      <SelectContent>
                        {companies.map((company) => (
                          <SelectItem key={company.companyId} value={company.companyId}>
                            {company.companyName}
                            {company.companyType ? ` (${company.companyType})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {companies.length === 0 && (
                      <p className="text-xs text-gray-400 mt-1">No companies found.</p>
                    )}
                  </div>

                  {selectedCompany && (
                    <div className="space-y-5 border rounded-lg p-5 bg-gray-50/50">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-5 w-5 text-purple-600" />
                        <span className="font-semibold text-gray-900">
                          {selectedCompany.companyName}
                        </span>
                        {selectedCompany.companyType && (
                          <Badge variant="secondary" className="text-xs">
                            {selectedCompany.companyType}
                          </Badge>
                        )}
                        {selectedCompany.status && (
                          <Badge variant="outline" className="text-xs">
                            {selectedCompany.status}
                          </Badge>
                        )}
                      </div>

                      {/* Show / hide the Submit Case page for this company entirely */}
                      <div className="flex items-center justify-between max-w-lg rounded-lg border bg-gray-50 p-3">
                        <div>
                          <Label className="font-medium">Show Submit Case page</Label>
                          <p className="text-xs text-gray-500 mt-0.5">
                            When off, this company&apos;s users won&apos;t see or be able to use the
                            Submit Case page at all.
                          </p>
                        </div>
                        <Switch checked={pageEnabled} onCheckedChange={setPageEnabled} />
                      </div>

                      {/* Enabled toggle */}
                      <div className={`flex items-center justify-between max-w-lg ${!pageEnabled ? 'opacity-50 pointer-events-none' : ''}`}>
                        <div>
                          <Label className="font-medium">Enable custom submit routing</Label>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Turn on to control which practices this firm can submit to.
                          </p>
                        </div>
                        <Switch
                          checked={routingConfig.enabled}
                          onCheckedChange={(checked) =>
                            setRoutingConfig((prev) => ({ ...prev, enabled: checked }))
                          }
                        />
                      </div>

                      {/* Allowed clients */}
                      <div>
                        <Label className="mb-2 block">Allowed practices</Label>
                        <div className="border rounded-lg bg-white p-3 max-h-64 overflow-y-auto space-y-2">
                          {clients.length === 0 ? (
                            <p className="text-sm text-gray-400">No practices available.</p>
                          ) : (
                            clients.map((client) => {
                              const checked = routingConfig.allowedClientIds.includes(
                                client.id
                              );
                              return (
                                <label
                                  key={client.id}
                                  className="flex items-center gap-3 px-1 py-1 rounded hover:bg-gray-50 cursor-pointer text-sm"
                                >
                                  <Checkbox
                                    checked={checked}
                                    onCheckedChange={(c) =>
                                      toggleAllowedClient(client.id, !!c)
                                    }
                                  />
                                  <span>{client.name}</span>
                                </label>
                              );
                            })
                          )}
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          These are the practices the firm&apos;s submissions may go to.
                        </p>
                      </div>

                      {/* Default client */}
                      <div className="max-w-md">
                        <Label className="mb-1.5 block">Default practice</Label>
                        <Select
                          value={routingConfig.defaultClientId || 'none'}
                          onValueChange={(value) =>
                            setRoutingConfig((prev) => ({
                              ...prev,
                              defaultClientId: value === 'none' ? '' : value,
                            }))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select default practice" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {routingConfig.allowedClientIds.map((id) => {
                              const client = clients.find((c) => c.id === id);
                              if (!client) return null;
                              return (
                                <SelectItem key={id} value={id}>
                                  {client.name}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-gray-500 mt-1">
                          Where cases go by default / when the user can&apos;t pick.
                        </p>
                      </div>

                      {/* User selectable */}
                      <div className="flex items-center justify-between max-w-lg">
                        <div>
                          <Label className="font-medium">
                            Let users choose which practice to submit to
                          </Label>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Only meaningful when more than one practice is allowed.
                          </p>
                        </div>
                        <Switch
                          checked={routingConfig.userSelectable}
                          onCheckedChange={(checked) =>
                            setRoutingConfig((prev) => ({
                              ...prev,
                              userSelectable: checked,
                            }))
                          }
                        />
                      </div>

                      <Alert>
                        <Info className="h-4 w-4" />
                        <AlertDescription className="text-xs">
                          If disabled or no practices selected, this firm keeps its current
                          default behavior.
                        </AlertDescription>
                      </Alert>

                      <div className="flex justify-end">
                        <Button onClick={handleSaveRouting} disabled={savingRouting}>
                          {savingRouting ? (
                            <Loader className="h-4 w-4 mr-2" />
                          ) : (
                            <Save className="h-4 w-4 mr-2" />
                          )}
                          Save Routing
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ---------------- Form Builder ---------------- */}
      {topView === 'formBuilder' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Form Builder</CardTitle>
              <p className="text-sm text-gray-500 mt-0.5">
                Build the dynamic Submit Case form for a company from its target practice&apos;s
                Monday.com board columns. Each company gets its own form per practice.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
                <div>
                  <Label className="mb-1.5 block">Company</Label>
                  <Select value={formCompanyId} onValueChange={setFormCompanyId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a company" />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.companyId} value={company.companyId}>
                          {company.companyName}
                          {company.companyType ? ` (${company.companyType})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="mb-1.5 block">Practice</Label>
                  <Select
                    value={formClientId}
                    onValueChange={setFormClientId}
                    disabled={!formCompanyId}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={formCompanyId ? 'Select a practice' : 'Select a company first'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {formPracticeOptions.map((client) => (
                        <SelectItem key={client.id} value={client.id}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {formCompanyId && formPracticeOptions.length === 0 && (
                    <p className="text-xs text-gray-400 mt-1">
                      No practices available for this company.
                    </p>
                  )}
                </div>
              </div>

              {formError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              {loadingForm ? (
                <div className="flex items-center justify-center py-10 text-gray-500">
                  <Loader className="h-6 w-6 mr-2" />
                  Loading board columns...
                </div>
              ) : formCompanyId && formClientId && !formError ? (
                <div className="space-y-5">
                  {/* Board info */}
                  <div className="text-sm text-gray-500">
                    Board:{' '}
                    <span className="font-medium text-gray-800">
                      {boardName || '—'}
                    </span>
                    {boardId && (
                      <span className="text-xs text-gray-400"> (ID: {boardId})</span>
                    )}
                  </div>

                  {/* Form enabled */}
                  <div className="flex items-center justify-between max-w-lg border rounded-lg p-4 bg-gray-50/50">
                    <div>
                      <Label className="font-medium">Enable custom submit form</Label>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Turn on to use this configured form for the practice.
                      </p>
                    </div>
                    <Switch
                      checked={formEnabled}
                      onCheckedChange={setFormEnabled}
                    />
                  </div>

                  {/* Name template */}
                  <div className="max-w-2xl">
                    <Label className="mb-1.5 block">Item name template</Label>
                    <ItemNameTemplateBuilder
                      value={nameTemplate}
                      onChange={setNameTemplate}
                      variables={nameVariables}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Controls how the Monday item is <strong>named</strong> when a case is submitted —
                      this is different from the &quot;Item Name&quot; field below (which is what the
                      user types on the form). Click the <span className="font-mono">{'{ }'}</span>{' '}
                      button to insert variables (patient fields or this board&apos;s columns) and type
                      any text between them — e.g.{' '}
                      <span className="font-mono">Patient Name - Date of Injury</span> names the item{' '}
                      <span className="font-mono">John Doe - 2026-01-05</span>. Leave blank to just use
                      the patient name the user enters below.
                    </p>
                  </div>

                  {/* Autofill helper */}
                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      Autofill = filled automatically at submit (hidden/auto-fill fields).
                      Uncheck &quot;Show on form&quot; to make it a hidden auto-filled field.
                    </AlertDescription>
                  </Alert>

                  {/* Fields */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Label>Board columns</Label>
                      <span className="text-xs text-gray-500">
                        {includedCount} field{includedCount !== 1 ? 's' : ''} included
                      </span>
                    </div>

                    <p className="text-xs text-gray-500 mb-3">
                      Fields appear on the submit form in this order. When any field is set
                      to show, the practice&apos;s submit form is built entirely from these
                      fields.
                    </p>

                    {fieldRows.length === 0 ? (
                      <div className="border rounded-lg p-6 text-center text-gray-400 text-sm">
                        No columns found for this board.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {fieldRows.map((row) => {
                          const hasOptions = (row.options?.length || 0) > 0;
                          return (
                            <Card
                              key={row.columnId}
                              className={
                                row.included ? 'border-purple-200' : 'opacity-80'
                              }
                            >
                              <CardContent className="p-4 space-y-3">
                                {/* Header row */}
                                <div className="flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Checkbox
                                      checked={row.included}
                                      onCheckedChange={(c) =>
                                        updateFieldRow(row.columnId, {
                                          included: !!c,
                                        })
                                      }
                                    />
                                    <span className="font-medium text-sm truncate">
                                      {row.title}
                                    </span>
                                    <Badge variant="outline" className="text-xs">
                                      {row.type}
                                    </Badge>
                                  </div>
                                  {row.included && (
                                    <div className="flex items-center gap-1">
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => moveField(row.columnId, 'up')}
                                        title="Move up"
                                      >
                                        <ChevronUp className="h-4 w-4 text-gray-500" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => moveField(row.columnId, 'down')}
                                        title="Move down"
                                      >
                                        <ChevronDown className="h-4 w-4 text-gray-500" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() =>
                                          updateFieldRow(row.columnId, {
                                            included: false,
                                          })
                                        }
                                        title="Remove field"
                                      >
                                        <Trash2 className="h-4 w-4 text-red-500" />
                                      </Button>
                                    </div>
                                  )}
                                </div>

                                {row.type === 'name' && (
                                  <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded px-2 py-1.5">
                                    This is what the user types on the submit form. Its value (plus any
                                    others) is used to name the Monday item via the{' '}
                                    <strong>Item name template</strong> above.
                                  </p>
                                )}

                                {row.included && (
                                  <div className="pl-6 space-y-3">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                      {/* Label */}
                                      <div>
                                        <Label className="text-xs mb-1 block">
                                          Label
                                        </Label>
                                        <Input
                                          value={row.label}
                                          onChange={(e) =>
                                            updateFieldRow(row.columnId, {
                                              label: e.target.value,
                                            })
                                          }
                                          placeholder={row.title}
                                          className="h-8 text-sm"
                                        />
                                      </div>

                                      {/* Autofill source */}
                                      <div>
                                        <Label className="text-xs mb-1 block">
                                          Autofill source
                                        </Label>
                                        <Select
                                          value={row.autofillSource}
                                          onValueChange={(value) =>
                                            updateFieldRow(row.columnId, {
                                              autofillSource:
                                                value as FieldAutofill['source'],
                                              autofillValue: '',
                                            })
                                          }
                                        >
                                          <SelectTrigger className="h-8 text-sm">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {AUTOFILL_SOURCES.map((s) => (
                                              <SelectItem key={s.id} value={s.id}>
                                                {s.name}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    </div>

                                    {/* Context-sensitive autofill value */}
                                    {row.autofillSource === 'fixed' && (
                                      <div>
                                        <Label className="text-xs mb-1 block">
                                          Fixed value
                                        </Label>
                                        <Input
                                          value={row.autofillValue}
                                          onChange={(e) =>
                                            updateFieldRow(row.columnId, {
                                              autofillValue: e.target.value,
                                            })
                                          }
                                          placeholder="Value applied at submit"
                                          className="h-8 text-sm"
                                        />
                                      </div>
                                    )}

                                    {row.autofillSource === 'copyFromField' && (
                                      <div>
                                        <Label className="text-xs mb-1 block">
                                          Copy from patient field
                                        </Label>
                                        <Select
                                          value={row.autofillValue}
                                          onValueChange={(value) =>
                                            updateFieldRow(row.columnId, {
                                              autofillValue: value,
                                            })
                                          }
                                        >
                                          <SelectTrigger className="h-8 text-sm">
                                            <SelectValue placeholder="Select field" />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {COPY_FROM_FIELD_KEYS.map((key) => (
                                              <SelectItem key={key} value={key}>
                                                {key}
                                              </SelectItem>
                                            ))}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    )}

                                    {row.autofillSource === 'statusDefault' &&
                                      (hasOptions ? (
                                        <div>
                                          <Label className="text-xs mb-1 block">
                                            Default status
                                          </Label>
                                          <Select
                                            value={row.autofillValue}
                                            onValueChange={(value) =>
                                              updateFieldRow(row.columnId, {
                                                autofillValue: value,
                                              })
                                            }
                                          >
                                            <SelectTrigger className="h-8 text-sm">
                                              <SelectValue placeholder="Select option" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {(row.options || []).map((opt) => (
                                                <SelectItem key={opt} value={opt}>
                                                  {opt}
                                                </SelectItem>
                                              ))}
                                            </SelectContent>
                                          </Select>
                                        </div>
                                      ) : (
                                        <div>
                                          <Label className="text-xs mb-1 block">
                                            Default value
                                          </Label>
                                          <Input
                                            value={row.autofillValue}
                                            onChange={(e) =>
                                              updateFieldRow(row.columnId, {
                                                autofillValue: e.target.value,
                                              })
                                            }
                                            placeholder="Default status value"
                                            className="h-8 text-sm"
                                          />
                                        </div>
                                      ))}

                                    {/* Visible / required */}
                                    <div className="flex items-center gap-6">
                                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                                        <Checkbox
                                          checked={row.visible}
                                          onCheckedChange={(c) =>
                                            updateFieldRow(row.columnId, {
                                              visible: !!c,
                                            })
                                          }
                                        />
                                        Show on the submit form
                                      </label>
                                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                                        <Checkbox
                                          checked={row.required}
                                          onCheckedChange={(c) =>
                                            updateFieldRow(row.columnId, {
                                              required: !!c,
                                            })
                                          }
                                        />
                                        Required
                                      </label>
                                    </div>
                                  </div>
                                )}

                                {!row.included && (
                                  <div className="pl-6">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        updateFieldRow(row.columnId, {
                                          included: true,
                                        })
                                      }
                                    >
                                      <Plus className="h-4 w-4 mr-1" />
                                      Include this field
                                    </Button>
                                  </div>
                                )}
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <Button onClick={handleSaveForm} disabled={savingForm}>
                      {savingForm ? (
                        <Loader className="h-4 w-4 mr-2" />
                      ) : (
                        <Save className="h-4 w-4 mr-2" />
                      )}
                      Save Form
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="border rounded-lg p-6 text-center text-gray-400 text-sm">
                  {formCompanyId
                    ? 'Select a practice to configure this company’s submit form.'
                    : 'Select a company, then a practice, to configure its submit form.'}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
