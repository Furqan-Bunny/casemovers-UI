'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, CheckCircle2, AlertTriangle, Eye, EyeOff, Copy, Check, Pencil, RefreshCw, Download, Save, X, Plus, KeyRound, Layers,
  Link2, Trash2, ChevronDown, Info, Settings2, Database, Plug,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard, EmptyState, Section } from '@/components/layout/page-kit';
import { CLIENTS, MONDAY_BOARDS, BOARD_PURPOSES, guessPurpose, OAUTH_APPS, type MBoard, type OAuthApp, type PreviewClient } from '../../_mock/admin';
import { DASHBOARDS, fmtDate, fmtDateTime } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Field, InfoRow, StatusBadge, useConfirm, SAVED } from './shared';
import { useLiveAction } from '../live-api';
import type { MondayPageData } from '@/lib/v2/repo/clients-types';

import { Loader } from '@/components/ui/loader';
/* ---------- per-client mock state ---------- */

interface ClientMonday {
  apiKey: string; // full key (never shown unless revealed). Live mode: a masked placeholder, the real key never reaches the browser.
  fetched: boolean;
  fetchedAt: string | null;
  selected: Record<string, string>; // boardId -> purpose
  apps: OAuthApp[];
  boards?: MBoard[]; // live mode: this practice's own boards
  dashboards?: number;
}

type LiveApi = {
  saveKey: (clientId: string, key: string) => Promise<boolean>;
  refresh: (clientId: string) => Promise<boolean>;
  saveBoards: (clientId: string, selected: Record<string, string>) => Promise<boolean>;
  saveApp: (clientId: string, appId: string | null, body: Record<string, unknown>) => Promise<boolean>;
  removeApp: (clientId: string, appId: string) => Promise<boolean>;
};

function fromLive(live: MondayPageData): Record<string, ClientMonday> {
  return Object.fromEntries(live.clients.map(c => {
    const m = live.monday[c.id];
    return [c.id, {
      apiKey: m?.hasApiKey ? (m.apiKeyLast4 ? `••••••••${m.apiKeyLast4}` : 'Saved (encrypted)') : '',
      fetched: !!m?.fetched, fetchedAt: m?.fetchedAt ?? null, selected: { ...(m?.selected ?? {}) }, apps: m?.apps ?? [], boards: m?.boards ?? [], dashboards: m?.dashboards ?? 0,
    } satisfies ClientMonday];
  }));
}

function fakeKey(id: string) {
  const base = 'eyJhbGciOiJIUzI1NiJ9' + id.repeat(6) + 'k9QmX2vR7tLp4Wn8Zs';
  return base.slice(0, 44);
}

function initialState(c: PreviewClient): ClientMonday {
  const connected = c.monday === 'Connected';
  const selected: Record<string, string> = {};
  if (connected) MONDAY_BOARDS.slice(0, c.boards).forEach(b => (selected[b.id] = guessPurpose(b.name)));
  return {
    apiKey: connected ? fakeKey(c.id) : '',
    fetched: connected,
    fetchedAt: c.lastSync,
    selected,
    apps: OAUTH_APPS[c.id] ? [...OAUTH_APPS[c.id]] : [],
  };
}

const mask = (k: string) => (k.length > 8 ? `${k.slice(0, 4)}…${k.slice(-4)}` : k);

export function MondayConfig({ live, initialClient }: { live?: MondayPageData; initialClient?: string }) {
  const CLIENTS_: PreviewClient[] = live?.clients ?? CLIENTS;
  const [clientId, setClientId] = React.useState<string>(() => (live && initialClient && live.clients.some(c => c.id === initialClient) ? initialClient : ''));
  const [store, setStore] = React.useState<Record<string, ClientMonday>>(() => (live ? fromLive(live) : Object.fromEntries(CLIENTS.map(c => [c.id, initialState(c)]))));
  React.useEffect(() => { if (live) setStore(fromLive(live)); }, [live]);
  const run = useLiveAction();
  const liveApi: LiveApi | undefined = live ? {
    saveKey: async (id, key) => !!(await run(`/monday/${encodeURIComponent(id)}/api-key`, 'PUT', { apiKey: key }, 'API key saved')),
    refresh: async id => !!(await run<{ boards: number; columns: number }>(`/monday/${encodeURIComponent(id)}/refresh`, 'POST', {}, r => `Loaded ${r.boards} boards (${r.columns} columns) from the synced copy of Monday.com`)),
    saveBoards: async (id, selected) => !!(await run(`/monday/${encodeURIComponent(id)}/boards`, 'PUT', { selected }, 'Board selection saved')),
    saveApp: async (id, appId, body) => !!(await run(appId ? `/monday/${encodeURIComponent(id)}/oauth-apps/${encodeURIComponent(appId)}` : `/monday/${encodeURIComponent(id)}/oauth-apps`, appId ? 'PATCH' : 'POST', body, 'OAuth app saved')),
    removeApp: async (id, appId) => !!(await run(`/monday/${encodeURIComponent(id)}/oauth-apps/${encodeURIComponent(appId)}`, 'DELETE', undefined, 'App removed')),
  } : undefined;
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [tab, setTab] = React.useState('connection');
  const client = CLIENTS_.find(c => c.id === clientId);
  const state = clientId ? store[clientId] : undefined;
  const update = (patch: Partial<ClientMonday>) => setStore(s => ({ ...s, [clientId]: { ...s[clientId], ...patch } }));

  const configuredCount = CLIENTS_.filter(c => store[c.id]?.apiKey).length;
  const totalBoards = Object.values(store).reduce((a, s) => a + Object.keys(s.selected).length, 0);
  const totalApps = Object.values(store).reduce((a, s) => a + s.apps.length, 0);

  const steps = state
    ? [
        { id: 'connection', label: 'API key', done: !!state.apiKey },
        { id: 'boards', label: 'Boards & purposes', done: Object.keys(state.selected).length > 0 },
        { id: 'oauth', label: 'Extension OAuth apps', done: state.apps.length > 0 },
      ]
    : [];

  return (
    <div>
      <PageHeader
        title="Monday.com configuration"
        description="Connect each practice's Monday.com account, choose which boards the portal reads and what each board is for."
        actions={client && <Button variant="outline" onClick={() => setDetailsOpen(true)}><Building2 className="h-4 w-4" /> View client details</Button>}
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Clients" value={CLIENTS_.length} icon={Building2} tone="slate" />
        <StatCard label="API key configured" value={configuredCount} icon={KeyRound} tone="teal" hint={`${CLIENTS_.length - configuredCount} not configured`} />
        <StatCard label="Boards selected" value={totalBoards} icon={Layers} tone="navy" hint="Across all clients" />
        <StatCard label="Extension OAuth apps" value={totalApps} icon={Plug} tone="amber" />
      </div>

      <div className="mb-6 rounded-xl border bg-card p-5 shadow-surface">
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <Field label="Client" className="w-full md:max-w-md">
            <Select value={clientId} onValueChange={v => { setClientId(v); setTab('connection'); }}>
              <SelectTrigger><SelectValue placeholder="Choose a client to configure" /></SelectTrigger>
              <SelectContent>
                {CLIENTS_.map(c => (
                  <SelectItem key={c.id} value={c.id}>
                    <span className="flex items-center gap-2">
                      {c.name}
                      {store[c.id]?.apiKey ? <Badge variant="success" className="py-0 text-[10px]">Configured</Badge> : <Badge variant="neutral" className="py-0 text-[10px]">Not configured</Badge>}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {client && state && (
            <div className="flex flex-1 flex-wrap items-center gap-x-5 gap-y-2 text-sm md:justify-end">
              <span className="flex items-center gap-1.5">
                {state.apiKey && state.fetched ? <span className="h-2 w-2 rounded-full bg-emerald-500" /> : <span className="h-2 w-2 rounded-full bg-amber-500" />}
                {state.apiKey && state.fetched ? 'Connected' : state.apiKey ? 'Key saved, boards not fetched' : 'Not connected'}
              </span>
              <span className="text-muted-foreground">Last sync <span className="tabular text-foreground">{state.fetchedAt ? fmtDateTime(state.fetchedAt) : 'never'}</span></span>
              <Button variant="ghost" size="sm" asChild><Link href={P('admin', `/clients/${client.id}/settings`)}><Settings2 className="h-3.5 w-3.5" /> Dashboard settings</Link></Button>
            </div>
          )}
        </div>
      </div>

      {!client || !state ? (
        <EmptyState icon={Database} title="No client selected" description="Choose a client above to set its API key, pick boards and manage the extension's OAuth apps." />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-4 h-auto flex-wrap">
            {steps.map((s, i) => (
              <TabsTrigger key={s.id} value={s.id} className="gap-2">
                <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular', s.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600')}>
                  {s.done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="connection">
            <ApiKeyCard key={client.id} client={client} state={state} update={update} onFetched={() => setTab('boards')} liveApi={liveApi} />
          </TabsContent>
          <TabsContent value="boards">
            <BoardSelection key={client.id} clientId={client.id} state={state} update={update} onGoKey={() => setTab('connection')} liveApi={liveApi} />
          </TabsContent>
          <TabsContent value="oauth">
            <OAuthAppsManager key={client.id} clientId={client.id} apps={state.apps} setApps={apps => update({ apps })} liveApi={liveApi} />
          </TabsContent>
        </Tabs>
      )}

      {client && state && <ClientDetailsDialog open={detailsOpen} onOpenChange={setDetailsOpen} client={client} state={state} />}
    </div>
  );
}

/* ---------- API key ---------- */

function ApiKeyCard({ client, state, update, onFetched, liveApi }: { client: PreviewClient; state: ClientMonday; update: (p: Partial<ClientMonday>) => void; onFetched: () => void; liveApi?: LiveApi }) {
  const [editing, setEditing] = React.useState(!state.apiKey);
  const [draft, setDraft] = React.useState('');
  const [reveal, setReveal] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [fetching, setFetching] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const shown = editing ? draft : liveApi ? state.apiKey : reveal ? state.apiKey : mask(state.apiKey);
  const boardCount = liveApi ? state.boards?.length ?? 0 : MONDAY_BOARDS.length;

  const save = async () => {
    if (liveApi) {
      setSaving(true);
      const ok = await liveApi.saveKey(client.id, draft.trim());
      setSaving(false);
      if (ok) { setEditing(false); setDraft(''); }
      return;
    }
    setSaving(true);
    setTimeout(() => {
      update({ apiKey: draft.trim() });
      setEditing(false);
      setDraft('');
      setSaving(false);
      toast.success('API key saved (preview)');
    }, 600);
  };

  const fetchBoards = async () => {
    if (liveApi) {
      setFetching(true);
      if (editing && draft.trim()) {
        const saved = await liveApi.saveKey(client.id, draft.trim());
        if (!saved) { setFetching(false); return; }
        setEditing(false);
        setDraft('');
      }
      const ok = await liveApi.refresh(client.id);
      setFetching(false);
      if (ok) onFetched();
      return;
    }
    if (editing && draft.trim()) update({ apiKey: draft.trim() });
    setEditing(false);
    setFetching(true);
    setTimeout(() => {
      setFetching(false);
      update({ fetched: true, fetchedAt: new Date().toISOString() });
      toast.success(`Fetched ${MONDAY_BOARDS.length} boards from Monday.com`);
      onFetched();
    }, 1400);
  };

  return (
    <Section id="api" title="API configuration" description={`Personal API token for ${client.name}'s Monday.com account. It is stored encrypted and only the first and last four characters are shown.`}>
      <div className="max-w-2xl space-y-4">
        <Field label="API key" hint={editing ? 'Paste the token from Monday.com > Profile > Developers > My access tokens.' : 'Select Edit to replace it.'}>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                value={shown}
                onChange={e => setDraft(e.target.value)}
                disabled={!editing}
                type={editing && !reveal ? 'password' : 'text'}
                placeholder="Paste API key"
                className="pr-10 font-mono"
              />
              <button type="button" onClick={() => setReveal(r => !r)} disabled={!!liveApi && !editing} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted" aria-label={reveal ? 'Hide key' : 'Show key'}>
                {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Copy API key"
              disabled={!state.apiKey || editing || !!liveApi}
              onClick={() => {
                try { navigator.clipboard?.writeText(state.apiKey); } catch { /* preview */ }
                setCopied(true);
                toast.success('API key copied. Copying is recorded in the activity log.');
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </Field>
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button onClick={save} disabled={!draft.trim() || saving}>{saving ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save</Button>
              {state.apiKey && <Button variant="ghost" onClick={() => { setEditing(false); setDraft(''); }}>Cancel</Button>}
            </>
          ) : (
            <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>
          )}
          <Button variant="secondary" onClick={fetchBoards} disabled={fetching || (!state.apiKey && !draft.trim())}>
            {fetching ? <Loader className="h-4 w-4" /> : <Download className="h-4 w-4" />} {fetching ? 'Fetching boards…' : 'Fetch boards'}
          </Button>
        </div>
        {state.fetched && state.apiKey && !fetching && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4" /> Connected. {boardCount} boards available. Last fetched {state.fetchedAt ? fmtDateTime(state.fetchedAt) : 'just now'}.
          </motion.p>
        )}
        <p className="text-xs text-muted-foreground">{liveApi ? 'The saved key is never sent back to the browser, so it cannot be shown or copied. Fetch boards saves a changed key first, then loads the boards and columns from the synced copy of the Monday.com account (this page does not call Monday.com).' : 'Fetch boards saves a changed key first, then asks Monday.com for a fresh board list (bypasses the cache).'}</p>
      </div>
    </Section>
  );
}

/* ---------- Board selection ---------- */

function BoardSelection({ clientId, state, update, onGoKey, liveApi }: { clientId: string; state: ClientMonday; update: (p: Partial<ClientMonday>) => void; onGoKey: () => void; liveApi?: LiveApi }) {
  const [refreshing, setRefreshing] = React.useState(false);
  const [savingBoards, setSavingBoards] = React.useState(false);
  const allBoards = liveApi ? state.boards ?? [] : MONDAY_BOARDS;
  const selected = state.selected;
  const setSelected = (s: Record<string, string>) => update({ selected: s });

  const toggle = (b: MBoard, on: boolean) => {
    const next = { ...selected };
    if (on) next[b.id] = guessPurpose(b.name);
    else delete next[b.id];
    setSelected(next);
  };

  const columns = React.useMemo<ColumnDef<MBoard, any>[]>(
    () => [
      {
        id: 'pick',
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => {
          const rows = table.getFilteredRowModel().rows.map(r => r.original);
          const n = rows.filter(b => selected[b.id]).length;
          return (
            <Checkbox
              aria-label="Select all boards shown"
              checked={n === 0 ? false : n === rows.length ? true : 'indeterminate'}
              onCheckedChange={v => {
                const next = { ...selected };
                rows.forEach(b => (v ? (next[b.id] = next[b.id] || guessPurpose(b.name)) : delete next[b.id]));
                setSelected(next);
              }}
            />
          );
        },
        cell: ({ row }) => <Checkbox aria-label={`Select ${row.original.name}`} checked={!!selected[row.original.id]} onCheckedChange={v => toggle(row.original, !!v)} onClick={e => e.stopPropagation()} />,
      },
      { accessorKey: 'name', header: 'Board name', cell: ({ row }) => <span className="font-medium">{row.original.name}<span className="ml-2 font-mono text-[11px] text-muted-foreground">{row.original.id}</span></span> },
      { accessorKey: 'workspace', header: 'Workspace', cell: ({ getValue }) => <Badge variant="neutral">{getValue()}</Badge> },
      { accessorKey: 'items', header: 'Items', cell: ({ getValue }) => <span className="tabular">{getValue().toLocaleString()}</span> },
      {
        id: 'purpose',
        header: 'Purpose',
        accessorFn: b => selected[b.id] || '',
        cell: ({ row }) =>
          selected[row.original.id] ? (
            <div onClick={e => e.stopPropagation()}>
              <Select value={selected[row.original.id]} onValueChange={v => setSelected({ ...selected, [row.original.id]: v })}>
                <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
                <SelectContent>{BOARD_PURPOSES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Select the board first</span>
          ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected]
  );

  if (!state.fetched) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Fetch boards first"
        description="Save the API key and fetch the board list before choosing boards."
        action={<Button onClick={onGoKey}><KeyRound className="h-4 w-4" /> Go to API key</Button>}
      />
    );
  }

  const chosen = allBoards.filter(b => selected[b.id]);
  return (
    <div className="space-y-4">
      <DataTable
        data={allBoards}
        columns={columns}
        getRowId={b => b.id}
        searchPlaceholder="Search boards…"
        searchColumns={['name', 'workspace']}
        facets={[{ columnId: 'workspace', title: 'Workspace' }]}
        columnKinds={{ items: 'number' }}
        initialPageSize={10}
        onRowClick={b => toggle(b, !selected[b.id])}
        rowClassName={b => (selected[b.id] ? 'bg-secondary-50/50' : undefined)}
        toolbarRight={
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              if (liveApi) { await liveApi.refresh(clientId); setRefreshing(false); return; }
              setTimeout(() => {
                setRefreshing(false);
                update({ fetchedAt: new Date().toISOString() });
                toast.success('Board list refreshed');
              }, 1000);
            }}
          >
            {refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh boards
          </Button>
        }
      />

      <Section
        id="selected"
        title={`Selected boards (${chosen.length})`}
        description="The purpose tells the portal how to use each board (for example, which board holds cases and which holds contacts)."
        actions={<Button onClick={async () => { if (!liveApi) return SAVED(); setSavingBoards(true); await liveApi.saveBoards(clientId, Object.fromEntries(chosen.map(b => [b.id, selected[b.id]]))); setSavingBoards(false); }} disabled={chosen.length === 0 || savingBoards}>{savingBoards ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save configuration</Button>}
      >
        {chosen.length === 0 ? (
          <p className="text-sm text-muted-foreground">No boards selected. Tick boards in the table above.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence initial={false}>
              {chosen.map(b => (
                <motion.div key={b.id} layout initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} className="flex items-start gap-3 rounded-lg border p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Layers className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{b.name}</p>
                    <p className="text-xs text-muted-foreground">{b.workspace} · <span className="tabular">{b.items.toLocaleString()}</span> items</p>
                    <Badge variant="brand" className="mt-1.5">{selected[b.id]}</Badge>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`Remove ${b.name}`} onClick={() => toggle(b, false)}><X className="h-3.5 w-3.5" /></Button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </Section>
    </div>
  );
}

/* ---------- OAuth apps ---------- */

interface AppForm { appId: string; clientId: string; secret: string; name: string; redirects: string; scopes: string; tokenUrl: string; isDefault: boolean }
const emptyForm: AppForm = { appId: '', clientId: '', secret: '', name: '', redirects: '', scopes: '', tokenUrl: '', isDefault: false };

function OAuthAppsManager({ clientId, apps, setApps, liveApi }: { clientId: string; apps: OAuthApp[]; setApps: (a: OAuthApp[]) => void; liveApi?: LiveApi }) {
  const [editing, setEditing] = React.useState<string | 'new' | null>(null);
  const [form, setForm] = React.useState<AppForm>(emptyForm);
  const [errors, setErrors] = React.useState<Partial<Record<keyof AppForm, string>>>({});
  const [advanced, setAdvanced] = React.useState(false);
  const [showSecret, setShowSecret] = React.useState(false);
  const [confirm, confirmNode] = useConfirm();

  const startAdd = () => { setForm({ ...emptyForm, isDefault: apps.length === 0 }); setErrors({}); setAdvanced(false); setEditing('new'); };
  const startEdit = (a: OAuthApp) => {
    setForm({ appId: a.appId, clientId: a.clientId, secret: '', name: a.name, redirects: a.redirectUrls.join('\n'), scopes: a.scopes, tokenUrl: a.tokenUrl, isDefault: a.isDefault });
    setErrors({});
    setAdvanced(!!(a.scopes || a.tokenUrl));
    setEditing(a.appId);
  };
  const set = (k: keyof AppForm, v: any) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    const e: Partial<Record<keyof AppForm, string>> = {};
    if (!form.appId.trim()) e.appId = 'App ID is required';
    else if (!/^\d+$/.test(form.appId.trim())) e.appId = 'App ID must be a number';
    else if (editing === 'new' && apps.some(a => a.appId === form.appId.trim())) e.appId = 'An app with this App ID already exists for this client';
    if (!form.clientId.trim()) e.clientId = 'Client ID is required';
    if (editing === 'new' && !form.secret.trim()) e.secret = 'Client secret is required';
    const urls = form.redirects.split('\n').map(s => s.trim()).filter(Boolean);
    const badUrl = urls.find(u => !/^https:\/\//.test(u));
    if (badUrl) e.redirects = `Not a valid https URL: ${badUrl}`;
    if (form.tokenUrl && !/^https:\/\//.test(form.tokenUrl)) e.tokenUrl = 'Token URL must start with https://';
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first) {
      if (first === 'scopes' || first === 'tokenUrl') setAdvanced(true);
      setTimeout(() => document.getElementById(`oauth-${first}`)?.focus(), 0);
      return;
    }
    if (liveApi) {
      const ok = await liveApi.saveApp(clientId, editing === 'new' ? null : editing, {
        appId: form.appId.trim(), name: form.name.trim(), clientId: form.clientId.trim(), clientSecret: form.secret.trim() || undefined,
        redirectUrls: urls, scopes: form.scopes.trim(), tokenUrl: form.tokenUrl.trim(), isDefault: form.isDefault,
      });
      if (ok) setEditing(null);
      return;
    }
    const app: OAuthApp = {
      appId: form.appId.trim(), clientId: form.clientId.trim(), name: form.name.trim() || `App ${form.appId.trim()}`, redirectUrls: urls,
      scopes: form.scopes.trim(), tokenUrl: form.tokenUrl.trim(), isDefault: form.isDefault, created: new Date().toISOString().slice(0, 10),
    };
    let next = editing === 'new' ? [...apps, app] : apps.map(a => (a.appId === editing ? { ...app, created: a.created } : a));
    if (app.isDefault) next = next.map(a => ({ ...a, isDefault: a.appId === app.appId }));
    setApps(next);
    setEditing(null);
    SAVED();
  };

  return (
    <Section
      id="oauth"
      title="Extension OAuth apps"
      description="Monday.com apps the Chrome extension signs in with for this client. Secrets are write-only: they are never shown again after saving."
      actions={<Button size="sm" onClick={startAdd} disabled={editing === 'new'}><Plus className="h-4 w-4" /> Add app</Button>}
    >
      {apps.length === 0 && editing !== 'new' && <EmptyState icon={Link2} title="No OAuth apps" description="Add the Monday.com app the extension should use to sign in." className="mb-4" />}

      <ul className="space-y-2">
        {apps.map(a => (
          <li key={a.appId} className={cn('rounded-lg border p-3', editing === a.appId && 'border-secondary-300 bg-secondary-50/40')}>
            <div className="flex flex-wrap items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700"><Plug className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {a.name}
                  {a.isDefault && <Badge variant="brand">Default</Badge>}
                  {editing === a.appId && <Badge variant="info">Editing</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">App ID <span className="font-mono">{a.appId}</span> · Client ID <span className="font-mono">{a.clientId.slice(0, 6)}…</span> · Secret <span className="font-mono">••••••••</span> · Added {fmtDate(a.created)}</p>
                {a.redirectUrls.length > 0 && <p className="mt-0.5 truncate text-xs text-muted-foreground">{a.redirectUrls.length} redirect URL{a.redirectUrls.length > 1 ? 's' : ''}{a.scopes && ` · scopes: ${a.scopes}`}</p>}
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${a.name}`} onClick={() => startEdit(a)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button
                  variant="ghost" size="icon" className="h-8 w-8 text-rose-600 hover:text-rose-700" aria-label={`Remove ${a.name}`}
                  onClick={() => confirm({
                    title: `Remove ${a.name}?`,
                    description: 'Extension users on this app will have to sign in again with the default app. This cannot be undone.',
                    confirmLabel: 'Remove app',
                    destructive: true,
                    onConfirm: async () => {
                      if (liveApi) { if (await liveApi.removeApp(clientId, a.appId) && editing === a.appId) setEditing(null); return; }
                      setApps(apps.filter(x => x.appId !== a.appId)); if (editing === a.appId) setEditing(null); toast.success('App removed (preview)');
                    },
                  })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      <AnimatePresence>
        {editing && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-4 rounded-lg border bg-slate-50/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">{editing === 'new' ? 'Add OAuth app' : `Edit ${form.name || form.appId}`}</p>
              <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Close form" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="App ID" required error={errors.appId} hint={editing !== 'new' ? 'Cannot be changed after the app is added.' : 'Numeric ID from the Monday.com developer center.'} htmlFor="oauth-appId">
                <Input id="oauth-appId" value={form.appId} disabled={editing !== 'new'} onChange={e => set('appId', e.target.value)} inputMode="numeric" placeholder="10234871" />
              </Field>
              <Field label="Name" hint="Optional. Shown to admins only." htmlFor="oauth-name">
                <Input id="oauth-name" value={form.name} onChange={e => set('name', e.target.value)} placeholder="CaseMovers extension (prod)" />
              </Field>
              <Field label="Client ID" required error={errors.clientId} htmlFor="oauth-clientId">
                <Input id="oauth-clientId" value={form.clientId} onChange={e => set('clientId', e.target.value)} className="font-mono" />
              </Field>
              <Field label={editing === 'new' ? 'Client secret' : 'New client secret'} required={editing === 'new'} error={errors.secret} hint={editing === 'new' ? 'Stored encrypted. It is never shown again.' : 'Leave empty to keep the current secret.'} htmlFor="oauth-secret">
                <div className="relative">
                  <Input id="oauth-secret" type={showSecret ? 'text' : 'password'} value={form.secret} onChange={e => set('secret', e.target.value)} className="pr-10 font-mono" autoComplete="off" />
                  <button type="button" onClick={() => setShowSecret(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted" aria-label={showSecret ? 'Hide secret' : 'Show secret'}>
                    {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              <Field label="Redirect URLs" hint="Recommended. One per line, usually the extension's chromiumapp.org URL." error={errors.redirects} className="sm:col-span-2" htmlFor="oauth-redirects">
                <Textarea id="oauth-redirects" rows={3} value={form.redirects} onChange={e => set('redirects', e.target.value)} className="font-mono text-xs" placeholder="https://abcdefghijklmnop.chromiumapp.org/" />
              </Field>
            </div>
            <button type="button" onClick={() => setAdvanced(a => !a)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-secondary-700 hover:underline">
              <ChevronDown className={cn('h-4 w-4 transition-transform', advanced && 'rotate-180')} /> Advanced
            </button>
            {advanced && (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label="Scopes" hint="Comma separated, e.g. boards:read, boards:write" htmlFor="oauth-scopes">
                  <Input id="oauth-scopes" value={form.scopes} onChange={e => set('scopes', e.target.value)} />
                </Field>
                <Field label="Token URL" error={errors.tokenUrl} hint="Leave empty for the Monday.com default." htmlFor="oauth-tokenUrl">
                  <Input id="oauth-tokenUrl" value={form.tokenUrl} onChange={e => set('tokenUrl', e.target.value)} placeholder="https://auth.monday.com/oauth2/token" />
                </Field>
              </div>
            )}
            <label className="mt-4 flex items-center gap-2 text-sm">
              <Checkbox checked={form.isDefault} onCheckedChange={v => set('isDefault', !!v)} id="oauth-is-default" /> Default app for this client
            </label>
            <div className="mt-4 flex gap-2">
              <Button onClick={submit}><Save className="h-4 w-4" /> Save</Button>
              <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {confirmNode}
    </Section>
  );
}

/* ---------- Client details ---------- */

function ClientDetailsDialog({ open, onOpenChange, client, state }: { open: boolean; onOpenChange: (o: boolean) => void; client: PreviewClient; state: ClientMonday }) {
  const boards = (state.boards ?? MONDAY_BOARDS).filter(b => state.selected[b.id]);
  const dashboards = state.dashboards ?? DASHBOARDS.filter(d => d.practiceId === client.id).length;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{client.name}</DialogTitle>
          <DialogDescription>Client details and Monday.com connection.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Client</p>
            <InfoRow label="Name">{client.name}</InfoRow>
            <InfoRow label="Email">{client.email}</InfoRow>
            <InfoRow label="Phone">{client.phone}</InfoRow>
            <InfoRow label="Address">{client.address}</InfoRow>
            <InfoRow label="Type">{client.type}</InfoRow>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Account</p>
            <InfoRow label="API status"><StatusBadge value={state.apiKey ? 'Connected' : 'Not configured'} /></InfoRow>
            <InfoRow label="Created">{fmtDate(client.created)}</InfoRow>
            <InfoRow label="Last login">{client.lastLogin ? fmtDateTime(client.lastLogin) : 'Never'}</InfoRow>
            <InfoRow label="Login count"><span className="tabular">{client.totalLogins}</span></InfoRow>
            <InfoRow label="2FA"><StatusBadge value={client.mfaEnabled ? 'Enabled' : 'Off'} /></InfoRow>
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Connected boards ({boards.length}) · Dashboards {dashboards}</p>
          {boards.length ? (
            <ul className="max-h-48 divide-y overflow-auto rounded-lg border">
              {boards.map(b => (
                <li key={b.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>{b.name}</span>
                  <Badge variant="brand">{state.selected[b.id]}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Info className="h-4 w-4" /> No boards selected yet.</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
