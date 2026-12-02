'use client';

import * as React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Users, Building2, Activity, LayoutDashboard, Briefcase, DollarSign, CalendarCheck, FileClock, ArrowRight, RefreshCw,
  CheckCircle2, AlertTriangle, Clock, Database, FilePlus, LogIn, Download, Pencil, Upload, Settings2, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader, StatCard } from '@/components/layout/page-kit';
import { ChartCard, TrendArea, Bars, Donut, StackedMeter } from './charts';
import {
  BOARDS, CASE_STATUSES, LOGS, PRACTICES, ROLE_BOARDS, ROLE_PERSON, STATUS_COLORS, USERS, boardRows, fmtDate, fmtDateTime, fmtMoney, initials, type PreviewRole,
} from '../_mock/data';
import { P } from '../_mock/nav';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function StatusPill({ value }: { value: string }) {
  return <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', STATUS_COLORS[value] || 'bg-slate-100 text-slate-700 ring-slate-500/20')}>{value}</span>;
}

/* ================= Admin home ================= */

export function AdminHome() {
  const byType = ['Internal', 'External', 'Attorney', 'Company admin', 'Practice admin'].map(t => ({ name: t, value: USERS.filter(u => u.type === t).length }));
  const signins = MONTHS.slice(0, 12).map((m, i) => ({ label: m, signins: 220 + Math.round(Math.sin(i / 2) * 40 + i * 28), failed: 6 + ((i * 7) % 9) }));
  return (
    <div>
      <PageHeader
        title="Good morning, Morgan"
        description="Platform health across every practice. Activity and access are logged for HIPAA."
        actions={
          <>
            <Button variant="outline" asChild><Link href={P('admin', '/logs')}><Activity className="h-4 w-4" /> Activity logs</Link></Button>
            <Button asChild><Link href={P('admin', '/users')}><Users className="h-4 w-4" /> Manage users</Link></Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Practices" value={PRACTICES.length} icon={Building2} tone="teal" hint="1 onboarding" href={P('admin', '/clients')} />
        <StatCard label="Users" value={USERS.length} icon={Users} trend={{ value: 9, label: 'this month' }} spark={[52, 55, 61, 64, 70, 77, 81, 86]} href={P('admin', '/users')} />
        <StatCard label="Active dashboards" value="7" icon={LayoutDashboard} tone="amber" hint="1 inactive" href={P('admin', '/custom-dashboards')} />
        <StatCard label="Sign-ins today" value="143" icon={LogIn} tone="slate" trend={{ value: -3, label: 'vs yesterday' }} spark={[120, 135, 128, 150, 147, 139, 143]} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Sign-ins per month" description="Successful sign-ins across all practices" className="lg:col-span-2">
          <TrendArea data={signins} keys={[{ key: 'signins', name: 'Sign-ins' }]} />
        </ChartCard>
        <ChartCard title="Users by type">
          <Donut data={byType} centerLabel="users" height={170} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border bg-card shadow-surface lg:col-span-2">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <p className="text-[15px] font-semibold">Practices</p>
            <Button variant="ghost" size="sm" asChild><Link href={P('admin', '/clients')}>View all <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
          </div>
          <ul className="divide-y">
            {PRACTICES.map(p => (
              <li key={p.id} className="flex items-center gap-4 px-5 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary-50 text-xs font-semibold text-secondary-700">{initials(p.name)}</span>
                <div className="min-w-0 flex-1">
                  <Link href={P('admin', `/clients/${p.id}/settings`)} className="truncate text-sm font-medium hover:underline">{p.name}</Link>
                  <p className="text-xs text-muted-foreground">{p.city} · {p.users} users · {p.patients} patients</p>
                </div>
                <div className="hidden w-40 sm:block">
                  <div className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>Monday sync</span><span>{p.monday ? 'Connected' : 'Not set up'}</span></div>
                  <div className="h-1.5 rounded-full bg-slate-100"><div className={cn('h-full rounded-full', p.monday ? 'bg-secondary-500' : 'bg-amber-400')} style={{ width: p.monday ? '100%' : '35%' }} /></div>
                </div>
                <Badge variant={p.status === 'Active' ? 'success' : 'warning'}>{p.status}</Badge>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border bg-card shadow-surface">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <p className="text-[15px] font-semibold">System status</p>
            <span className="flex items-center gap-1.5 text-xs text-emerald-700"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> All systems normal</span>
          </div>
          <ul className="space-y-3 px-5 py-4 text-sm">
            {[
              { name: 'Monday.com API', ok: true, note: 'Last sync 4 min ago' },
              { name: 'Scheduled reports', ok: true, note: 'Next run Mon 8:00' },
              { name: 'Email (Brevo)', ok: true, note: '312 sent today' },
              { name: 'SMS (Twilio)', ok: true, note: '48 codes sent today' },
              { name: 'Auto-sync', ok: false, note: 'Summit Chiropractic not connected' },
            ].map(s => (
              <li key={s.name} className="flex items-start gap-2.5">
                {s.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-600" />}
                <div>
                  <p className="font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">{s.note}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t px-5 py-3.5">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Recent activity</p>
            <ul className="space-y-2">
              {LOGS.slice(0, 4).map(l => (
                <li key={l.id} className="flex items-center gap-2 text-xs">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold">{initials(l.user)}</span>
                  <span className="truncate"><span className="font-medium">{l.user}</span> <span className="text-muted-foreground">{l.action.toLowerCase()}</span></span>
                  <span className="ml-auto shrink-0 text-muted-foreground">{fmtDateTime(l.at).split(', ')[1]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================= Stakeholder home (medical / internal / provider / etc.) ================= */

export function RoleHome({ role }: { role: PreviewRole }) {
  const person = ROLE_PERSON[role];
  const first = person.name.replace(/^Dr\.\s*/, '').split(' ')[0];
  const patients = React.useMemo(() => boardRows('patients'), []);
  const appts = React.useMemo(() => boardRows('appointments'), []);
  const billing = React.useMemo(() => boardRows('billing'), []);
  const [drill, setDrill] = React.useState<null | { title: string; rows: any[] }>(null);
  const [editLayout, setEditLayout] = React.useState(false);
  const isGrid = role === 'company-admin' || role === 'non-provider';

  const active = patients.filter(p => !['Settled', 'On hold'].includes(p.status));
  const byStatus = CASE_STATUSES.map(s => ({ name: s, value: patients.filter(p => p.status === s).length })).filter(d => d.value);
  const charges = MONTHS.slice(1, 11).map((m, k) => ({
    label: m,
    billed: appts.filter(a => new Date(a.date).getMonth() === k + 1).reduce((s, a) => s + a.charges, 0),
  }));
  const visitsByType = ['New patient', 'Follow-up', 'Injection', 'MRI review', 'Physical therapy'].map(t => ({ label: t, visits: appts.filter(a => a.type === t).length }));
  const outstanding = billing.reduce((s, b) => s + (b.billed - b.paid), 0);
  const upcoming = appts.filter(a => a.status === 'Scheduled').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  const boards = ROLE_BOARDS[role];

  const metric = (title: string, value: React.ReactNode, rows: any[], icon: any, tone: any, spark?: number[], hint?: string) => (
    <StatCard label={title} value={value} icon={icon} tone={tone} spark={spark} hint={hint ?? 'Click to see the rows'} onClick={() => setDrill({ title, rows })} />
  );

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${first}`}
        description="Here's what's happening with your cases today."
        actions={
          <>
            {isGrid && (
              <Button variant={editLayout ? 'secondary' : 'outline'} onClick={() => setEditLayout(e => !e)}>
                <Settings2 className="h-4 w-4" /> {editLayout ? 'Save layout' : 'Edit layout'}
              </Button>
            )}
            {role !== 'internal' && role !== 'medical' && (
              <Button asChild><Link href={P(role, '/submit-case')}><FilePlus className="h-4 w-4" /> Submit case</Link></Button>
            )}
          </>
        }
      />

      {editLayout && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mb-4 flex items-center justify-between rounded-lg border border-secondary-200 bg-secondary-50 px-4 py-2.5 text-sm text-secondary-800">
          <span>Drag cards to rearrange and pull the corner to resize. Your layout is saved for you only.</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditLayout(false)}>Reset to default</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditLayout(false)}>Cancel</Button>
          </div>
        </motion.div>
      )}

      <div className={cn('mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4', editLayout && '[&>*]:outline-dashed [&>*]:outline-2 [&>*]:outline-offset-2 [&>*]:outline-secondary-300')}>
        {metric('Active cases', active.length, active, Briefcase, 'navy', [88, 92, 95, 101, 99, 104, 108, active.length])}
        {metric('Visits this month', appts.filter(a => new Date(a.date).getMonth() === 10).length, appts.filter(a => new Date(a.date).getMonth() === 10), CalendarCheck, 'teal', [14, 18, 17, 21, 19, 24, 22, 25])}
        {metric('Outstanding balance', fmtMoney(outstanding), billing.filter(b => b.billed > b.paid), DollarSign, 'amber', undefined, 'Billed minus paid')}
        {metric('Records pending', boardRows('records-requests').filter(r => r.status === 'Requested').length, boardRows('records-requests').filter(r => r.status === 'Requested'), FileClock, 'rose')}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Charges by month" description="Sum of appointment charges, 2026" className="lg:col-span-2">
          <TrendArea data={charges} keys={[{ key: 'billed', name: 'Charges' }]} money />
        </ChartCard>
        <ChartCard title="Cases by status" description={`${patients.length} cases`}>
          <Bars data={byStatus.map(d => ({ label: d.name, cases: d.value })).sort((a, b) => b.cases - a.cases)} keys={[{ key: 'cases', name: 'Cases' }]} layout="horizontal" height={240} />
        </ChartCard>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-5">
        <ChartCard title="Visits by type" description="All appointments" className="lg:col-span-2">
          <Bars data={visitsByType} keys={[{ key: 'visits', name: 'Visits' }]} layout="horizontal" height={220} />
        </ChartCard>
        <div className="rounded-xl border bg-card shadow-surface lg:col-span-3">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div>
              <p className="text-[15px] font-semibold">Scheduled appointments</p>
              <p className="text-xs text-muted-foreground">Latest visits with status Scheduled</p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-8 w-8" title="Refresh"><RefreshCw className="h-3.5 w-3.5" /></Button>
              <Button variant="ghost" size="sm" asChild><Link href={P(role, '/boards/appointments')}>Open board <ArrowRight className="h-3.5 w-3.5" /></Link></Button>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-slate-50/80 text-xs text-slate-600">
              <tr><th className="px-5 py-2 text-left font-semibold">Patient</th><th className="px-3 py-2 text-left font-semibold">Visit</th><th className="px-3 py-2 text-left font-semibold">Date</th><th className="px-3 py-2 text-left font-semibold">Provider</th><th className="px-3 py-2" /></tr>
            </thead>
            <tbody>
              {upcoming.map(a => (
                <tr key={a.id} className="border-t border-border/70 hover:bg-blue-50/40">
                  <td className="px-5 py-2.5"><Link href={P(role, `/patients/${a.patientId}`)} className="font-medium hover:underline">{a.patient}</Link></td>
                  <td className="px-3 py-2.5 text-slate-700">{a.type}</td>
                  <td className="px-3 py-2.5 tabular text-muted-foreground">{fmtDate(a.date)}</td>
                  <td className="px-3 py-2.5 text-slate-700">{a.provider}</td>
                  <td className="px-3 py-2.5 text-right"><Button variant="ghost" size="icon" className="h-7 w-7" title="Edit row"><Pencil className="h-3.5 w-3.5" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">Your boards</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {boards.map(slug => {
            const b = BOARDS.find(x => x.slug === slug)!;
            return (
              <Link key={slug} href={P(role, `/boards/${slug}`)} className="group rounded-xl border bg-card p-4 shadow-surface transition-[border-color,box-shadow] hover:border-primary-200 hover:shadow-raised">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><Database className="h-4 w-4" /></span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="mt-3 font-medium">{b.name}</p>
                <p className="text-xs text-muted-foreground">{b.rowCount} items · {b.description}</p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Metric drill-through: rows behind a number */}
      <Dialog open={!!drill} onOpenChange={o => !o && setDrill(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{drill?.title}</DialogTitle>
            <DialogDescription>{drill?.rows.length} rows behind this number. Opening this list is recorded in the activity log.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] overflow-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600">
                <tr><th className="px-3 py-2 text-left font-semibold">Name</th><th className="px-3 py-2 text-left font-semibold">Status</th><th className="px-3 py-2 text-left font-semibold">Date</th><th className="px-3 py-2 text-right font-semibold">Amount</th></tr>
              </thead>
              <tbody>
                {drill?.rows.slice(0, 50).map(r => (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{r.patient || r.name}</td>
                    <td className="px-3 py-2"><StatusPill value={r.status} /></td>
                    <td className="px-3 py-2 tabular text-muted-foreground">{fmtDate(r.doi || r.date || r.sent || r.requested)}</td>
                    <td className="px-3 py-2 text-right tabular">{r.charges !== undefined ? fmtMoney(r.charges) : r.billed !== undefined ? fmtMoney(r.billed - r.paid) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between">
            <Button variant="outline"><Download className="h-4 w-4" /> Export</Button>
            <Button variant="ghost" onClick={() => setDrill(null)}><X className="h-4 w-4" /> Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
