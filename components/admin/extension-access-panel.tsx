'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Puzzle, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { csrfHeaders } from '@/lib/csrf';

import { Loader } from '@/components/ui/loader';
interface AvailableConfig {
  id: string;
  name: string;
  description?: string;
  version: number;
}

interface ExtensionSettings {
  extensionAccess: boolean;
  extensionConfigIds: string[];
  extensionDefaultConfigId: string | null;
  extensionLastSeenAt: string | null;
  extensionLastAccessAt: string | null;
  extensionLastSelectedConfigId: string | null;
  extensionLastAppliedVersions: Record<string, number>;
}

const NO_DEFAULT = '__first__';

function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString() : 'never';
}

/**
 * Chrome extension access and configuration assignment for one internal user.
 * Loads and saves on its own (GET/PUT /api/admin/internal-users/{id}/extension) so it
 * never interferes with the dashboard editor on the same page.
 */
export function ExtensionAccessPanel({ internalUserId }: { internalUserId: string }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState<AvailableConfig[]>([]);
  const [saved, setSaved] = useState<ExtensionSettings | null>(null);
  const [access, setAccess] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [defaultId, setDefaultId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/internal-users/${internalUserId}/extension`, {
        headers: csrfHeaders(),
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load extension settings');
      setAvailable(data.availableConfigs || []);
      setSaved(data.extension);
      setAccess(data.extension.extensionAccess);
      setSelected(data.extension.extensionConfigIds || []);
      setDefaultId(data.extension.extensionDefaultConfigId || null);
    } catch (err: any) {
      setError(err.message || 'Failed to load extension settings');
    } finally {
      setLoading(false);
    }
  }, [internalUserId]);

  useEffect(() => { load(); }, [load]);

  const dirty = !!saved && (
    access !== saved.extensionAccess
    || defaultId !== saved.extensionDefaultConfigId
    || selected.length !== saved.extensionConfigIds.length
    || selected.some((id) => !saved.extensionConfigIds.includes(id))
  );

  const toggleConfig = (id: string, checked: boolean) => {
    const next = checked ? (selected.includes(id) ? selected : [...selected, id]) : selected.filter((x) => x !== id);
    setSelected(next);
    if (defaultId && !next.includes(defaultId)) setDefaultId(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/internal-users/${internalUserId}/extension`, {
        method: 'PUT',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          extensionAccess: access,
          extensionConfigIds: selected,
          extensionDefaultConfigId: defaultId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save extension settings');
      toast.success('Chrome extension settings saved');
      await load();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save extension settings');
    } finally {
      setSaving(false);
    }
  };

  const nameOf = (id: string | null) => available.find((c) => c.id === id)?.name || null;
  const appliedVersion = saved?.extensionLastSelectedConfigId
    ? saved.extensionLastAppliedVersions?.[saved.extensionLastSelectedConfigId]
    : undefined;

  return (
    <Card className="mb-6">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Puzzle className="h-5 w-5 text-blue-600" />
            <div>
              <CardTitle>Chrome Extension</CardTitle>
              <CardDescription>
                Whether this user may sign in to the CaseMovers Chrome extension, and which configurations they receive
              </CardDescription>
            </div>
          </div>
          {!loading && !error && (
            <Switch checked={access} onCheckedChange={setAccess} aria-label="Chrome extension access" />
          )}
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="py-6 flex justify-center"><Loader className="h-5 w-5 text-gray-400" /></div>
        ) : error ? (
          <div className="flex items-center gap-2 text-sm text-red-600">
            <AlertCircle className="h-4 w-4" /> {error}
            <Button size="sm" variant="outline" onClick={load}>Retry</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {!access && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600">
                Extension access is off. This user cannot sign in to the Chrome extension and receives no configurations.
              </div>
            )}

            <div className={access ? '' : 'opacity-50 pointer-events-none'}>
              <Label className="text-sm font-medium">Configurations</Label>
              {available.length === 0 ? (
                <p className="mt-1 text-sm text-gray-500">
                  This practice has no extension configurations yet.{' '}
                  <Link href="/dashboard/admin/extension-configs" className="text-blue-600 hover:underline">Upload one</Link>.
                </p>
              ) : (
                <div className="mt-2 divide-y rounded-md border">
                  {available.map((c) => (
                    <label key={c.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50">
                      <Checkbox
                        checked={selected.includes(c.id)}
                        onCheckedChange={(v) => toggleConfig(c.id, v === true)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-gray-900">{c.name}</div>
                        {c.description && <div className="text-xs text-gray-500">{c.description}</div>}
                      </div>
                      <span className="text-xs text-gray-400">v{c.version}</span>
                    </label>
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs text-gray-500">
                With nothing selected the user keeps using the extension as they do today. With several, they can switch between them.
              </p>
            </div>

            {access && selected.length > 1 && (
              <div className="max-w-sm">
                <Label className="text-sm font-medium">Selected first</Label>
                <Select value={defaultId || NO_DEFAULT} onValueChange={(v) => setDefaultId(v === NO_DEFAULT ? null : v)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_DEFAULT}>First in the list</SelectItem>
                    {selected.map((id) => (
                      <SelectItem key={id} value={id}>{nameOf(id) || id}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <span>Last extension sign-in: {when(saved?.extensionLastAccessAt || null)}</span>
              <span>·</span>
              <span>Last config check: {when(saved?.extensionLastSeenAt || null)}</span>
              {saved?.extensionLastSelectedConfigId && (
                <Badge variant="secondary">
                  Running {nameOf(saved.extensionLastSelectedConfigId) || 'a removed configuration'}
                  {appliedVersion ? ` v${appliedVersion}` : ''}
                </Badge>
              )}
            </div>

            <div className="flex justify-end gap-2">
              {dirty && (
                <Button variant="outline" onClick={() => {
                  if (!saved) return;
                  setAccess(saved.extensionAccess);
                  setSelected(saved.extensionConfigIds);
                  setDefaultId(saved.extensionDefaultConfigId);
                }}>
                  Discard
                </Button>
              )}
              <Button onClick={save} disabled={!dirty || saving}>
                {saving && <Loader className="h-4 w-4 mr-2" />}
                Save
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
