'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import { Archive, Building2, Check, ChevronDown, Eye, Layers, ListFilter, Pencil, Sigma, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DataTable } from '@/components/data-table/data-table';
import { rowMatches, type AdvancedFilterState } from '@/components/data-table/advanced-filter';
import { StatusPill } from '../home-views';
import { fmtDate, fmtMoney, type PreviewColumn, type PreviewRole } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { SAVED_FILTERS, boardFor, type PRow, type RoleCaps, type SavedFilter } from '../../_mock/patient';
import { FileCell, type PFile } from './file-cell';
import { ActiveFilters, QueryBuilder, activeRules, type QBColumn, type QBState } from './query-builder';

const EXTRA_EDITABLE: Record<string, string[]> = {
  patients: ['attorney', 'doi'],
  appointments: ['date', 'type', 'provider'],
  billing: ['sent'],
  'records-requests': ['requested', 'requester'],
  'funding-batches': [],
};
const SEARCHABLE: Record<string, string[]> = {
  patients: ['status', 'doi', 'charges'],
  appointments: ['status', 'type', 'date', 'charges'],
  billing: ['status', 'billed', 'sent'],
  'records-requests': ['status', 'requested'],
  'funding-batches': ['status', 'funder', 'amount'],
};
const DROPDOWNS: Record<string, string[]> = {
  type: ['New patient', 'Follow-up', 'Injection', 'MRI review', 'Physical therapy'],
  provider: ['Dr. Whitfield', 'Dr. Raman', 'Dr. Osei', 'Dr. Lindqvist'],
};

export function statusOptions(slug: string) {
  return slug === 'patients' ? ['New lead', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold']
    : slug === 'appointments' ? ['Scheduled', 'Checked in', 'Completed', 'No show', 'Cancelled']
    : slug === 'records-requests' ? ['Requested', 'Sent', 'Received']
    : ['Paid', 'Pending', 'Partial', 'Funded'];
}
const isMoney = (c: PreviewColumn) => /charge|billed|paid|amount/i.test(c.title);
const fileName = (slug: string, col: string, i: number) =>
  `${slug === 'billing' ? 'bill' : slug === 'records-requests' ? 'records' : col}_${i + 1}.pdf`;

export function BoardTab({ role, caps, slug, initialRows, practice, patientName }: {
  role: PreviewRole; caps: RoleCaps; slug: string; initialRows: PRow[]; practice: string; patientName: string;
}) {
  const board = boardFor(slug);
  const cols = board.columns.filter(c => !(c.type === 'board_relation'));
  const fileCols = cols.filter(c => c.type === 'file');
  const [rows, setRows] = React.useState<PRow[]>(() =>
    initialRows.map(r => {
      const out: PRow = { ...r };
      fileCols.forEach(c => {
        const n = Number(r[c.id]) || 0;
        out[c.id] = Array.from({ length: n }, (_, i) => ({ name: fileName(slug, c.id, i), gated: r._gated?.includes(i) })) as PFile[];
      });
      return out;
    })
  );
  const [saved, setSaved] = React.useState<SavedFilter[]>(SAVED_FILTERS[slug] || []);
  const [qb, setQb] = React.useState<QBState>({ join: 'and', rules: [] });
  const [qbOpen, setQbOpen] = React.useState(false);
  const [editRow, setEditRow] = React.useState<PRow | null>(null);
  const [batch, setBatch] = React.useState<PRow | null>(null);
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});

  // Default saved filter applies once when the tab first opens.
  React.useEffect(() => {
    const def = (SAVED_FILTERS[slug] || []).find(s => s.isDefault);
    if (def) {
      setQb({ join: def.join, rules: def.rules });
      toast.info(`Default filter "${def.name}" applied`, { description: board.name });
    }
  }, [slug, board.name]);

  const canEditRow = (r: PRow) => !caps.readOnly && !r._cross;
  const editableIds = cols.filter(c => c.type !== 'file' && (c.editable || EXTRA_EDITABLE[slug]?.includes(c.id))).map(c => c.id);

  const setCell = React.useCallback((id: string, key: string, value: any) => {
    setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: value } : r)));
    toast.success('Saved (preview)');
  }, []);

  const qbColumns: QBColumn[] = cols
    .filter(c => c.type !== 'file' && (caps.allColumnsSearchable || SEARCHABLE[slug]?.includes(c.id)))
    .map(c => ({
      id: c.id,
      title: c.title,
      kind: c.type === 'date' ? 'date' : c.type === 'numbers' ? 'number' : 'text',
      options: c.type === 'status' ? statusOptions(slug) : DROPDOWNS[c.id],
    }));

  const inPractice = rows.filter(r => practice === 'all' || r._practice === practice);
  const filtered = inPractice.filter(r => rowMatches(id => r[id], qb as AdvancedFilterState));
  const filesIn = (rs: PRow[]) => rs.reduce((s, r) => s + fileCols.reduce((a, c) => a + ((r[c.id] as PFile[]) || []).filter(f => !f.gated).length, 0), 0);

  const columns = React.useMemo<ColumnDef<PRow, any>[]>(() => {
    const defs: ColumnDef<PRow, any>[] = cols.map(c => {
      const editable = editableIds.includes(c.id);
      const base: ColumnDef<PRow, any> = { accessorKey: c.id, header: c.title, meta: { title: c.title }, enableSorting: caps.columnSortFilter };
      if (c.type === 'name') {
        base.cell = ({ row, getValue }) => (
          <span className="flex items-center gap-2 font-medium text-foreground">
            {row.original.subitems && <Layers className="h-3.5 w-3.5 text-muted-foreground" />}
            {getValue()}
            {row.original._cross && !caps.grouped && (
              <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 ring-1 ring-inset ring-violet-600/20" title="From another practice; read-only here">{row.original._practice}</span>
            )}
          </span>
        );
      } else if (c.type === 'status') {
        base.cell = ({ row, getValue }) =>
          editable && canEditRow(row.original) ? (
            <StatusEditor value={getValue()} options={statusOptions(slug)} onChange={v => setCell(row.original.id, c.id, v)} />
          ) : <StatusPill value={getValue()} />;
      } else if (c.type === 'date') {
        base.sortingFn = 'datetime';
        base.cell = ({ row, getValue }) =>
          editable && canEditRow(row.original)
            ? <InlineEdit kind="date" value={getValue()} display={getValue() ? fmtDate(getValue()) : '—'} onSave={v => setCell(row.original.id, c.id, v)} />
            : <span className="tabular text-slate-700">{getValue() ? fmtDate(getValue()) : '—'}</span>;
      } else if (c.type === 'numbers') {
        base.header = () => <span className="block text-right">{c.title}</span>;
        base.cell = ({ getValue }) => <span className="block text-right tabular">{isMoney(c) ? fmtMoney(getValue()) : getValue()}</span>;
      } else if (c.type === 'file') {
        base.enableSorting = false;
        base.cell = ({ row, getValue }) => (
          <FileCell files={(getValue() as PFile[]) || []} canManage={canEditRow(row.original)} onChange={f => setRows(rs => rs.map(r => (r.id === row.original.id ? { ...r, [c.id]: f } : r)))} />
        );
      } else if (c.type === 'checkbox') {
        base.cell = ({ row, getValue }) => (
          <Checkbox checked={!!getValue()} disabled={!editable || !canEditRow(row.original)} onClick={e => e.stopPropagation()} onCheckedChange={v => setCell(row.original.id, c.id, !!v)} aria-label={c.title} />
        );
      } else if (editable) {
        base.cell = ({ row, getValue }) =>
          canEditRow(row.original)
            ? <InlineEdit kind={DROPDOWNS[c.id] ? 'select' : 'text'} options={DROPDOWNS[c.id]} value={getValue() ?? ''} display={getValue() || '—'} onSave={v => setCell(row.original.id, c.id, v)} />
            : <span>{getValue() || '—'}</span>;
      }
      return base;
    });
    if (!caps.readOnly && editableIds.length) {
      defs.push({
        id: 'actions',
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        enableHiding: false,
        meta: { filterable: false },
        cell: ({ row }) =>
          row.original._cross ? <span className="text-xs text-muted-foreground" title="Rows from another practice are read-only">—</span> : (
            <Button variant="ghost" size="sm" className="h-7" onClick={e => { e.stopPropagation(); setEditRow(row.original); }}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
          ),
      });
    }
    return defs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, caps, setCell]);

  const facets = caps.columnSortFilter
    ? cols.filter(c => ['status', 'dropdown', 'people', 'text'].includes(c.type)).map(c => ({ columnId: c.id, title: c.title }))
    : [];

  const groups = caps.grouped && practice === 'all'
    ? Array.from(new Set(filtered.map(r => r._practice))).map(p => ({ practice: p, rows: filtered.filter(r => r._practice === p) }))
    : [{ practice: '', rows: filtered }];

  const table = (data: PRow[], key: string) => (
    <DataTable
      key={key}
      data={data}
      columns={columns}
      getRowId={r => r.id}
      storageKey={`preview-patient-${slug}`}
      searchPlaceholder={caps.readOnly || role === 'non-provider' ? 'Search items…' : 'Search by name…'}
      searchColumns={['name']}
      facets={facets}
      enableAdvancedFilter={false}
      enableRowSelection={fileCols.length > 0}
      initialPageSize={25}
      bulkActions={sel => (
        <Button size="sm" variant="outline" disabled={filesIn(sel) === 0} onClick={() => toast.success(`Downloading ${filesIn(sel)} files as a ZIP (preview)`)}>
          <Archive className="h-3.5 w-3.5" /> Download files ({filesIn(sel)})
        </Button>
      )}
      onRowClick={slug === 'funding-batches' ? r => setBatch(r) : undefined}
      rowClassName={r => (r._cross ? 'bg-violet-50/30' : undefined)}
      emptyTitle={activeRules(qb).length ? 'No items match your search criteria' : `No ${board.name.toLowerCase()} found for this patient`}
      emptyDescription={activeRules(qb).length ? 'Try removing a filter.' : 'Items linked to this case will show up here.'}
    />
  );

  const sumCols = cols.filter(c => c.sum);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-muted-foreground">
          Showing <span className="tabular font-medium text-foreground">{filtered.length}</span> of <span className="tabular">{inPractice.length}</span> items
        </p>
        {caps.readOnly && <Badge variant="neutral"><Eye className="mr-1 h-3 w-3" /> View only</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          {qbColumns.length > 0 && (
            <Button variant={activeRules(qb).length ? 'secondary' : 'outline'} size="sm" onClick={() => setQbOpen(o => !o)}>
              <ListFilter className="h-3.5 w-3.5" /> Advanced search
              {activeRules(qb).length > 0 && <span className="ml-1 rounded-full bg-card px-1.5 text-[11px] tabular text-foreground">{activeRules(qb).length}</span>}
            </Button>
          )}
          {fileCols.length > 0 && (
            <Button variant="outline" size="sm" disabled={filesIn(filtered) === 0} onClick={() => toast.success(`Downloading ${filesIn(filtered)} files as a ZIP (preview)`)}>
              <Archive className="h-3.5 w-3.5" /> Download all files ({filesIn(filtered)})
            </Button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {qbOpen && (
          <QueryBuilder
            key={JSON.stringify(qb.rules.map(r => r.id))}
            columns={qbColumns}
            value={qb}
            onApply={s => { setQb(s); setQbOpen(false); }}
            onClose={() => setQbOpen(false)}
            saved={saved}
            onSavedChange={setSaved}
          />
        )}
      </AnimatePresence>
      <ActiveFilters columns={qbColumns} value={qb} onChange={setQb} onEdit={() => setQbOpen(true)} />

      {groups.length > 1 ? (
        groups.map(g => (
          <div key={g.practice} className="rounded-xl border bg-card/50">
            <button
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium"
              onClick={() => setCollapsed(c => ({ ...c, [g.practice]: !c[g.practice] }))}
              aria-expanded={!collapsed[g.practice]}
            >
              <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', collapsed[g.practice] && '-rotate-90')} />
              <Building2 className="h-4 w-4 text-slate-500" /> {g.practice}
              <Badge variant="neutral" className="tabular">{g.rows.length}</Badge>
              {g.rows[0]?._cross && <span className="text-xs font-normal text-muted-foreground">Read-only, shared by another practice</span>}
            </button>
            <AnimatePresence initial={false}>
              {!collapsed[g.practice] && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-3 pb-3">
                  {table(g.rows, g.practice)}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))
      ) : (
        table(filtered, 'all')
      )}

      {sumCols.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border bg-slate-50/80 px-4 py-2 text-sm">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><Sigma className="h-3.5 w-3.5" /> Sum of {filtered.length} rows</span>
          {sumCols.map(c => {
            const total = filtered.reduce((s, r) => s + (Number(r[c.id]) || 0), 0);
            return (
              <span key={c.id} className="text-slate-600">
                {c.title} <span className="tabular font-semibold text-foreground">{isMoney(c) ? fmtMoney(total) : total.toLocaleString()}</span>
              </span>
            );
          })}
        </div>
      )}

      <EditItemDialog
        row={editRow}
        columns={cols.filter(c => editableIds.includes(c.id) && (caps.editTypes === 'full' || !['numbers', 'email', 'phone'].includes(c.type)))}
        slug={slug}
        reduced={caps.editTypes === 'reduced'}
        onClose={() => setEditRow(null)}
        onSave={patch => {
          setRows(rs => rs.map(r => (r.id === editRow?.id ? { ...r, ...patch } : r)));
          setEditRow(null);
          toast.success('Saved (preview)');
        }}
      />

      <Sheet open={!!batch} onOpenChange={o => !o && setBatch(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{batch?.name}</SheetTitle>
            <SheetDescription>{batch?.funder} · {batch?.appts} appointments · {batch ? fmtMoney(batch.amount) : ''}</SheetDescription>
          </SheetHeader>
          <ul className="mt-5 divide-y rounded-xl border">
            {batch?.subitems?.map(s => {
              const mine = s.patient === patientName;
              return (
                <li key={s.id}>
                  <Link href={P(role, `/patients/${s.patientId}`)} className={cn('group flex items-center gap-3 px-4 py-3 hover:bg-accent', mine && 'bg-secondary-50/60')}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.patient} {mine && <Badge variant="brand" className="ml-1">This patient</Badge>}</p>
                      <p className="text-xs text-muted-foreground">{String(s.name).split(' – ')[0]} · {fmtDate(s.date)}</p>
                    </div>
                    <span className="tabular text-sm font-medium">{fmtMoney(s.amount)}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function StatusEditor({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button onClick={e => e.stopPropagation()} className="rounded-md outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring" title="Change status">
          <StatusPill value={value} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-1" onClick={e => e.stopPropagation()}>
        {options.map(o => (
          <button key={o} onClick={() => { if (o !== value) onChange(o); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent">
            <StatusPill value={o} />
            {o === value && <Check className="ml-auto h-4 w-4 text-secondary-600" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/* Click to edit; Enter saves, Esc cancels. */
export function InlineEdit({ kind, value, display, options, onSave }: { kind: 'text' | 'date' | 'select'; value: string; display: React.ReactNode; options?: string[]; onSave: (v: string) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const start = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(kind === 'date' && value ? String(value).slice(0, 10) : String(value ?? ''));
    setEditing(true);
  };
  const commit = () => {
    setEditing(false);
    const v = kind === 'date' && draft ? new Date(draft + 'T12:00:00').toISOString() : draft;
    if (draft !== (kind === 'date' ? String(value).slice(0, 10) : String(value ?? ''))) onSave(v);
  };
  if (editing && kind === 'select') {
    return (
      <Select defaultOpen value={draft} onValueChange={v => { setEditing(false); if (v !== value) onSave(v); }} onOpenChange={o => !o && setEditing(false)}>
        <SelectTrigger className="h-7 w-40" onClick={e => e.stopPropagation()}><SelectValue /></SelectTrigger>
        <SelectContent>{options?.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
      </Select>
    );
  }
  if (editing) {
    return (
      <Input
        autoFocus
        type={kind === 'date' ? 'date' : 'text'}
        value={draft}
        className="h-7 w-40"
        onClick={e => e.stopPropagation()}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
      />
    );
  }
  return (
    <button onClick={start} className="group/ie -mx-1 inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-blue-50/70" title="Click to edit">
      <span className={cn(kind === 'date' && 'tabular', 'text-slate-700')}>{display}</span>
      <Pencil className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover/ie:opacity-100" />
    </button>
  );
}

function EditItemDialog({ row, columns, slug, reduced, onClose, onSave }: {
  row: PRow | null; columns: PreviewColumn[]; slug: string; reduced: boolean; onClose: () => void; onSave: (patch: Record<string, any>) => void;
}) {
  const [vals, setVals] = React.useState<Record<string, any>>({});
  React.useEffect(() => { if (row) setVals(Object.fromEntries(columns.map(c => [c.id, row[c.id]]))); }, [row]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: any) => setVals(s => ({ ...s, [k]: v }));
  return (
    <Dialog open={!!row} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription>{row?.name}. Changes are written to Monday.com.</DialogDescription>
        </DialogHeader>
        {columns.length === 0 ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">No editable fields configured for this board.</p>
        ) : (
          <div className="space-y-4">
            {columns.map(c => (
              <div key={c.id} className="space-y-1.5">
                <Label className="flex items-center gap-2">{c.title} <Badge variant="neutral" className="h-5 px-1.5 text-[10px] font-normal">{c.type}</Badge></Label>
                {c.type === 'status' ? (
                  <Select value={vals[c.id] ?? ''} onValueChange={v => set(c.id, v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{statusOptions(slug).map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                ) : c.type === 'checkbox' ? (
                  <Select value={vals[c.id] ? 'yes' : 'no'} onValueChange={v => set(c.id, v === 'yes')}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="yes">Yes</SelectItem><SelectItem value="no">No</SelectItem></SelectContent>
                  </Select>
                ) : c.type === 'date' ? (
                  <Input type="date" value={vals[c.id] ? String(vals[c.id]).slice(0, 10) : ''} onChange={e => set(c.id, e.target.value ? new Date(e.target.value + 'T12:00:00').toISOString() : '')} />
                ) : DROPDOWNS[c.id] ? (
                  <Select value={vals[c.id] ?? ''} onValueChange={v => set(c.id, v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{DROPDOWNS[c.id].map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                ) : c.type === 'numbers' ? (
                  <Input type="number" value={vals[c.id] ?? ''} onChange={e => set(c.id, Number(e.target.value))} />
                ) : !reduced && String(vals[c.id] ?? '').length > 50 ? (
                  <Textarea value={vals[c.id] ?? ''} onChange={e => set(c.id, e.target.value)} />
                ) : (
                  <Input value={vals[c.id] ?? ''} onChange={e => set(c.id, e.target.value)} />
                )}
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={columns.length === 0} onClick={() => onSave(vals)}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
