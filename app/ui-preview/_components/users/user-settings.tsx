'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertTriangle, ArrowLeft, ArrowRightLeft, Building2, Check, ChevronDown, Copy, Download, ExternalLink, Eye, FileJson, Info, Link2, Lock, PanelRightClose, PanelRightOpen, Puzzle, RefreshCw, Save, Scale, ShieldAlert, ShieldCheck, Undo2, Unlink, Upload, UserCog, Users, Wand2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { PageHeader, Section, SectionNav, EmptyState } from '@/components/layout/page-kit';
import { DashboardLivePreview } from '@/components/admin/dashboard-live-preview';
import { USERS, fmtDate, fmtDateTime } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { DIR_COMPANIES, DIR_USERS, EXTENSION_CONFIGS, SETTINGS_BOARDS, type DirCompany, type DirUser } from '../../_mock/users';
import { ConfirmDialog, CopyDashboardPicker, DashboardSourcesContext, UserAvatar, type ConfirmState, type DashboardSource } from './dialogs';
import { StatusBadge } from './users-directory';
import {
  boardList, boardMeta, fromPortalConfig, newBoard, sampleBoards, sampleState, setBoardRegistry, toPortalConfig, toPreviewForm, toSavedConfig,
  type BoardState, type RegBoard, type SettingsState,
} from './settings-model';
import { liveFetch, useLiveAction } from '../live-api';
import { BoardsEditor, securitySummary, type BoardTab } from './settings-boards';
import { OverviewBody, TimelineBody, UpdatesBody, WidgetsBody } from './settings-features';
import { Note } from './settings-shared';

import { Loader } from '@/components/ui/loader';
type Scope = 'admin' | 'medical';
type Kind = 'external' | 'internal' | 'attorney' | 'company' | 'template' | 'companyAdmin';

interface Subject {
  id: string;
  name: string;
  email: string;
  kind: Kind;
  role: string;
  status: string;
  practices: string[];
  company?: string;
  lawFirm?: string;
  created?: string;
  lastLogin?: string;
  isPracticeAdmin?: boolean;
  dir?: DirUser;
  co?: DirCompany;
}

/** Live mode (AWS database): the subject, its saved custom_dashboard_config and the practice's boards. */
export interface LiveSettings {
  type: 'internal' | 'external' | 'attorney' | 'company' | 'template';
  subject: Subject;
  config: Record<string, any> | null;
  roleDefault: { name: string; config: Record<string, any> } | null;
  companyDashboard: { name: string | null; companyId: string } | null;
  boards: RegBoard[];
  extension: null | { access: boolean; selected: string[]; first: string; lastSignIn: string | null; lastCheck: string | null; applied: Record<string, number>; configs: { id: string; name: string; description: string; version: number; active: boolean }[] };
  linked: { id: string; type: string; name: string; practice: string }[];
  sources: DashboardSource[];
}

function resolveSubject(scope: Scope, id: string): Subject | null {
  if (id === 'lawFirm') return scope === 'admin' ? { id, name: 'Law Firm Template', email: '', kind: 'template', role: 'Template', status: 'Active', practices: [] } : null;
  const co = DIR_COMPANIES.find(c => c.id === id);
  if (co) return { id, name: co.name, email: co.adminEmail || `No admin yet · ${co.domain}`, kind: 'company', role: 'Company', status: co.status, practices: co.practices, created: co.joined, co };
  const u = DIR_USERS.find(x => x.id === id);
  if (u) return { id, name: u.name, email: u.email, kind: u.kind, role: u.role, status: u.status, practices: u.practices, company: u.company, lawFirm: u.lawFirm, created: u.created, lastLogin: u.lastPortal, isPracticeAdmin: u.isPracticeAdmin, dir: u };
  const ca = USERS.find(x => x.id === id && x.type === 'Company admin');
  if (ca) return { id, name: ca.name, email: ca.email, kind: 'companyAdmin', role: 'Company admin', status: 'Active', practices: [ca.practice], company: ca.company, created: ca.created, lastLogin: ca.lastSignIn };
  return null;
}

function initialState(s: Subject): SettingsState {
  if (s.kind === 'template') return sampleState('custom', sampleBoards('full'));
  if (s.kind === 'company') return s.co?.type === 'Law firm' && s.co.dashboard.source === 'Template' ? sampleState('template', []) : sampleState('custom', sampleBoards('lite'));
  if (s.dir?.hasCustom) {
    const st = sampleState(s.dir.copiedFrom && !s.dir.independent ? 'copy' : 'custom', sampleBoards('full'));
    return { ...st, copiedFrom: s.dir.copiedFrom ? { id: 'u100', name: s.dir.copiedFrom } : undefined, independent: !!s.dir.independent, customName: s.dir.customName || '' };
  }
  return sampleState('default', []);
}


export function UserSettings({ scope, userId, type, live }: { scope: Scope; userId: string; type?: string; live?: LiveSettings | { notFound: true } }) {
  const liveData = live && !('notFound' in live) ? live : undefined;
  // Register the practice's real boards before the editor renders (mock mode uses the sample boards).
  React.useMemo(() => setBoardRegistry(liveData ? liveData.boards : null), [liveData]);
  const subject = React.useMemo(() => (live ? liveData?.subject ?? null : resolveSubject(scope, userId)), [live, liveData, scope, userId]);
  const [ready, setReady] = React.useState(!!live);
  React.useEffect(() => {
    if (live) return;
    const t = setTimeout(() => setReady(true), 350);
    return () => clearTimeout(t);
  }, [live]);
  if (!ready) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (!subject) {
    return (
      <EmptyState
        icon={Users}
        title="User not found"
        description={type ? `No ${type} user with id ${userId}.` : `No user with id ${userId}.`}
        action={<Button asChild variant="outline"><Link href={P(scope, '/users')}><ArrowLeft className="h-4 w-4" /> Go back</Link></Button>}
      />
    );
  }
  return (
    <DashboardSourcesContext.Provider value={liveData?.sources ?? null}>
      <Editor key={liveData ? JSON.stringify([liveData.subject.id, liveData.config]) : subject.id} scope={scope} subject={subject} live={liveData} />
    </DashboardSourcesContext.Provider>
  );
}

function Editor({ scope, subject, live }: { scope: Scope; subject: Subject; live?: LiveSettings }) {
  const router = useRouter();
  const run = useLiveAction();
  const isAdmin = scope === 'admin';
  const isTemplate = subject.kind === 'template';
  const [state, setState] = React.useState<SettingsState>(() => (live ? fromPortalConfig(live.config) : initialState(subject)));
  const [saved, setSaved] = React.useState<SettingsState>(state);
  const [saving, setSaving] = React.useState(false);
  const [sync, setSync] = React.useState<null | { members: { name: string; practice: string }[] }>(null);
  const [syncing, setSyncing] = React.useState<null | 'one' | 'all'>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [focus, setFocus] = React.useState<{ id: string; tab: BoardTab; n: number } | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);
  const [detaching, setDetaching] = React.useState(false);
  const [mpa, setMpa] = React.useState(!!subject.isPracticeAdmin);
  const [pane, setPane] = React.useState(true);
  const [wide, setWide] = React.useState(false);
  const [sheet, setSheet] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const ROLE_DEFAULT = React.useCallback(() => (live ? fromPortalConfig(live.roleDefault?.config).boards : sampleBoards('lite')), [live]);
  const settingsPath = `/users/${encodeURIComponent(subject.id)}/settings`;

  React.useEffect(() => {
    const mq = window.matchMedia('(min-width: 1536px)');
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const set = <K extends keyof SettingsState>(k: K) => (v: SettingsState[K]) => setState(s => ({ ...s, [k]: v }));
  const boards = state.boards;
  const enabledBoards = boards.filter(b => b.enabled);
  const editorOn = isTemplate || state.mode === 'custom' || (state.mode === 'copy' && !!state.copiedFrom);
  const isCompanyAdmin = subject.kind === 'companyAdmin';

  /* ---------- dirty tracking ---------- */
  const slice = (s: SettingsState) => ({
    source: JSON.stringify([s.mode, s.copiedFrom, s.independent, s.customName]),
    boards: JSON.stringify(s.boards.map(b => ({ ...b, expanded: undefined }))),
    updates: JSON.stringify(s.updates),
    timeline: JSON.stringify(s.timeline),
    overview: JSON.stringify(s.overview.sections.map(x => ({ ...x, expanded: undefined })).concat([s.overview.enabled as any])),
    widgets: JSON.stringify(s.widgets.items.map(x => ({ ...x, expanded: undefined })).concat([s.widgets.enabled as any])),
  });
  const a = slice(state);
  const b0 = slice(saved);
  const LABELS: Record<string, string> = { source: 'Dashboard source', boards: 'Boards', updates: 'Updates', timeline: 'Timeline', overview: 'Overview tab', widgets: 'Widgets' };
  const dirtyKeys = (Object.keys(a) as (keyof typeof a)[]).filter(k => a[k] !== b0[k]);
  const dirty = dirtyKeys.length > 0;

  React.useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  /* ---------- preview ---------- */
  const previewRole =
    subject.kind === 'company' || subject.kind === 'companyAdmin' || isTemplate
      ? { userRole: 'company_admin' }
      : subject.kind === 'attorney'
        ? { userRole: 'attorney' }
        : subject.kind === 'internal'
          ? { userRole: mpa ? 'medical' : 'internal_user' }
          : { userRole: 'external_user', subRole: subject.role === 'Provider' ? 'provider' : 'non-provider' };
  const previewState = editorOn ? state : state.mode === 'template' ? (live ? state : sampleState('custom', sampleBoards('full'))) : live ? fromPortalConfig(live.roleDefault?.config) : sampleState('default', ROLE_DEFAULT());
  const formData = React.useMemo(() => toPreviewForm(previewState, previewRole), [previewState, previewRole.userRole, previewRole.subRole]); // eslint-disable-line react-hooks/exhaustive-deps
  const previewBoards = React.useMemo(() => boardList().map(x => ({ id: x.id, name: x.name, boardSlug: x.id, columns: x.columns.map(c => ({ id: c.id, name: c.title, type: c.type })) })), [live]); // eslint-disable-line react-hooks/exhaustive-deps
  const roleLabel = isTemplate ? 'every linked law firm' : subject.name;

  /* ---------- save ---------- */
  const syncMembers = (): { name: string; practice: string }[] => {
    if (isTemplate || !editorOn || state.independent) return [];
    if (live) return state.mode === 'copy' ? [] : live.linked.map(l => ({ name: l.name, practice: l.practice }));
    const src = state.mode === 'copy' ? state.copiedFrom?.name : subject.name;
    if (!src) return [];
    return DIR_USERS.filter(u => u.copiedFrom === src && u.id !== subject.id && !u.independent).slice(0, 8).map(u => ({ name: u.name, practice: u.practices[0] }));
  };
  const saveLive = async (syncLinked: boolean) => {
    const config = toPortalConfig(state, { companyDocId: subject.kind === 'company' ? subject.id : undefined });
    const r = await run<{ synced: number }>(settingsPath, 'PUT', { type: live!.type, config, syncLinked }, out => (out.synced ? `Saved. Synced dashboard to ${out.synced} user${out.synced === 1 ? '' : 's'}.` : 'Saved'));
    setSaving(false);
    setSyncing(null);
    if (!r) return;
    setSaved(state);
    setSync(null);
  };
  const commit = (syncCount?: number) => {
    if (live) { saveLive(!!syncCount); return; }
    setSaved(state);
    setSync(null);
    setSyncing(null);
    toast.success('Saved (preview)', syncCount ? { description: `Synced dashboard to ${syncCount} user${syncCount === 1 ? '' : 's'}.` } : undefined);
  };
  const save = () => {
    if (state.boards.some(b => b.security.type !== 'none' && securitySummary(b).tone === 'warn')) {
      toast.warning('A row filter is incomplete', { description: 'Check Row access. Incomplete filters show every row.' });
    }
    setSaving(true);
    if (live) {
      const members = syncMembers();
      if (members.length) { setSaving(false); setSync({ members }); }
      else saveLive(false);
      return;
    }
    setTimeout(() => {
      setSaving(false);
      const members = syncMembers();
      if (members.length) setSync({ members });
      else commit();
    }, 500);
  };
  const discard = () => {
    setState(saved);
    toast('Changes discarded');
  };

  /* ---------- import / export ---------- */
  const download = (clean: boolean) => {
    if (!boards.length) return toast.error('No boards configured to export. Add boards (or switch to Custom) first.');
    const blob = new Blob([JSON.stringify(toSavedConfig(state, clean), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    el.download = `dashboard-${subject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${clean ? '-ai' : ''}.json`;
    el.click();
    URL.revokeObjectURL(url);
    toast.success(clean ? 'Exported AI-review copy' : 'Exported dashboard JSON');
  };
  const onImport = async (f: File) => {
    let json: any;
    try {
      json = JSON.parse(await f.text());
    } catch {
      return toast.error('Could not read file: invalid JSON.');
    }
    if (!json || !Array.isArray(json.boards)) return toast.error('This file has no "boards" list, so it is not a dashboard export.');
    const warnings: string[] = [];
    const next: BoardState[] = [];
    json.boards.forEach((jb: any) => {
      if (!boardList().some(x => x.id === jb.boardId)) return warnings.push(`Board "${jb.boardName || jb.boardId}" is not on this practice and was skipped.`);
      const nb = newBoard(jb.boardId, (jb.visibleColumns || []).filter((c: string) => boardMeta(jb.boardId).columns.some(m => m.id === c)));
      const has = (k: string, id: string) => (jb[k] || []).includes(id);
      next.push({
        ...nb,
        label: jb.boardLabel || '',
        sidebar: jb.showInSidebar !== false,
        primary: !!jb.isPrimaryBoard,
        enabled: jb.enabled !== false,
        columns: nb.columns.map(c => ({ ...c, editable: has('editableColumns', c.id), sum: has('sumColumns', c.id), file: has('fileColumns', c.id), searchable: has('searchableColumns', c.id), label: jb.columnLabels?.[c.id] || '', format: jb.columnFormats?.[c.id] })),
        export: jb.exportConfig ? { enabled: !!jb.exportConfig.enabled, formats: jb.exportConfig.formats || [], maxRows: jb.exportConfig.maxRows ? String(jb.exportConfig.maxRows) : '' } : nb.export,
        security: jb.filterConfig?.type ? jb.filterConfig : nb.security,
      });
    });
    warnings.forEach(w => toast.warning(w));
    setState(s => ({ ...s, mode: 'custom', copiedFrom: undefined, independent: false, boards: next, ...(json.updatesConfig?.tags ? { updates: json.updatesConfig } : {}), ...(json.widgetsConfig?.items ? { widgets: json.widgetsConfig } : {}), ...(json.overviewConfig?.sections ? { overview: json.overviewConfig } : {}), ...(json.timelineConfig?.include ? { timeline: json.timelineConfig } : {}) }));
    toast.success('Imported. Review the boards below, then click Save changes.');
  };

  /* ---------- nav ---------- */
  const filtered = enabledBoards.filter(b => b.security.type !== 'none').length;
  const navItems = React.useMemo(() => {
    const items: { id: string; label: string; count?: number }[] = [{ id: 'source', label: 'Dashboard source' }];
    if (editorOn && !isCompanyAdmin) {
      items.push({ id: 'boards', label: 'Boards and columns', count: boards.length }, { id: 'access', label: 'Row access', count: filtered });
      const feat = [
        { id: 'updates', label: 'Updates tab' },
        { id: 'timeline', label: 'Timeline tab' },
        { id: 'overview', label: 'Overview tab', count: state.overview.sections.length },
        { id: 'widgets', label: 'Home widgets', count: state.widgets.items.length },
      ];
      items.push(...(isAdmin ? feat : [feat[0], feat[1], feat[3], feat[2]]));
    }
    const side: { id: string; label: string }[] = [];
    if (subject.kind === 'external') side.push({ id: 'move', label: 'Move to internal' });
    if (subject.kind === 'internal') side.push({ id: 'mpa', label: 'Practice admin access' });
    if (!isAdmin) side.reverse();
    if (isAdmin && subject.kind === 'internal') side.push({ id: 'extension', label: 'Chrome extension' });
    items.push(...side);
    return items;
  }, [editorOn, isCompanyAdmin, boards.length, filtered, state.overview.sections.length, state.widgets.items.length, isAdmin, subject.kind]);

  /* ---------- sections ---------- */
  const companyHref = live?.companyDashboard ? P('admin', `/users/${encodeURIComponent(live.companyDashboard.companyId)}/settings?type=company`) : P('admin', `/users/co1/settings?type=company`);
  const effective = (() => {
    if (isTemplate) return null;
    if (isCompanyAdmin) return { name: live?.companyDashboard?.name || `${subject.company} dashboard`, source: `Inherited from the company ${subject.company}`, boards: live ? [] : ['Patients', 'Billing', 'Funding batches'], unused: live ? !!live.config?.enabled : true, href: companyHref };
    if (state.mode === 'template') return { name: 'Law Firm Template', source: 'Linked to the Law Firm Template', boards: live ? [] : ['Patients', 'Appointments', 'Billing'], href: P('admin', '/users/lawFirm/settings?type=template') };
    if (editorOn) return { name: state.customName || (state.copiedFrom && !state.independent ? `Copied from ${state.copiedFrom.name}` : 'Custom'), source: 'Their own custom dashboard, set on this page', boards: enabledBoards.map(b => b.label || boardMeta(b.id).name), href: '#boards' };
    if (live) {
      if (subject.kind === 'external' && live.companyDashboard?.name) return { name: live.companyDashboard.name, source: `Inherited from the company ${subject.company}`, boards: [], href: companyHref };
      return { name: live.roleDefault?.name || 'Role default', source: 'The role-based dashboard for their role', boards: ROLE_DEFAULT().map(b => boardMeta(b.id).name), href: P('admin', '/custom-dashboards') };
    }
    if (subject.company && subject.kind === 'external') return { name: `${subject.company} dashboard`, source: `Inherited from the company ${subject.company}`, boards: ['Patients', 'Billing'], href: P('admin', '/users/co1/settings?type=company') };
    return { name: subject.dir?.dashboards[0]?.name || 'Role default', source: 'The role-based dashboard for their role', boards: ROLE_DEFAULT().map(b => boardMeta(b.id).name), href: P('admin', '/custom-dashboards') };
  })();

  const loadCopy = async (src: { id: string; name: string; custom: boolean; type?: string }) => {
    if (live) {
      let r: { name: string; id: string; config: Record<string, any> };
      try {
        r = await liveFetch(`/users/${encodeURIComponent(src.id)}/settings?type=${encodeURIComponent(src.type || 'external')}`);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Could not load that dashboard.');
        return;
      }
      const copied = fromPortalConfig({ ...r.config, enabled: true, templateId: undefined, copiedFromUserId: undefined, isIndependent: undefined });
      if (!copied.boards.length && r.config?.boards?.length) toast.warning(`${src.name} uses boards from a different practice, so none could be copied.`);
      if (isTemplate) {
        setState(s => ({ ...s, boards: copied.boards }));
        toast.success(`Loaded ${src.name}'s dashboard into the template. Review and click Save changes.`);
        return;
      }
      setState(s => ({ ...copied, updates: copied.updates ?? s.updates, mode: 'copy', copiedFrom: { id: src.id, name: src.name }, independent: false, customName: '' }));
      toast.success(`Copied dashboard from ${src.name}. Review and click Save changes.`);
      return;
    }
    const nb = sampleBoards(src.custom ? 'full' : 'lite');
    if (isTemplate) {
      setState(s => ({ ...s, boards: nb }));
      toast.success(`Loaded ${src.name}'s dashboard into the template. Review and click Save changes.`);
      return;
    }
    setState(s => ({ ...s, mode: 'copy', copiedFrom: { id: src.id, name: src.name }, independent: false, boards: nb }));
    toast.success(`Copied dashboard from ${src.name}. Review and click Save changes.`);
  };

  const Avatar = (
    <UserAvatar
      name={subject.name}
      size="lg"
      tone={subject.kind === 'attorney' ? 'amber' : subject.kind === 'internal' ? 'emerald' : subject.kind === 'company' || isTemplate ? 'teal' : 'blue'}
      icon={subject.kind === 'attorney' ? Scale : subject.kind === 'company' || isTemplate ? Building2 : undefined}
    />
  );

  return (
    <div>
      <Button variant="ghost" size="sm" className="-ml-2 mb-2" asChild>
        <Link href={P(scope, '/users')}><ArrowLeft className="h-4 w-4" /> Back to users</Link>
      </Button>
      <PageHeader
        title={isTemplate ? 'Law Firm Template' : subject.kind === 'company' ? 'Company settings' : 'User settings'}
        description={isTemplate ? 'The shared dashboard every linked law firm sees.' : 'Choose what this person sees: boards, columns, rows, patient tabs and home widgets.'}
        actions={
          !isCompanyAdmin && (
            <Button variant="outline" onClick={() => (wide ? setPane(p => !p) : setSheet(true))}>
              {wide && pane ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
              {wide && pane ? 'Hide preview' : 'Live preview'}
            </Button>
          )
        }
      />

      {/* User summary */}
      <div className="mb-6 rounded-xl border bg-card p-5 shadow-surface">
        <div className="flex flex-wrap items-start gap-4">
          {Avatar}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-lg font-semibold">{subject.name}</h3>
              {!isTemplate && <StatusBadge status={subject.status} />}
              <Badge variant="neutral">{subject.kind === 'companyAdmin' ? 'Company admin' : subject.kind === 'template' ? 'Template' : subject.kind === 'company' ? subject.co?.type : subject.kind === 'attorney' ? 'Attorney' : subject.kind === 'internal' ? 'Internal' : 'External'}</Badge>
              {mpa && <Badge variant="brand">Practice admin</Badge>}
              {dirty && <Badge variant="warning"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Unsaved changes</Badge>}
            </div>
            {subject.email && <p className="truncate text-sm text-muted-foreground">{subject.email}</p>}
            {!isTemplate && (
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
                <div><dt className="text-xs text-muted-foreground">Role</dt><dd className="font-medium">{subject.role}</dd></div>
                {isAdmin ? (
                  <div className="col-span-2 sm:col-span-1"><dt className="text-xs text-muted-foreground">Client</dt><dd className="truncate font-medium">{subject.practices.join(', ') || 'N/A'}</dd></div>
                ) : (
                  <div><dt className="text-xs text-muted-foreground">Type</dt><dd className="font-medium capitalize">{subject.kind === 'companyAdmin' ? 'Company' : subject.kind}</dd></div>
                )}
                <div><dt className="text-xs text-muted-foreground">Created</dt><dd className="font-medium tabular">{subject.created ? fmtDate(subject.created) : 'N/A'}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Last sign-in</dt><dd className="font-medium tabular">{subject.lastLogin ? fmtDateTime(subject.lastLogin) : 'Never'}</dd></div>
                {subject.lawFirm && <div><dt className="text-xs text-muted-foreground">Law firm</dt><dd className="font-medium">{subject.lawFirm}</dd></div>}
                {subject.company && <div><dt className="text-xs text-muted-foreground">Company</dt><dd className="font-medium">{subject.company}</dd></div>}
              </dl>
            )}
          </div>
          {effective && (
            <div className="w-full rounded-lg bg-blue-50/70 p-3 ring-1 ring-inset ring-blue-600/15 lg:w-72">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">{isAdmin ? 'Sees right now' : 'Dashboard'}</p>
              <p className="mt-0.5 truncate text-sm font-semibold">{effective.name}</p>
              <p className="text-xs text-blue-900/80">{effective.source}</p>
              <div className="mt-2 flex flex-wrap gap-1">{effective.boards.slice(0, 4).map(n => <Badge key={n} variant="outline" className="text-[10px]">{n}</Badge>)}</div>
              {effective.unused && isAdmin && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-900 ring-1 ring-inset ring-amber-600/25">A custom dashboard is also saved on this user, but company admins always get the company's, so it is never shown.</p>}
              {isAdmin && (
                <Button size="sm" variant="outline" className="mt-2 h-7 bg-card" asChild>
                  <a href={effective.href}>Edit this dashboard <ExternalLink className="h-3 w-3" /></a>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {isCompanyAdmin ? (
        <EmptyState
          icon={Building2}
          title="This user is a company admin"
          description={<>Dashboard settings are managed at the company level, not per person. Company: <span className="font-medium text-foreground">{subject.company}</span>.</>}
          action={isAdmin ? <Button asChild><Link href={companyHref}>Open company settings</Link></Button> : undefined}
        />
      ) : (
        <div className="flex gap-6">
          <aside className="hidden w-48 shrink-0 xl:block">
            <SectionNav items={navItems} />
          </aside>

          <div className="min-w-0 flex-1 space-y-6">
            {/* ---------- Source ---------- */}
            <Section
              id="source"
              title="Dashboard source"
              description={isTemplate ? 'Linked law firms see these boards and widgets with their own cases.' : 'Where this dashboard comes from.'}
              actions={
                <Button variant="outline" size="sm" onClick={() => { if (live) { router.refresh(); toast.success(`Loaded ${boardList().length} boards for this practice`); return; } setRefreshing(true); setTimeout(() => { setRefreshing(false); toast.success(`Loaded ${SETTINGS_BOARDS.length} boards from Monday.com`); }, 700); }} disabled={refreshing}>
                  {refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh boards
                </Button>
              }
            >
              {isTemplate ? (
                <div className="space-y-4">
                  <Note tone="amber" icon={AlertTriangle}>
                    You are editing the Law Firm Template. New law firms are linked to it automatically, and every linked company sees these boards and widgets with its own cases. Scope boards by the company (relation or cascade filters), never by a firm's name.
                  </Note>
                  <details className="rounded-lg border p-3">
                    <summary className="cursor-pointer text-sm font-medium">Start from another user's dashboard</summary>
                    <div className="mt-3"><CopyDashboardPicker scope={scope} onCopy={loadCopy} /></div>
                  </details>
                </div>
              ) : (
                <div className="space-y-4">
                  <RadioGroup
                    value={state.mode}
                    onValueChange={v => setState(s => ({ ...s, mode: v as SettingsState['mode'], ...(v !== 'copy' && s.mode === 'copy' ? { copiedFrom: undefined } : {}) }))}
                    className="grid gap-2 md:grid-cols-2"
                  >
                    {[
                      {
                        id: 'default',
                        title: 'Use the default (role-based)',
                        text: subject.kind === 'external' && subject.company && isAdmin
                          ? `Sees their company's dashboard (${subject.company}), or the standard dashboard for their role (${subject.role}) if the company has none.`
                          : `Sees the standard dashboard configured for their role (${subject.role}).`,
                        chip: `Default config has ${ROLE_DEFAULT().length} boards`,
                      },
                      ...(isAdmin && subject.kind === 'company' ? [{ id: 'template', title: 'Use the Law Firm Template (linked)', text: 'Boards, widgets, overview and timeline come from the template and update with it.' }] : []),
                      { id: 'custom', title: 'Use a custom configuration', text: 'Choose specific boards and columns for this user only.' },
                      { id: 'copy', title: 'Copy from another user', text: "Load another user's dashboard as a starting point, then review and save." },
                    ].map(o => (
                      <Label key={o.id} htmlFor={`mode-${o.id}`} className={cn('flex cursor-pointer gap-3 rounded-lg border p-3 font-normal transition-colors hover:bg-slate-50', state.mode === o.id && 'border-primary bg-blue-50/50 ring-1 ring-primary')}>
                        <RadioGroupItem value={o.id} id={`mode-${o.id}`} className="mt-0.5" />
                        <span>
                          <span className="block text-sm font-medium">{o.title}</span>
                          <span className="block text-xs text-muted-foreground">{o.text}</span>
                          {'chip' in o && o.chip && <span className="mt-1.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{o.chip}</span>}
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>

                  {state.mode === 'template' && (
                    <Note tone="blue" icon={Link2}>
                      <p>This company uses the Law Firm Template. Its boards, widgets, overview and timeline come from the template and update when the template changes. Click Save changes to apply.</p>
                      <div className="mt-2 flex flex-wrap gap-3">
                        <Link href={P('admin', '/users/lawFirm/settings?type=template')} className="font-medium underline-offset-2 hover:underline">Edit the template</Link>
                        <button
                          type="button"
                          disabled={detaching}
                          className="font-medium underline-offset-2 hover:underline disabled:opacity-50"
                          onClick={() => {
                            setDetaching(true);
                            if (live) {
                              liveFetch<{ config: Record<string, any> }>(`${settingsPath}?type=company`)
                                .then(r => {
                                  const copy = fromPortalConfig({ ...r.config, enabled: true, templateId: undefined });
                                  setState(s => ({ ...copy, mode: 'custom', copiedFrom: undefined, independent: true, customName: `${subject.name} dashboard`, updates: copy.updates ?? s.updates }));
                                  toast.success('Detached. Review the copy and click Save changes.');
                                })
                                .catch(e => toast.error(e instanceof Error ? e.message : 'Could not load the template.'))
                                .finally(() => setDetaching(false));
                              return;
                            }
                            setTimeout(() => {
                              setDetaching(false);
                              setState(s => ({ ...sampleState('custom', sampleBoards('full')), mode: 'custom', independent: true, customName: `${subject.name} dashboard`, updates: s.updates }));
                              toast.success('Detached. This company now has its own copy of the template.');
                            }, 700);
                          }}
                        >
                          {detaching ? 'Detaching…' : 'Detach (give this company its own copy)'}
                        </button>
                      </div>
                    </Note>
                  )}

                  {state.mode === 'copy' && !state.copiedFrom && (
                    <div className="rounded-lg border p-4"><CopyDashboardPicker scope={scope} excludeId={subject.id} targetPracticeIds={subject.dir?.practiceIds || subject.co?.practiceIds} onCopy={loadCopy} /></div>
                  )}
                  {state.mode === 'copy' && state.copiedFrom && !state.independent && (
                    <Note tone="emerald" icon={Link2}>
                      Copied dashboard from <span className="font-medium">{state.copiedFrom.name}</span>. It stays linked: when you save, you can push the changes to everyone who shares it.
                      <div className="mt-1.5 flex gap-3">
                        <button type="button" className="font-medium hover:underline" onClick={() => setState(s => ({ ...s, independent: true }))}>Make independent</button>
                        <button type="button" className="font-medium hover:underline" onClick={() => setState(s => ({ ...s, copiedFrom: undefined }))}>Choose a different user</button>
                      </div>
                    </Note>
                  )}
                  {state.independent && editorOn && (
                    <Note tone="emerald" icon={Unlink}>
                      Independent copy{state.copiedFrom ? <> detached from <span className="font-medium">{state.copiedFrom.name}</span></> : ''}. It will not stay in sync and won't show a "Copied from" label. Give it a name below so it is easy to find.
                      {state.copiedFrom && state.copiedFrom.id !== 'lawFirm' && (
                        <div className="mt-1.5"><button type="button" className="font-medium hover:underline" onClick={() => setState(s => ({ ...s, independent: false, mode: 'copy' }))}>Keep it linked instead</button></div>
                      )}
                    </Note>
                  )}
                  {state.mode === 'default' && <p className="text-xs text-muted-foreground">The live preview shows the role default. Switch to Custom or Copy to edit boards for this user only.</p>}
                </div>
              )}
              {editorOn && (
                <div className="mt-4 max-w-md space-y-1.5 border-t pt-4">
                  <Label htmlFor="dash-name">Dashboard name (optional)</Label>
                  <div className="flex items-center gap-2">
                    <Input id="dash-name" value={state.customName} onChange={e => setState(s => ({ ...s, customName: e.target.value }))} placeholder="e.g. Intake team dashboard" />
                    {state.independent && <Badge variant="success" className="shrink-0">Independent, not synced</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground">Shown in the user directory instead of "Custom".{state.independent ? ' This is an independent copy, not synced to any source.' : ''}</p>
                </div>
              )}
            </Section>

            {editorOn && (
              <>
                <Section id="boards" title="Boards and columns" description="Which boards appear, and for each one the columns, files, export and filters.">
                  {boards.length === 0 ? (
                    <EmptyState
                      icon={Wand2}
                      title="No boards yet"
                      description="Start from the boards their role gets by default, or add boards one by one."
                      action={<Button onClick={() => setState(s => ({ ...s, boards: ROLE_DEFAULT() }))}><Wand2 className="h-4 w-4" /> Start from the role default</Button>}
                      className="mb-4"
                    />
                  ) : null}
                  <BoardsEditor boards={boards} onChange={set('boards')} isAdmin={isAdmin} focus={focus} onAskDelete={(name, run) => setConfirm({ title: `Remove ${name}?`, description: 'Its columns, filters, export and file settings for this user are removed too.', confirmLabel: 'Remove board', destructive: true, onConfirm: run })} />
                </Section>

                <Section id="access" title="Row access" description="Which rows this user can see on each board. Boards without a filter show every row.">
                  {boards.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Add boards first.</p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {boards.map(bd => {
                        const s = securitySummary(bd);
                        return (
                          <li key={bd.id} className="flex items-start gap-3 px-4 py-3">
                            {s.tone === 'ok' ? <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <ShieldAlert className={cn('mt-0.5 h-4 w-4 shrink-0', s.tone === 'warn' ? 'text-amber-600' : 'text-slate-400')} />}
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium">{bd.label || boardMeta(bd.id).name}{!bd.enabled && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(off)</span>}</p>
                              <p className={cn('text-sm', s.tone === 'warn' ? 'text-amber-800' : 'text-muted-foreground')}>{s.text}</p>
                              {bd.cascade.from && <p className="text-xs text-muted-foreground">Also follows access on {boardMeta(bd.cascade.from).name}.</p>}
                            </div>
                            <Button size="sm" variant="outline" onClick={() => setFocus(f => ({ id: bd.id, tab: 'access', n: (f?.n || 0) + 1 }))}>Edit</Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Section>

                {(isAdmin ? ['updates', 'timeline', 'overview', 'widgets'] : ['updates', 'timeline', 'widgets', 'overview']).map(k => {
                  if (k === 'updates')
                    return (
                      <Section key={k} id="updates" title="Updates tab" description="Monday updates on the patient page." actions={<HeaderSwitch on={state.updates.enabled} set={v => set('updates')({ ...state.updates, enabled: v })} label="Updates tab" />}>
                        <UpdatesBody value={state.updates} onChange={set('updates')} />
                      </Section>
                    );
                  if (k === 'timeline')
                    return (
                      <Section key={k} id="timeline" title="Timeline tab" description="Milestones, notes and board items in date order." actions={<HeaderSwitch on={state.timeline.enabled} set={v => set('timeline')({ ...state.timeline, enabled: v })} label="Timeline tab" />}>
                        <TimelineBody value={state.timeline} onChange={set('timeline')} boards={boards} isAdmin={isAdmin} />
                      </Section>
                    );
                  if (k === 'overview')
                    return (
                      <Section key={k} id="overview" title="Overview tab" description="Grouped patient fields on the first tab of the patient page." actions={<HeaderSwitch on={state.overview.enabled} set={v => set('overview')({ ...state.overview, enabled: v })} label="Overview tab" />}>
                        <OverviewBody value={state.overview} onChange={set('overview')} boards={boards} isAdmin={isAdmin} />
                      </Section>
                    );
                  return (
                    <Section key={k} id="widgets" title="Home widgets" description="Metric cards and charts on the dashboard home page." actions={<HeaderSwitch on={state.widgets.enabled} set={v => set('widgets')({ ...state.widgets, enabled: v })} label="Home widgets" />}>
                      <WidgetsBody value={state.widgets} onChange={set('widgets')} boards={boards} isAdmin={isAdmin} />
                    </Section>
                  );
                })}
              </>
            )}

            {/* ---------- Side actions (order differs by scope) ---------- */}
            {(isAdmin ? ['move', 'mpa', 'extension'] : ['mpa', 'move']).map(k => {
              if (k === 'move' && subject.kind === 'external') return <MoveCard key={k} subject={subject} scope={scope} live={!!live} onDone={() => router.push(P(scope, '/users'))} />;
              if (k === 'mpa' && subject.kind === 'internal')
                return (
                  <Section key={k} id="mpa" title={isAdmin ? 'Medical practice admin' : 'Practice admin access'} description="Saves as soon as you switch it." actions={<Switch checked={mpa} onCheckedChange={v => {
                    if (live) { run(`/users/${encodeURIComponent(subject.id)}`, 'PATCH', { type: 'internal', action: 'mpa', enabled: v }, v ? 'Medical practice admin enabled' : 'Medical practice admin disabled').then(r => { if (r) setMpa(v); }); return; }
                    setMpa(v); toast.success(v ? 'Medical practice admin enabled' : 'Medical practice admin disabled');
                  }} aria-label="Medical practice admin" />}>
                    {mpa ? (
                      <Note tone="blue" icon={ShieldCheck}><span className="font-medium">Admin access enabled.</span> This user sees the same dashboard as the medical practice, with practice-level views and functions.</Note>
                    ) : (
                      <Note icon={UserCog}><span className="font-medium">Admin access disabled.</span> Standard internal user dashboard. Turn this on to grant medical practice admin rights.</Note>
                    )}
                  </Section>
                );
              if (k === 'extension' && isAdmin && subject.kind === 'internal') return <ExtensionCard key={k} subject={subject} live={live?.extension ?? undefined} />;
              return null;
            })}

            {/* ---------- Sticky save bar ---------- */}
            <div className="sticky bottom-4 z-20">
              <div className={cn('flex flex-wrap items-center gap-2 rounded-xl border bg-card/95 px-4 py-3 shadow-raised backdrop-blur', dirty && 'border-amber-300')}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={dirty ? 'd' : 'c'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="mr-auto min-w-0 text-sm">
                    {dirty ? (
                      <span className="flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" /><span className="truncate"><span className="font-medium">Unsaved changes</span> <span className="text-muted-foreground">in {dirtyKeys.map(k => LABELS[k]).join(', ')}</span></span></span>
                    ) : (
                      <span className="flex items-center gap-2 text-muted-foreground"><Check className="h-4 w-4 text-emerald-600" /> All changes saved</span>
                    )}
                  </motion.div>
                </AnimatePresence>
                <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }} />
                <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Import JSON</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" disabled={!boards.length}><FileJson className="h-4 w-4" /> Export JSON <ChevronDown className="h-3 w-3" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => download(false)}><Download className="h-4 w-4" /> Export JSON (full)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => download(true)}><Copy className="h-4 w-4" /> Export for AI (clean)</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {!(wide && pane) && <Button variant="ghost" size="sm" onClick={() => (wide ? setPane(true) : setSheet(true))}><Eye className="h-4 w-4" /> Preview</Button>}
                <Button variant="outline" size="sm" disabled={!dirty || saving} onClick={discard}><Undo2 className="h-4 w-4" /> Discard</Button>
                <Button size="sm" disabled={saving} onClick={save}>{saving ? <><Loader className="h-4 w-4" /> Saving…</> : <><Save className="h-4 w-4" /> Save changes</>}</Button>
              </div>
            </div>
          </div>

          {wide && pane && (
            <aside className="w-[420px] shrink-0">
              <div className="sticky top-20 h-[calc(100vh-7rem)]">
                <DashboardLivePreview formData={formData} boards={previewBoards} roleLabel={roleLabel} />
              </div>
            </aside>
          )}
        </div>
      )}

      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader><SheetTitle>Live preview</SheetTitle></SheetHeader>
          <div className="min-h-0 flex-1 pt-3"><DashboardLivePreview formData={formData} boards={previewBoards} roleLabel={roleLabel} /></div>
        </SheetContent>
      </Sheet>

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />

      <Dialog open={!!sync} onOpenChange={o => !o && !syncing && setSync(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Sync this dashboard?</DialogTitle>
            <DialogDescription>{sync?.members.length} other user{sync?.members.length === 1 ? '' : 's'} share this dashboard. Push your changes to {sync?.members.length === 1 ? 'them' : 'all of them'}?</DialogDescription>
          </DialogHeader>
          <ul className="subtle-scroll max-h-56 divide-y overflow-y-auto rounded-lg border">
            {sync?.members.map(m => (
              <li key={m.name} className="flex items-center justify-between px-3 py-2 text-sm"><span className="font-medium">{m.name}</span><span className="text-xs text-muted-foreground">{m.practice}</span></li>
            ))}
          </ul>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button variant="ghost" disabled={!!syncing} onClick={() => setSync(null)}>Cancel</Button>
            <div className="flex gap-2">
              <Button variant="outline" disabled={!!syncing} onClick={() => { setSyncing('one'); setTimeout(() => commit(), 400); }}>{syncing === 'one' ? <Loader className="h-4 w-4" /> : null} Only this user</Button>
              <Button disabled={!!syncing} onClick={() => { setSyncing('all'); setTimeout(() => commit(sync?.members.length), 700); }}>{syncing === 'all' ? <Loader className="h-4 w-4" /> : <ArrowRightLeft className="h-4 w-4" />} Sync to all</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HeaderSwitch({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      {on ? 'On' : 'Off'}
      <Switch checked={on} onCheckedChange={set} aria-label={`${label} on or off`} />
    </label>
  );
}

/* ---------------- Move to internal (external only) ---------------- */

function MoveCard({ subject, scope, onDone, live }: { subject: Subject; scope: Scope; onDone: () => void; live?: boolean }) {
  const [step, setStep] = React.useState<'idle' | 'confirm' | 'moving'>('idle');
  return (
    <Section id="move" title="Move to internal users" description="For people who joined the practice's own staff.">
      <div className="space-y-3">
        <Note icon={Info}>
          <p className="font-medium">What will happen</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Their account moves to Internal users.</li>
            <li>Their role ({subject.role}) stays the same.</li>
            <li>They sign in again through the internal sign-in page.</li>
            <li>Activity logs are kept.</li>
            <li>This cannot be undone.</li>
          </ul>
        </Note>
        <AnimatePresence initial={false} mode="wait">
          {step === 'idle' ? (
            <motion.div key="i" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Button variant="outline" className="border-amber-300 text-amber-800 hover:bg-amber-50" onClick={() => setStep('confirm')}><ArrowRightLeft className="h-4 w-4" /> Move to internal users</Button>
            </motion.div>
          ) : (
            <motion.div key="c" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-inset ring-rose-600/20">
              <p className="font-medium">Confirm the move</p>
              <p className="mt-0.5">Move {subject.name} ({subject.email}) to internal users? This cannot be undone.</p>
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" disabled={step === 'moving'} onClick={() => setStep('idle')}>Cancel</Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={step === 'moving'}
                  onClick={() => {
                    setStep('moving');
                    if (live) {
                      liveFetch(`/users/${encodeURIComponent(subject.id)}`, 'PATCH', { type: 'external', action: 'move_internal' })
                        .then(() => { toast.success('User moved to internal users'); onDone(); })
                        .catch(e => { toast.error(e instanceof Error ? e.message : 'Could not move this user.'); setStep('confirm'); });
                      return;
                    }
                    setTimeout(() => {
                      toast.success('User moved to internal users');
                      setTimeout(onDone, 1500);
                    }, 700);
                  }}
                >
                  {step === 'moving' ? <><Loader className="h-4 w-4" /> Moving…</> : 'Yes, move user'}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {scope === 'medical' && <p className="text-xs text-muted-foreground">You can do this only for users of your practice.</p>}
      </div>
    </Section>
  );
}

/* ---------------- Chrome extension (admin, internal only) ---------------- */

function ExtensionCard({ subject, live }: { subject: Subject; live?: NonNullable<LiveSettings['extension']> }) {
  const run = useLiveAction();
  const configsList = live ? live.configs : EXTENSION_CONFIGS;
  const initial = React.useMemo(() => (live ? { access: live.access, selected: live.selected, first: live.first } : { access: subject.status === 'Active', selected: ['x1', 'x3'], first: 'x1' }), [live, subject.status]);
  const [loading, setLoading] = React.useState(!live);
  const [failed, setFailed] = React.useState(false);
  const [saved, setSaved] = React.useState(initial);
  const [v, setV] = React.useState(initial);
  const [saving, setSaving] = React.useState(false);
  const load = React.useCallback(() => {
    if (live) return;
    setLoading(true);
    setFailed(false);
    setTimeout(() => setLoading(false), 500);
  }, [live]);
  React.useEffect(load, [load]);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  const toggle = (id: string, on: boolean) => {
    const selected = on ? [...v.selected, id] : v.selected.filter(x => x !== id);
    setV({ ...v, selected, first: selected.includes(v.first) ? v.first : '' });
  };
  const running = configsList.find(c => c.id === saved.first) || configsList.find(c => saved.selected.includes(c.id));
  const lastSignIn = live ? live.lastSignIn : subject.dir?.lastExtension;
  const lastCheck = live ? live.lastCheck : subject.dir?.lastExtension;
  return (
    <Section
      id="extension"
      title="Chrome extension"
      description="Which extension configurations this user gets. Saved separately from the dashboard."
      actions={!loading && !failed ? <Switch checked={v.access} onCheckedChange={access => setV({ ...v, access })} aria-label="Chrome extension access" /> : undefined}
    >
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader className="h-4 w-4" /> Loading extension settings…</p>
      ) : failed ? (
        <div className="flex items-center gap-3 text-sm text-rose-700">Could not load extension settings. <Button size="sm" variant="outline" onClick={load}>Retry</Button></div>
      ) : (
        <div className="space-y-4">
          {!v.access && <Note>Extension access is off. This user cannot sign in to the Chrome extension and receives no configurations.</Note>}
          <div className={cn('space-y-2', !v.access && 'pointer-events-none opacity-50')}>
            {configsList.length === 0 ? (
              <p className="text-sm text-muted-foreground">This practice has no extension configurations yet. <Link href={P('admin', '/extension-configs')} className="text-blue-700 hover:underline">Upload one.</Link></p>
            ) : (
              configsList.map(c => (
                <label key={c.id} className="flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2">
                  <Checkbox checked={v.selected.includes(c.id)} onCheckedChange={on => toggle(c.id, !!on)} className="mt-0.5" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium"><Puzzle className="h-3.5 w-3.5 text-muted-foreground" /> {c.name} <Badge variant="neutral" className="px-1.5 py-0 text-[10px] tabular">v{c.version}</Badge></span>
                    <span className="block text-xs text-muted-foreground">{c.description}</span>
                  </span>
                </label>
              ))
            )}
            <p className="text-xs text-muted-foreground">With nothing selected the user keeps using the extension as they do today. With several, they can switch between them.</p>
          </div>
          {v.access && v.selected.length > 1 && (
            <div className="max-w-xs space-y-1.5">
              <Label className="text-xs">Selected first</Label>
              <Select value={v.first || '__first'} onValueChange={first => setV({ ...v, first: first === '__first' ? '' : first })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__first">First in the list</SelectItem>
                  {configsList.filter(c => v.selected.includes(c.id)).map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Last extension sign-in</dt><dd className="font-medium tabular">{lastSignIn ? fmtDateTime(lastSignIn) : 'never'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Last config check</dt><dd className="font-medium tabular">{lastCheck ? fmtDateTime(lastCheck) : 'never'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Running</dt><dd><Badge variant="info">{running ? `Running ${running.name} v${live?.applied[running.id] ?? running.version}` : live && !saved.selected.length ? 'No configuration assigned' : 'Running a removed configuration'}</Badge></dd></div>
          </dl>
          <div className="flex justify-end gap-2">
            {dirty && <Button variant="ghost" size="sm" onClick={() => setV(saved)}>Discard</Button>}
            {!live && <Button size="sm" variant="outline" className="mr-auto text-muted-foreground" onClick={() => setFailed(true)} title="Preview only: show the error state">Simulate load error</Button>}
            <Button
              size="sm"
              disabled={!dirty || saving}
              onClick={() => {
                setSaving(true);
                if (live) {
                  run(`/users/${encodeURIComponent(subject.id)}`, 'PATCH', { type: 'internal', action: 'extension', access: v.access, configIds: v.selected, defaultId: v.first || null }, 'Chrome extension settings saved')
                    .then(r => { setSaving(false); if (r) setSaved(v); });
                  return;
                }
                setTimeout(() => { setSaving(false); setSaved(v); toast.success('Chrome extension settings saved'); }, 500);
              }}
            >
              {saving ? <Loader className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}


