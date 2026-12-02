'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { ClientSelector } from '@/components/admin/client-selector';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Puzzle,
  Upload,
  CheckCircle2,
  Trash2,
  AlertCircle,
  FileJson,
  History,
  Users,
  Download,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)csrf-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function jsonHeaders() {
  return { 'Content-Type': 'application/json', 'x-csrf-token': getCsrfToken() };
}

function formatKb(bytes?: number | null) {
  if (!bytes) return '—';
  return `${Math.round(bytes / 1024)} KB`;
}

interface ExtensionConfig {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  isActive: boolean;
  assignedToCompany?: boolean;
  version?: number;
  sizeBytes?: number;
  extensionMinVersion?: string | null;
  updatedAt?: string | null;
  updatedBy?: string;
  assignedCount?: number;
  legacy?: boolean;
}

interface SanitizeReport {
  removedSecrets: string[];
  droppedScopedKeys: { key: string; reason: string }[];
  scrubbedFilterDefaults: number;
  droppedTopLevelKeys: string[];
  unknownTopLevelKeys: string[];
}

interface ConfigVersion {
  version: number;
  sizeBytes: number;
  notes?: string;
  extensionMinVersion?: string | null;
  restoredFrom?: number | null;
  publishedBy?: string;
  publishedAt?: string | null;
}

interface AssignUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  extensionAccess: boolean;
  assigned: boolean;
}

/** What the sanitizer removed, shown before anything is saved. */
function SanitizePreview({ report, problems, sizeBytes }: { report: SanitizeReport; problems: string[]; sizeBytes: number }) {
  const removedCount = report.removedSecrets.length + report.droppedScopedKeys.length
    + report.scrubbedFilterDefaults + report.droppedTopLevelKeys.length;
  return (
    <div className="space-y-2 text-sm">
      {problems.length > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <ul className="list-disc pl-4">
              {problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="rounded-md border bg-gray-50 p-3 space-y-1">
        <div className="flex items-center gap-2 font-medium text-gray-800">
          <ShieldCheck className="h-4 w-4 text-green-600" />
          {removedCount === 0 ? 'Nothing sensitive found' : `${removedCount} item(s) will be removed before saving`}
          <span className="ml-auto text-gray-500 font-normal">{formatKb(sizeBytes)}</span>
        </div>
        {report.removedSecrets.length > 0 && (
          <div className="text-gray-700">Credentials removed: {report.removedSecrets.join(', ')}</div>
        )}
        {report.droppedScopedKeys.length > 0 && (
          <div className="text-gray-700">
            Patient data / cache buckets removed: {report.droppedScopedKeys.map((d) => d.key).join(', ')}
          </div>
        )}
        {report.scrubbedFilterDefaults > 0 && (
          <div className="text-gray-700">Free-text filter default values cleared: {report.scrubbedFilterDefaults}</div>
        )}
        {report.droppedTopLevelKeys.length > 0 && (
          <div className="text-gray-700">Local profile snapshot removed: {report.droppedTopLevelKeys.join(', ')}</div>
        )}
        {report.unknownTopLevelKeys.length > 0 && (
          <div className="text-amber-700">Unrecognized settings kept: {report.unknownTopLevelKeys.join(', ')}</div>
        )}
      </div>
    </div>
  );
}

export default function ExtensionConfigsPage() {
  const [selectedClient, setSelectedClient] = useState('');
  const [configs, setConfigs] = useState<ExtensionConfig[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Upload dialog state. `uploadTarget` null = new configuration, otherwise a new
  // version of that configuration.
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<ExtensionConfig | null>(null);
  const [uploadName, setUploadName] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadMinVersion, setUploadMinVersion] = useState('');
  const [parsedConfig, setParsedConfig] = useState<any>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<{ report: SanitizeReport; problems: string[]; sizeBytes: number } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // History dialog
  const [historyFor, setHistoryFor] = useState<ExtensionConfig | null>(null);
  const [versions, setVersions] = useState<ConfigVersion[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Assign dialog
  const [assignFor, setAssignFor] = useState<ExtensionConfig | null>(null);
  const [assignUsers, setAssignUsers] = useState<AssignUser[]>([]);
  const [assignSelected, setAssignSelected] = useState<Set<string>>(new Set());
  const [assignSearch, setAssignSearch] = useState('');
  const [assignLoading, setAssignLoading] = useState(false);

  // Row action state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ExtensionConfig | null>(null);

  const flashSuccess = (msg: string) => {
    setSuccess(msg);
    setError(null);
    setTimeout(() => setSuccess(null), 4000);
  };

  const fetchConfigs = useCallback(async () => {
    if (!selectedClient) {
      setConfigs([]);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`/api/admin/extension-configs?clientId=${encodeURIComponent(selectedClient)}`, {
        headers: { 'x-csrf-token': getCsrfToken() },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load configurations');
      setConfigs(data.configs || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load configurations');
      setConfigs([]);
    } finally {
      setLoading(false);
    }
  }, [selectedClient]);

  useEffect(() => {
    fetchConfigs();
  }, [fetchConfigs]);

  // While the upload dialog is open, a file dropped just outside the drop zone must
  // not make the browser navigate away to the JSON file.
  useEffect(() => {
    if (!uploadOpen) return;
    const block = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, [uploadOpen]);

  // ---- Upload / publish ------------------------------------------------------

  const resetUploadForm = () => {
    setUploadName('');
    setUploadDescription('');
    setUploadNotes('');
    setUploadMinVersion('');
    setParsedConfig(null);
    setFileName('');
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openUpload = (target: ExtensionConfig | null) => {
    resetUploadForm();
    setUploadTarget(target);
    if (target) setUploadMinVersion(target.extensionMinVersion || '');
    setUploadOpen(true);
  };

  const runPreview = async (config: any, minVersion: string) => {
    setPreviewing(true);
    try {
      const url = uploadTarget ? `/api/admin/extension-configs/${uploadTarget.id}` : '/api/admin/extension-configs';
      const res = await fetch(url, {
        method: uploadTarget ? 'PUT' : 'POST',
        headers: jsonHeaders(),
        credentials: 'include',
        body: JSON.stringify({ config, extensionMinVersion: minVersion, dryRun: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to check configuration');
      setPreview({ report: data.report, problems: data.problems || [], sizeBytes: data.sizeBytes || 0 });
    } catch (err: any) {
      setPreview(null);
      setError(err.message || 'Failed to check configuration');
    } finally {
      setPreviewing(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await loadFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
      setError('Drop a .json configuration file');
      return;
    }
    await loadFile(file);
  };

  const loadFile = async (file: File) => {
    setError(null);
    setPreview(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        throw new Error('File is not a valid config object');
      }
      setParsedConfig(json);
      setFileName(file.name);
      // Prefill the name from the config if the field is empty
      if (!uploadTarget && !uploadName) {
        setUploadName(json.configName || file.name.replace(/\.json$/i, ''));
      }
      await runPreview(json, uploadMinVersion);
    } catch (err: any) {
      setParsedConfig(null);
      setFileName('');
      setError(`Invalid JSON file: ${err.message}`);
    }
  };

  const handleUpload = async () => {
    if (!selectedClient) {
      setError('Select a client first');
      return;
    }
    if (!parsedConfig) {
      setError('Choose a valid config JSON file');
      return;
    }
    if (!uploadTarget && !uploadName.trim()) {
      setError('Enter a name for this configuration');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      const res = uploadTarget
        ? await fetch(`/api/admin/extension-configs/${uploadTarget.id}`, {
          method: 'PUT',
          headers: jsonHeaders(),
          credentials: 'include',
          body: JSON.stringify({
            config: parsedConfig,
            notes: uploadNotes.trim(),
            extensionMinVersion: uploadMinVersion.trim(),
          }),
        })
        : await fetch('/api/admin/extension-configs', {
          method: 'POST',
          headers: jsonHeaders(),
          credentials: 'include',
          body: JSON.stringify({
            clientId: selectedClient,
            name: uploadName.trim(),
            description: uploadDescription.trim(),
            notes: uploadNotes.trim(),
            extensionMinVersion: uploadMinVersion.trim(),
            config: parsedConfig,
            // New uploads never replace the practice default implicitly.
            makeActive: configs.length === 0,
          }),
        });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload configuration');
      setUploadOpen(false);
      resetUploadForm();
      flashSuccess(uploadTarget ? `Version ${data.version} of "${uploadTarget.name}" published` : 'Configuration uploaded');
      fetchConfigs();
    } catch (err: any) {
      setError(err.message || 'Failed to upload configuration');
    } finally {
      setSaving(false);
    }
  };

  // ---- History -------------------------------------------------------------------

  const openHistory = async (config: ExtensionConfig) => {
    setHistoryFor(config);
    setVersions([]);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/admin/extension-configs/${config.id}`, {
        headers: { 'x-csrf-token': getCsrfToken() },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load history');
      setVersions(data.versions || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load history');
      setHistoryFor(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRestore = async (version: number) => {
    if (!historyFor) return;
    try {
      setBusyId(`restore-${version}`);
      const res = await fetch(`/api/admin/extension-configs/${historyFor.id}`, {
        method: 'PUT',
        headers: jsonHeaders(),
        credentials: 'include',
        body: JSON.stringify({ restoreVersion: version }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to restore version');
      flashSuccess(data.message || 'Version restored');
      await openHistory(historyFor);
      fetchConfigs();
    } catch (err: any) {
      setError(err.message || 'Failed to restore version');
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = async (config: ExtensionConfig, version: number) => {
    try {
      setBusyId(`download-${version}`);
      const res = await fetch(`/api/admin/extension-configs/${config.id}?content=1&version=${version}`, {
        headers: { 'x-csrf-token': getCsrfToken() },
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to download version');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${config.name.replace(/[^a-z0-9-_]+/gi, '_')}-v${version}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || 'Failed to download version');
    } finally {
      setBusyId(null);
    }
  };

  // ---- Assign ----------------------------------------------------------------------

  const openAssign = async (config: ExtensionConfig) => {
    setAssignFor(config);
    setAssignUsers([]);
    setAssignSearch('');
    setAssignLoading(true);
    try {
      const res = await fetch(`/api/admin/extension-configs/${config.id}/assignments`, {
        headers: { 'x-csrf-token': getCsrfToken() },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');
      const users: AssignUser[] = data.users || [];
      setAssignUsers(users);
      setAssignSelected(new Set(users.filter((u) => u.assigned).map((u) => u.id)));
    } catch (err: any) {
      setError(err.message || 'Failed to load users');
      setAssignFor(null);
    } finally {
      setAssignLoading(false);
    }
  };

  const filteredAssignUsers = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    if (!q) return assignUsers;
    return assignUsers.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [assignUsers, assignSearch]);

  const toggleAssign = (id: string, checked: boolean) => {
    setAssignSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleSaveAssign = async () => {
    if (!assignFor) return;
    try {
      setBusyId('assign');
      const res = await fetch(`/api/admin/extension-configs/${assignFor.id}/assignments`, {
        method: 'PUT',
        headers: jsonHeaders(),
        credentials: 'include',
        body: JSON.stringify({ userIds: Array.from(assignSelected) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save assignments');
      setAssignFor(null);
      flashSuccess(`"${assignFor.name}" is now assigned to ${data.total} user${data.total === 1 ? '' : 's'}`);
      fetchConfigs();
    } catch (err: any) {
      setError(err.message || 'Failed to save assignments');
    } finally {
      setBusyId(null);
    }
  };

  // ---- Activate / delete -------------------------------------------------------------

  const handleActivate = async (config: ExtensionConfig) => {
    try {
      setBusyId(config.id);
      setError(null);
      const res = await fetch(`/api/admin/extension-configs/${config.id}`, {
        method: 'PUT',
        headers: jsonHeaders(),
        credentials: 'include',
        body: JSON.stringify({ isActive: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to activate configuration');
      flashSuccess(`"${config.name}" is now the practice default`);
      fetchConfigs();
    } catch (err: any) {
      setError(err.message || 'Failed to activate configuration');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompanyAssign = async (config: ExtensionConfig, assign: boolean) => {
    try {
      setBusyId(config.id);
      setError(null);
      const res = await fetch(`/api/admin/extension-configs/${config.id}`, {
        method: 'PUT',
        headers: jsonHeaders(),
        credentials: 'include',
        body: JSON.stringify({ assignedToCompany: assign }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update configuration');
      flashSuccess(assign
        ? `"${config.name}" now goes to this practice's own extension users (its internal users and practice login, not linked law firms)`
        : `"${config.name}" is no longer given to the whole company`);
      fetchConfigs();
    } catch (err: any) {
      setError(err.message || 'Failed to update configuration');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      setBusyId(confirmDelete.id);
      setError(null);
      const res = await fetch(`/api/admin/extension-configs/${confirmDelete.id}`, {
        method: 'DELETE',
        headers: { 'x-csrf-token': getCsrfToken() },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete configuration');
      setConfirmDelete(null);
      flashSuccess('Configuration deleted');
      fetchConfigs();
    } catch (err: any) {
      setConfirmDelete(null);
      setError(err.message || 'Failed to delete configuration');
    } finally {
      setBusyId(null);
    }
  };

  const canUpload = !!parsedConfig && !!preview && preview.problems.length === 0 && !previewing;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <Puzzle className="h-8 w-8 text-blue-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Extension Configurations</h1>
              <p className="text-gray-600">
                Upload Chrome extension configurations and choose which users receive them
              </p>
            </div>
          </div>
          <div className="w-full lg:w-80">
            <ClientSelector
              value={selectedClient}
              onValueChange={setSelectedClient}
              label="Select Client"
              placeholder="Choose a client..."
              required
            />
          </div>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="mb-4 border-green-200 bg-green-50 text-green-800">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      {!selectedClient ? (
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <Puzzle className="h-10 w-10 mx-auto mb-3 text-gray-300" />
            Select a client above to view and manage its extension configurations.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Configurations</CardTitle>
              <CardDescription>
                Each configuration reaches only the internal users it is assigned to. Users with nothing
                assigned keep using the extension as they do today. Field-level access still comes from
                each user&apos;s Monday permissions.
              </CardDescription>
            </div>
            <Button onClick={() => openUpload(null)}>
              <Upload className="h-4 w-4 mr-2" />
              Upload Config
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-10 flex justify-center">
                <Loader className="h-6 w-6 text-gray-400" />
              </div>
            ) : configs.length === 0 ? (
              <div className="py-10 text-center text-gray-500">
                <FileJson className="h-10 w-10 mx-auto mb-3 text-gray-300" />
                No configurations yet. Upload a JSON config to get started.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Version</TableHead>
                    <TableHead>Used by</TableHead>
                    <TableHead>Last Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {configs.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <div className="font-medium text-gray-900 flex items-center gap-2">
                          {c.name}
                          {c.isActive && (
                            <Badge className="bg-green-100 text-green-800 hover:bg-green-100">Practice default</Badge>
                          )}
                          {c.assignedToCompany && (
                            <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Whole company</Badge>
                          )}
                        </div>
                        {c.description && (
                          <div className="text-sm text-gray-500">{c.description}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-gray-600">
                        v{c.version || 1}
                        {c.extensionMinVersion && (
                          <div className="text-xs text-gray-400">needs ext {c.extensionMinVersion}+</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <button
                          type="button"
                          className="text-blue-600 hover:underline"
                          onClick={() => openAssign(c)}
                        >
                          {c.assignedCount ? `${c.assignedCount} user${c.assignedCount === 1 ? '' : 's'}` : 'Not assigned'}
                        </button>
                      </TableCell>
                      <TableCell className="text-gray-600">
                        {c.updatedAt ? new Date(c.updatedAt).toLocaleString() : '—'}
                        {c.updatedBy && <div className="text-xs text-gray-400">{c.updatedBy}</div>}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2 flex-wrap">
                          <Button size="sm" variant="outline" onClick={() => openAssign(c)} disabled={busyId === c.id}>
                            <Users className="h-4 w-4 mr-1" />
                            Assign
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openUpload(c)} disabled={busyId === c.id}>
                            <Upload className="h-4 w-4 mr-1" />
                            New Version
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => openHistory(c)} disabled={busyId === c.id}>
                            <History className="h-4 w-4 mr-1" />
                            History
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCompanyAssign(c, !c.assignedToCompany)}
                            disabled={busyId === c.id}
                            title={c.assignedToCompany
                              ? 'Stop giving this configuration to this practice\'s own extension users (users assigned individually keep it)'
                              : 'Give this configuration to this practice\'s own extension users (its internal users and practice login, not linked law firms), without assigning each user'}
                          >
                            {c.assignedToCompany ? 'Remove from company' : 'Assign to company'}
                          </Button>
                          {!c.isActive && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleActivate(c)}
                              disabled={busyId === c.id}
                              title="Make this the practice default served by the legacy per-practice endpoint"
                            >
                              {busyId === c.id ? <Loader className="h-4 w-4" /> : 'Set default'}
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            onClick={() => setConfirmDelete(c)}
                            disabled={busyId === c.id}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Upload / new version dialog */}
      <Dialog open={uploadOpen} onOpenChange={(o) => { setUploadOpen(o); if (!o) resetUploadForm(); }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {uploadTarget ? `Publish a new version of "${uploadTarget.name}"` : 'Upload Extension Configuration'}
            </DialogTitle>
            <DialogDescription>
              Select a <code>.json</code> config exported from the extension options page. Credentials and
              patient data are removed before it is stored{uploadTarget ? '; assigned users receive the new version automatically' : ''}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="config-file">Config file (JSON)</Label>
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDragActive(true); }}
                onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragActive(false); }}
                onDrop={handleDrop}
                className={`mt-1 flex flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-6 text-center text-sm cursor-pointer transition-colors ${
                  dragActive ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-300 text-gray-600 hover:border-gray-400 hover:bg-gray-50'
                }`}
              >
                <FileJson className={`h-6 w-6 ${dragActive ? 'text-blue-600' : 'text-gray-400'}`} />
                {fileName ? (
                  <span className="flex items-center gap-1 text-green-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {fileName} parsed. Drop or click to replace
                  </span>
                ) : (
                  <span>Drag &amp; drop the exported config <code>.json</code> here, or click to choose</span>
                )}
              </div>
              <input
                id="config-file"
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            {previewing && (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Loader className="h-4 w-4" /> Checking configuration…
              </div>
            )}
            {preview && !previewing && (
              <SanitizePreview report={preview.report} problems={preview.problems} sizeBytes={preview.sizeBytes} />
            )}

            {!uploadTarget && (
              <>
                <div>
                  <Label htmlFor="config-name">Name</Label>
                  <Input
                    id="config-name"
                    value={uploadName}
                    onChange={(e) => setUploadName(e.target.value)}
                    placeholder="e.g. OneTree Billing"
                  />
                </div>
                <div>
                  <Label htmlFor="config-desc">Description (optional)</Label>
                  <Input
                    id="config-desc"
                    value={uploadDescription}
                    onChange={(e) => setUploadDescription(e.target.value)}
                    placeholder="Who this configuration is for"
                  />
                </div>
              </>
            )}

            <div>
              <Label htmlFor="config-notes">Version notes (optional)</Label>
              <Input
                id="config-notes"
                value={uploadNotes}
                onChange={(e) => setUploadNotes(e.target.value)}
                placeholder="What changed"
              />
            </div>

            <div>
              <Label htmlFor="config-min-version">Minimum extension version (optional)</Label>
              <Input
                id="config-min-version"
                value={uploadMinVersion}
                onChange={(e) => setUploadMinVersion(e.target.value)}
                onBlur={() => { if (parsedConfig) runPreview(parsedConfig, uploadMinVersion); }}
                placeholder="e.g. 4.30.0"
              />
              <p className="text-xs text-gray-500 mt-1">
                Older extensions keep their current configuration until they update.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setUploadOpen(false); resetUploadForm(); }}>
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={saving || !canUpload}>
              {saving && <Loader className="h-4 w-4 mr-2" />}
              {uploadTarget ? 'Publish Version' : 'Upload'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* History dialog */}
      <Dialog open={!!historyFor} onOpenChange={(o) => { if (!o) setHistoryFor(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Version history: {historyFor?.name}</DialogTitle>
            <DialogDescription>
              Restoring republishes an older version as the newest one, so assigned users receive it on their next sync.
            </DialogDescription>
          </DialogHeader>
          {historyLoading ? (
            <div className="py-8 flex justify-center"><Loader className="h-5 w-5 text-gray-400" /></div>
          ) : (
            <div className="max-h-[50vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Published</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map((v, i) => (
                    <TableRow key={v.version}>
                      <TableCell>
                        v{v.version}
                        {i === 0 && <Badge variant="secondary" className="ml-2">Current</Badge>}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {v.publishedAt ? new Date(v.publishedAt).toLocaleString() : '—'}
                        {v.publishedBy && <div className="text-xs text-gray-400">{v.publishedBy}</div>}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {v.notes || '—'}
                        <div className="text-xs text-gray-400">{formatKb(v.sizeBytes)}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => historyFor && handleDownload(historyFor, v.version)}
                            disabled={busyId === `download-${v.version}`}
                            title="Download this version's JSON"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          {i > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRestore(v.version)}
                              disabled={busyId === `restore-${v.version}`}
                            >
                              {busyId === `restore-${v.version}`
                                ? <Loader className="h-4 w-4" />
                                : <><RotateCcw className="h-4 w-4 mr-1" />Restore</>}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Assign dialog */}
      <Dialog open={!!assignFor} onOpenChange={(o) => { if (!o) setAssignFor(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign &quot;{assignFor?.name}&quot;</DialogTitle>
            <DialogDescription>
              Checked users receive this configuration in the Chrome extension. A user can hold several and
              switch between them.
            </DialogDescription>
          </DialogHeader>
          {assignLoading ? (
            <div className="py-8 flex justify-center"><Loader className="h-5 w-5 text-gray-400" /></div>
          ) : assignUsers.length === 0 ? (
            <div className="py-6 text-center text-sm text-gray-500">This practice has no internal users yet.</div>
          ) : (
            <div className="space-y-3">
              <Input
                value={assignSearch}
                onChange={(e) => setAssignSearch(e.target.value)}
                placeholder="Search by name or email"
              />
              <div className="max-h-[45vh] overflow-y-auto divide-y rounded-md border">
                {filteredAssignUsers.map((u) => (
                  <label key={u.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50">
                    <Checkbox
                      checked={assignSelected.has(u.id)}
                      onCheckedChange={(v) => toggleAssign(u.id, v === true)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-gray-900 truncate">{u.name || u.email}</div>
                      <div className="text-xs text-gray-500 truncate">{u.email} · {u.role || 'internal'}</div>
                    </div>
                    {!u.extensionAccess && <Badge variant="secondary">Extension off</Badge>}
                    {(u.status === 'revoked' || u.status === 'expired') && <Badge variant="secondary">{u.status}</Badge>}
                  </label>
                ))}
              </div>
              <p className="text-xs text-gray-500">{assignSelected.size} selected</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignFor(null)}>Cancel</Button>
            <Button onClick={handleSaveAssign} disabled={assignLoading || busyId === 'assign'}>
              {busyId === 'assign' && <Loader className="h-4 w-4 mr-2" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={!!confirmDelete} onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete configuration?</DialogTitle>
            <DialogDescription>
              This permanently removes &quot;{confirmDelete?.name}&quot; and all of its versions. This cannot be undone.
              {confirmDelete?.assignedCount ? ` It is assigned to ${confirmDelete.assignedCount} user(s); unassign it first.` : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={busyId === confirmDelete?.id || !!confirmDelete?.assignedCount}
            >
              {busyId === confirmDelete?.id && <Loader className="h-4 w-4 mr-2" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
