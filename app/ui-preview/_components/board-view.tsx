'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { Download, RefreshCw, Paperclip, Check, ChevronRight, Radio, FileText, FileSpreadsheet, File as FileIcon, Layers, Upload } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader } from '@/components/layout/page-kit';
import { BOARDS, STATUS_COLORS, boardRows, fmtDate, fmtMoney, type PreviewRole, type Row } from '../_mock/data';
import { P } from '../_mock/nav';
import { liveFetch, useLiveAction } from './live-api';
import { InlineEdit } from './patient/board-tab';
import { FileCell, type PFile } from './patient/file-cell';
import { LabelPill } from './patient/label-pill';
import type { LiveBoard, LiveColumn } from '@/lib/v2/repo/boards';

export function BoardView({ role, slug, live }: { role: PreviewRole; slug: string; live?: LiveBoard }) {
  const router = useRouter();
  const run = useLiveAction();
  const board = live?.board ?? (BOARDS.find(b => b.slug === slug) || BOARDS[0]);
  const [rows, setRows] = React.useState<Row[]>(live?.rows ?? []);
  const [loaded, setLoaded] = React.useState(live ? 1 : 0);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportIds, setExportIds] = React.useState<string[] | null>(null);
  const [exportCols, setExportCols] = React.useState<string[]>([]);
  const [exporting, setExporting] = React.useState(false);
  const [batch, setBatch] = React.useState<Row | null>(null);
  // Live: what may be edited is decided per row by the viewer's dashboard config (row._edit) and re-checked on the server.
  const readOnly = live ? false : role === 'provider';
  const canEdit = (r: Row, colId: string) => !live || (Array.isArray(r._edit) && r._edit.includes(colId));

  React.useEffect(() => { if (live) { setRows(live.rows); setLoaded(1); } }, [live]);

  // Simulate the streamed board load: rows arrive in pages with a progress bar.
  React.useEffect(() => {
    if (live) return;
    const all = boardRows(board.slug);
    setRows([]);
    setLoaded(0);
    let i = 0;
    const t = setInterval(() => {
      i = Math.min(all.length, i + Math.ceil(all.length / 4));
      setRows(all.slice(0, i));
      setLoaded(i / all.length);
      if (i >= all.length) clearInterval(t);
    }, 260);
    return () => clearInterval(t);
  }, [board.slug, live]);
  const loading = loaded < 1;

  const setCell = async (id: string, key: string, value: any) => {
    if (!live) {
      setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: value } : r)));
      toast.success('Saved to Monday.com');
      return;
    }
    const before = rows.find(r => r.id === id)?.[key];
    setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: value } : r)));
    const out = await run(`/boards/${encodeURIComponent(board.slug)}/items/${encodeURIComponent(id)}`, 'PATCH', { values: { [key]: value } }, 'Saved');
    if (!out) setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: before } : r)));
  };
  // Column defs are memoised; always call the latest setCell.
  const setCellRef = React.useRef(setCell);
  setCellRef.current = setCell;
  const save = (id: string, key: string, value: any) => setCellRef.current(id, key, value);

  const openExport = (ids: string[] | null) => {
    setExportIds(ids);
    setExportCols(board.columns.filter(c => !live || c.type !== 'file').map(c => c.id));
    setExportOpen(true);
  };
  const doExport = async () => {
    if (!live) { setExportOpen(false); toast.success('Export ready', { description: 'In the real portal the file downloads now.' }); return; }
    setExporting(true);
    try {
      const r = await liveFetch<{ csv: string; filename: string; count: number }>(`/boards/${encodeURIComponent(board.slug)}/export`, 'POST', { format: 'csv', itemIds: exportIds ?? rows.map(x => x.id), columnIds: exportCols });
      const url = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = r.filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`Exported ${r.count} rows`, { description: 'The export is recorded in the activity log.' });
      setExportOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const columns = React.useMemo<ColumnDef<Row, any>[]>(() => {
    return board.columns.map(c => {
      const base: ColumnDef<Row, any> = { accessorKey: c.id, header: c.title, meta: { title: c.title } };
      if (c.type === 'name') {
        base.cell = ({ row, getValue }) => (
          <span className="flex items-center gap-2 font-medium text-foreground">
            {row.original.subitems && <Layers className="h-3.5 w-3.5 text-muted-foreground" />}
            {getValue()}
          </span>
        );
      } else if (c.type === 'status') {
        base.cell = ({ row, getValue }) =>
          c.editable && !readOnly && canEdit(row.original, c.id) ? (
            <StatusEditor value={getValue() ?? ''} options={live ? live.statusOptions[c.id] || [] : statusOptions(board.slug)} colors={(c as LiveColumn).labels} onChange={v => save(row.original.id, c.id, v)} />
          ) : getValue() ? (
            <LabelPill value={getValue()} color={(c as LiveColumn).labels?.[getValue()]} />
          ) : <span className="text-xs text-muted-foreground">—</span>;
      } else if (c.type === 'date') {
        base.cell = ({ row, getValue }) =>
          live && c.editable && canEdit(row.original, c.id)
            ? <InlineEdit kind="date" value={getValue() ?? ''} display={getValue() ? fmtDate(getValue()) : '—'} onSave={v => save(row.original.id, c.id, v ? v.slice(0, 10) : null)} />
            : <span className="tabular text-slate-700">{getValue() ? fmtDate(getValue()) : '—'}</span>;
        base.sortingFn = 'datetime';
      } else if (c.type === 'numbers') {
        const money = (c as LiveColumn).unit === '$' || /charge|billed|paid|amount|balance/i.test(c.title);
        base.cell = ({ row, getValue }) =>
          live && c.editable && canEdit(row.original, c.id)
            ? <span className="block text-right"><InlineEdit kind="text" value={getValue() == null ? '' : String(getValue())} display={getValue() == null ? '—' : money ? fmtMoney(getValue()) : getValue()} onSave={v => save(row.original.id, c.id, v === '' ? null : Number(v.replace(/[$,\s]/g, '')))} /></span>
            : <span className="block text-right tabular">{getValue() == null ? '—' : money ? fmtMoney(getValue()) : getValue()}</span>;
        base.header = () => <span className="block text-right">{c.title}</span>;
      } else if (c.type === 'file' && live) {
        // Live: real files from item_files (signed S3 URLs); add/delete where the viewer's config allows it.
        base.enableSorting = false;
        base.cell = ({ row, getValue }) => (
          <FileCell
            files={(Array.isArray(getValue()) ? getValue() : []) as PFile[]}
            canManage={Array.isArray(row.original._files) && (row.original._files as string[]).includes(c.id)}
            live={{ itemId: row.original.id, columnId: c.id }}
            onChange={f => setRows(rs => rs.map(r => (r.id === row.original.id ? { ...r, [c.id]: f } : r)))}
          />
        );
      } else if (c.type === 'file') {
        base.cell = ({ getValue }) =>
          getValue() ? (
            <Popover>
              <PopoverTrigger asChild>
                <button onClick={e => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100">
                  <Paperclip className="h-3 w-3" /> {getValue()} file{getValue() > 1 ? 's' : ''}
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-2" onClick={e => e.stopPropagation()}>
                {Array.from({ length: getValue() }).map((_, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                    <FileText className="h-4 w-4 text-rose-600" /> <span className="flex-1 truncate">record_{i + 1}.pdf</span>
                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                ))}
                {!readOnly && <Button size="sm" variant="ghost" className="mt-1 w-full justify-start"><Upload className="h-3.5 w-3.5" /> Add file</Button>}
              </PopoverContent>
            </Popover>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          );
      } else if (c.type === 'checkbox') {
        base.cell = ({ row, getValue }) => (
          <Checkbox checked={!!getValue()} disabled={readOnly || (!!live && !c.editable) || !canEdit(row.original, c.id)} onClick={e => e.stopPropagation()} onCheckedChange={v => save(row.original.id, c.id, !!v)} aria-label={c.title} />
        );
      } else if (live && c.editable && ['text', 'phone', 'email', 'people', 'dropdown', 'name'].includes(c.type)) {
        base.cell = ({ row, getValue }) =>
          canEdit(row.original, c.id)
            ? <InlineEdit kind="text" value={getValue() ?? ''} display={getValue() || '—'} onSave={v => save(row.original.id, c.id, v)} />
            : <span>{getValue() || '—'}</span>;
      } else if (c.type === 'board_relation' && live) {
        // Live: linked items (e.g. a funding batch's appointments) are listed in the row's sheet.
        base.enableSorting = false;
        base.cell = ({ getValue }) => {
          const v = getValue();
          const n = Array.isArray(v) ? v.length : 0;
          return n ? <span className="inline-flex items-center gap-1 text-xs text-slate-600"><Layers className="h-3.5 w-3.5" /> {n} linked</span> : <span className="text-xs text-muted-foreground">—</span>;
        };
      } else if (c.type === 'board_relation') {
        base.cell = ({ row, getValue }) =>
          row.original.patientId ? (
            <Link href={P(role, `/patients/${row.original.patientId}`)} onClick={e => e.stopPropagation()} className="text-blue-700 hover:underline">{getValue()}</Link>
          ) : getValue();
      }
      return base;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.slug, readOnly, role, live]);

  const sumCols = board.columns.filter(c => c.sum);
  // Live funding batch sheet: values come from the board's own columns (first date / numbers / status column).
  const liveBatch = (() => {
    const pick = (t: string) => board.columns.find(c => c.type === t)?.id;
    const d = pick('date'); const n = pick('numbers'); const st = pick('status');
    const amount = batch && n ? Number(batch[n]) : NaN;
    return { date: batch && d ? String(batch[d] || '') : '', amount: Number.isFinite(amount) ? amount : null, status: batch && st ? String(batch[st] || '') : '' };
  })();
  const statusCol = board.columns.find(c => c.type === 'status');
  const kinds = Object.fromEntries(board.columns.map(c => [c.id, c.type === 'date' ? 'date' : c.type === 'numbers' ? 'number' : 'text'])) as any;

  return (
    <div>
      <PageHeader
        title={board.name}
        description={board.description}
        actions={
          <>
            <span className={cn('flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium', loading ? 'bg-blue-50 text-blue-700' : 'bg-emerald-50 text-emerald-700')}>
              <Radio className={cn('h-3.5 w-3.5', loading && 'animate-pulse')} />
              {loading ? `Loading ${Math.round(loaded * 100)}%` : live ? 'Synced copy of Monday.com' : 'Live from Monday.com'}
            </span>
            <Button variant="outline" onClick={() => { if (live) { router.refresh(); toast('Board refreshed'); return; } setLoaded(0); setTimeout(() => setLoaded(1), 700); toast('Board refreshed'); }}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            {board.exportEnabled && (
              <Button variant="outline" onClick={() => openExport(null)} disabled={loading || (!!live && rows.length === 0)} title={loading ? 'Export is available once every row has loaded' : undefined}>
                <Download className="h-4 w-4" /> Export
              </Button>
            )}
          </>
        }
      />

      {loading && (
        <div className="mb-3 h-1 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-secondary-500 transition-[width] duration-300" style={{ width: `${loaded * 100}%` }} />
        </div>
      )}

      {sumCols.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-3">
          <SumTile label="Items" value={rows.length.toLocaleString()} />
          {sumCols.map(c => {
            const total = rows.reduce((s, r) => s + (Number(r[c.id]) || 0), 0);
            return <SumTile key={c.id} label={`Total ${c.title.toLowerCase()}`} value={/charge|billed|paid|amount/i.test(c.title) ? fmtMoney(total) : total.toLocaleString()} />;
          })}
        </div>
      )}

      <DataTable
        data={rows}
        columns={columns}
        getRowId={r => r.id}
        loading={!live && rows.length === 0}
        storageKey={`preview-board-${board.slug}`}
        searchPlaceholder={`Search ${board.name.toLowerCase()}…`}
        facets={statusCol ? [{ columnId: statusCol.id, title: statusCol.title }] : []}
        columnKinds={kinds}
        enableRowSelection={board.exportEnabled}
        bulkActions={rows => (
          <Button size="sm" variant="outline" onClick={() => openExport(rows.map(r => r.id))}><Download className="h-3.5 w-3.5" /> Export {rows.length} selected</Button>
        )}
        onRowClick={r => {
          if (board.rowClick === 'subitems' && r.subitems) setBatch(r);
          else if (r.patientId) router.push(P(role, `/patients/${r.patientId}`));
        }}
        emptyTitle="No items on this board"
        emptyDescription={live ? 'No synced items for your practices on this board yet.' : 'Items you have access to will show up here.'}
      />

      {/* Export */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Export {board.name}</DialogTitle>
            <DialogDescription>Only rows and fields you can see are exported. The export is recorded in the activity log.</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div>
              <Label className="mb-2 block">File type</Label>
              <RadioGroup defaultValue={live ? 'csv' : 'xlsx'} className="grid grid-cols-3 gap-2">
                {[{ v: 'csv', l: 'CSV', i: FileText }, { v: 'xlsx', l: 'Excel', i: FileSpreadsheet }, { v: 'pdf', l: 'PDF', i: FileIcon }].map(o => (
                  <Label key={o.v} htmlFor={`ex-${o.v}`} className={cn('flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-3 text-sm font-medium has-[:checked]:border-secondary-500 has-[:checked]:bg-secondary-50', live && o.v !== 'csv' && 'cursor-not-allowed opacity-50')} title={live && o.v !== 'csv' ? 'Only CSV is available for now' : undefined}>
                    <RadioGroupItem id={`ex-${o.v}`} value={o.v} className="sr-only" disabled={!!live && o.v !== 'csv'} />
                    <o.i className="h-5 w-5 text-slate-600" /> {o.l}
                  </Label>
                ))}
              </RadioGroup>
            </div>
            <div>
              <Label className="mb-2 block">Fields</Label>
              <div className="grid grid-cols-2 gap-2">
                {board.columns.filter(c => !live || c.type !== 'file').map(c => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={exportCols.includes(c.id)} onCheckedChange={v => setExportCols(cs => (v ? [...cs, c.id] : cs.filter(x => x !== c.id)))} /> {c.title}
                  </label>
                ))}
              </div>
            </div>
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Up to 5,000 rows per export. {exportIds ? `${exportIds.length} selected rows` : `${rows.length} rows`} will be exported.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>Cancel</Button>
            <Button onClick={doExport} disabled={exporting || exportCols.length === 0}><Download className="h-4 w-4" /> {exporting ? 'Exporting…' : 'Export'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Row click → subitems (e.g. a funding batch shows its appointments) */}
      <Sheet open={!!batch} onOpenChange={o => !o && setBatch(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{batch?.name}</SheetTitle>
            <SheetDescription>
              {live
                ? [liveBatch.date ? `funded ${fmtDate(liveBatch.date + 'T12:00:00')}` : '', `${batch?.appts ?? 0} appointments`].filter(Boolean).join(' · ')
                : <>{batch?.funder} · funded {batch?.date ? fmtDate(batch.date) : ''} · {batch?.appts} appointments</>}
            </SheetDescription>
          </SheetHeader>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <SumTile label="Batch total" value={live ? (liveBatch.amount != null ? fmtMoney(liveBatch.amount) : '—') : batch ? fmtMoney(batch.amount) : ''} />
            <SumTile label="Status" value={(live ? liveBatch.status : batch?.status) || '—'} />
          </div>
          <p className="mb-2 mt-6 text-sm font-semibold">Appointments in this batch</p>
          <ul className="divide-y rounded-xl border">
            {batch?.subitems?.map(s => (
              <li key={s.id}>
                <Link href={P(role, `/patients/${s.patientId}`)} className="group flex items-center gap-3 px-4 py-3 hover:bg-accent">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.patient}</p>
                    <p className="text-xs text-muted-foreground">{s.name.split(' – ')[0]}{s.date ? ` · ${fmtDate(live && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date + 'T12:00:00' : s.date)}` : ''}</p>
                  </div>
                  <span className="tabular text-sm font-medium">{fmtMoney(s.amount)}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
          {live && batch && (batch.subitems?.length ?? 0) < (batch.appts ?? 0) && (
            <p className="mt-2 text-xs text-muted-foreground">{(batch.appts ?? 0) - (batch.subitems?.length ?? 0)} appointment(s) in this batch are on boards you do not have.</p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Clicking an appointment opens that patient. What a row click opens is set per board in the dashboard settings.</p>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function statusOptions(slug: string) {
  return Object.keys(STATUS_COLORS).filter(s =>
    slug === 'patients' ? ['New lead', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold'].includes(s)
      : slug === 'appointments' ? ['Scheduled', 'Checked in', 'Completed', 'No show', 'Cancelled'].includes(s)
      : slug === 'records-requests' ? ['Requested', 'Sent', 'Received'].includes(s)
      : ['Paid', 'Pending', 'Partial', 'Funded'].includes(s)
  );
}

function StatusEditor({ value, options, colors, onChange }: { value: string; options: string[]; colors?: Record<string, string>; onChange: (v: string) => void }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button onClick={e => e.stopPropagation()} className="rounded-md outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring" title="Change status">
          <LabelPill value={value} color={colors?.[value]} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-52 p-1" onClick={e => e.stopPropagation()}>
        {options.map(o => (
          <button key={o} onClick={() => { onChange(o); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent">
            <LabelPill value={o} color={colors?.[o]} />
            {o === value && <Check className="ml-auto h-4 w-4 text-secondary-600" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function SumTile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-[150px] rounded-lg border bg-card px-4 py-2.5 shadow-xs">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="tabular text-lg font-semibold">{value}</p>
    </div>
  );
}
