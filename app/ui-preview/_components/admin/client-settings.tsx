'use client';

import * as React from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, Reorder } from 'framer-motion';
import { toast } from 'sonner';
import {
  RefreshCw, Plus, Trash2, GripVertical, Star, PanelLeft, Eye, Pencil, Search, ShieldCheck, Link2, CheckCircle2, CircleSlash, X, ExternalLink,
  MessageSquare, FileInput, Puzzle, Download, Lock, Info, Database, ArrowUp, ArrowDown, KeyRound,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader, Section, SectionNav } from '@/components/layout/page-kit';
import { CLIENTS, EMR_OPTIONS, EXT_COMPANIES, MONDAY_BOARDS, type MBoard } from '../../_mock/admin';
import { fmtDate, fmtDateTime, initials } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { BackLink, Field, StatusBadge, useConfirm } from './shared';
import { useRouter } from 'next/navigation';
import { useLiveAction } from '../live-api';
import type { BoardCfg, ClientSettingsData, ClientSettingsForm } from '@/lib/v2/repo/clients-types';

import { Loader } from '@/components/ui/loader';
type Settings = ClientSettingsForm;

const findBoard = (list: MBoard[], id: string): MBoard => list.find(b => b.id === id) ?? { id, name: `Board ${id}`, workspace: '', items: 0, columns: [] };
/** Boards the editor can pick from: the mock catalog, or the practice's own boards in live mode. */
const BoardsCtx = React.createContext<MBoard[]>(MONDAY_BOARDS);
const useBoardOf = () => { const list = React.useContext(BoardsCtx); return (id: string) => findBoard(list, id); };


function makeBoardCfg(b: MBoard, primary = false): BoardCfg {
  const cols = b.columns.map(c => c.id);
  return {
    boardId: b.id,
    enabled: true,
    primary,
    sidebar: true,
    visible: cols.slice(0, Math.min(cols.length, 8)),
    editable: b.columns.filter(c => c.type === 'status').map(c => c.id),
    searchable: b.columns.filter(c => ['name', 'email', 'text'].includes(c.type)).slice(0, 3).map(c => c.id),
    filterType: 'none',
    filterColumn: '',
    cascadeFrom: '',
    cascadeVia: '',
  };
}

function initialSettings(clientId: string): Settings {
  const c = CLIENTS.find(x => x.id === clientId)!;
  const custom = ['c1', 'c2', 'c3'].includes(clientId);
  const boards = custom ? MONDAY_BOARDS.slice(0, clientId === 'c1' ? 5 : 3).map((b, i) => makeBoardCfg(b, i === 0)) : [];
  if (clientId === 'c1' && boards[1]) {
    boards[1].filterType = 'email';
    boards[1].filterColumn = 'email';
    boards[2].cascadeFrom = boards[0].boardId;
    boards[2].cascadeVia = 'connect_boards';
    boards[4].sidebar = false;
  }
  return {
    details: { name: c.name, email: c.email, phone: c.phone, website: c.website, address: c.address, emr: c.emr },
    mode: custom ? 'custom' : 'default',
    boards,
    updates: { enabled: true, mode: clientId === 'c1' ? 'tagged' : 'all', tags: clientId === 'c1' ? ['@public', '@attorney'] : [] },
    timeline: { enabled: true, milestone: true, notes: true, boards: boards.slice(0, 2).map(b => b.boardId) },
    features: { submitCase: c.submitCase, extension: c.extensionEnabled, exportEnabled: true, require2fa: c.mfaEnabled, patientPage: true },
    intake: { sms: c.intakeSms, template: 'Hi {patientFirstName}, {practiceName} needs a few details before your visit. Fill in your intake form here: {link}', reminder: true, reminderHours: '24' },
    submit: { companies: EXT_COMPANIES.filter(co => co.practices.includes(clientId)).map(co => co.id), defaultBoard: boards[0]?.boardId || '' },
  };
}

export function ClientSettings({ clientId, live }: { clientId: string; live?: ClientSettingsData }) {
  const client = live?.client ?? CLIENTS.find(c => c.id === clientId)!;
  const boardList = live?.boards ?? MONDAY_BOARDS;
  const boardOf = (id: string) => findBoard(boardList, id);
  const router = useRouter();
  const run = useLiveAction();
  const [saved, setSaved] = React.useState<Settings>(() => live?.settings ?? initialSettings(clientId));
  const [s, setS] = React.useState<Settings>(saved);
  const [selected, setSelected] = React.useState<string>(saved.boards[0]?.boardId || '');
  const [addPick, setAddPick] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [confirm, confirmNode] = useConfirm();
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  React.useEffect(() => {
    if (!live) return;
    setSaved(live.settings);
    setS(live.settings);
    setSelected(cur => (live.settings.boards.some(b => b.boardId === cur) ? cur : live.settings.boards[0]?.boardId || ''));
  }, [live]);

  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const patch = <K extends keyof Settings>(k: K, v: Partial<Settings[K]>) => setS(x => ({ ...x, [k]: Array.isArray(x[k]) ? v : { ...(x[k] as object), ...v } }));
  const setBoard = (id: string, v: Partial<BoardCfg>) => setS(x => ({ ...x, boards: x.boards.map(b => (b.boardId === id ? { ...b, ...v } : b)) }));
  const setPrimary = (id: string) => setS(x => ({ ...x, boards: x.boards.map(b => ({ ...b, primary: b.boardId === id })) }));
  const moveBoard = (id: string, dir: -1 | 1) =>
    setS(x => {
      const i = x.boards.findIndex(b => b.boardId === id);
      const j = i + dir;
      if (j < 0 || j >= x.boards.length) return x;
      const arr = [...x.boards];
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...x, boards: arr };
    });

  const available = live || client.monday === 'Connected' ? boardList.filter(b => !s.boards.some(c => c.boardId === b.id)) : [];
  const addBoard = () => {
    if (!addPick) return;
    if (s.boards.some(b => b.boardId === addPick)) return toast.error('This board is already added');
    const b = boardOf(addPick);
    setS(x => ({ ...x, boards: [...x.boards, makeBoardCfg(b, x.boards.length === 0)] }));
    setSelected(b.id);
    setAddPick('');
    toast.success(`${b.name} added to the dashboard`);
  };
  const removeBoard = (id: string) =>
    confirm({
      title: `Remove ${boardOf(id).name} from this dashboard?`,
      description: 'People at this practice stop seeing this board. The board and its data stay in Monday.com.',
      confirmLabel: 'Remove board',
      destructive: true,
      onConfirm: () => {
        setS(x => {
          const rest = x.boards.filter(b => b.boardId !== id);
          if (rest.length && !rest.some(b => b.primary)) rest[0] = { ...rest[0], primary: true };
          return { ...x, boards: rest.map(b => (b.cascadeFrom === id ? { ...b, cascadeFrom: '', cascadeVia: '' } : b)), timeline: { ...x.timeline, boards: x.timeline.boards.filter(t => t !== id) } };
        });
        if (selected === id) setSelected(s.boards.find(b => b.boardId !== id)?.boardId || '');
        toast.success('Board removed');
      },
    });

  const save = async () => {
    if (live) {
      setSaving(true);
      const r = await run(`/clients/${encodeURIComponent(client.id)}/settings`, 'PUT', s, 'Settings saved');
      setSaving(false);
      if (r) setSaved(s);
      return;
    }
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      setSaved(s);
      toast.success('Saved (preview)');
    }, 600);
  };

  const refresh = () => {
    if (live) {
      setRefreshing(true);
      router.refresh();
      setTimeout(() => { setRefreshing(false); toast.success(`${boardList.length} boards loaded from the synced copy of Monday.com`); }, 700);
      return;
    }
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      toast.success(`Fetched ${MONDAY_BOARDS.length} boards from Monday.com`);
    }, 900);
  };

  const searchableCount = s.boards.reduce((a, b) => a + b.searchable.length, 0);
  const nav = [
    { id: 'details', label: 'Practice details' },
    { id: 'monday', label: 'Monday.com connection' },
    { id: 'boards', label: 'Dashboard boards', count: s.mode === 'custom' ? s.boards.length : undefined },
    { id: 'searchable', label: 'Searchable columns', count: s.mode === 'custom' ? searchableCount : undefined },
    { id: 'updates', label: 'Updates' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'features', label: 'Features' },
    { id: 'intake', label: 'Intake SMS' },
    { id: 'submit', label: 'Submit case' },
  ];
  const sel = s.boards.find(b => b.boardId === selected);

  return (
    <BoardsCtx.Provider value={boardList}>
    <div className="pb-24">
      <BackLink href={P('admin', '/clients')}>Back to clients</BackLink>
      <PageHeader
        title={<span className="flex items-center gap-3">{client.name} <StatusBadge value={client.status} /></span>}
        description="Decide which Monday.com boards and columns this practice sees, who can edit what, and which features are on."
        actions={
          <>
            <Button variant="outline" asChild><Link href={P('admin', `/logs?practice=${client.id}`)}>View activity</Link></Button>
            <Button onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        <aside className="hidden lg:block"><SectionNav items={nav} /></aside>
        <div className="min-w-0 space-y-6">
          {/* ---------------- Details ---------------- */}
          <Section id="details" title="Practice details" description="Shown on invoices, reports and emails sent on the practice's behalf.">
            <div className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border bg-slate-50 px-4 py-3 text-sm">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-50 text-xs font-semibold text-secondary-700">{initials(client.name)}</span>
              <div><p className="text-xs text-muted-foreground">Type</p><p className="font-medium">{client.type}</p></div>
              <div><p className="text-xs text-muted-foreground">Created</p><p className="font-medium tabular">{fmtDate(client.created)}</p></div>
              <div><p className="text-xs text-muted-foreground">Users</p><p className="font-medium tabular">{client.users}</p></div>
              <div><p className="text-xs text-muted-foreground">Patients</p><p className="font-medium tabular">{client.patients}</p></div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Practice name" required><Input value={s.details.name} onChange={e => patch('details', { name: e.target.value })} /></Field>
              <Field label="Practice email" required hint="Sign-in email for the practice account."><Input type="email" value={s.details.email} onChange={e => patch('details', { email: e.target.value })} /></Field>
              <Field label="Phone"><Input value={s.details.phone} onChange={e => patch('details', { phone: e.target.value })} /></Field>
              <Field label="Website"><Input value={s.details.website} onChange={e => patch('details', { website: e.target.value })} /></Field>
              <Field label="EMR system">
                <Select value={s.details.emr} onValueChange={v => patch('details', { emr: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-72">{EMR_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
              <Field label="Address"><Input value={s.details.address} onChange={e => patch('details', { address: e.target.value })} /></Field>
            </div>
          </Section>

          {/* ---------------- Monday ---------------- */}
          <Section
            id="monday"
            title="Monday.com connection"
            description="Boards come from this practice's Monday.com account."
            actions={<Button variant="outline" size="sm" onClick={refresh} disabled={refreshing || (!live && client.monday !== 'Connected')}>{refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} {refreshing ? 'Refreshing…' : 'Refresh boards'}</Button>}
          >
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Status</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                  {client.monday === 'Connected' ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <CircleSlash className="h-4 w-4 text-slate-400" />} {client.monday}
                </p>
              </div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Last sync</p><p className="mt-1 text-sm font-medium tabular">{client.lastSync ? fmtDateTime(client.lastSync) : '—'}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Workspace ID</p><p className="mt-1 font-mono text-sm">{client.workspaceId || '—'}</p></div>
              <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">API key</p><p className="mt-1 flex items-center gap-1.5 font-mono text-sm"><KeyRound className="h-3.5 w-3.5 text-muted-foreground" />{live ? (live.client.hasApiKey ? (live.client.apiKeyLast4 ? `••••${live.client.apiKeyLast4}` : 'Saved (encrypted)') : 'Not saved') : client.monday === 'Connected' ? 'eyJh…x9Qk' : 'Not saved'}</p></div>
            </div>
            <Button variant="link" className="mt-2 h-auto px-0" asChild><Link href={P('admin', `/monday?client=${client.id}`)}>Change API key, boards or OAuth apps <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
          </Section>

          {/* ---------------- Boards ---------------- */}
          <Section id="boards" title="Dashboard boards" description="Default shows every board the practice selected in Monday.com. Custom lets you choose boards, columns and row filters.">
            <RadioGroup value={s.mode} onValueChange={v => setS(x => ({ ...x, mode: v as Settings['mode'] }))} className="grid gap-3 sm:grid-cols-2">
              {[
                ['default', 'Use default', 'All Monday.com boards, every column, read-only.'],
                ['custom', 'Use custom configuration', 'Pick boards and decide what is visible, editable and searchable.'],
              ].map(([v, t, d]) => (
                <Label key={v} htmlFor={`mode-${v}`} className={cn('flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal', s.mode === v && 'border-primary ring-1 ring-primary')}>
                  <RadioGroupItem id={`mode-${v}`} value={v} className="mt-0.5" />
                  <span><span className="block text-sm font-medium">{t}</span><span className="text-xs text-muted-foreground">{d}</span></span>
                </Label>
              ))}
            </RadioGroup>

            <AnimatePresence initial={false}>
              {s.mode === 'custom' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mt-5 flex flex-wrap items-end gap-2">
                    <Field label="Add a board" className="min-w-[260px] flex-1">
                      <Select value={addPick} onValueChange={setAddPick} disabled={!available.length}>
                        <SelectTrigger><SelectValue placeholder={available.length ? 'Select a board to add…' : live || client.monday === 'Connected' ? (boardList.length ? 'Every board is already added' : 'No boards known yet. Fetch boards on the Monday.com page') : 'Connect Monday.com first'} /></SelectTrigger>
                        <SelectContent>{available.map(b => <SelectItem key={b.id} value={b.id}>{b.name} ({b.columns.length} columns)</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <Button onClick={addBoard} disabled={!addPick}><Plus className="h-4 w-4" /> Add board</Button>
                  </div>

                  {s.boards.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
                      <Database className="mx-auto mb-2 h-5 w-5" /> No boards yet. Add boards above to build this practice's dashboard.
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-4 xl:grid-cols-[300px_1fr]">
                      <div>
                        <p className="mb-2 text-xs text-muted-foreground">Drag to reorder. The order is the sidebar order.</p>
                        <Reorder.Group axis="y" values={s.boards} onReorder={v => setS(x => ({ ...x, boards: v }))} className="space-y-2">
                          {s.boards.map((b, i) => {
                            const mb = boardOf(b.boardId);
                            return (
                              <Reorder.Item key={b.boardId} value={b} className={cn('cursor-grab rounded-lg border bg-card p-3 active:cursor-grabbing', selected === b.boardId && 'border-primary ring-1 ring-primary', !b.enabled && 'opacity-60')} onClick={() => setSelected(b.boardId)}>
                                <div className="flex items-center gap-2">
                                  <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
                                  <div className="min-w-0 flex-1">
                                    <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                                      {mb.name}
                                      {b.primary && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />}
                                    </p>
                                    <p className="text-xs text-muted-foreground tabular">{b.visible.length} visible · {b.editable.length} editable{!b.sidebar && ' · hidden from sidebar'}</p>
                                  </div>
                                  <div className="flex flex-col" onClick={e => e.stopPropagation()}>
                                    <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === 0} onClick={() => moveBoard(b.boardId, -1)} aria-label="Move up"><ArrowUp className="h-3 w-3" /></button>
                                    <button className="rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={i === s.boards.length - 1} onClick={() => moveBoard(b.boardId, 1)} aria-label="Move down"><ArrowDown className="h-3 w-3" /></button>
                                  </div>
                                  <span onClick={e => e.stopPropagation()}><Switch checked={b.enabled} onCheckedChange={v => setBoard(b.boardId, { enabled: v })} aria-label="Board enabled" /></span>
                                </div>
                              </Reorder.Item>
                            );
                          })}
                        </Reorder.Group>
                        <SidebarPreview s={s} />
                      </div>

                      {sel && <BoardEditor key={sel.boardId} cfg={sel} all={s.boards} onChange={v => setBoard(sel.boardId, v)} onPrimary={() => setPrimary(sel.boardId)} onRemove={() => removeBoard(sel.boardId)} />}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </Section>

          {/* ---------------- Searchable ---------------- */}
          <Section id="searchable" title="Searchable columns" description="The search box on each board looks only in these columns. Fewer columns means faster search.">
            {s.mode === 'default' ? (
              <p className="text-sm text-muted-foreground">With the default configuration, search looks in the item name and every text column.</p>
            ) : (
              <div className="space-y-3">
                {s.boards.filter(b => b.enabled).map(b => {
                  const mb = boardOf(b.boardId);
                  return (
                    <div key={b.boardId} className="rounded-lg border p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-sm font-medium">{mb.name}</p>
                        <span className="text-xs text-muted-foreground tabular">{b.searchable.length} of {b.visible.length} visible columns</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {mb.columns.filter(c => b.visible.includes(c.id)).map(c => {
                          const on = b.searchable.includes(c.id);
                          return (
                            <button
                              key={c.id}
                              onClick={() => setBoard(b.boardId, { searchable: on ? b.searchable.filter(x => x !== c.id) : [...b.searchable, c.id] })}
                              className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition-colors', on ? 'border-secondary-300 bg-secondary-50 text-secondary-800' : 'text-muted-foreground hover:bg-muted')}
                              aria-pressed={on}
                            >
                              {on && <Search className="h-3 w-3" />} {c.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {/* ---------------- Updates ---------------- */}
          <Section id="updates" title="Updates" description="Monday.com updates shown on the patient page." actions={<Switch checked={s.updates.enabled} onCheckedChange={v => patch('updates', { enabled: v })} aria-label="Updates enabled" />}>
            {!s.updates.enabled ? (
              <p className="text-sm text-muted-foreground">The Updates tab is hidden for this practice.</p>
            ) : (
              <UpdatesEditor value={s.updates} onChange={v => patch('updates', v)} />
            )}
          </Section>

          {/* ---------------- Timeline ---------------- */}
          <Section id="timeline" title="Timeline" description="The case timeline on the patient page." actions={<Switch checked={s.timeline.enabled} onCheckedChange={v => patch('timeline', { enabled: v })} aria-label="Timeline enabled" />}>
            {!s.timeline.enabled ? (
              <p className="text-sm text-muted-foreground">The timeline is hidden for this practice.</p>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-3">
                  <p className="text-sm font-medium">Show in timeline</p>
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={s.timeline.milestone} onCheckedChange={v => patch('timeline', { milestone: !!v })} /> Case created milestone</label>
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={s.timeline.notes} onCheckedChange={v => patch('timeline', { notes: !!v })} /> Notes and updates</label>
                </div>
                <div className="space-y-3">
                  <p className="text-sm font-medium">Include board data</p>
                  {s.boards.filter(b => b.enabled).length === 0 && <p className="text-sm text-muted-foreground">No enabled boards.</p>}
                  {s.boards.filter(b => b.enabled).map(b => (
                    <label key={b.boardId} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={s.timeline.boards.includes(b.boardId)} onCheckedChange={v => patch('timeline', { boards: v ? [...s.timeline.boards, b.boardId] : s.timeline.boards.filter(x => x !== b.boardId) })} />
                      {boardOf(b.boardId).name}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </Section>

          {/* ---------------- Features ---------------- */}
          <Section id="features" title="Features" description="Turn whole features on or off for everyone at this practice.">
            <div className="divide-y">
              {([
                ['patientPage', 'Patient page', 'Open a full page per patient from any board.', Eye],
                ['exportEnabled', 'Board export', 'Let people export boards to CSV, Excel or PDF.', Download],
                ['submitCase', 'Submit case', 'Linked law firms can submit new cases to this practice.', FileInput],
                ['extension', 'Chrome extension', 'Staff can sign in to the CaseMovers extension.', Puzzle],
                ['require2fa', 'Require two-step verification', 'Everyone at the practice must use an SMS code at sign-in.', Lock],
              ] as const).map(([k, t, d, Icon]) => (
                <div key={k} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-4 w-4" /></span>
                  <div className="flex-1"><p className="text-sm font-medium">{t}</p><p className="text-xs text-muted-foreground">{d}</p></div>
                  <Switch checked={s.features[k]} onCheckedChange={v => patch('features', { [k]: v } as any)} aria-label={t} />
                </div>
              ))}
            </div>
            {s.features.extension && (
              <p className="mt-3 text-xs text-muted-foreground">Extension layouts are managed in <Link href={P('admin', '/extension-configs')} className="text-blue-700 hover:underline">Extension configs</Link>.</p>
            )}
          </Section>

          {/* ---------------- Intake SMS ---------------- */}
          <Section id="intake" title="Intake SMS" description="Text new patients a link to the intake form." actions={<Switch checked={s.intake.sms} onCheckedChange={v => patch('intake', { sms: v })} aria-label="Intake SMS" />}>
            {!s.intake.sms ? (
              <p className="text-sm text-muted-foreground">Patients do not get a text. Staff can still share the intake link by hand.</p>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
                <div className="space-y-4">
                  <Field label="Message" hint={`${s.intake.template.length} characters · ${Math.ceil(s.intake.template.length / 160)} SMS segment(s). Variables: {patientFirstName}, {practiceName}, {link}`}>
                    <Textarea rows={4} value={s.intake.template} onChange={e => patch('intake', { template: e.target.value })} />
                  </Field>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm"><Switch checked={s.intake.reminder} onCheckedChange={v => patch('intake', { reminder: v })} /> Send a reminder if not finished after</label>
                    <Select value={s.intake.reminderHours} onValueChange={v => patch('intake', { reminderHours: v })} disabled={!s.intake.reminder}>
                      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>{['6', '12', '24', '48'].map(h => <SelectItem key={h} value={h}>{h} hours</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <Button variant="link" className="h-auto px-0" asChild><Link href={P('admin', `/intake-forms/${client.id}`)}>Edit the intake form <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
                </div>
                <div className="rounded-2xl border bg-slate-50 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><MessageSquare className="h-3.5 w-3.5" /> Preview</p>
                  <div className="rounded-2xl rounded-bl-sm bg-card px-3 py-2 text-sm shadow-xs">
                    {s.intake.template.replace('{patientFirstName}', 'Elena').replace('{practiceName}', s.details.name).replace('{link}', 'https://cm.example/i/4fK2')}
                  </div>
                </div>
              </div>
            )}
          </Section>

          {/* ---------------- Submit case ---------------- */}
          <Section id="submit" title="Submit case" description="Which linked companies can send new cases to this practice.">
            {!s.features.submitCase ? (
              <p className="text-sm text-muted-foreground">Submit case is off. Turn it on under Features.</p>
            ) : (
              <div className="space-y-4">
                <div className="divide-y rounded-lg border">
                  {((live ? live.companies : EXT_COMPANIES.filter(co => co.status !== 'Revoked').slice(0, 8)) as { id: string; name: string; type: string; status: string }[]).map(co => (
                    <label key={co.id} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                      <Checkbox checked={s.submit.companies.includes(co.id)} onCheckedChange={v => patch('submit', { companies: v ? [...s.submit.companies, co.id] : s.submit.companies.filter(x => x !== co.id) })} />
                      <span className="flex-1 font-medium">{co.name}</span>
                      <span className="text-xs text-muted-foreground">{co.type}</span>
                      <StatusBadge value={co.status} />
                    </label>
                  ))}
                  {live && !live.companies.length && <p className="px-3 py-4 text-sm text-muted-foreground">No companies are linked to this practice yet.</p>}
                </div>
                <Field label="New cases go to board" className="max-w-sm">
                  <Select value={s.submit.defaultBoard} onValueChange={v => patch('submit', { defaultBoard: v })}>
                    <SelectTrigger><SelectValue placeholder="Primary board" /></SelectTrigger>
                    <SelectContent>{s.boards.map(b => <SelectItem key={b.boardId} value={b.boardId}>{boardOf(b.boardId).name}</SelectItem>)}{!s.boards.length && <SelectItem value="none" disabled>No boards configured</SelectItem>}</SelectContent>
                  </Select>
                </Field>
                <Button variant="link" className="h-auto px-0" asChild><Link href={P('admin', '/submit-case')}>Edit the submit form fields <ExternalLink className="h-3.5 w-3.5" /></Link></Button>
              </div>
            )}
          </Section>
        </div>
      </div>

      {/* Sticky save bar */}
      <AnimatePresence>
        {dirty && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[min(640px,calc(100%-2rem))] items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-raised">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <p className="flex-1 text-sm font-medium">You have unsaved changes</p>
            <Button variant="ghost" size="sm" onClick={() => setS(saved)}>Discard</Button>
            <Button size="sm" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
          </motion.div>
        )}
      </AnimatePresence>
      {confirmNode}
    </div>
    </BoardsCtx.Provider>
  );
}

/* ---------------- Board editor (right pane) ---------------- */

function BoardEditor({ cfg, all, onChange, onPrimary, onRemove }: { cfg: BoardCfg; all: BoardCfg[]; onChange: (v: Partial<BoardCfg>) => void; onPrimary: () => void; onRemove: () => void }) {
  const boardOf = useBoardOf();
  const mb = boardOf(cfg.boardId);
  const [q, setQ] = React.useState('');
  const cols = mb.columns.filter(c => c.title.toLowerCase().includes(q.toLowerCase()));
  const emailCols = mb.columns.filter(c => ['text', 'email', 'mirror'].includes(c.type) || c.id === cfg.filterColumn);
  const cascadeCandidates = all.filter(b => b.boardId !== cfg.boardId && b.enabled);
  const linkCols = mb.columns.filter(c => c.type === 'board_relation');

  const toggle = (key: 'visible' | 'editable' | 'searchable', id: string, on: boolean) => {
    if (key === 'visible' && !on) return onChange({ visible: cfg.visible.filter(x => x !== id), editable: cfg.editable.filter(x => x !== id), searchable: cfg.searchable.filter(x => x !== id) });
    if (key !== 'visible' && on && !cfg.visible.includes(id)) return onChange({ visible: [...cfg.visible, id], [key]: [...cfg[key], id] });
    onChange({ [key]: on ? [...cfg[key], id] : cfg[key].filter(x => x !== id) } as Partial<BoardCfg>);
  };
  const setAll = (key: 'visible' | 'editable' | 'searchable', on: boolean) => {
    const ids = cols.map(c => c.id);
    if (key === 'visible') return on ? onChange({ visible: Array.from(new Set([...cfg.visible, ...ids])) }) : onChange({ visible: cfg.visible.filter(x => !ids.includes(x)), editable: cfg.editable.filter(x => !ids.includes(x)), searchable: cfg.searchable.filter(x => !ids.includes(x)) });
    const vis = ids.filter(i => cfg.visible.includes(i));
    onChange({ [key]: on ? Array.from(new Set([...cfg[key], ...vis])) : cfg[key].filter(x => !ids.includes(x)) } as Partial<BoardCfg>);
  };

  return (
    <div className="min-w-0 rounded-lg border">
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{mb.name}</p>
          <p className="text-xs text-muted-foreground">{mb.workspace} · {mb.items.toLocaleString()} items · {mb.columns.length} columns</p>
        </div>
        <label className="flex items-center gap-1.5 text-sm"><Checkbox checked={cfg.primary} onCheckedChange={() => onPrimary()} /> Primary</label>
        <label className="flex items-center gap-1.5 text-sm"><Checkbox checked={cfg.sidebar} onCheckedChange={v => onChange({ sidebar: !!v })} /> In sidebar</label>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-700" onClick={onRemove} aria-label="Remove board"><Trash2 className="h-4 w-4" /></Button>
      </div>
      <Tabs defaultValue="columns" className="p-4">
        <TabsList>
          <TabsTrigger value="columns">Columns</TabsTrigger>
          <TabsTrigger value="security">Row filtering</TabsTrigger>
        </TabsList>
        <TabsContent value="columns" className="space-y-3">
          <div className="relative max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search columns" className="pl-9" />
          </div>
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 text-xs text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Column</th>
                  {(['visible', 'editable', 'searchable'] as const).map(k => {
                    const ids = cols.map(c => c.id);
                    const n = ids.filter(i => cfg[k].includes(i)).length;
                    const Icon = k === 'visible' ? Eye : k === 'editable' ? Pencil : Search;
                    return (
                      <th key={k} className="w-28 px-3 py-2 text-center font-semibold">
                        <div className="flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1 capitalize"><Icon className="h-3 w-3" /> {k}</span>
                          <Checkbox checked={n === 0 ? false : n === ids.length ? true : 'indeterminate'} onCheckedChange={v => setAll(k, !!v)} aria-label={`Select all ${k}`} />
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {cols.map(c => (
                  <tr key={c.id} className="border-t hover:bg-blue-50/40">
                    <td className="px-3 py-2"><span className="font-medium">{c.title}</span> <span className="text-xs text-muted-foreground">{c.type.replace('_', ' ')}</span></td>
                    {(['visible', 'editable', 'searchable'] as const).map(k => (
                      <td key={k} className="px-3 py-2 text-center">
                        <Checkbox checked={cfg[k].includes(c.id)} disabled={k === 'editable' && ['mirror', 'name'].includes(c.type)} onCheckedChange={v => toggle(k, c.id, !!v)} aria-label={`${c.title} ${k}`} />
                      </td>
                    ))}
                  </tr>
                ))}
                {!cols.length && <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">No columns match.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Hiding a column also removes it from editable and searchable. Mirror columns cannot be edited.</p>
        </TabsContent>
        <TabsContent value="security" className="space-y-5">
          <div className="space-y-3">
            <p className="flex items-center gap-1.5 text-sm font-medium"><ShieldCheck className="h-4 w-4 text-secondary-700" /> Match the signed-in user</p>
            <p className="text-xs text-muted-foreground">Show only rows where a column holds the signed-in person's email. Example: providers see only their own cases.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Filter type">
                <Select value={cfg.filterType} onValueChange={v => onChange({ filterType: v as BoardCfg['filterType'], filterColumn: v === 'none' ? '' : cfg.filterColumn })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No filtering (show all)</SelectItem>
                    <SelectItem value="email">Match user email</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {cfg.filterType === 'email' && (
                <Field label="Email column" hint="Only rows where this column matches the user's email.">
                  <Select value={cfg.filterColumn} onValueChange={v => onChange({ filterColumn: v })}>
                    <SelectTrigger><SelectValue placeholder="Select column to match email" /></SelectTrigger>
                    <SelectContent>{emailCols.map(c => <SelectItem key={c.id} value={c.id}>{c.title} ({c.type})</SelectItem>)}</SelectContent>
                  </Select>
                </Field>
              )}
            </div>
          </div>
          <div className="space-y-3 border-t pt-4">
            <p className="flex items-center gap-1.5 text-sm font-medium"><Link2 className="h-4 w-4 text-secondary-700" /> Cascade from a linked board</p>
            <p className="text-xs text-muted-foreground">Show only rows linked to rows the user can already see on another board.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cascade from board">
                <Select value={cfg.cascadeFrom || 'none'} onValueChange={v => onChange({ cascadeFrom: v === 'none' ? '' : v, cascadeVia: v === 'none' ? '' : cfg.cascadeVia })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No cascading filter</SelectItem>
                    {cascadeCandidates.map(b => <SelectItem key={b.boardId} value={b.boardId}>{boardOf(b.boardId).name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
              {cfg.cascadeFrom && (
                <Field label="Via link column">
                  <Select value={cfg.cascadeVia} onValueChange={v => onChange({ cascadeVia: v })}>
                    <SelectTrigger><SelectValue placeholder="Select link column" /></SelectTrigger>
                    <SelectContent>
                      {linkCols.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
                      {!linkCols.length && <SelectItem value="none" disabled>This board has no link columns</SelectItem>}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SidebarPreview({ s }: { s: Settings }) {
  const boardOf = useBoardOf();
  const shown = s.boards.filter(b => b.enabled && b.sidebar);
  return (
    <div className="mt-4 rounded-lg border bg-slate-50 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><PanelLeft className="h-3.5 w-3.5" /> What the practice sees</p>
      <ul className="space-y-1 text-sm">
        <li className="rounded px-2 py-1 text-muted-foreground">Dashboard</li>
        {shown.map(b => (
          <li key={b.boardId} className={cn('flex items-center gap-2 rounded px-2 py-1', b.primary && 'bg-card font-medium shadow-xs')}>
            <Database className="h-3.5 w-3.5 text-muted-foreground" /> {boardOf(b.boardId).name}
            {b.filterType === 'email' && <Lock className="ml-auto h-3 w-3 text-muted-foreground" />}
          </li>
        ))}
        {!shown.length && <li className="px-2 py-1 text-xs text-muted-foreground">No boards in the sidebar</li>}
      </ul>
    </div>
  );
}

function UpdatesEditor({ value, onChange }: { value: Settings['updates']; onChange: (v: Partial<Settings['updates']>) => void }) {
  const [tag, setTag] = React.useState('');
  const add = (t: string) => {
    const v = t.trim().replace(/^@?/, '@');
    if (v.length < 2) return;
    if (value.tags.includes(v)) return toast.error('That tag is already added');
    onChange({ tags: [...value.tags, v] });
    setTag('');
  };
  return (
    <div className="space-y-4">
      <Field label="Which updates" className="max-w-sm">
        <Select value={value.mode} onValueChange={v => onChange({ mode: v as 'all' | 'tagged' })}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All updates</SelectItem>
            <SelectItem value="tagged">Only updates with these tags</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      {value.mode === 'tagged' && (
        <div className="space-y-3">
          <div className="flex max-w-md gap-2">
            <Input value={tag} onChange={e => setTag(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add(tag))} placeholder="Enter a tag, e.g. @public" />
            <Button variant="outline" onClick={() => add(tag)}><Plus className="h-4 w-4" /> Add tag</Button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Quick add:</span>
            {['@public', '@internal', '@provider', '@attorney'].filter(t => !value.tags.includes(t)).map(t => (
              <button key={t} onClick={() => add(t)} className="rounded-md border px-2 py-0.5 text-xs hover:bg-muted">{t}</button>
            ))}
          </div>
          {value.tags.length === 0 ? (
            <p className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"><Info className="h-4 w-4" /> No tags yet, so no updates will show.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {value.tags.map(t => (
                <Badge key={t} variant="brand" className="gap-1">
                  {t}
                  <button onClick={() => onChange({ tags: value.tags.filter(x => x !== t) })} aria-label={`Remove ${t}`}><X className="h-3 w-3" /></button>
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
