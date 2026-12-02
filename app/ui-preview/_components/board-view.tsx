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
import { StatusPill } from './home-views';
import { BOARDS, STATUS_COLORS, boardRows, fmtDate, fmtMoney, type PreviewRole, type Row } from '../_mock/data';
import { P } from '../_mock/nav';

export function BoardView({ role, slug }: { role: PreviewRole; slug: string }) {
  const router = useRouter();
  const board = BOARDS.find(b => b.slug === slug) || BOARDS[0];
  const [rows, setRows] = React.useState<Row[]>([]);
  const [loaded, setLoaded] = React.useState(0);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [batch, setBatch] = React.useState<Row | null>(null);
  const readOnly = role === 'provider';

  // Simulate the streamed board load: rows arrive in pages with a progress bar.
  React.useEffect(() => {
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
  }, [board.slug]);
  const loading = loaded < 1;

  const setCell = (id: string, key: string, value: any) => {
    setRows(rs => rs.map(r => (r.id === id ? { ...r, [key]: value } : r)));
    toast.success('Saved to Monday.com');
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
          c.editable && !readOnly ? (
            <StatusEditor value={getValue()} options={statusOptions(board.slug)} onChange={v => setCell(row.original.id, c.id, v)} />
          ) : (
            <StatusPill value={getValue()} />
          );
      } else if (c.type === 'date') {
        base.cell = ({ getValue }) => <span className="tabular text-slate-700">{getValue() ? fmtDate(getValue()) : '—'}</span>;
        base.sortingFn = 'datetime';
      } else if (c.type === 'numbers') {
        const money = /charge|billed|paid|amount/i.test(c.title);
        base.cell = ({ getValue }) => <span className="block text-right tabular">{money ? fmtMoney(getValue()) : getValue()}</span>;
        base.header = () => <span className="block text-right">{c.title}</span>;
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
          <Checkbox checked={!!getValue()} disabled={readOnly} onClick={e => e.stopPropagation()} onCheckedChange={v => setCell(row.original.id, c.id, !!v)} aria-label={c.title} />
        );
      } else if (c.type === 'board_relation') {
        base.cell = ({ row, getValue }) =>
          row.original.patientId ? (
            <Link href={P(role, `/patients/${row.original.patientId}`)} onClick={e => e.stopPropagation()} className="text-blue-700 hover:underline">{getValue()}</Link>
          ) : getValue();
      }
      return base;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.slug, readOnly, role]);

  const sumCols = board.columns.filter(c => c.sum);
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
              {loading ? `Loading ${Math.round(loaded * 100)}%` : 'Live from Monday.com'}
            </span>
            <Button variant="outline" onClick={() => { setLoaded(0); setTimeout(() => setLoaded(1), 700); toast('Board refreshed'); }}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            {board.exportEnabled && (
              <Button variant="outline" onClick={() => setExportOpen(true)} disabled={loading} title={loading ? 'Export is available once every row has loaded' : undefined}>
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
        loading={rows.length === 0}
        storageKey={`preview-board-${board.slug}`}
        searchPlaceholder={`Search ${board.name.toLowerCase()}…`}
        facets={statusCol ? [{ columnId: statusCol.id, title: statusCol.title }] : []}
        columnKinds={kinds}
        enableRowSelection={board.exportEnabled}
        bulkActions={rows => (
          <Button size="sm" variant="outline" onClick={() => setExportOpen(true)}><Download className="h-3.5 w-3.5" /> Export {rows.length} selected</Button>
        )}
        onRowClick={r => {
          if (board.rowClick === 'subitems' && r.subitems) setBatch(r);
          else if (r.patientId) router.push(P(role, `/patients/${r.patientId}`));
        }}
        emptyTitle="No items on this board"
        emptyDescription="Items you have access to will show up here."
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
              <RadioGroup defaultValue="xlsx" className="grid grid-cols-3 gap-2">
                {[{ v: 'csv', l: 'CSV', i: FileText }, { v: 'xlsx', l: 'Excel', i: FileSpreadsheet }, { v: 'pdf', l: 'PDF', i: FileIcon }].map(o => (
                  <Label key={o.v} htmlFor={`ex-${o.v}`} className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-3 text-sm font-medium has-[:checked]:border-secondary-500 has-[:checked]:bg-secondary-50">
                    <RadioGroupItem id={`ex-${o.v}`} value={o.v} className="sr-only" />
                    <o.i className="h-5 w-5 text-slate-600" /> {o.l}
                  </Label>
                ))}
              </RadioGroup>
            </div>
            <div>
              <Label className="mb-2 block">Fields</Label>
              <div className="grid grid-cols-2 gap-2">
                {board.columns.map(c => (
                  <label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox defaultChecked /> {c.title}</label>
                ))}
              </div>
            </div>
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Up to 5,000 rows per export. {rows.length} rows match your current filters.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>Cancel</Button>
            <Button onClick={() => { setExportOpen(false); toast.success('Export ready', { description: 'In the real portal the file downloads now.' }); }}><Download className="h-4 w-4" /> Export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Row click → subitems (e.g. a funding batch shows its appointments) */}
      <Sheet open={!!batch} onOpenChange={o => !o && setBatch(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{batch?.name}</SheetTitle>
            <SheetDescription>{batch?.funder} · funded {batch?.date ? fmtDate(batch.date) : ''} · {batch?.appts} appointments</SheetDescription>
          </SheetHeader>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <SumTile label="Batch total" value={batch ? fmtMoney(batch.amount) : ''} />
            <SumTile label="Status" value={batch?.status || ''} />
          </div>
          <p className="mb-2 mt-6 text-sm font-semibold">Appointments in this batch</p>
          <ul className="divide-y rounded-xl border">
            {batch?.subitems?.map(s => (
              <li key={s.id}>
                <Link href={P(role, `/patients/${s.patientId}`)} className="group flex items-center gap-3 px-4 py-3 hover:bg-accent">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.patient}</p>
                    <p className="text-xs text-muted-foreground">{s.name.split(' – ')[0]} · {fmtDate(s.date)}</p>
                  </div>
                  <span className="tabular text-sm font-medium">{fmtMoney(s.amount)}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </Link>
              </li>
            ))}
          </ul>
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
          <button key={o} onClick={() => { onChange(o); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent">
            <StatusPill value={o} />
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
