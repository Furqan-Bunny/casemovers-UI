'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft, Building2, CalendarDays, ChevronRight, Copy, Cake, LayoutGrid, MessageSquarePlus, Phone, RefreshCw, Scale, Activity, MessageSquare, Eye,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusPill } from '../home-views';
import { BOARDS, ROLE_BOARDS, ROLE_LABELS, ROLE_PERSON, fmtDate, fmtMoney, initials, type PreviewRole } from '../../_mock/data';
import { P } from '../../_mock/nav';
import {
  OTHER_PRACTICE, PRIMARY_PRACTICE, patientBoardRows, patientProfile, roleCaps, timelineFor, updatesFor, type PatientProfile,
} from '../../_mock/patient';
import { OverviewTab } from './overview-tab';
import { BoardTab } from './board-tab';
import { TimelineTab } from './timeline-tab';
import { UpdatesTab } from './updates-tab';
import { LabelPill } from './label-pill';

import { Loader } from '@/components/ui/loader';
import { usePerson } from '../viewer';
import { useLiveAction } from '../live-api';
import type { LivePatient } from '@/lib/v2/repo/patients';

const fd = (v?: string | null) => (v ? fmtDate(v.length === 10 ? v + 'T12:00:00' : v) : '—');
const fm = (v?: number | null) => (typeof v === 'number' && Number.isFinite(v) ? fmtMoney(v) : '—');

export function PatientView({ role, patientId, live }: { role: PreviewRole; patientId: string; live?: LivePatient }) {
  const router = useRouter();
  const run = useLiveAction();
  const mockCaps = roleCaps(role);
  const multi = !!live && live.practices.length > 1;
  // Live: rows from several practices only when the viewer really works with several practices.
  const caps = live ? { ...mockCaps, crossPractice: multi, practiceSwitcher: mockCaps.practiceSwitcher && multi, grouped: mockCaps.grouped && multi, overview: mockCaps.overview && !!live.overview } : mockCaps;
  const person = usePerson(role).name;
  const me = live ? live.me.name : person;
  const [patient, setPatient] = React.useState<PatientProfile>(() => live?.patient ?? patientProfile(patientId));
  const [ovValues, setOvValues] = React.useState<Record<string, any>>(live?.overview?.values ?? {});
  React.useEffect(() => { if (live) { setPatient(live.patient); setOvValues(live.overview?.values ?? {}); } }, [live]);
  const [practice, setPractice] = React.useState<string>('all');
  const [refreshing, setRefreshing] = React.useState(false);
  const [composeSignal, setComposeSignal] = React.useState(0);
  const slugs = live ? live.slugs : ROLE_BOARDS[role];
  const [tab, setTab] = React.useState<string>(caps.overview && caps.defaultTab === 'overview' ? 'overview' : slugs[0] ?? 'timeline');

  const boardRows = React.useMemo(() => (live ? live.rows : Object.fromEntries(slugs.map(s => [s, patientBoardRows(s, patientId, caps.crossPractice)]))), [live, slugs, patientId, caps.crossPractice]);
  // Live: the timeline is built from the patient's items and updates come from item_updates (both on the server).
  const events = React.useMemo(
    () => (live ? live.timeline : timelineFor(patientId, caps.crossPractice)).filter(e => practice === 'all' || e.source === practice),
    [patientId, caps.crossPractice, practice, live]);
  const updates = React.useMemo(
    () => (live ? live.updates : updatesFor(patientId, role, caps.crossUpdates)).filter(u => practice === 'all' || u.source === practice),
    [patientId, role, caps.crossUpdates, practice, live]);
  const count = (s: string) => (boardRows[s] || []).filter(r => practice === 'all' || r._practice === practice).length;
  const practiceNames = live ? live.practices : [PRIMARY_PRACTICE.name, OTHER_PRACTICE.name];

  const saveOverview = async (key: string, v: any) => {
    if (!live) { setPatient(p => ({ ...p, [key]: v })); return; }
    const t = live.overview?.targets[key];
    if (!t) return;
    const value = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v.slice(0, 10) : v;
    const before = ovValues[key];
    setOvValues(o => ({ ...o, [key]: value }));
    const out = await run(`/boards/${encodeURIComponent(t.slug)}/items/${encodeURIComponent(t.itemId)}`, 'PATCH', { values: { [t.col]: value } }, 'Saved');
    if (!out) setOvValues(o => ({ ...o, [key]: before }));
  };

  const refresh = () => {
    if (live) { router.refresh(); toast('Patient refreshed'); return; }
    setRefreshing(true);
    setTimeout(() => { setRefreshing(false); toast('Patient refreshed', { description: role === 'attorney' ? 'Fetched fresh data from every practice.' : undefined }); }, 600);
  };
  // Live: the status colour is the label's colour on the Patients board (board_columns settings.labels).
  const statusColor = live ? (live.boards.patients?.board.columns.find(c => c.type === 'status') as { labels?: Record<string, string> } | undefined)?.labels?.[patient.status] : undefined;
  const back = () => (window.history.length > 1 ? router.back() : router.push(P(role)));

  const money = [
    { label: 'Total charges', value: patient.charges },
    { label: 'Paid', value: patient.paid },
    { label: 'Balance', value: patient.balance, tone: 'text-amber-700' },
    { label: 'Policy limit', value: patient.policyLimit },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={back}><ArrowLeft className="h-4 w-4" /> Back to cases</Button>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-muted-foreground">
          <Link href={P(role, '/boards/patients')} className="hover:text-foreground hover:underline">Patients</Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-medium text-foreground">{patient.name}</span>
        </nav>
      </div>

      {/* Header */}
      <div className="mb-5 rounded-xl border bg-card shadow-surface">
        <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {caps.header === 'chips' && (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-base font-semibold text-white">{initials(patient.name)}</span>
            )}
            <div className="min-w-0">
              {caps.header === 'grid' && <p className="text-xs tabular text-muted-foreground">Case ID {patient.caseId}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-[-0.02em]">{patient.name}</h1>
                {patient.status && (live ? <LabelPill value={patient.status} color={statusColor} /> : <StatusPill value={patient.status} />)}
                {caps.readOnly && <Badge variant="neutral"><Eye className="mr-1 h-3 w-3" /> View only</Badge>}
              </div>
              {caps.header === 'chips' ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Chip icon={CalendarDays} label="DOI" value={fd(patient.doi)} />
                  <Chip icon={Cake} label="DOB" value={fd(patient.dob)} />
                  <Chip icon={Building2} label="Practice" value={patient.practice} />
                  <Chip icon={Scale} label="Attorney" value={patient.attorney || '—'} />
                  <Chip icon={Phone} label="Phone" value={patient.phone || '—'} />
                </div>
              ) : (
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 xl:grid-cols-5">
                  {[['Date of birth', fd(patient.dob)], ['Date of injury', fd(patient.doi)], ['Attorney', patient.attorney || '—'], ['Phone', patient.phone || '—'], ['Email', patient.email || '—']].map(([k, v]) => (
                    <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="truncate font-medium tabular">{v}</dd></div>
                  ))}
                </dl>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {caps.practiceSwitcher && (
              <Select value={practice} onValueChange={v => { setPractice(v); toast(v === 'all' ? 'Showing every practice' : `Showing ${v} only`); }}>
                <SelectTrigger className="h-9 w-56" aria-label="Practice"><Building2 className="mr-1 h-4 w-4 text-slate-500" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All practices ({practiceNames.length})</SelectItem>
                  {practiceNames.map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button variant="outline" size="sm" onClick={refresh} disabled={refreshing}>{refreshing ? <Loader className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh</Button>
            <Button variant="outline" size="sm" onClick={() => { navigator.clipboard?.writeText(patient.caseId).catch(() => {}); toast.success(`Copied ${patient.caseId}`); }}><Copy className="h-3.5 w-3.5" /> {live ? 'Copy item ID' : 'Copy case ID'}</Button>
            <Button size="sm" onClick={() => { setTab('updates'); setComposeSignal(n => n + 1); }}><MessageSquarePlus className="h-3.5 w-3.5" /> Post update</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 border-t sm:grid-cols-4">
          {money.map((m, i) => (
            <div key={m.label} className={cn('px-5 py-3', i > 0 && 'sm:border-l', i % 2 === 1 && 'border-l', i >= 2 && 'border-t sm:border-t-0')}>
              <p className="text-xs text-muted-foreground">{m.label}</p>
              <p className={cn('tabular text-lg font-semibold', m.tone)}>{fm(m.value)}</p>
            </div>
          ))}
        </div>
        {caps.crossPractice && (
          <div className="flex flex-wrap items-center gap-2 border-t bg-violet-50/40 px-5 py-2 text-xs text-violet-800">
            <Building2 className="h-3.5 w-3.5" />
            {live ? `Data from ${practiceNames.length} practices: ${practiceNames.join(', ')}` : role === 'attorney' ? 'Data from 2 medical practices' : `Data from ${PRIMARY_PRACTICE.name} and ${OTHER_PRACTICE.name}`}
            <span className="text-violet-700/80">{live ? '· What you can edit follows each practice\'s settings.' : `· Rows from ${OTHER_PRACTICE.name} are read-only here.`}</span>
          </div>
        )}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <TabsList className="h-10">
            {caps.overview && <TabsTrigger value="overview" className="gap-1.5"><LayoutGrid className="h-3.5 w-3.5" /> Overview</TabsTrigger>}
            {slugs.map(s => (
              <TabsTrigger key={s} value={s} className="gap-1.5">
                {live ? live.boards[s]?.board.name ?? s : BOARDS.find(b => b.slug === s)!.name}
                <span className="rounded-full bg-slate-200/70 px-1.5 text-[11px] tabular">{count(s)}</span>
              </TabsTrigger>
            ))}
            <TabsTrigger value="timeline" className="gap-1.5"><Activity className="h-3.5 w-3.5" /> Timeline</TabsTrigger>
            <TabsTrigger value="updates" className="gap-1.5"><MessageSquare className="h-3.5 w-3.5" /> Updates <span className="rounded-full bg-slate-200/70 px-1.5 text-[11px] tabular">{updates.length}</span></TabsTrigger>
          </TabsList>
        </div>

        {caps.overview && (
          <TabsContent value="overview" className="mt-4">
            <OverviewTab patient={patient} readOnly={caps.readOnly} onChange={saveOverview} sections={live?.overview?.sections} values={live ? ovValues : undefined} live={!!live} />
          </TabsContent>
        )}
        {slugs.map(s => (
          <TabsContent key={s} value={s} className="mt-4">
            <BoardTab
              role={role} caps={caps} slug={s} initialRows={boardRows[s] || []} practice={practice} patientName={patient.name}
              live={live ? { board: live.boards[s].board, searchable: live.boards[s].searchable, statusOptions: live.boards[s].statusOptions, savedFilters: live.savedFilters[s] || [] } : undefined}
            />
          </TabsContent>
        ))}
        {/* Timeline stays mounted so filters and selection survive tab switches. */}
        <TabsContent value="timeline" forceMount className="mt-4 data-[state=inactive]:hidden">
          <TimelineTab
            events={events} doi={live ? (patient.doi ? patient.doi + (patient.doi.length === 10 ? 'T12:00:00' : '') : events[0]?.date ?? new Date().toISOString()) : patient.doi} me={me}
            multiSource={caps.crossPractice && practice === 'all'} live={live ? { people: live.people, primary: live.primaryPractice } : undefined}
          />
        </TabsContent>
        <TabsContent value="updates" className="mt-4">
          <UpdatesTab
            updates={updates} me={me} myRole={live ? live.me.role : ROLE_LABELS[role]} emptyText={caps.updatesEmpty} preWrap={caps.preWrap} showSource={caps.crossUpdates} composeSignal={composeSignal}
            live={live ? { people: live.people, itemId: live.updatesItemId, primary: live.primaryPractice } : undefined}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Chip({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700">
      <Icon className="h-3.5 w-3.5 text-slate-500" />
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular">{value}</span>
    </span>
  );
}

