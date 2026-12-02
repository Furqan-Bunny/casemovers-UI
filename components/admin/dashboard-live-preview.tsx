'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  Database,
  Star,
  Search,
  Download,
  Pencil,
  Paperclip,
  Sigma,
  Lock,
  Filter,
  Eye,
  MessageSquare,
  Clock,
  ListChecks,
  Settings,
  Info,
  Link2,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/*
 * Live preview of what an end user gets from the dashboard being edited. Built only
 * from the editor's form state (no API calls, no patient data): values in widgets and
 * table rows are placeholders. Real data still comes from the saved config.
 */

export interface PreviewColumn {
  id: string;
  name: string;
  type: string;
}
export interface PreviewBoard {
  id: string;
  name: string;
  boardSlug?: string;
  columns: PreviewColumn[];
}

export interface DashboardLivePreviewProps {
  formData: any;
  boards: PreviewBoard[];
  roleLabel?: string;
}

type View = 'home' | 'board' | 'patient';

const SLOT_ROLES_GRID = new Set(['company_admin']);
const SLOT_NAMES: Record<number, string> = {
  1: 'After welcome',
  2: 'After key metrics',
  3: 'Before boards',
  4: 'After boards',
  5: 'Bottom of page',
};

const COLOR_HEX: Record<string, string> = {
  blue: '#2C5494',
  purple: '#6B46C1',
  amber: '#B7791F',
  teal: '#22736B',
  green: '#2F855A',
  red: '#C53030',
  orange: '#C05621',
  indigo: '#434190',
  pink: '#B83280',
  gray: '#4A5568',
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function DashboardLivePreview({ formData, boards, roleLabel }: DashboardLivePreviewProps) {
  const [view, setView] = React.useState<View>('home');
  const selected: string[] = formData?.selectedBoards || [];
  const boardById = React.useMemo(() => new Map(boards.map(b => [b.id, b])), [boards]);
  const selBoards = selected.map(id => boardById.get(id)).filter(Boolean) as PreviewBoard[];
  const [boardId, setBoardId] = React.useState<string | undefined>(selected[0]);
  React.useEffect(() => {
    if (!boardId || !selected.includes(boardId)) setBoardId(selected[0]);
  }, [selected, boardId]);

  const label = (b: PreviewBoard) => (formData?.boardLabels?.[b.id] || '').trim() || b.name;
  const colName = (b: PreviewBoard, colId: string) => {
    const rename = (formData?.columnLabels?.[b.id]?.[colId] || '').trim();
    if (rename) return rename;
    const c = b.columns.find(x => x.id === colId) || b.columns.find(x => `subitem__${x.id}` === colId);
    return c?.name || colId.replace(/^subitem__/, '').replace(/[_-]+/g, ' ');
  };

  const isGrid = SLOT_ROLES_GRID.has(formData?.userRole) || (formData?.userRole === 'external_user' && formData?.subRole === 'non-provider');
  const sidebarBoards = selBoards.filter(b => formData?.showInSidebar?.[b.id] !== false);
  const who = roleLabel || 'Selected role';

  const tabs: { id: View; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: LayoutDashboard },
    { id: 'board', label: 'Board', icon: Database },
    { id: 'patient', label: 'Patient page', icon: ListChecks },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border bg-slate-100/70">
      {/* Preview toolbar */}
      <div className="flex items-center justify-between gap-3 border-b bg-card px-3 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Eye className="h-4 w-4 text-secondary-600" />
          <span className="font-semibold text-foreground">Live preview</span>
          <span className="hidden text-muted-foreground xl:inline">as {who}</span>
        </div>
        <div className="flex items-center gap-0.5 rounded-lg bg-muted p-0.5">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              className={cn(
                'relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                view === t.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {view === t.id && (
                <motion.span layoutId="cm-preview-tab" className="absolute inset-0 rounded-md bg-card shadow-xs" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
              )}
              <t.icon className="relative h-3.5 w-3.5" />
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Mini app */}
      <div className="flex min-h-0 flex-1">
        <MiniSidebar boards={sidebarBoards} label={label} primary={formData?.isPrimaryBoard || {}} active={view === 'home' ? 'home' : boardId} />
        <div className="subtle-scroll min-w-0 flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={view + (view === 'board' ? boardId : '')}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              {view === 'home' && <HomePreview formData={formData} isGrid={isGrid} boards={selBoards} label={label} colName={colName} />}
              {view === 'board' && (
                <BoardPreview
                  formData={formData}
                  boards={selBoards}
                  boardId={boardId}
                  onBoard={setBoardId}
                  label={label}
                  colName={colName}
                />
              )}
              {view === 'patient' && <PatientPreview formData={formData} boards={selBoards} label={label} colName={colName} boardById={boardById} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <div className="flex items-center gap-1.5 border-t bg-card px-3 py-1.5 text-[11px] text-muted-foreground">
        <Info className="h-3 w-3" />
        Layout from your current settings. Numbers and rows are placeholders; users see their own data once you save.
      </div>
    </div>
  );
}

function MiniSidebar({
  boards,
  label,
  primary,
  active,
}: {
  boards: PreviewBoard[];
  label: (b: PreviewBoard) => string;
  primary: Record<string, boolean>;
  active?: string;
}) {
  return (
    <div className="hidden w-[150px] shrink-0 flex-col gap-0.5 bg-ink-900 p-2 text-[11px] text-ink-200 lg:flex">
      <div className="mb-2 flex items-center gap-1.5 px-1.5 pt-1">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.png" alt="" className="h-3.5 w-auto" />
        </span>
        <span className="font-semibold text-white">CaseMovers</span>
      </div>
      <Row icon={LayoutDashboard} text="Dashboard" on={active === 'home'} />
      {boards.length === 0 && <p className="px-1.5 py-1 text-ink-300">No boards in sidebar</p>}
      {boards.map(b => (
        <Row key={b.id} icon={Database} text={label(b)} on={active === b.id} star={!!primary[b.id]} />
      ))}
      <div className="mt-auto">
        <Row icon={Settings} text="Settings" />
      </div>
    </div>
  );
}

function Row({ icon: Icon, text, on, star }: { icon: any; text: string; on?: boolean; star?: boolean }) {
  return (
    <div className={cn('relative flex items-center gap-1.5 truncate rounded px-1.5 py-1', on ? 'bg-white/10 text-white' : '')}>
      {on && <span className="absolute left-0 top-1 bottom-1 w-[2px] rounded-r bg-secondary-400" />}
      <Icon className="h-3 w-3 shrink-0" />
      <span className="truncate">{text}</span>
      {star && <Star className="ml-auto h-2.5 w-2.5 shrink-0 fill-amber-300 text-amber-300" />}
    </div>
  );
}

/* ---------------- Home ---------------- */

function HomePreview({
  formData,
  isGrid,
  boards,
  label,
  colName,
}: {
  formData: any;
  isGrid: boolean;
  boards: PreviewBoard[];
  label: (b: PreviewBoard) => string;
  colName: (b: PreviewBoard, c: string) => string;
}) {
  const cfg = formData?.widgetsConfig;
  const widgets: any[] = cfg?.enabled ? [...(cfg.widgets || [])] : [];
  const bySlug = new Map(boards.map(b => [b.boardSlug, b]));

  return (
    <div>
      <p className="text-[15px] font-semibold text-foreground">Welcome back, Jordan</p>
      <p className="mb-3 text-xs text-muted-foreground">Here is what's happening with your cases today.</p>
      {!cfg?.enabled ? (
        <Hint>Widgets are off. Users see the standard home cards for their role.</Hint>
      ) : widgets.length === 0 ? (
        <Hint>Widgets are on but none are added yet.</Hint>
      ) : isGrid ? (
        <div className="grid grid-cols-12 gap-2" style={{ gridAutoRows: '34px' }}>
          {widgets
            .slice()
            .sort((a, b) => (a.layout?.y ?? 0) - (b.layout?.y ?? 0) || (a.layout?.x ?? 0) - (b.layout?.x ?? 0))
            .map(w => (
              <div
                key={w.id}
                style={
                  w.layout
                    ? { gridColumn: `${(w.layout.x ?? 0) + 1} / span ${w.layout.w ?? 4}`, gridRow: `${(w.layout.y ?? 0) + 1} / span ${w.layout.h ?? 3}` }
                    : { gridColumn: `span ${w.size === 'large' ? 12 : w.size === 'medium' ? 6 : 4}`, gridRow: `span ${w.type === 'count' ? 3 : 5}` }
                }
              >
                <WidgetMock w={w} board={bySlug.get(w.boardSlug)} colName={colName} />
              </div>
            ))}
        </div>
      ) : (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(slot => {
            const inSlot = widgets.filter(w => (w.placement || 1) === slot).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            if (!inSlot.length) return null;
            return (
              <div key={slot}>
                <p className="mb-1.5 text-[10px] font-medium text-muted-foreground">Position: {SLOT_NAMES[slot]}</p>
                <div className="grid grid-cols-3 gap-2">
                  {inSlot.map(w => (
                    <div key={w.id} className={cn(w.size === 'large' ? 'col-span-3' : w.size === 'medium' ? 'col-span-2' : 'col-span-1')}>
                      <WidgetMock w={w} board={bySlug.get(w.boardSlug)} colName={colName} />
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {boards.length > 0 && (
        <div className="mt-4">
          <p className="mb-1.5 text-[10px] font-medium text-muted-foreground">Boards on this dashboard</p>
          <div className="flex flex-wrap gap-1.5">
            {boards.map(b => (
              <span key={b.id} className="rounded-md border bg-card px-2 py-1 text-[11px] font-medium">
                {label(b)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function WidgetMock({ w, board, colName }: { w: any; board?: PreviewBoard; colName: (b: PreviewBoard, c: string) => string }) {
  const color = COLOR_HEX[w.color] || COLOR_HEX.blue;
  const seed = hash(w.id || w.title || 'w');
  const missing = !board;
  const head = (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <p className="truncate text-[11px] font-medium text-slate-600">{w.title || 'Untitled widget'}</p>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
    </div>
  );
  return (
    <div className={cn('h-full rounded-lg border bg-card p-2.5 shadow-xs', missing && 'border-amber-300')}>
      {head}
      {missing ? (
        <p className="text-[10px] text-amber-700">Source board is not on this dashboard.</p>
      ) : w.type === 'count' ? (
        <div>
          <p className="tabular text-xl font-semibold leading-none" style={{ color }}>
            {w.aggregation === 'sum' || w.aggregation === 'avg' ? `$${((seed % 900) + 100).toLocaleString()}.00` : (seed % 240) + 12}
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {(w.aggregation || 'count').replace('avg', 'average')}
            {w.drillthrough ? ' · click to see rows' : ''}
          </p>
        </div>
      ) : w.type === 'list' ? (
        <div className="space-y-1">
          <div className="flex gap-2 border-b pb-1 text-[9px] font-semibold text-slate-500">
            {((w.displayColumns?.length ? w.displayColumns : ['name', 'date', 'status']) as string[])
              .slice(0, 4)
              .map((c, i) => (
                <span key={i} className="flex-1 truncate">
                  {w.columnConfigs?.[c]?.label || (c === 'name' ? 'Name' : c === 'date' ? 'Date' : c === 'status' ? 'Status' : colName(board!, c))}
                </span>
              ))}
          </div>
          {[0, 1, 2].map(i => (
            <div key={i} className="flex gap-2">
              {[0, 1, 2].map(j => (
                <span key={j} className="h-1.5 flex-1 rounded bg-slate-200" style={{ opacity: 1 - j * 0.2 }} />
              ))}
            </div>
          ))}
        </div>
      ) : w.type === 'pie_chart' ? (
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
            {[0.45, 0.3, 0.25].reduce<{ off: number; els: React.ReactNode[] }>(
              (acc, v, i) => {
                acc.els.push(
                  <circle key={i} r="15.9" cx="18" cy="18" fill="none" strokeWidth="5" stroke={i === 0 ? color : i === 1 ? '#89ABDA' : '#CBD5E1'} strokeDasharray={`${v * 100} 100`} strokeDashoffset={-acc.off * 100} pathLength={100} />
                );
                acc.off += v;
                return acc;
              },
              { off: 0, els: [] }
            ).els}
          </svg>
          <div className="space-y-1 text-[10px] text-muted-foreground">
            <p>Grouped by {w.sourceColumnId ? colName(board!, w.sourceColumnId) : 'a column'}</p>
          </div>
        </div>
      ) : (
        <svg viewBox="0 0 120 40" className="h-14 w-full">
          <path
            d={Array.from({ length: 8 }, (_, i) => `${i ? 'L' : 'M'}${i * 17},${32 - ((seed >> i) % 22)}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}

/* ---------------- Board ---------------- */

function filterSummary(f: any, b: PreviewBoard, colName: (b: PreviewBoard, c: string) => string): string | null {
  if (!f || !f.filterType || f.filterType === 'none') return null;
  switch (f.filterType) {
    case 'match_user_email':
      return `Only rows where "${colName(b, f.filterColumnId)}" is the user's email`;
    case 'match_item_via_relation':
      return `Only rows linked to the user through "${colName(b, f.relationColumnId || f.filterColumnId)}"`;
    case 'match_column_value':
      return `Only rows where "${colName(b, f.filterColumnId)}" matches a set value`;
    case 'match_conditions':
      return 'Only rows that meet the configured conditions';
    default:
      return 'Rows are limited by a security filter';
  }
}

function BoardPreview({
  formData,
  boards,
  boardId,
  onBoard,
  label,
  colName,
}: {
  formData: any;
  boards: PreviewBoard[];
  boardId?: string;
  onBoard: (id: string) => void;
  label: (b: PreviewBoard) => string;
  colName: (b: PreviewBoard, c: string) => string;
}) {
  const b = boards.find(x => x.id === boardId);
  if (!b) return <Hint>Select a board on the left to preview its page.</Hint>;

  const visible: string[] = formData?.boardConfigs?.[b.id] || [];
  const editable = new Set<string>(formData?.editableColumns?.[b.id] || []);
  const sums = new Set<string>(formData?.sumColumns?.[b.id] || []);
  const files = new Set<string>(formData?.fileColumns?.[b.id] || []);
  const searchable: string[] = formData?.searchableColumns?.[b.id] || [];
  const exp = formData?.exportConfigs?.[b.id];
  const sec = filterSummary(formData?.boardFilters?.[b.id], b, colName);
  const cascade = formData?.cascadeFilters?.[b.id];
  const display = formData?.displayFilters?.[b.id];
  const displayRules = display?.rules?.length || 0;

  return (
    <div>
      {boards.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {boards.map(x => (
            <button
              key={x.id}
              onClick={() => onBoard(x.id)}
              className={cn('rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors', x.id === b.id ? 'border-primary bg-primary text-white' : 'bg-card hover:border-primary-200')}
            >
              {label(x)}
            </button>
          ))}
        </div>
      )}
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[15px] font-semibold">{label(b)}</p>
        <div className="flex items-center gap-1.5">
          {exp?.enabled && (exp.formats?.length ?? 0) > 0 && (
            <span className="flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-[10px] font-medium">
              <Download className="h-3 w-3" /> Export ({exp.formats.map((f: string) => f.toUpperCase()).join(', ')})
            </span>
          )}
        </div>
      </div>
      <div className="mb-2 flex items-center gap-1.5">
        <span className="flex flex-1 items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-[10px] text-muted-foreground">
          <Search className="h-3 w-3" /> Search {label(b).toLowerCase()}…
        </span>
        <span
          className={cn('flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium', searchable.length ? 'bg-card' : 'border-dashed text-muted-foreground')}
          title={searchable.length ? `${searchable.length} searchable fields` : 'No searchable fields configured'}
        >
          <Filter className="h-3 w-3" /> Advanced search
        </span>
      </div>

      {(sec || cascade?.fromBoardSlug || displayRules > 0) && (
        <div className="mb-2 space-y-1">
          {sec && <Chip icon={Lock} tone="amber">{sec}</Chip>}
          {cascade?.fromBoardSlug && <Chip icon={Link2} tone="blue">Rows follow the user's access on "{cascade.fromBoardSlug}"</Chip>}
          {displayRules > 0 && <Chip icon={Filter} tone="slate">Shows only rows matching {displayRules} display rule{displayRules > 1 ? 's' : ''}</Chip>}
        </div>
      )}

      {visible.length === 0 ? (
        <Hint>No visible columns yet. Tick columns under "Visible Columns" to build this table.</Hint>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="subtle-scroll overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-50">
                <tr>
                  {visible.map(c => (
                    <th key={c} className="whitespace-nowrap border-b px-2.5 py-1.5 text-left font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        {colName(b, c)}
                        {editable.has(c) && <Pencil className="h-2.5 w-2.5 text-secondary-600" aria-label="editable" />}
                        {files.has(c) && <Paperclip className="h-2.5 w-2.5 text-blue-600" aria-label="file upload" />}
                        {sums.has(c) && <Sigma className="h-2.5 w-2.5 text-amber-600" aria-label="summed" />}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3].map(r => (
                  <tr key={r} className="border-b last:border-0">
                    {visible.map((c, i) => (
                      <td key={c} className="px-2.5 py-2">
                        <span className="block h-1.5 rounded bg-slate-200" style={{ width: `${40 + ((hash(c) + r * 13 + i) % 50)}%` }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {sums.size > 0 && (
                <tfoot className="bg-amber-50/60">
                  <tr>
                    {visible.map((c, i) => (
                      <td key={c} className="px-2.5 py-1.5 font-semibold text-amber-800">
                        {sums.has(c) ? 'Σ total' : i === 0 ? 'Totals' : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Pencil className="h-2.5 w-2.5 text-secondary-600" /> editable</span>
        <span className="inline-flex items-center gap-1"><Paperclip className="h-2.5 w-2.5 text-blue-600" /> can add files</span>
        <span className="inline-flex items-center gap-1"><Sigma className="h-2.5 w-2.5 text-amber-600" /> summed</span>
      </div>
    </div>
  );
}

/* ---------------- Patient page ---------------- */

function PatientPreview({
  formData,
  boards,
  label,
  colName,
  boardById,
}: {
  formData: any;
  boards: PreviewBoard[];
  label: (b: PreviewBoard) => string;
  colName: (b: PreviewBoard, c: string) => string;
  boardById: Map<string, PreviewBoard>;
}) {
  const overview = formData?.overviewConfigs?._global;
  const timeline = formData?.timelineConfig;
  const updates = formData?.updatesConfig;
  const slugToBoard = new Map(boards.map(b => [b.boardSlug, b]));
  // Boards merged into another board's tab do not get their own tab.
  const tabBoards = boards.filter(b => !formData?.tabGroups?.[b.id]);
  const tabs: string[] = [
    ...(overview?.enabled ? ['Overview'] : []),
    ...tabBoards.map(b => {
      const merged = boards.filter(x => formData?.tabGroups?.[x.id] && slugToBoard.get(formData.tabGroups[x.id])?.id === b.id);
      return merged.length ? `${label(b)} +${merged.length}` : label(b);
    }),
    ...(timeline?.enabled ? ['Timeline'] : []),
    ...(updates?.enabled ? ['Updates'] : []),
  ];
  const [tab, setTab] = React.useState(0);
  const current = tabs[Math.min(tab, tabs.length - 1)];

  const fieldLabel = (key: string) => {
    const custom = overview?.columnLabelsByKey?.[key];
    if (custom) return custom;
    const [bid, cid] = key.split(':');
    const b = boardById.get(bid);
    return b ? colName(b, cid) : cid;
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-secondary-100 to-blue-100 text-xs font-semibold text-primary">JP</span>
        <div>
          <p className="text-[15px] font-semibold leading-tight">Patient name</p>
          <p className="text-[11px] text-muted-foreground">Opened from a board row</p>
        </div>
      </div>
      {tabs.length === 0 ? (
        <Hint>Select boards or turn on Overview, Timeline or Updates to build the patient page.</Hint>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1 border-b">
            {tabs.map((t, i) => (
              <button
                key={t + i}
                onClick={() => setTab(i)}
                className={cn(
                  '-mb-px border-b-2 px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                  current === t ? 'border-secondary-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                {t}
              </button>
            ))}
          </div>

          {current === 'Overview' && (
            <div className="grid grid-cols-2 gap-2">
              {(overview?.sections || []).length === 0 && <div className="col-span-2"><Hint>Add an Overview section to choose which fields appear.</Hint></div>}
              {(overview?.sections || [])
                .slice()
                .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
                .map((s: any) => (
                  <div key={s.id} className="rounded-lg border bg-card p-2.5">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: COLOR_HEX[s.color] || COLOR_HEX.blue }}>
                      <span className="h-2 w-2 rounded-full" style={{ background: COLOR_HEX[s.color] || COLOR_HEX.blue }} />
                      {s.title || 'Untitled section'}
                    </p>
                    <dl className="space-y-1">
                      {(s.columns || []).length === 0 && <p className="text-[10px] text-muted-foreground">No fields yet</p>}
                      {(s.columns || []).map((k: string) => (
                        <div key={k} className="flex items-center justify-between gap-2 text-[10px]">
                          <dt className="truncate text-muted-foreground">{fieldLabel(k)}</dt>
                          <dd className="h-1.5 w-12 shrink-0 rounded bg-slate-200" />
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
            </div>
          )}

          {current === 'Timeline' && (
            <div className="space-y-2 border-l-2 border-slate-200 pl-3">
              {timeline?.showCaseCreated && <TimelineItem icon={Clock} title="Case created" tone="#22736B" />}
              {boards
                .filter(b => timeline?.includeBoards?.[b.id])
                .map(b => (
                  <TimelineItem key={b.id} icon={Database} title={`${label(b)} entry`} tone="#2C5494" note={timeline?.boardFilters?.[b.id]?.rules?.length ? 'Filtered' : undefined} />
                ))}
              {timeline?.showNotes && <TimelineItem icon={MessageSquare} title="Note added" tone="#6B46C1" />}
              {!timeline?.showCaseCreated && !timeline?.showNotes && !boards.some(b => timeline?.includeBoards?.[b.id]) && (
                <Hint>Nothing is included in the timeline yet.</Hint>
              )}
            </div>
          )}

          {current === 'Updates' && (
            <div className="space-y-2">
              <Chip icon={MessageSquare} tone="slate">
                {updates?.visibilityMode === 'tagged_only'
                  ? (updates?.allowedTags?.length ? `Only updates tagged ${updates.allowedTags.join(', ')}` : 'Tagged only, but no tags chosen: users see no updates')
                  : 'All Monday updates on the patient'}
              </Chip>
              {[0, 1].map(i => (
                <div key={i} className="rounded-lg border bg-card p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="h-4 w-4 rounded-full bg-slate-200" />
                    <span className="h-1.5 w-16 rounded bg-slate-300" />
                  </div>
                  <span className="block h-1.5 w-full rounded bg-slate-200" />
                  <span className="mt-1 block h-1.5 w-2/3 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          )}

          {current && !['Overview', 'Timeline', 'Updates'].includes(current) && (
            <Hint>This tab shows the patient's rows from {current.replace(/ \+\d+$/, '')} with the columns you chose for that board.</Hint>
          )}
        </>
      )}
    </div>
  );
}

function TimelineItem({ icon: Icon, title, tone, note }: { icon: any; title: string; tone: string; note?: string }) {
  return (
    <div className="relative rounded-lg border bg-card p-2">
      <span className="absolute -left-[19px] top-2.5 h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: tone }} />
      <p className="flex items-center gap-1.5 text-[11px] font-medium">
        <Icon className="h-3 w-3" style={{ color: tone }} /> {title}
        {note && <span className="ml-auto rounded bg-slate-100 px-1 text-[9px] text-slate-600">{note}</span>}
      </p>
      <span className="mt-1 block h-1.5 w-1/2 rounded bg-slate-200" />
    </div>
  );
}

function Chip({ icon: Icon, tone, children }: { icon: any; tone: 'amber' | 'blue' | 'slate'; children: React.ReactNode }) {
  const t = { amber: 'bg-amber-50 text-amber-800 ring-amber-600/20', blue: 'bg-blue-50 text-blue-800 ring-blue-600/20', slate: 'bg-slate-100 text-slate-700 ring-slate-500/15' }[tone];
  return (
    <p className={cn('flex items-start gap-1.5 rounded-md px-2 py-1 text-[10px] ring-1 ring-inset', t)}>
      <Icon className="mt-px h-3 w-3 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed bg-card/60 px-3 py-4 text-center text-[11px] text-muted-foreground">{children}</p>;
}
