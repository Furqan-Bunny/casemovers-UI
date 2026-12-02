'use client';

import * as React from 'react';
import { Reorder, useDragControls, AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  ArrowDown, ArrowUp, ChevronDown, ChevronsDownUp, ChevronsUpDown, Database, Eye, FileUp, Filter, GripVertical, Info, Layers, Link2, Lock,
  Pencil, Plus, Search, Shield, ShieldAlert, Sigma, Star, Trash2, Download, Paperclip, ArrowRight, TextSearch,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/layout/page-kit';
import { SETTINGS_BOARDS, type SColumn } from '../../_mock/users';
import {
  NOT_EDITABLE, SEC_OP_LABEL, SUMMABLE, boardMeta, newBoard, uid,
  type BoardState, type ColCfg, type SecOp, type SecType, type Security,
} from './settings-model';
import { ColumnSelect, FilterRules, FormatPopover, Note, rulesSummary } from './settings-shared';

export type BoardTab = 'columns' | 'patient' | 'files' | 'export' | 'access' | 'display';

const LINKED: Record<string, { board: string; columns: SColumn[]; parent?: { board: string; relations: SColumn[] } }> = {
  law_firm_link: { board: 'Companies', columns: [{ id: 'portal_id', title: 'CaseMovers portal ID', type: 'text' }, { id: 'co_email', title: 'Company email', type: 'email' }, { id: 'name', title: 'Name', type: 'name' }] },
  patient: { board: 'Patients', columns: [{ id: 'attorney_email', title: 'Attorney email', type: 'email' }, { id: 'name', title: 'Patient', type: 'name' }] },
  firm_mirror: {
    board: 'Companies',
    columns: [{ id: 'portal_id', title: 'CaseMovers portal ID', type: 'text' }, { id: 'co_email', title: 'Company email', type: 'email' }],
    parent: { board: 'Law firms', relations: [{ id: 'company_link', title: 'Company', type: 'board_relation' }, { id: 'parent_firm', title: 'Parent firm', type: 'board_relation' }] },
  },
};

export function securitySummary(b: BoardState): { text: string; tone: 'ok' | 'none' | 'warn' } {
  const cols = boardMeta(b.id).columns;
  const t = (id: string) => cols.find(c => c.id === id)?.title || id || '…';
  const s = b.security;
  switch (s.type) {
    case 'none':
      return { text: 'No row filter. Anyone with this dashboard sees every row on this board.', tone: 'none' };
    case 'match_user_email':
      return s.column ? { text: `Only rows where "${t(s.column)}" is the signed-in user's email.`, tone: 'ok' } : { text: 'Match user email: choose the column that holds the email.', tone: 'warn' };
    case 'match_column_value':
      return s.column && s.value ? { text: `Only rows where "${t(s.column)}" equals "${s.value}" (the same for everyone with this dashboard).`, tone: 'ok' } : { text: 'Match column value: choose a column and a value.', tone: 'warn' };
    case 'match_item_via_relation': {
      const link = LINKED[s.relationColumn];
      return s.relationColumn && s.matchColumn
        ? { text: `Only rows linked through "${t(s.relationColumn)}" to a ${link?.board || 'linked'} item whose "${link?.columns.find(c => c.id === s.matchColumn)?.title || s.matchColumn}" matches the user.`, tone: 'ok' }
        : { text: 'Match via relation: choose the relation column and the column to match.', tone: 'warn' };
    }
    case 'match_conditions': {
      const groups = s.groups.filter(g => g.conditions.some(c => c.column));
      if (!groups.length) return { text: 'Match conditions: add at least one condition.', tone: 'warn' };
      return {
        text:
          'Only rows where ' +
          groups
            .map(g => '(' + g.conditions.filter(c => c.column).map(c => `"${t(c.column)}" ${SEC_OP_LABEL[c.op]}${['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked'].includes(c.op) ? '' : ` "${c.value || '…'}"`}`).join(g.mode === 'any' ? ' or ' : ' and ') + ')')
            .join(' and ') +
          '.',
        tone: 'ok',
      };
    }
  }
}

/* ================= Boards section ================= */

export function BoardsEditor({
  boards,
  onChange,
  isAdmin,
  focus,
  onAskDelete,
}: {
  boards: BoardState[];
  onChange: (b: BoardState[]) => void;
  isAdmin: boolean;
  focus: { id: string; tab: BoardTab; n: number } | null;
  onAskDelete: (name: string, run: () => void) => void;
}) {
  const [pick, setPick] = React.useState('');
  const [tabs, setTabs] = React.useState<Record<string, BoardTab>>({});
  const available = SETTINGS_BOARDS.filter(b => !boards.some(x => x.id === b.id));
  const patch = (id: string, p: Partial<BoardState> | ((b: BoardState) => BoardState)) =>
    onChange(boards.map(b => (b.id === id ? (typeof p === 'function' ? p(b) : { ...b, ...p }) : b)));

  React.useEffect(() => {
    if (!focus) return;
    setTabs(t => ({ ...t, [focus.id]: focus.tab }));
    onChange(boards.map(b => (b.id === focus.id ? { ...b, expanded: true } : b)));
    setTimeout(() => document.getElementById(`board-${focus.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[240px] flex-1 space-y-1.5">
          <Label className="text-xs text-muted-foreground">Add a board</Label>
          {SETTINGS_BOARDS.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isAdmin ? 'No boards configured for this client. Set up Monday.com boards first.' : 'No boards configured for this practice. Please contact your administrator.'}</p>
          ) : (
            <Select value={pick} onValueChange={setPick} disabled={!available.length}>
              <SelectTrigger><SelectValue placeholder={available.length ? 'Select a board to add…' : 'Every board is already added'} /></SelectTrigger>
              <SelectContent>
                {available.map(b => (
                  <SelectItem key={b.id} value={b.id}>{b.name}{isAdmin ? ` · ${b.practice}` : ''} ({b.columns.length} columns)</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <Button
          disabled={!pick}
          onClick={() => {
            if (boards.some(b => b.id === pick)) return toast.error('This board is already added');
            onChange([...boards, { ...newBoard(pick, ['name']), expanded: true }]);
            toast.success(`${boardMeta(pick).name} added to dashboard`);
            setPick('');
          }}
        >
          <Plus className="h-4 w-4" /> Add board
        </Button>
        {boards.length > 1 && (
          <div className="ml-auto flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => onChange(boards.map(b => ({ ...b, expanded: true })))}><ChevronsUpDown className="h-3.5 w-3.5" /> Expand all</Button>
            <Button variant="ghost" size="sm" onClick={() => onChange(boards.map(b => ({ ...b, expanded: false })))}><ChevronsDownUp className="h-3.5 w-3.5" /> Collapse all</Button>
          </div>
        )}
      </div>

      {boards.length === 0 ? (
        <EmptyState icon={Database} title="No boards configured yet" description="Add boards above to choose what this user sees." />
      ) : (
        <Reorder.Group axis="y" values={boards} onReorder={onChange} className="space-y-3">
          {boards.map(b => (
            <BoardCard
              key={b.id}
              b={b}
              all={boards}
              isAdmin={isAdmin}
              tab={tabs[b.id] || 'columns'}
              onTab={t => setTabs(x => ({ ...x, [b.id]: t }))}
              patch={p => patch(b.id, p)}
              onDelete={() => onAskDelete(boardMeta(b.id).name, () => { onChange(boards.filter(x => x.id !== b.id)); toast.success('Board removed'); })}
            />
          ))}
        </Reorder.Group>
      )}
    </div>
  );
}

function BoardCard({
  b, all, isAdmin, tab, onTab, patch, onDelete,
}: {
  b: BoardState;
  all: BoardState[];
  isAdmin: boolean;
  tab: BoardTab;
  onTab: (t: BoardTab) => void;
  patch: (p: Partial<BoardState> | ((b: BoardState) => BoardState)) => void;
  onDelete: () => void;
}) {
  const controls = useDragControls();
  const meta = boardMeta(b.id);
  const vis = b.columns.filter(c => c.visible);
  const sec = securitySummary(b);
  const fileVisible = vis.filter(c => meta.columns.find(m => m.id === c.id)?.type === 'file');
  return (
    <Reorder.Item value={b} dragListener={false} dragControls={controls} id={`board-${b.id}`} className="scroll-mt-24 rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
        <button
          type="button"
          onPointerDown={e => controls.start(e)}
          className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-slate-100 active:cursor-grabbing"
          aria-label={`Drag to reorder ${meta.name}`}
          title="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => patch({ expanded: !b.expanded })} aria-expanded={b.expanded}>
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', b.enabled ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-400')}><Database className="h-4 w-4" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {b.label || meta.name}
              {b.label && <span className="font-normal text-muted-foreground">({meta.name})</span>}
              {isAdmin && <Badge variant="neutral" className="px-1.5 py-0 text-[10px] font-normal">{meta.practice}</Badge>}
            </span>
            <span className="block truncate text-xs text-muted-foreground tabular">
              {vis.length} visible · {vis.filter(c => c.editable).length} editable{isAdmin && vis.some(c => c.sum) ? ` · ${vis.filter(c => c.sum).length} summed` : ''}
              {!b.sidebar && <span className="text-blue-700"> · Patient page only</span>}
              {b.tabGroup.length > 0 && <span> · merged into {b.tabGroup.map(t => boardMeta(t).name).join(', ')}</span>}
            </span>
          </span>
        </button>
        <span className={cn('hidden items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium lg:inline-flex', sec.tone === 'ok' ? 'bg-emerald-50 text-emerald-700' : sec.tone === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>
          {sec.tone === 'ok' ? <Lock className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
          {sec.tone === 'ok' ? 'Rows filtered' : sec.tone === 'warn' ? 'Filter incomplete' : 'All rows'}
        </span>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Primary boards are combined on the dashboard overview">
              <Checkbox checked={b.primary} onCheckedChange={v => patch({ primary: !!v })} />
              <Star className={cn('h-3.5 w-3.5', b.primary ? 'fill-emerald-500 text-emerald-600' : 'text-muted-foreground')} /> Primary
            </label>
          )}
          <label className="flex cursor-pointer items-center gap-1.5 text-xs" title="Show this board in the sidebar. Off = only inside the patient page.">
            <Checkbox checked={b.sidebar} onCheckedChange={v => patch({ sidebar: !!v })} /> Sidebar
          </label>
          <Switch checked={b.enabled} onCheckedChange={v => patch({ enabled: v })} aria-label={`${meta.name} on or off`} />
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => patch({ expanded: !b.expanded })} aria-label={b.expanded ? 'Collapse' : 'Expand'}>
            <ChevronDown className={cn('h-4 w-4 transition-transform', b.expanded && 'rotate-180')} />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" onClick={onDelete} aria-label={`Remove ${meta.name}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {b.expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="space-y-4 border-t px-4 py-4">
              <div className="grid gap-1.5 sm:max-w-md">
                <Label className="text-xs">Board display name</Label>
                <Input value={b.label} onChange={e => patch({ label: e.target.value })} placeholder={`Rename (default: ${meta.name})`} />
                <p className="text-xs text-muted-foreground">Leave empty to use the original Monday.com board name.</p>
              </div>
              <Tabs value={tab} onValueChange={v => onTab(v as BoardTab)}>
                <TabsList className="flex h-auto flex-wrap justify-start">
                  <TabsTrigger value="columns">Columns <span className="ml-1 text-[11px] tabular text-muted-foreground">{vis.length}</span></TabsTrigger>
                  <TabsTrigger value="access">Row access {sec.tone !== 'ok' && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-amber-500" />}</TabsTrigger>
                  <TabsTrigger value="files">Files <span className="ml-1 text-[11px] tabular text-muted-foreground">{fileVisible.length}</span></TabsTrigger>
                  <TabsTrigger value="export">Export {b.export.enabled && <span className="ml-1 text-[11px] text-emerald-700">on</span>}</TabsTrigger>
                  <TabsTrigger value="display">Display filter {b.display.rules.length > 0 && <span className="ml-1 text-[11px] tabular text-muted-foreground">{b.display.rules.length}</span>}</TabsTrigger>
                  <TabsTrigger value="patient">Patient tab</TabsTrigger>
                </TabsList>
                <TabsContent value="columns"><ColumnsTable b={b} patch={patch} isAdmin={isAdmin} /></TabsContent>
                <TabsContent value="access"><AccessTab b={b} all={all} patch={patch} isAdmin={isAdmin} /></TabsContent>
                <TabsContent value="files"><FilesTab b={b} patch={patch} /></TabsContent>
                <TabsContent value="export"><ExportTab b={b} patch={patch} /></TabsContent>
                <TabsContent value="display">
                  <p className="mb-3 text-sm text-muted-foreground">Show only the rows matching these rules. Leave empty to show all rows. This is a convenience filter, not access control.</p>
                  <FilterRules value={b.display} onChange={display => patch({ display })} columns={meta.columns} context="display" valuePicker={isAdmin} empty="No filters. All rows are shown." />
                  {b.display.rules.some(r => r.column) && <p className="mt-3 text-xs text-muted-foreground">In plain words: show rows where {rulesSummary(b.display, meta.columns)}.</p>}
                </TabsContent>
                <TabsContent value="patient"><PatientTab b={b} all={all} patch={patch} /></TabsContent>
              </Tabs>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Reorder.Item>
  );
}

/* ================= Unified column table ================= */

function ColumnsTable({ b, patch, isAdmin }: { b: BoardState; patch: (p: (b: BoardState) => BoardState) => void; isAdmin: boolean }) {
  const meta = boardMeta(b.id);
  const [q, setQ] = React.useState('');
  const [show, setShow] = React.useState<'all' | 'visible' | 'hidden'>('all');
  const typeOf = (id: string) => meta.columns.find(c => c.id === id)!;
  const filtered = b.columns.filter(c => {
    const m = typeOf(c.id);
    if (show === 'visible' && !c.visible) return false;
    if (show === 'hidden' && c.visible) return false;
    const s = q.toLowerCase();
    return !s || [m.title, m.type, m.id, c.label].join(' ').toLowerCase().includes(s);
  });
  // Subitem columns listed last.
  const rows = [...filtered.filter(c => !typeOf(c.id).subitem), ...filtered.filter(c => typeOf(c.id).subitem)];
  const canDrag = !q && show === 'all';

  const setCol = (id: string, p: Partial<ColCfg>) =>
    patch(x => ({
      ...x,
      columns: x.columns.map(c => {
        if (c.id !== id) return c;
        const next = { ...c, ...p };
        // Hiding a column also clears what only makes sense for visible columns.
        if (p.visible === false) Object.assign(next, { editable: false, sum: false, file: false, searchable: false, exportable: true });
        return next;
      }),
    }));
  const move = (id: string, dir: -1 | 1) =>
    patch(x => {
      const i = x.columns.findIndex(c => c.id === id);
      const j = i + dir;
      if (j < 0 || j >= x.columns.length) return x;
      const cols = [...x.columns];
      [cols[i], cols[j]] = [cols[j], cols[i]];
      return { ...x, columns: cols };
    });
  const vis = b.columns.filter(c => c.visible);
  const ToggleHead = ({ icon: Icon, label, n }: { icon: React.ComponentType<{ className?: string }>; label: string; n?: number }) => (
    <th className="px-1.5 py-2 text-center text-[11px] font-semibold text-slate-600" title={label}>
      <span className="flex flex-col items-center gap-0.5"><Icon className="h-3.5 w-3.5" />{label}{n !== undefined && <span className="tabular font-normal text-muted-foreground">{n}</span>}</span>
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search columns" className="h-8 pl-8 text-sm" />
        </div>
        <div className="inline-flex rounded-md bg-muted p-0.5 text-xs font-medium">
          {(['all', 'visible', 'hidden'] as const).map(v => (
            <button key={v} type="button" onClick={() => setShow(v)} className={cn('rounded px-2 py-1 capitalize', show === v ? 'bg-card shadow-xs' : 'text-muted-foreground')}>{v}</button>
          ))}
        </div>
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" className="h-8" onClick={() => patch(x => ({ ...x, columns: x.columns.map(c => ({ ...c, visible: true })) }))}>Show all</Button>
          <Button size="sm" variant="ghost" className="h-8" onClick={() => patch(x => ({ ...x, columns: x.columns.map(c => (c.id === 'name' ? c : { ...c, visible: false, editable: false, sum: false, file: false, searchable: false })) }))}>Hide all</Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">One row per Monday column. The order here is the order users see; drag the handle or use the arrows. Rename and format apply to visible columns.</p>
      <div className="subtle-scroll overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-slate-50/80">
            <tr className="border-b">
              <th className="w-8" />
              <th className="px-2 py-2 text-left text-xs font-semibold text-slate-600">Column</th>
              <ToggleHead icon={Eye} label="Visible" n={vis.length} />
              <ToggleHead icon={Pencil} label="Editable" n={vis.filter(c => c.editable).length} />
              <ToggleHead icon={Sigma} label="Sum" n={vis.filter(c => c.sum).length} />
              <ToggleHead icon={Paperclip} label="File" n={vis.filter(c => c.file).length} />
              <ToggleHead icon={TextSearch} label="Search" n={vis.filter(c => c.searchable).length} />
              <th className="px-1.5 py-2 text-center text-[11px] font-semibold text-slate-600">Format</th>
              <th className="w-16 px-1.5 py-2 text-right text-[11px] font-semibold text-slate-600">Order</th>
            </tr>
          </thead>
          <Reorder.Group
            as="tbody"
            axis="y"
            values={rows}
            onReorder={next => canDrag && patch(x => ({ ...x, columns: next }))}
          >
            {rows.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-sm text-muted-foreground">No columns match.</td></tr>
            )}
            {rows.map((c, idx) => {
              const m = typeOf(c.id);
              const prevSub = idx > 0 && typeOf(rows[idx - 1].id).subitem;
              return (
                <React.Fragment key={c.id}>
                  {m.subitem && !prevSub && (
                    <tr><td colSpan={9} className="bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Layers className="mr-1 inline h-3 w-3" /> Subitem columns</td></tr>
                  )}
                  <ColumnRow
                    c={c}
                    m={m}
                    canDrag={canDrag}
                    isAdmin={isAdmin}
                    first={b.columns[0].id === c.id}
                    last={b.columns[b.columns.length - 1].id === c.id}
                    set={p => setCol(c.id, p)}
                    move={d => move(c.id, d)}
                  />
                </React.Fragment>
              );
            })}
          </Reorder.Group>
        </table>
      </div>
      <div className="flex flex-wrap gap-4 text-[11px] text-muted-foreground">
        <span>Sum: numbers and mirror columns get a total row; comma-separated values (mirrors, subitems) are added up.</span>
        <span>File: lets users upload to that column (goes straight to Monday.com).</span>
      </div>
    </div>
  );
}

function ColumnRow({ c, m, canDrag, isAdmin, first, last, set, move }: { c: ColCfg; m: SColumn; canDrag: boolean; isAdmin: boolean; first: boolean; last: boolean; set: (p: Partial<ColCfg>) => void; move: (d: -1 | 1) => void }) {
  const controls = useDragControls();
  const canEdit = c.visible && !NOT_EDITABLE.includes(m.type);
  const canSum = c.visible && SUMMABLE.includes(m.type);
  const canFile = c.visible && m.type === 'file';
  const cell = 'px-1.5 py-1.5 text-center';
  const box = (checked: boolean, enabled: boolean, onC: (v: boolean) => void, label: string) =>
    enabled ? <Checkbox checked={checked} onCheckedChange={v => onC(!!v)} aria-label={label} /> : <span className="text-xs text-slate-300" aria-hidden>—</span>;
  return (
    <Reorder.Item as="tr" value={c} dragListener={false} dragControls={controls} className={cn('border-b bg-card last:border-0', !c.visible && 'bg-slate-50/50')}>
      <td className="pl-2">
        <button
          type="button"
          disabled={!canDrag}
          onPointerDown={e => canDrag && controls.start(e)}
          className="cursor-grab touch-none rounded p-0.5 text-muted-foreground hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30"
          aria-label={`Drag ${m.title}`}
          title={canDrag ? 'Drag to reorder' : 'Clear search and filters to drag'}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      </td>
      <td className="px-2 py-1.5">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            {c.visible ? (
              <Input value={c.label} onChange={e => set({ label: e.target.value })} placeholder={m.title} className="h-7 text-sm" aria-label={`Rename ${m.title}`} title={`Rename (default: ${m.title})`} />
            ) : (
              <p className="truncate px-1 text-sm text-slate-500">{m.title}</p>
            )}
            <p className="mt-0.5 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
              {c.visible && c.label && <span className="truncate">was {m.title} ·</span>}
              <span>{m.type.replace('_', ' ')}</span>
              {isAdmin && <span className="font-mono text-[10px] text-slate-400" title={`${m.title} · ID: ${m.id} · ${m.type}`}>{m.id}</span>}
            </p>
          </div>
        </div>
      </td>
      <td className={cell}><Switch checked={c.visible} onCheckedChange={v => set({ visible: v })} aria-label={`Show ${m.title}`} className="scale-90" /></td>
      <td className={cell}>{box(c.editable, canEdit, v => set({ editable: v }), `${m.title} editable`)}</td>
      <td className={cell}>{box(c.sum, canSum, v => set({ sum: v }), `Sum ${m.title}`)}</td>
      <td className={cell}>{box(c.file, canFile, v => set({ file: v }), `${m.title} file upload`)}</td>
      <td className={cell}>{box(c.searchable, c.visible, v => set({ searchable: v }), `${m.title} searchable`)}</td>
      <td className={cell}><FormatPopover compact value={c.format} onChange={format => set({ format })} disabled={!c.visible} /></td>
      <td className="px-1.5 py-1.5 text-right">
        <div className="inline-flex">
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={first} onClick={() => move(-1)} aria-label="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={last} onClick={() => move(1)} aria-label="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
        </div>
      </td>
    </Reorder.Item>
  );
}

/* ================= Row access (security) + cascade ================= */

function AccessTab({ b, all, patch, isAdmin }: { b: BoardState; all: BoardState[]; patch: (p: Partial<BoardState>) => void; isAdmin: boolean }) {
  const meta = boardMeta(b.id);
  const s = b.security;
  const setS = (p: Partial<Security>) => patch({ security: { ...s, ...p } });
  const sum = securitySummary(b);
  const [loadingVals, setLoadingVals] = React.useState(false);
  const [manualId, setManualId] = React.useState(false);
  const emailCols = meta.columns.filter(c => ['text', 'email', 'mirror'].includes(c.type));
  const relCols = meta.columns.filter(c => ['board_relation', 'mirror'].includes(c.type));
  const valueCols = meta.columns.filter(c => !['name', 'subtasks'].includes(c.type));
  const link = LINKED[s.relationColumn];
  const isMirror = meta.columns.find(c => c.id === s.relationColumn)?.type === 'mirror';
  const others = all.filter(x => x.id !== b.id && x.enabled);
  const linkCols = meta.columns.filter(c => c.type === 'board_relation');

  const valuePicker = (colId: string, value: string, onV: (v: string) => void) => {
    const col = meta.columns.find(c => c.id === colId);
    if (loadingVals) return <p className="flex h-8 items-center text-xs text-muted-foreground">Loading values…</p>;
    return col?.labels?.length ? (
      <Select value={value} onValueChange={onV}>
        <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Value" /></SelectTrigger>
        <SelectContent>{col.labels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
      </Select>
    ) : (
      <Input className="h-8 text-xs" value={value} onChange={e => onV(e.target.value)} placeholder="Enter value" />
    );
  };

  return (
    <div className="space-y-4">
      <div className={cn('flex items-start gap-3 rounded-lg p-3 text-sm ring-1 ring-inset', sum.tone === 'ok' ? 'bg-emerald-50 text-emerald-900 ring-emerald-600/20' : sum.tone === 'warn' ? 'bg-amber-50 text-amber-900 ring-amber-600/25' : 'bg-slate-50 text-slate-800 ring-slate-500/15')}>
        {sum.tone === 'ok' ? <Shield className="mt-0.5 h-4 w-4 shrink-0" /> : <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />}
        <div>
          <p className="font-medium">Who sees which rows</p>
          <p className="mt-0.5">{sum.text}</p>
          {b.cascade.from && <p className="mt-1">Also limited to rows linked to what the user can see on {boardMeta(b.cascade.from).name}{b.cascade.via ? ` (via "${meta.columns.find(c => c.id === b.cascade.via)?.title}")` : ''}.</p>}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm font-semibold">Data filtering (security)</p>
          <div className="space-y-1.5">
            <Label className="text-xs">Filter type</Label>
            <Select
              value={s.type}
              onValueChange={v => setS({ type: v as SecType, ...(v === 'match_conditions' && !s.groups.length ? { groups: [{ id: uid('g'), mode: 'any', conditions: [{ id: uid('c'), column: '', op: 'is', value: '' }] }] } : {}) })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No filtering (show all)</SelectItem>
                <SelectItem value="match_user_email">Match user email</SelectItem>
                <SelectItem value="match_item_via_relation">Match item via relation</SelectItem>
                <SelectItem value="match_column_value">Match column value</SelectItem>
                <SelectItem value="match_conditions">Match multiple conditions</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {s.type === 'match_user_email' && (
            <div className="space-y-1.5">
              <Label className="text-xs">Filter column</Label>
              <ColumnSelect columns={emailCols} value={s.column} onChange={column => setS({ column })} placeholder="Choose column" />
              <p className="text-xs text-muted-foreground">Only show rows where this column matches the signed-in user's email.</p>
            </div>
          )}

          {s.type === 'match_column_value' && (
            <div className="space-y-2 rounded-lg bg-amber-50/60 p-3 ring-1 ring-inset ring-amber-600/20">
              <p className="text-xs text-amber-900">Fixed filter: every user with this dashboard sees the same rows.</p>
              <ColumnSelect columns={valueCols} value={s.column} onChange={column => { setS({ column, value: '' }); setLoadingVals(true); setTimeout(() => setLoadingVals(false), 450); }} placeholder="Filter column" />
              {s.column && valuePicker(s.column, s.value, value => setS({ value }))}
              {s.column && <p className="text-xs text-muted-foreground">Only show rows where {meta.columns.find(c => c.id === s.column)?.title} equals this value. For linked items type the exact item name (not case-sensitive).</p>}
            </div>
          )}

          {s.type === 'match_item_via_relation' && (
            <div className="space-y-2 rounded-lg bg-amber-50/60 p-3 ring-1 ring-inset ring-amber-600/20">
              <p className="text-xs text-amber-900">Filter via a linked board: match the user's identity (email or CaseMovers portal ID) in a related board.</p>
              <Label className="text-xs">Relation column</Label>
              <ColumnSelect columns={relCols} value={s.relationColumn} onChange={relationColumn => { setS({ relationColumn, parentRelation: '', matchColumn: '' }); setLoadingVals(true); setTimeout(() => setLoadingVals(false), 450); }} placeholder="Choose relation or mirror column" />
              {s.relationColumn && loadingVals && <p className="text-xs text-muted-foreground">Loading linked board columns…</p>}
              {s.relationColumn && !loadingVals && link && (
                <>
                  {isMirror && link.parent && (
                    <>
                      <Note tone="blue" icon={Link2}>Parent board: <span className="font-medium">{link.parent.board}</span>. The mirror reads from there.</Note>
                      <Label className="text-xs">Relation column on the parent board</Label>
                      <ColumnSelect columns={link.parent.relations} value={s.parentRelation} onChange={parentRelation => setS({ parentRelation })} placeholder="Choose" />
                    </>
                  )}
                  <Note tone="emerald" icon={ArrowRight}>{isMirror ? 'Final' : 'Linked'} board: <span className="font-medium">{link.board}</span></Note>
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">Match column (in {isMirror ? 'final' : 'linked'} board)</Label>
                    <button type="button" className="text-[11px] text-blue-700 hover:underline" onClick={() => setManualId(m => !m)}>{manualId ? 'Pick from list' : 'Type a column ID'}</button>
                  </div>
                  {manualId ? (
                    <Input className="h-8 text-xs" value={s.matchColumn} onChange={e => setS({ matchColumn: e.target.value })} placeholder="Enter column ID" />
                  ) : (
                    <ColumnSelect columns={link.columns} value={s.matchColumn} onChange={matchColumn => setS({ matchColumn })} placeholder="Choose" />
                  )}
                </>
              )}
            </div>
          )}

          {s.type === 'match_conditions' && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Only show rows matching ALL groups below. Inside a group, choose whether any or all conditions must match.</p>
              {s.groups.map((g, gi) => (
                <React.Fragment key={g.id}>
                  {gi > 0 && <p className="text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">and</p>}
                  <div className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2">
                        Match
                        <Select value={g.mode} onValueChange={v => setS({ groups: s.groups.map(x => (x.id === g.id ? { ...x, mode: v as 'any' | 'all' } : x)) })}>
                          <SelectTrigger className="h-7 w-20 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent><SelectItem value="any">Any</SelectItem><SelectItem value="all">All</SelectItem></SelectContent>
                        </Select>
                        of:
                      </span>
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-rose-700" aria-label="Remove group" onClick={() => setS({ groups: s.groups.filter(x => x.id !== g.id) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                    {g.conditions.map(cd => {
                      const setC = (p: Partial<typeof cd>) => setS({ groups: s.groups.map(x => (x.id === g.id ? { ...x, conditions: x.conditions.map(y => (y.id === cd.id ? { ...y, ...p } : y)) } : x)) });
                      const noVal = ['is_empty', 'is_not_empty', 'is_checked', 'is_unchecked'].includes(cd.op);
                      return (
                        <div key={cd.id} className="grid grid-cols-[1fr_110px_1fr_auto] gap-2">
                          <ColumnSelect columns={valueCols} value={cd.column} onChange={column => setC({ column, value: '' })} placeholder="Column" />
                          <Select value={cd.op} onValueChange={v => setC({ op: v as SecOp })}>
                            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>{(Object.keys(SEC_OP_LABEL) as SecOp[]).map(o => <SelectItem key={o} value={o}>{SEC_OP_LABEL[o]}</SelectItem>)}</SelectContent>
                          </Select>
                          {noVal ? <span /> : valuePicker(cd.column, cd.value, value => setC({ value }))}
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-rose-700" aria-label="Remove condition" onClick={() => setS({ groups: s.groups.map(x => (x.id === g.id ? { ...x, conditions: x.conditions.filter(y => y.id !== cd.id) } : x)) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      );
                    })}
                    <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => setS({ groups: s.groups.map(x => (x.id === g.id ? { ...x, conditions: [...x.conditions, { id: uid('c'), column: '', op: 'is', value: '' }] } : x)) })}><Plus className="h-3.5 w-3.5" /> Add condition</Button>
                  </div>
                </React.Fragment>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setS({ groups: [...s.groups, { id: uid('g'), mode: 'any', conditions: [{ id: uid('c'), column: '', op: 'is', value: '' }] }] })}><Plus className="h-3.5 w-3.5" /> Add group (AND)</Button>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-sm font-semibold">Cascading filter (linked data)</p>
          <p className="text-xs text-muted-foreground">Show only rows linked to rows the user can already see on another board{isAdmin ? ', e.g. appointments of the patients this attorney can see' : ''}.</p>
          <div className="space-y-1.5">
            <Label className="text-xs">Cascade from board</Label>
            <Select value={b.cascade.from || '__none'} onValueChange={v => patch({ cascade: { from: v === '__none' ? '' : v, via: '' } })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">No cascading filter</SelectItem>
                {others.map(o => <SelectItem key={o.id} value={o.id}>{o.label || boardMeta(o.id).name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {b.cascade.from && (
            <div className="space-y-1.5">
              <Label className="text-xs">Via link column</Label>
              <ColumnSelect columns={linkCols} value={b.cascade.via} onChange={via => patch({ cascade: { ...b.cascade, via } })} placeholder="Choose link column" />
              <p className="text-xs text-muted-foreground">Select the column that links to the source board.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================= Files ================= */

function FilesTab({ b, patch }: { b: BoardState; patch: (p: Partial<BoardState> | ((b: BoardState) => BoardState)) => void }) {
  const meta = boardMeta(b.id);
  const fileCols = b.columns.filter(c => c.visible && meta.columns.find(m => m.id === c.id)?.type === 'file');
  const statusCols = meta.columns.filter(c => c.type === 'status');
  const title = (id: string) => meta.columns.find(c => c.id === id)?.title || id;
  if (!fileCols.length) return <Note icon={Info}>No visible file columns on this board. Make a file column visible under Columns to set uploads and gates.</Note>;
  const allowed = fileCols.filter(c => c.file);
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 flex items-center gap-2"><p className="text-sm font-semibold">File upload columns</p><Badge variant="neutral">{allowed.length} allowed</Badge></div>
        <div className="flex flex-wrap gap-3">
          {fileCols.map(c => (
            <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <Checkbox checked={c.file} onCheckedChange={v => patch(x => ({ ...x, columns: x.columns.map(y => (y.id === c.id ? { ...y, file: !!v } : y)) }))} />
              <FileUp className="h-3.5 w-3.5 text-muted-foreground" /> {c.label || title(c.id)}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Files are uploaded directly to Monday.com, not stored by CaseMovers.</p>
        {!allowed.length && <div className="mt-2"><Note tone="amber">No file columns selected. Users can only view and download existing files.</Note></div>}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">File visibility gate</p>
        <div className="space-y-2">
          {fileCols.map(c => {
            const g = b.gates[c.id] || { statusCol: '', values: [] };
            const set = (p: Partial<typeof g>) => patch({ gates: { ...b.gates, [c.id]: { ...g, ...p } } });
            const labels = meta.columns.find(m => m.id === g.statusCol)?.labels || [];
            return (
              <div key={c.id} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{c.label || title(c.id)}</span>
                  <span className="text-muted-foreground">only shows when</span>
                  <ColumnSelect columns={statusCols} value={g.statusCol} onChange={statusCol => set({ statusCol, values: [] })} none="No gate (always show)" className="w-48" />
                  {g.statusCol && <span className="text-muted-foreground">is</span>}
                </div>
                {g.statusCol && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {labels.map(l => {
                      const on = g.values.includes(l);
                      return (
                        <button key={l} type="button" onClick={() => set({ values: on ? g.values.filter(x => x !== l) : [...g.values, l] })} className={cn('rounded-full px-2.5 py-0.5 text-xs ring-1 ring-inset', on ? 'bg-blue-600 text-white ring-blue-600' : 'bg-card text-slate-700 ring-border hover:bg-slate-50')}>
                          {l}
                        </button>
                      );
                    })}
                  </div>
                )}
                {g.statusCol && !g.values.length && <div className="mt-2"><Note tone="amber">Select at least one value, otherwise the gate is ignored and files stay visible.</Note></div>}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">On file upload, set status</p>
        {allowed.length === 0 ? (
          <p className="text-xs text-muted-foreground">Allow uploads on a file column first.</p>
        ) : (
          <div className="space-y-2">
            {allowed.map(c => {
              const a = b.uploadActions[c.id] || { statusCol: '', value: '' };
              const set = (p: Partial<typeof a>) => patch({ uploadActions: { ...b.uploadActions, [c.id]: { ...a, ...p } } });
              const labels = meta.columns.find(m => m.id === a.statusCol)?.labels || [];
              return (
                <div key={c.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">On upload to</span> <span className="font-medium">{c.label || title(c.id)}</span><span className="text-muted-foreground">, set</span>
                    <ColumnSelect columns={statusCols} value={a.statusCol} onChange={statusCol => set({ statusCol, value: '' })} none="No action" className="w-44" />
                    {a.statusCol && (
                      <>
                        <span>=</span>
                        {labels.length ? (
                          <Select value={a.value} onValueChange={value => set({ value })}>
                            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue placeholder="Value" /></SelectTrigger>
                            <SelectContent>{labels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                          </Select>
                        ) : (
                          <Input className="h-8 w-44 text-xs" value={a.value} onChange={e => set({ value: e.target.value })} placeholder="Value (e.g. Pending)" />
                        )}
                      </>
                    )}
                  </div>
                  {a.statusCol && !a.value && <div className="mt-2"><Note tone="amber">Select a value, otherwise no status is set on upload.</Note></div>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= Export ================= */

function ExportTab({ b, patch }: { b: BoardState; patch: (p: Partial<BoardState> | ((b: BoardState) => BoardState)) => void }) {
  const meta = boardMeta(b.id);
  const vis = b.columns.filter(c => c.visible);
  const e = b.export;
  const allowedN = vis.filter(c => c.exportable).length;
  if (!vis.length) return <Note icon={Info}>Choose visible columns first.</Note>;
  const setEx = (p: Partial<typeof e>) => patch({ export: { ...e, ...p } });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium"><Download className="h-4 w-4" /> Let users export this board's data <Badge variant={e.enabled ? 'success' : 'neutral'}>{e.enabled ? `${allowedN} of ${vis.length} fields` : 'Off'}</Badge></p>
          {!e.enabled && <p className="text-xs text-muted-foreground">Users see no Export button on this board.</p>}
        </div>
        <Switch checked={e.enabled} onCheckedChange={v => setEx({ enabled: v, formats: v && !e.formats.length ? ['csv', 'xlsx', 'pdf'] : e.formats })} aria-label="Allow export" />
      </div>
      {e.enabled && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium">File types users can choose</p>
              <div className="flex gap-3">
                {(['csv', 'xlsx', 'pdf'] as const).map(f => (
                  <label key={f} className="flex items-center gap-1.5 text-sm">
                    <Checkbox checked={e.formats.includes(f)} onCheckedChange={v => setEx({ formats: v ? [...e.formats, f] : e.formats.filter(x => x !== f) })} />
                    {f === 'xlsx' ? 'Excel' : f.toUpperCase()}
                  </label>
                ))}
              </div>
              {!e.formats.length && <div className="mt-2"><Note tone="amber">Choose at least one file type or users won't see the Export button.</Note></div>}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Rows per export</Label>
              <Input type="number" min={1} max={5000} value={e.maxRows} onChange={x => setEx({ maxRows: x.target.value })} placeholder="5,000 rows" className="w-40 tabular" />
              <p className="text-xs text-muted-foreground">1 to 5,000. Empty uses the default of 5,000.</p>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center gap-3">
              <p className="text-xs font-medium">Fields users can export</p>
              <button type="button" className="text-xs text-blue-700 hover:underline" onClick={() => patch(x => ({ ...x, columns: x.columns.map(c => ({ ...c, exportable: true })) }))}>Allow all</button>
              <button type="button" className="text-xs text-blue-700 hover:underline" onClick={() => patch(x => ({ ...x, columns: x.columns.map(c => (c.visible ? { ...c, exportable: false } : c)) }))}>Block all</button>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {vis.map(c => {
                const m = meta.columns.find(x => x.id === c.id)!;
                return (
                  <label key={c.id} className={cn('flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm', !c.exportable && 'bg-slate-50 text-muted-foreground')}>
                    <Checkbox checked={c.exportable} onCheckedChange={v => patch(x => ({ ...x, columns: x.columns.map(y => (y.id === c.id ? { ...y, exportable: !!v } : y)) }))} />
                    <span className="flex-1 truncate">{c.label || m.title}</span>
                    <Badge variant="neutral" className="px-1.5 py-0 text-[10px] font-normal">{m.type}</Badge>
                  </label>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ================= Patient tab grouping ================= */

function PatientTab({ b, all, patch }: { b: BoardState; all: BoardState[]; patch: (p: Partial<BoardState>) => void }) {
  const candidates = all.filter(x => x.id !== b.id && !x.tabGroup.length);
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {b.tabGroup.length ? 'Merged into:' : 'Shows as its own tab on the patient page (default). Tick one or more boards to merge into:'}
      </p>
      {candidates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No other boards available to merge into.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {candidates.map(x => (
            <label key={x.id} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', b.tabGroup.includes(x.id) && 'border-primary bg-blue-50/50')}>
              <Checkbox checked={b.tabGroup.includes(x.id)} onCheckedChange={v => patch({ tabGroup: v ? [...b.tabGroup, x.id] : b.tabGroup.filter(t => t !== x.id) })} />
              {x.label || boardMeta(x.id).name}
            </label>
          ))}
        </div>
      )}
      <Note icon={Info}>Merging shows this board's rows inside another board's tab. Tick several to show it in more than one tab, e.g. an MRI board under both Patients and Appointments.</Note>
    </div>
  );
}

export const FilterIcon = Filter;
