'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { Building2, ClipboardCheck, ClipboardList, MessageSquareText, Settings2, Copy, MoreHorizontal, MessageSquareOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { DataTable } from '@/components/data-table/data-table';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { COMMON_LANGUAGES } from '@/types/intake';
import { ChartCard, TrendArea, Bars } from '../charts';
import { INTAKE_FORMS, PRACTICES, fmtDate, seeded } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { defaultIntakePages } from '../../_mock/setup';
import { useLiveAction } from '../live-api';
import type { LiveIntakeList } from '@/lib/v2/repo/intake';

interface Row {
  id: string;
  name: string;
  email: string;
  status: 'Custom form' | 'Default form';
  languages: string[];
  questions: number;
  submissions: number;
  completion: number;
  sms: boolean;
  updated: string | null;
}

const WEEKS = ['Sep 22', 'Sep 29', 'Oct 6', 'Oct 13', 'Oct 20', 'Oct 27', 'Nov 3', 'Nov 10', 'Nov 17', 'Nov 24'];

export function IntakeFormsList({ live }: { live?: LiveIntakeList }) {
  const router = useRouter();
  const run = useLiveAction();
  const [rows, setRows] = React.useState<Row[]>(() => live ? live.rows : 
    PRACTICES.map(p => {
      const f = INTAKE_FORMS.find(x => x.practiceId === p.id);
      return {
        id: p.id,
        name: p.name,
        email: `frontdesk@${p.name.toLowerCase().split(' ')[0]}.example`,
        status: f ? 'Custom form' : 'Default form',
        languages: f ? COMMON_LANGUAGES.map(l => l.code) : ['en', 'es'],
        questions: f?.questions ?? 14,
        submissions: f?.submissions30d ?? 3,
        completion: f?.completion ?? 0.5,
        sms: f?.sms ?? false,
        updated: f?.updated ?? null,
      };
    })
  );
  React.useEffect(() => { if (live) setRows(live.rows); }, [live]);
  const [tile, setTile] = React.useState<'all' | 'custom' | 'default' | 'sms'>('all');
  const [copyTo, setCopyTo] = React.useState<Row | null>(null);
  const [copyFrom, setCopyFrom] = React.useState('');

  const setSms = async (ids: string[], on: boolean) => {
    if (live) {
      if (!ids.length) return;
      await run(`/intake/${encodeURIComponent(ids[0])}`, 'PATCH', { sms: on, clientIds: ids },
        ids.length === 1 ? `Intake SMS ${on ? 'enabled' : 'disabled'} for this practice` : `Intake SMS ${on ? 'enabled' : 'disabled'} for ${ids.length} practices`);
      return;
    }
    setRows(rs => rs.map(r => (ids.includes(r.id) ? { ...r, sms: on } : r)));
    toast.success(ids.length === 1 ? `Intake SMS ${on ? 'enabled' : 'disabled'} for this practice` : `Intake SMS ${on ? 'enabled' : 'disabled'} for ${ids.length} practices`);
  };

  const shown = rows.filter(r => tile === 'all' || (tile === 'custom' ? r.status === 'Custom form' : tile === 'default' ? r.status === 'Default form' : r.sms));

  const trend = live ? live.weeks.map((w, i) => {
    const o: any = { label: w };
    rows.filter(r => r.status === 'Custom form').forEach(r => { o[r.id] = live.weekly[r.id]?.[i] ?? 0; });
    return o;
  }) : WEEKS.map((w, i) => {
    const o: any = { label: w };
    rows.filter(r => r.status === 'Custom form').forEach((r, k) => { o[r.id] = Math.round((r.submissions / 4) * (0.7 + seeded(i * 7 + k * 13) * 0.6)); });
    return o;
  });

  const cols: ColumnDef<Row, any>[] = [
    {
      accessorKey: 'name', header: 'Practice', meta: { title: 'Practice' },
      cell: ({ row }) => (
        <div className="min-w-[180px]">
          <p className="font-medium">{row.original.name}</p>
          <p className="text-xs text-muted-foreground">{row.original.email}</p>
        </div>
      ),
    },
    { accessorKey: 'status', header: 'Form', cell: ({ getValue }) => <Badge variant={getValue() === 'Custom form' ? 'brand' : 'neutral'}>{getValue()}</Badge> },
    {
      id: 'languages', accessorFn: r => r.languages.length, header: 'Languages',
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-1">
          {row.original.languages.slice(0, 3).map(c => <Badge key={c} variant="outline" className="px-1.5 py-0 text-[10px] font-normal">{COMMON_LANGUAGES.find(l => l.code === c)?.name}</Badge>)}
          {row.original.languages.length > 3 && <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal tabular">+{row.original.languages.length - 3}</Badge>}
        </div>
      ),
    },
    { accessorKey: 'submissions', header: 'Submissions (30 days)', cell: ({ getValue }) => <span className="tabular">{getValue()}</span> },
    {
      accessorKey: 'completion', header: 'Completion rate',
      cell: ({ getValue }) => {
        const v = getValue() as number;
        return (
          <div className="flex w-32 items-center gap-2">
            <div className="h-1.5 flex-1 rounded-full bg-slate-100"><div className={cn('h-full rounded-full', v >= 0.75 ? 'bg-secondary-500' : v >= 0.6 ? 'bg-amber-400' : 'bg-rose-400')} style={{ width: `${v * 100}%` }} /></div>
            <span className="w-9 text-right text-xs tabular">{Math.round(v * 100)}%</span>
          </div>
        );
      },
    },
    {
      id: 'sms', accessorFn: r => (r.sms ? 'On' : 'Off'), header: 'Intake SMS',
      cell: ({ row }) => (
        <label className="flex items-center gap-2 text-xs" onClick={e => e.stopPropagation()}>
          <Switch checked={row.original.sms} onCheckedChange={v => setSms([row.original.id], v)} aria-label={`Intake SMS for ${row.original.name}`} />
          {row.original.sms ? 'On' : 'Off'}
        </label>
      ),
    },
    { id: 'updated', accessorFn: r => r.updated || '', header: 'Last updated', cell: ({ row }) => <span className="tabular text-muted-foreground">{row.original.updated ? fmtDate(row.original.updated) : 'Never'}</span> },
    {
      id: 'actions', enableSorting: false, enableHiding: false, header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end gap-1" onClick={e => e.stopPropagation()}>
          <Button size="sm" variant="outline" asChild><Link href={P('admin', `/intake-forms/${row.original.id}`)}><Settings2 className="h-3.5 w-3.5" /> Configure</Link></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-8 w-8" aria-label="More actions"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setCopyTo(row.original); setCopyFrom(''); }}><Copy className="mr-2 h-4 w-4" /> Copy form from another practice</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title="Intake forms" description="The form patients fill in before their first visit, per practice. Click a practice to edit its form." />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {([
          ['all', 'Practices', rows.length, Building2, 'navy'],
          ['custom', 'Custom forms', rows.filter(r => r.status === 'Custom form').length, ClipboardCheck, 'teal'],
          ['default', 'Using default', rows.filter(r => r.status === 'Default form').length, ClipboardList, 'slate'],
          ['sms', 'SMS enabled', rows.filter(r => r.sms).length, MessageSquareText, 'amber'],
        ] as const).map(([id, label, v, icon, tone]) => (
          <div key={id} className={cn('rounded-xl', tile === id && 'ring-2 ring-secondary-400 ring-offset-2')}>
            <StatCard label={label} value={v} icon={icon} tone={tone} hint={tile === id ? 'Showing these below' : 'Click to filter'} onClick={() => setTile(tile === id ? 'all' : id)} />
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-5">
        <ChartCard title="Submissions per week" description="Completed intake forms, last 10 weeks" className="lg:col-span-3">
          <TrendArea data={trend} keys={rows.filter(r => r.status === 'Custom form').map(r => ({ key: r.id, name: r.name }))} height={220} />
        </ChartCard>
        <ChartCard title="Completion rate" description="Started forms that were finished, last 30 days" className="lg:col-span-2">
          <Bars data={rows.map(r => ({ label: r.name.split(' ')[0], rate: Math.round(r.completion * 100) }))} keys={[{ key: 'rate', name: 'Completion %' }]} layout="horizontal" height={220} />
        </ChartCard>
      </div>

      <div className="rounded-xl border bg-card p-4 shadow-surface">
        <DataTable
          data={shown}
          columns={cols}
          getRowId={r => r.id}
          searchPlaceholder="Search practices…"
          facets={[{ columnId: 'status', title: 'Form' }, { columnId: 'sms', title: 'Intake SMS' }]}
          enableRowSelection
          bulkActions={(sel, clear) => (
            <>
              <Button size="sm" variant="outline" onClick={() => { setSms(sel.map(r => r.id), true); clear(); }}><MessageSquareText className="h-3.5 w-3.5" /> Turn SMS on</Button>
              <Button size="sm" variant="outline" onClick={() => { setSms(sel.map(r => r.id), false); clear(); }}><MessageSquareOff className="h-3.5 w-3.5" /> Turn SMS off</Button>
            </>
          )}
          onRowClick={r => router.push(P('admin', `/intake-forms/${r.id}`))}
          storageKey="preview-intake-list"
          initialPageSize={10}
          emptyTitle="No practices found"
          emptyDescription="No practice matches your search."
        />
      </div>

      <Dialog open={!!copyTo} onOpenChange={o => !o && setCopyTo(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Copy a form to {copyTo?.name}</DialogTitle>
            <DialogDescription>Replaces this practice&apos;s pages and questions with a copy. Its SMS setting stays as it is.</DialogDescription>
          </DialogHeader>
          <Select value={copyFrom} onValueChange={setCopyFrom}>
            <SelectTrigger><SelectValue placeholder="Copy from…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="default">The default form</SelectItem>
              {rows.filter(r => r.id !== copyTo?.id && r.status === 'Custom form').map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCopyTo(null)}>Cancel</Button>
            <Button disabled={!copyFrom} onClick={async () => {
              if (live) {
                const to = copyTo!;
                const body = copyFrom === 'default'
                  ? { form: { formName: 'New patient intake', active: true, defaultLanguage: 'en', languages: ['en', 'es'], pages: defaultIntakePages(0) } }
                  : { copyFrom };
                const ok = await run(`/intake/${encodeURIComponent(to.id)}`, 'PUT', body, `Form copied to ${to.name}.`);
                if (ok) setCopyTo(null);
                return;
              }
              const src = rows.find(r => r.id === copyFrom);
              setRows(rs => rs.map(r => (r.id === copyTo!.id ? { ...r, status: 'Custom form', questions: src?.questions ?? 14, languages: src?.languages ?? r.languages, updated: '2026-12-02' } : r)));
              toast.success('Saved (preview)', { description: `Form copied to ${copyTo!.name}.` });
              setCopyTo(null);
            }}>Copy form</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
