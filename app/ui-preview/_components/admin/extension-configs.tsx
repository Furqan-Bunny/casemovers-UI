'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import {
  Puzzle, Upload, MoreHorizontal, Users, History, Building2, Star, Trash2, FileJson, Download, RotateCcw, Search, ShieldCheck,
  AlertTriangle, CheckCircle2, Layers, FilePlus2, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard, EmptyState } from '@/components/layout/page-kit';
import { CLIENTS, EXT_CONFIGS, type ExtConfig, type ExtVersion } from '../../_mock/admin';
import { USERS, fmtDate, fmtDateTime, seeded } from '../../_mock/data';
import { Field, useConfirm } from './shared';
import { liveFetch, useLiveAction } from '../live-api';
import type { ExtensionsData } from '@/lib/v2/repo/extensions';

import { Loader } from '@/components/ui/loader';
const ME = 'Morgan Hale';

function practiceUsers(clientId: string) {
  return USERS.filter(u => u.practiceId === clientId && (u.type === 'Internal' || u.type === 'Practice admin')).map((u, i) => ({
    ...u,
    extensionOff: seeded(i * 97 + 3) > 0.85,
  }));
}

function sampleConfig(clientName: string) {
  return {
    configName: `${clientName} – front desk`,
    version: '4.33.0',
    boards: { patients: { id: '5120000000', columns: ['name', 'status', 'date4'] }, appointments: { id: '5120007919' } },
    quickReports: [{ id: 'deposition', title: 'Deposition request', fields: ['patient', 'date', 'notes'] }],
    mondayApiKey: 'eyJhbGciOiJIUzI1NiJ9.redacted',
    oauthToken: 'abc123',
    patientCache: { p1: { name: 'Example Patient' } },
    filters: { search: 'smith', status: 'In treatment' },
    profileSnapshot: { email: 'someone@example.com' },
    theme: 'compact',
  };
}

interface Sanitized { items: { label: string; tone: 'removed' | 'kept' | 'cleared' }[]; problems: string[]; sizeKb: number }

function sanitize(json: any, raw: string, minExt: string): Sanitized {
  const items: Sanitized['items'] = [];
  const problems: string[] = [];
  if (!json || typeof json !== 'object' || Array.isArray(json)) problems.push('The file must contain one JSON object, not a list or a value.');
  else {
    const keys = Object.keys(json);
    const cred = keys.filter(k => /key|token|secret|password|credential/i.test(k));
    const phi = keys.filter(k => /patient|cache|bucket/i.test(k));
    const filt = keys.filter(k => /filter/i.test(k));
    const prof = keys.filter(k => /profile/i.test(k));
    if (cred.length) items.push({ label: `Credentials removed (${cred.join(', ')})`, tone: 'removed' });
    if (phi.length) items.push({ label: `Patient data and cache buckets removed (${phi.join(', ')})`, tone: 'removed' });
    if (filt.length) items.push({ label: 'Free-text filter defaults cleared', tone: 'cleared' });
    if (prof.length) items.push({ label: 'Local profile snapshot removed', tone: 'removed' });
    const known = ['configName', 'version', 'boards', 'quickReports', 'columns', 'forms', 'settings'];
    const unknown = keys.filter(k => !known.includes(k) && !cred.includes(k) && !phi.includes(k) && !filt.includes(k) && !prof.includes(k));
    if (unknown.length) items.push({ label: `Unrecognized settings kept as-is (${unknown.join(', ')})`, tone: 'kept' });
    if (!items.length) items.push({ label: 'Nothing to remove. The file is already clean.', tone: 'kept' });
    if (!json.boards) problems.push('No "boards" section found. The extension needs at least one board.');
  }
  if (minExt && !/^\d+\.\d+\.\d+$/.test(minExt)) problems.push('Minimum extension version must look like 4.30.0');
  return { items, problems, sizeKb: Math.round((raw.length / 1024) * 10) / 10 };
}

function downloadJson(name: string, data: unknown) {
  try {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch {
    /* ignore */
  }
}

export function ExtensionConfigs({ live }: { live?: ExtensionsData } = {}) {
  const run = useLiveAction();
  const [clientId, setClientId] = React.useState(() => (live ? live.configs[0]?.clientId ?? live.clients[0]?.id ?? '' : 'c1'));
  const [configs, setConfigs] = React.useState<ExtConfig[]>(live?.configs ?? EXT_CONFIGS);
  React.useEffect(() => { if (live) setConfigs(live.configs); }, [live]);
  const clientList = live ? live.clients : CLIENTS;
  const [upload, setUpload] = React.useState<{ forId?: string } | null>(null);
  const [historyId, setHistoryId] = React.useState<string | null>(null);
  const [assignId, setAssignId] = React.useState<string | null>(null);
  const [confirm, confirmNode] = useConfirm();

  const client = clientList.find(c => c.id === clientId);
  const rows = configs.filter(c => c.clientId === clientId);
  const users = React.useMemo(() => (live ? ((live.users[clientId] ?? []) as unknown as ReturnType<typeof practiceUsers>) : practiceUsers(clientId)), [clientId, live]);
  const patch = (id: string, p: Partial<ExtConfig>) => setConfigs(cs => cs.map(c => (c.id === id ? { ...c, ...p } : c)));
  const assignedUsers = new Set(rows.flatMap(r => r.assigned));

  const setDefault = (cfg: ExtConfig) =>
    confirm({
      title: `Make "${cfg.name}" the practice default?`,
      description: 'Extension users at this practice who have no config assigned will get this one the next time the extension syncs (within a minute).',
      confirmLabel: 'Set default',
      onConfirm: async () => {
        if (live) { await run(`/extensions/${encodeURIComponent(cfg.id)}`, 'PATCH', { active: true }, `${cfg.name} is now the practice default`); return; }
        setConfigs(cs => cs.map(c => (c.clientId === cfg.clientId ? { ...c, isDefault: c.id === cfg.id } : c)));
        toast.success(`${cfg.name} is now the practice default (preview)`);
      },
    });

  const toggleCompany = (cfg: ExtConfig) =>
    confirm({
      title: cfg.wholeCompany ? `Remove "${cfg.name}" from the whole company?` : `Assign "${cfg.name}" to the whole company?`,
      description: cfg.wholeCompany
        ? 'Users who only had it through the company assignment fall back to the practice default.'
        : `Every extension user of ${client?.name} gets this config. Linked law firms are not affected.`,
      confirmLabel: cfg.wholeCompany ? 'Remove from company' : 'Assign to company',
      onConfirm: async () => {
        if (live) { await run(`/extensions/${encodeURIComponent(cfg.id)}`, 'PATCH', { assignedToCompany: !cfg.wholeCompany }, cfg.wholeCompany ? 'Removed from company' : 'Assigned to company'); return; }
        patch(cfg.id, { wholeCompany: !cfg.wholeCompany });
        toast.success(cfg.wholeCompany ? 'Removed from company (preview)' : 'Assigned to company (preview)');
      },
    });

  const del = (cfg: ExtConfig) =>
    confirm({
      title: `Delete "${cfg.name}"?`,
      description:
        cfg.assigned.length > 0 ? (
          <span className="flex items-start gap-2 text-rose-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> It is assigned to {cfg.assigned.length} user{cfg.assigned.length > 1 ? 's' : ''}. Unassign it first.</span>
        ) : (
          'This permanently deletes the config and all its versions.'
        ),
      confirmLabel: 'Delete',
      destructive: true,
      confirmDisabled: cfg.assigned.length > 0,
      onConfirm: async () => {
        if (live) { await run(`/extensions/${encodeURIComponent(cfg.id)}`, 'DELETE', undefined, 'Config deleted'); return; }
        setConfigs(cs => cs.filter(c => c.id !== cfg.id));
        toast.success('Config deleted (preview)');
      },
    });

  const columns = React.useMemo<ColumnDef<ExtConfig, any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="min-w-[220px]">
              <p className="flex flex-wrap items-center gap-1.5 font-medium">
                {c.name}
                {c.isDefault && <Badge variant="brand">Practice default</Badge>}
                {c.wholeCompany && <Badge variant="info">Whole company</Badge>}
              </p>
              {c.description && <p className="mt-0.5 max-w-md truncate text-xs text-muted-foreground">{c.description}</p>}
            </div>
          );
        },
      },
      {
        id: 'version',
        header: 'Version',
        accessorFn: c => c.versions[0].version,
        cell: ({ row }) => (
          <div>
            <span className="font-medium tabular">v{row.original.versions[0].version}</span>
            {row.original.versions[0].minExt && <p className="text-xs text-muted-foreground">needs ext {row.original.versions[0].minExt}+</p>}
          </div>
        ),
      },
      {
        id: 'usedBy',
        header: 'Used by',
        accessorFn: c => c.assigned.length,
        cell: ({ row }) => (
          <button className="text-sm text-blue-700 hover:underline" onClick={e => { e.stopPropagation(); setAssignId(row.original.id); }}>
            {row.original.assigned.length ? <span className="tabular">{row.original.assigned.length} user{row.original.assigned.length > 1 ? 's' : ''}</span> : 'Not assigned'}
          </button>
        ),
      },
      {
        id: 'updated',
        header: 'Last updated',
        accessorFn: c => c.versions[0].published,
        cell: ({ row }) => (
          <div className="text-sm">
            <span className="tabular">{fmtDate(row.original.versions[0].published)}</span>
            <p className="text-xs text-muted-foreground">by {row.original.versions[0].by}</p>
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex justify-end gap-1" onClick={e => e.stopPropagation()}>
              <Button variant="outline" size="sm" onClick={() => setAssignId(c.id)}><Users className="h-3.5 w-3.5" /> Assign</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`More actions for ${c.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => setUpload({ forId: c.id })}><FilePlus2 className="h-4 w-4" /> New version</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setHistoryId(c.id)}><History className="h-4 w-4" /> Version history</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => toggleCompany(c)}><Building2 className="h-4 w-4" /> {c.wholeCompany ? 'Remove from company' : 'Assign to company'}</DropdownMenuItem>
                  {!c.isDefault && <DropdownMenuItem onClick={() => setDefault(c)}><Star className="h-4 w-4" /> Set as practice default</DropdownMenuItem>}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-rose-600 focus:text-rose-700" onClick={() => del(c)}><Trash2 className="h-4 w-4" /> Delete</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [configs, clientId]
  );

  const assignCfg = configs.find(c => c.id === assignId) || null;
  const historyCfg = configs.find(c => c.id === historyId) || null;
  const uploadFor = upload?.forId ? configs.find(c => c.id === upload.forId) : undefined;

  return (
    <div>
      <PageHeader
        title="Extension configurations"
        description="Upload, version and assign Chrome extension configs per practice. Every upload is cleaned of credentials and patient data before it is stored."
        actions={<Button onClick={() => setUpload({})} disabled={!client}><Upload className="h-4 w-4" /> Upload config</Button>}
      />

      <div className="mb-5 flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-surface md:flex-row md:items-end">
        <Field label="Client" required className="w-full md:max-w-sm">
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger><SelectValue placeholder="Select a client" /></SelectTrigger>
            <SelectContent>
              {clientList.map(c => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} <span className="ml-1 text-xs text-muted-foreground tabular">({configs.filter(x => x.clientId === c.id).length})</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <p className="text-sm text-muted-foreground md:ml-auto md:max-w-md">Assignment order: a user's own config, then a whole-company config, then the practice default.</p>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Configs for this client" value={rows.length} icon={Puzzle} tone="navy" />
        <StatCard label="Users with a config" value={assignedUsers.size} icon={Users} tone="teal" hint={`of ${users.length} internal users`} />
        <StatCard label="Versions published" value={rows.reduce((a, r) => a + r.versions.length, 0)} icon={Layers} tone="slate" />
        <StatCard label="Practice default" value={rows.find(r => r.isDefault)?.name ?? 'None'} icon={Star} tone="amber" />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={FileJson} title="No configurations yet" description="Upload a JSON config exported from the extension to get started. The first one becomes the practice default." action={<Button onClick={() => setUpload({})}><Upload className="h-4 w-4" /> Upload config</Button>} />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={r => r.id}
          searchPlaceholder="Search configs…"
          searchColumns={['name']}
          columnKinds={{ version: 'number', usedBy: 'number', updated: 'date' }}
          initialSorting={[{ id: 'updated', desc: true }]}
          initialPageSize={10}
          onRowClick={r => setHistoryId(r.id)}
        />
      )}

      <UploadDialog
        open={!!upload}
        onOpenChange={o => !o && setUpload(null)}
        clientName={client?.name || ''}
        forConfig={uploadFor}
        onDone={async (meta, sizeKb, raw) => {
          if (live) {
            const r = uploadFor
              ? await run<{ version: number }>(`/extensions/${encodeURIComponent(uploadFor.id)}/versions`, 'POST', { json: raw, notes: meta.notes, minExt: meta.minExt }, x => `Published v${x.version} of ${uploadFor.name}`)
              : await run<{ isDefault: boolean }>('/extensions', 'POST', { clientId, json: raw, name: meta.name, description: meta.description, notes: meta.notes, minExt: meta.minExt },
                  x => (x.isDefault ? `${meta.name} uploaded and set as the practice default` : `${meta.name} uploaded`));
            if (r) setUpload(null);
            return;
          }
          if (uploadFor) {
            const v: ExtVersion = { version: uploadFor.versions[0].version + 1, published: new Date().toISOString(), by: ME, notes: meta.notes, sizeKb, minExt: meta.minExt || undefined };
            patch(uploadFor.id, { versions: [v, ...uploadFor.versions] });
            toast.success(`Published v${v.version} of ${uploadFor.name} (preview)`);
          } else {
            const first = rows.length === 0;
            const cfg: ExtConfig = {
              id: `x${Date.now()}`, clientId, name: meta.name, description: meta.description, isDefault: first, wholeCompany: false, assigned: [],
              versions: [{ version: 1, published: new Date().toISOString(), by: ME, notes: meta.notes, sizeKb, minExt: meta.minExt || undefined }],
            };
            setConfigs(cs => [cfg, ...cs]);
            toast.success(first ? `${cfg.name} uploaded and set as the practice default (preview)` : `${cfg.name} uploaded (preview)`);
          }
          setUpload(null);
        }}
      />

      <HistoryDialog
        cfg={historyCfg}
        onClose={() => setHistoryId(null)}
        onDownload={live ? async (cfg, v) => {
          try {
            const r = await liveFetch<{ json: unknown }>(`/extensions/${encodeURIComponent(cfg.id)}/versions/${v.version}`);
            downloadJson(`${cfg.name.replace(/\W+/g, '-').toLowerCase()}-v${v.version}.json`, r.json);
            toast.success(`Downloaded v${v.version}`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Download failed.');
          }
        } : undefined}
        onRestore={async v => {
          if (!historyCfg) return;
          if (live) { await run<{ version: number }>(`/extensions/${encodeURIComponent(historyCfg.id)}/restore`, 'POST', { version: v.version }, r => `v${v.version} republished as v${r.version}`); return; }
          const nv: ExtVersion = { ...v, version: historyCfg.versions[0].version + 1, published: new Date().toISOString(), by: ME, notes: `Restored from v${v.version}` };
          patch(historyCfg.id, { versions: [nv, ...historyCfg.versions] });
          toast.success(`v${v.version} republished as v${nv.version} (preview)`);
        }}
      />

      <AssignDialog
        cfg={assignCfg}
        users={users}
        onClose={() => setAssignId(null)}
        onSave={async ids => {
          if (!assignCfg) return;
          if (live) {
            const r = await run(`/extensions/${encodeURIComponent(assignCfg.id)}`, 'PATCH', { assigned: ids }, 'Saved');
            if (r) setAssignId(null);
            return;
          }
          patch(assignCfg.id, { assigned: ids });
          setAssignId(null);
          toast.success('Saved (preview)');
        }}
      />
      {confirmNode}
    </div>
  );
}

/* ---------- Upload ---------- */

function UploadDialog({
  open, onOpenChange, clientName, forConfig, onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  clientName: string;
  forConfig?: ExtConfig;
  onDone: (meta: { name: string; description: string; notes: string; minExt: string }, sizeKb: number, raw: string) => void | Promise<void>;
}) {
  const [file, setFile] = React.useState<{ name: string; raw: string; json: any } | null>(null);
  const [error, setError] = React.useState('');
  const [drag, setDrag] = React.useState(false);
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [minExt, setMinExt] = React.useState('');
  const [previewing, setPreviewing] = React.useState(false);
  const [preview, setPreview] = React.useState<Sanitized | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (open) {
      setFile(null); setError(''); setName(''); setDescription(''); setNotes(''); setMinExt(''); setPreview(null);
    }
  }, [open]);

  const runPreview = (f: { raw: string; json: any } | null, min: string) => {
    if (!f) return;
    setPreviewing(true);
    setTimeout(() => {
      setPreview(sanitize(f.json, f.raw, min));
      setPreviewing(false);
    }, 700);
  };

  const accept = (fname: string, raw: string) => {
    try {
      const json = JSON.parse(raw);
      const f = { name: fname, raw, json };
      setFile(f);
      setError('');
      if (!forConfig && !name) setName((json && json.configName) || fname.replace(/\.json$/i, ''));
      runPreview(f, minExt);
    } catch (e: any) {
      setFile(null);
      setPreview(null);
      setError(`Invalid JSON file: ${e?.message || 'could not parse'}`);
    }
  };

  const readFile = (f?: File | null) => {
    if (!f) return;
    if (!/\.json$/i.test(f.name) && f.type !== 'application/json') {
      setError('Drop a .json configuration file');
      return;
    }
    const r = new FileReader();
    r.onload = () => accept(f.name, String(r.result || ''));
    r.readAsText(f);
  };

  const canSubmit = !!file && !!preview && preview.problems.length === 0 && !previewing && (forConfig ? true : !!name.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{forConfig ? `Publish a new version of ${forConfig.name}` : 'Upload extension configuration'}</DialogTitle>
          <DialogDescription>{forConfig ? `Current version v${forConfig.versions[0].version}. Users get the new version on their next sync.` : `For ${clientName}. Export the config from the extension's settings page.`}</DialogDescription>
        </DialogHeader>

        <div
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); readFile(e.dataTransfer.files?.[0]); }}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && inputRef.current?.click()}
          className={cn('flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors', drag ? 'border-secondary-400 bg-secondary-50' : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50')}
        >
          <FileJson className="mb-2 h-8 w-8 text-slate-400" />
          {file ? (
            <p className="text-sm font-medium">{file.name} <span className="font-normal text-muted-foreground">· {(file.raw.length / 1024).toFixed(1)} KB</span></p>
          ) : (
            <p className="text-sm font-medium">Drop a .json file here, or click to choose one</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">Only JSON. Credentials and patient data are removed automatically.</p>
          <input ref={inputRef} type="file" accept=".json,application/json" className="hidden" onChange={e => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <div className="flex items-center justify-between">
          {error ? <p className="text-sm text-rose-600">{error}</p> : <span />}
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => accept('sample-config.json', JSON.stringify(sampleConfig(clientName), null, 2))}>Use a sample file</Button>
        </div>

        {(previewing || preview) && (
          <div className="rounded-lg border bg-slate-50/60 p-3">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-secondary-700" /> What will be stored
              {previewing && <Loader className="h-3.5 w-3.5 text-muted-foreground" />}
              {preview && !previewing && <span className="ml-auto text-xs font-normal text-muted-foreground tabular">{preview.sizeKb} KB after cleaning</span>}
            </p>
            {preview && !previewing && (
              <ul className="space-y-1 text-sm">
                {preview.items.map(i => (
                  <li key={i.label} className="flex items-start gap-2">
                    {i.tone === 'kept' ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-slate-500" /> : <X className="mt-0.5 h-4 w-4 text-emerald-600" />}
                    <span className={i.tone === 'kept' ? 'text-muted-foreground' : ''}>{i.label}</span>
                  </li>
                ))}
                {preview.problems.map(p => (
                  <li key={p} className="flex items-start gap-2 text-rose-700"><AlertTriangle className="mt-0.5 h-4 w-4" /> {p}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {!forConfig && (
            <>
              <Field label="Name" required className="sm:col-span-2">
                <Input value={name} onChange={e => setName(e.target.value)} placeholder="Front desk – full" />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Optional" />
              </Field>
            </>
          )}
          <Field label="Version notes">
            <Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="What changed (optional)" />
          </Field>
          <Field label="Minimum extension version" hint="Older extensions keep their current config.">
            <Input value={minExt} onChange={e => setMinExt(e.target.value)} onBlur={() => runPreview(file, minExt)} placeholder="4.30.0" />
          </Field>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!canSubmit || submitting} onClick={async () => { setSubmitting(true); try { await onDone({ name: name.trim(), description: description.trim(), notes: notes.trim(), minExt: minExt.trim() }, preview?.sizeKb || 0, file?.raw || ''); } finally { setSubmitting(false); } }}>
            {submitting ? <Loader className="h-4 w-4" /> : <Upload className="h-4 w-4" />} {forConfig ? 'Publish version' : 'Upload'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- History ---------- */

function HistoryDialog({ cfg, onClose, onRestore, onDownload }: { cfg: ExtConfig | null; onClose: () => void; onRestore: (v: ExtVersion) => void; onDownload?: (cfg: ExtConfig, v: ExtVersion) => void }) {
  const [confirm, confirmNode] = useConfirm();
  return (
    <Dialog open={!!cfg} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Version history: {cfg?.name}</DialogTitle>
          <DialogDescription>Restoring republishes an old version as the newest one. Nothing is overwritten.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[55vh] overflow-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Version</th>
                <th className="px-3 py-2 text-left font-semibold">Published</th>
                <th className="px-3 py-2 text-left font-semibold">Notes</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {cfg?.versions.map((v, i) => (
                <tr key={v.version} className="border-t">
                  <td className="px-3 py-2.5">
                    <span className="font-medium tabular">v{v.version}</span> {i === 0 && <Badge variant="success" className="ml-1">Current</Badge>}
                  </td>
                  <td className="px-3 py-2.5"><span className="tabular">{fmtDateTime(v.published)}</span><p className="text-xs text-muted-foreground">by {v.by}</p></td>
                  <td className="px-3 py-2.5 text-slate-700">{v.notes || <span className="text-muted-foreground">No notes</span>}<p className="text-xs text-muted-foreground tabular">{v.sizeKb} KB{v.minExt ? ` · needs ext ${v.minExt}+` : ''}</p></td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => { if (onDownload) { onDownload(cfg, v); return; } downloadJson(`${cfg.name.replace(/\W+/g, '-').toLowerCase()}-v${v.version}.json`, { configName: cfg.name, version: v.version, ...sampleConfig(cfg.name), mondayApiKey: undefined, oauthToken: undefined, patientCache: undefined }); toast.success(`Downloaded v${v.version}`); }}>
                        <Download className="h-3.5 w-3.5" /> JSON
                      </Button>
                      {i > 0 && (
                        <Button variant="outline" size="sm" onClick={() => confirm({ title: `Restore v${v.version}?`, description: `It will be published as v${cfg.versions[0].version + 1} and reach users on their next sync.`, confirmLabel: 'Restore', onConfirm: () => onRestore(v) })}>
                          <RotateCcw className="h-3.5 w-3.5" /> Restore
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {confirmNode}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Assign ---------- */

function AssignDialog({ cfg, users, onClose, onSave }: { cfg: ExtConfig | null; users: ReturnType<typeof practiceUsers>; onClose: () => void; onSave: (ids: string[]) => void }) {
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [q, setQ] = React.useState('');
  React.useEffect(() => {
    if (cfg) { setSel(new Set(cfg.assigned)); setQ(''); }
  }, [cfg]);
  const shown = users.filter(u => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string, on: boolean) => setSel(s => { const n = new Set(s); on ? n.add(id) : n.delete(id); return n; });
  const allShown = shown.length > 0 && shown.every(u => sel.has(u.id));

  return (
    <Dialog open={!!cfg} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign &ldquo;{cfg?.name}&rdquo;</DialogTitle>
          <DialogDescription>Pick the practice users who should get this config. A user can have one config at a time.</DialogDescription>
        </DialogHeader>
        {users.length === 0 ? (
          <EmptyState icon={Users} title="This practice has no internal users yet." />
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or email" className="pl-9" />
              </div>
              <Button variant="outline" size="sm" onClick={() => setSel(s => { const n = new Set(s); shown.forEach(u => (allShown ? n.delete(u.id) : n.add(u.id))); return n; })}>
                {allShown ? 'Clear shown' : 'Assign to all shown'}
              </Button>
            </div>
            <ul className="max-h-72 divide-y overflow-auto rounded-lg border">
              {shown.map(u => (
                <li key={u.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                    <Checkbox checked={sel.has(u.id)} onCheckedChange={v => toggle(u.id, !!v)} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{u.email} · {u.subRole}</p>
                    </div>
                    {u.extensionOff && <Badge variant="neutral">Extension off</Badge>}
                    {u.status === 'Disabled' && <Badge className="border-transparent bg-rose-50 text-rose-700">Revoked</Badge>}
                    {u.status === 'Password expired' && <Badge variant="warning">Expired</Badge>}
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No users match.</li>}
            </ul>
          </>
        )}
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-sm text-muted-foreground tabular">{sel.size} selected</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={() => onSave(Array.from(sel))} disabled={users.length === 0}>Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
