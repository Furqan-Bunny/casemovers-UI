'use client';

import * as React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Info, ShieldCheck, Timer, UserRound, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader, Section, SectionNav } from '@/components/layout/page-kit';
import { ROLE_PERSON, type PreviewRole } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Field, useConfirm, maskPhone } from './shared';
import { NotificationsSection, PasswordSection, useFakeSave, useTwoFactor } from './account-security';

import { Loader } from '@/components/ui/loader';
import { usePerson } from '../viewer';
import { useLiveAction } from '../live-api';
import type { AccountData, CompanyInfo, PracticeSettings } from '@/lib/v2/repo/account';
import type { SecurityPolicy, SecurityPolicyData } from '@/lib/v2/repo/settings';
import { fmtDateTime } from '../../_mock/data';
type PF = { key: string; label: string; editable?: boolean; required?: boolean; placeholder?: string; type?: string };

const TITLES: Record<PreviewRole, { title: string; description: string }> = {
  admin: { title: 'System settings', description: 'Manage system configuration and administrator preferences.' },
  medical: { title: 'Settings', description: 'Your account, your practice and how you are notified.' },
  internal: { title: 'Settings', description: 'Manage your account preferences and security settings.' },
  provider: { title: 'Settings', description: 'Manage your account preferences and security settings.' },
  'non-provider': { title: 'Settings', description: 'Manage your account preferences and security settings.' },
  attorney: { title: 'Settings', description: 'Manage your account preferences and security settings.' },
  'company-admin': { title: 'Company settings', description: 'Your account, your company and how you are notified.' },
};

const PROFILE_FIELDS: Record<PreviewRole, { fields: PF[]; values: Record<string, string>; readOnly?: boolean }> = {
  admin: {
    fields: [
      { key: 'name', label: 'Full name', editable: true, required: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone number', editable: true, placeholder: '+1 (555) 000-0000', type: 'tel' },
      { key: 'role', label: 'Administrator role' },
    ],
    values: { phone: '+1 (404) 555-0134', role: 'System administrator' },
  },
  medical: {
    fields: [
      { key: 'name', label: 'Full name', editable: true, required: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone number', editable: true, type: 'tel' },
      { key: 'org', label: 'Organization' },
    ],
    values: { phone: '+1 (404) 555-0190', org: 'Northside Spine & Pain' },
  },
  internal: {
    fields: [
      { key: 'name', label: 'Full name', editable: true, required: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone number', editable: true, type: 'tel' },
      { key: 'org', label: 'Organization' },
      { key: 'role', label: 'Role' },
    ],
    values: { phone: '+1 (404) 555-0147', org: 'Northside Spine & Pain', role: 'Non-provider' },
  },
  provider: {
    readOnly: true,
    fields: [{ key: 'name', label: 'Full name' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone number' }, { key: 'org', label: 'Practice' }],
    values: { phone: '+1 (312) 555-0122', org: 'Lakeview Orthopedics' },
  },
  'non-provider': {
    readOnly: true,
    fields: [{ key: 'name', label: 'Full name' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone number' }, { key: 'org', label: 'Practice' }],
    values: { phone: '+1 (813) 555-0177', org: 'Harbor Pain Clinic' },
  },
  attorney: {
    fields: [
      { key: 'name', label: 'Full name', editable: true, required: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone number', editable: true, type: 'tel' },
      { key: 'org', label: 'Organization' },
      { key: 'role', label: 'Professional role' },
    ],
    values: { phone: '+1 (404) 555-0111', org: 'Mercer & Associates', role: 'Attorney / lawyer' },
  },
  'company-admin': {
    fields: [
      { key: 'name', label: 'Full name', editable: true, required: true },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone number', editable: true, type: 'tel' },
      { key: 'org', label: 'Company name' },
      { key: 'role', label: 'Role' },
    ],
    values: { phone: '+1 (813) 555-0102', org: 'Harbor Legal Group', role: 'Company administrator' },
  },
};

function ProfileFormSection({ role, readOnlyOverride, live }: { role: PreviewRole; readOnlyOverride?: boolean; live?: AccountData }) {
  const cfg = PROFILE_FIELDS[role];
  const person = usePerson(role);
  const readOnly = live ? live.profile.readOnly : readOnlyOverride ?? !!cfg.readOnly;
  const initial = React.useMemo(
    () => (live ? { name: live.profile.name, email: live.profile.email, phone: live.profile.phone, org: live.profile.org, role: live.profile.roleLabel } : { name: person.name, email: person.email, ...cfg.values }),
    [person, cfg, live]
  );
  const [vals, setVals] = React.useState<Record<string, string>>(initial);
  const [saved, setSaved] = React.useState<Record<string, string>>(initial);
  React.useEffect(() => { if (live) { setVals(initial); setSaved(initial); } }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const [err, setErr] = React.useState<Record<string, string>>({});
  const [fakeBusy, save] = useFakeSave();
  const [liveBusy, setLiveBusy] = React.useState(false);
  const busy = fakeBusy || liveBusy;
  const run = useLiveAction();
  const dirty = JSON.stringify(vals) !== JSON.stringify(saved);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!vals.name?.trim()) er.name = 'Name is required.';
    if (vals.phone && vals.phone.replace(/\D/g, '').length < 10) er.phone = 'Enter a full phone number with area code.';
    setErr(er);
    if (Object.keys(er).length) return;
    if (live) {
      setLiveBusy(true);
      void run('/account', 'PATCH', { name: vals.name, phone: vals.phone ?? '' }, 'Profile updated').then(r => { setLiveBusy(false); if (r) setSaved(vals); });
      return;
    }
    save(() => setSaved(vals));
  };

  return (
    <Section id="profile" title="Profile" description={readOnly ? 'Managed by your practice administrator.' : 'Your name and contact number.'}>
      {readOnly && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" /> To update your profile details, please contact your practice administrator.
        </p>
      )}
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {cfg.fields.map(f => {
          const editable = !readOnly && f.editable;
          return (
            <Field key={f.key} label={f.label} required={editable && f.required} error={err[f.key]} hint={!editable && f.key === 'email' ? 'Contact support to change your sign-in email.' : undefined}>
              <Input
                type={f.type || 'text'}
                value={vals[f.key] || ''}
                placeholder={f.placeholder}
                disabled={!editable}
                onChange={e => setVals(v => ({ ...v, [f.key]: e.target.value }))}
                className={cn(!editable && 'bg-slate-50')}
              />
            </Field>
          );
        })}
        {!readOnly && (
          <div className="flex items-center gap-2 sm:col-span-2">
            <Button type="submit" disabled={!dirty || busy}>{busy && <Loader className="h-4 w-4" />} Update profile</Button>
            {dirty && (
              <Button type="button" variant="ghost" onClick={() => { setVals(saved); setErr({}); }}>Discard</Button>
            )}
            {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
          </div>
        )}
      </form>
    </Section>
  );
}

/* ---------- admin: platform security policy ---------- */

/** Allowed ranges (same as lib/v2/repo/settings.ts POLICY_RANGES, checked again on the server). */
const RANGES: Record<'idleMinutes' | 'sessionHours' | 'lockAfterFailedAttempts' | 'lockMinutes' | 'passwordMaxAgeDays', [number, number, string, string]> = {
  idleMinutes: [5, 15, 'Sign out after inactivity', 'minutes'],
  sessionHours: [1, 24, 'Longest session', 'hours'],
  lockAfterFailedAttempts: [3, 10, 'Failed sign-ins before lock', 'attempts'],
  lockMinutes: [5, 1440, 'Lock the email for', 'minutes'],
  passwordMaxAgeDays: [30, 365, 'Password expires after', 'days'],
};
type PolicyForm = Omit<SecurityPolicy, 'ipAllowlist' | keyof typeof RANGES> & Record<keyof typeof RANGES, string> & { ips: string };
const toForm = (p: SecurityPolicy): PolicyForm => ({
  requireMfaForAdmins: p.requireMfaForAdmins, ips: p.ipAllowlist.join('\n'),
  ...(Object.fromEntries(Object.keys(RANGES).map(k => [k, String(p[k as keyof typeof RANGES])])) as Record<keyof typeof RANGES, string>),
});

/** Live mode: system_settings.admin_security_policy, saved with PUT /settings/security-policy. */
function LiveSecurityPolicy({ data }: { data: SecurityPolicyData }) {
  const run = useLiveAction();
  const [meta, setMeta] = React.useState(data);
  const [f, setF] = React.useState<PolicyForm>(() => toForm(data.policy));
  const [saved, setSaved] = React.useState<PolicyForm>(() => toForm(data.policy));
  React.useEffect(() => { setMeta(data); setF(toForm(data.policy)); setSaved(toForm(data.policy)); }, [data]);
  const [errs, setErrs] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [confirm, node] = useConfirm();
  const dirty = JSON.stringify(f) !== JSON.stringify(saved);

  const doSave = async () => {
    const e: Record<string, string> = {};
    const nums = {} as Record<keyof typeof RANGES, number>;
    (Object.keys(RANGES) as (keyof typeof RANGES)[]).forEach(k => {
      const [min, max, label] = RANGES[k];
      const n = Number(f[k]);
      if (!Number.isInteger(n) || n < min || n > max) e[k] = `${label}: ${min} to ${max}`;
      nums[k] = n;
    });
    const ips = f.ips.split(/[\s,]+/).map(x => x.trim()).filter(Boolean);
    if (ips.length > 50) e.ips = 'At most 50 entries';
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const r = await run<SecurityPolicyData>('/settings/security-policy', 'PUT', { requireMfaForAdmins: f.requireMfaForAdmins, ipAllowlist: ips, ...nums }, 'Security policy saved');
    setBusy(false);
    if (r) { setMeta(r); setF(toForm(r.policy)); setSaved(toForm(r.policy)); }
  };
  const save = () => {
    if (saved.requireMfaForAdmins && !f.requireMfaForAdmins) {
      return confirm({ title: 'Stop requiring two-step verification?', description: 'Admins could sign in with a password only. This is recorded in the activity log.', confirmLabel: 'Stop requiring and save', destructive: true, onConfirm: doSave });
    }
    void doSave();
  };

  return (
    <Section
      id="security-policy"
      title="Security policy"
      description="Rules that apply to every administrator account."
      actions={<div className="flex gap-2">{dirty && <Button variant="ghost" size="sm" onClick={() => { setF(saved); setErrs({}); }}>Discard</Button>}<Button size="sm" onClick={save} disabled={!dirty || busy}>{busy && <Loader className="h-4 w-4" />} Save policy</Button></div>}
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Require two-step verification for all admin accounts</p>
            <p className="text-sm text-muted-foreground">Admins without a verified phone are asked to add one at their next sign-in.</p>
          </div>
          <Switch checked={f.requireMfaForAdmins} onCheckedChange={v => setF(x => ({ ...x, requireMfaForAdmins: v }))} aria-label="Require two-step verification" />
        </div>
        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
          {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map(k => {
            const [min, max, label, unit] = RANGES[k];
            return (
              <Field key={k} label={label} error={errs[k]} hint={`${min}–${max} ${unit}${k === 'idleMinutes' ? '. HIPAA guidance is 15 minutes or less.' : ''}`}>
                <Input type="number" inputMode="numeric" min={min} max={max} value={f[k]} onChange={e => setF(x => ({ ...x, [k]: e.target.value }))} className="w-40" />
              </Field>
            );
          })}
        </div>
        <div className="border-t pt-4">
          <Field label="Admin sign-in IP allowlist" error={errs.ips} hint="One IP address or CIDR range per line, for example 203.0.113.0/24. Leave empty to allow any address.">
            <Textarea rows={3} value={f.ips} onChange={e => setF(x => ({ ...x, ips: e.target.value }))} placeholder="203.0.113.0/24" className="font-mono text-sm" />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          {meta.updatedAt ? <>Last changed {fmtDateTime(meta.updatedAt)} by {meta.updatedByName ? `${meta.updatedByName} (${meta.updatedBy})` : meta.updatedBy || 'unknown'}.</> : 'Not changed yet: these are the defaults.'}
        </p>
      </div>
      {node}
    </Section>
  );
}

function AdminSecuritySection({ live, policy }: { live?: boolean; policy?: SecurityPolicyData | null }) {
  return live && policy ? <LiveSecurityPolicy data={policy} /> : <MockSecuritySection live={live} />;
}

function MockSecuritySection({ live }: { live?: boolean }) {
  const [require2fa, setRequire2fa] = React.useState(true);
  const [timeout, setTimeoutMin] = React.useState('15');
  const [confirm, node] = useConfirm();
  return (
    <Section id="security-policy" title="Security policy" description="Rules that apply to every administrator account.">
      {live && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" /> Sample settings: the database has no place for platform-wide policy yet, so these switches are not saved. Sessions always end after 15 minutes idle.
        </p>
      )}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Require two-step verification for all admin accounts</p>
            <p className="text-sm text-muted-foreground">Admins without a verified phone are asked to add one at their next sign-in.</p>
          </div>
          <Switch
            checked={require2fa}
            onCheckedChange={v => {
              if (!v)
                confirm({
                  title: 'Stop requiring two-step verification?',
                  description: 'Admins could sign in with a password only. This is recorded in the activity log.',
                  confirmLabel: 'Stop requiring',
                  destructive: true,
                  onConfirm: () => { setRequire2fa(false); toast.success('Saved (preview)'); },
                });
              else { setRequire2fa(true); toast.success('Saved (preview)'); }
            }}
            aria-label="Require two-step verification"
          />
        </div>
        <div className="flex items-start justify-between gap-4 border-t pt-4">
          <div>
            <p className="text-sm font-medium">Sign out after inactivity</p>
            <p className="text-sm text-muted-foreground">A warning appears two minutes before. HIPAA guidance is 15 minutes or less.</p>
          </div>
          <Select value={timeout} onValueChange={v => { setTimeoutMin(v); toast.success('Saved (preview)'); }}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['5', '10', '15'].map(m => <SelectItem key={m} value={m}>{m} minutes</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {node}
    </Section>
  );
}

/* ---------- medical: practice settings ---------- */

function PracticeSection({ live }: { live?: PracticeSettings }) {
  const initial = React.useMemo(
    () => (live ? { name: live.name, phone: live.phone, address: live.address, tz: live.tz } : { name: 'Northside Spine & Pain', phone: '+1 (404) 555-0190', address: '412 Peachtree Rd NE, Suite 300\nAtlanta, GA 30308', tz: 'America/New_York' }),
    [live]
  );
  const [v, setV] = React.useState(initial);
  const [saved, setSaved] = React.useState(initial);
  const [sms, setSms] = React.useState(live ? live.intakeSms : true);
  React.useEffect(() => { if (live) { setV(initial); setSaved(initial); setSms(live.intakeSms); } }, [initial]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fakeBusy, save] = useFakeSave();
  const [liveBusy, setLiveBusy] = React.useState(false);
  const busy = fakeBusy || liveBusy;
  const run = useLiveAction();
  const savePractice = async () => {
    if (!live) { save(() => setSaved(v)); return; }
    setLiveBusy(true);
    const r = await run('/account/practice', 'PATCH', v, 'Practice saved');
    setLiveBusy(false);
    if (r) setSaved(v);
  };
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  return (
    <Section id="practice" title="Practice" description="Details patients and partners see, and practice-wide options.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Practice name" required error={!v.name.trim() ? 'Practice name is required.' : undefined}>
          <Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Main phone">
          <Input type="tel" value={v.phone} onChange={e => setV({ ...v, phone: e.target.value })} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <Textarea rows={2} value={v.address} onChange={e => setV({ ...v, address: e.target.value })} />
        </Field>
        <Field label="Time zone" hint="Used for report schedules and appointment times.">
          <Select value={v.tz} onValueChange={tz => setV({ ...v, tz })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {[['America/New_York', 'Eastern time'], ['America/Chicago', 'Central time'], ['America/Denver', 'Mountain time'], ['America/Los_Angeles', 'Pacific time']].map(([k, l]) => (
                <SelectItem key={k} value={k}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Session timeout" hint="Set by CaseMovers for HIPAA. Ask support to change it.">
          <div className="flex h-9 items-center gap-2 rounded-md border bg-slate-50 px-3 text-sm text-muted-foreground"><Timer className="h-4 w-4" /> 15 minutes of inactivity</div>
        </Field>
      </div>
      <div className="mt-5 flex items-start justify-between gap-4 rounded-lg border px-4 py-3">
        <div>
          <p className="text-sm font-medium">Intake text messages</p>
          <p className="text-sm text-muted-foreground">Send patients a text message with a link to complete their intake form.</p>
        </div>
        <Switch checked={sms} onCheckedChange={async x => {
          if (live) { const r = await run('/account/practice', 'PATCH', { intakeSms: x }, `Intake SMS ${x ? 'turned on' : 'turned off'}`); if (r) setSms(x); return; }
          setSms(x); toast.success(`Intake SMS ${x ? 'turned on' : 'turned off'} (preview)`);
        }} aria-label="Intake text messages" />
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Button disabled={!dirty || busy || !v.name.trim()} onClick={() => void savePractice()}>{busy && <Loader className="h-4 w-4" />} Save practice</Button>
        {dirty && <Button variant="ghost" onClick={() => setV(saved)}>Discard</Button>}
      </div>
    </Section>
  );
}

/* ---------- company admin: company + 2FA ---------- */

function CompanySection({ live }: { live?: CompanyInfo }) {
  const co = live ?? { name: 'Harbor Legal Group', domain: 'harbor-legal.example', type: 'Law firm', practices: ['Northside Spine & Pain', 'Harbor Pain Clinic'] };
  return (
    <Section id="company" title="Company" description="Set up by your medical practice. Contact them to change these.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company name"><Input value={co.name} disabled className="bg-slate-50" /></Field>
        <Field label="Email domain" hint="Only people with this email domain can be added as users."><Input value={co.domain} disabled className="bg-slate-50" /></Field>
        <Field label="Company type"><Input value={co.type} disabled className="bg-slate-50" /></Field>
        <Field label="Linked practices"><div className="flex min-h-9 flex-wrap items-center gap-1.5">{co.practices.map(p => <Badge key={p} variant="neutral">{p}</Badge>)}</div></Field>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Manage who has access on the <Link href={P('company-admin', '/users')} className="font-medium text-blue-600 hover:underline">Company users</Link> page.</p>
    </Section>
  );
}

function TwoFactorSwitchSection({ live }: { live?: { on: boolean; phone: string } }) {
  const tf = useTwoFactor(false, undefined, live);
  return (
    <Section id="security" title="Security" description="Protect your account with a code sent to your phone.">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tf.on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}><ShieldCheck className="h-4 w-4" /></span>
          <div>
            <p className="text-sm font-medium">Two-step verification</p>
            <p className="text-sm text-muted-foreground">{tf.on ? (tf.phone ? `On. Codes go to ${maskPhone(tf.phone)}.` : 'On, but no phone number is saved.') : 'Off. Turning it on walks you through adding your phone.'}</p>
          </div>
        </div>
        <Switch checked={tf.on} onCheckedChange={v => (v ? tf.openWizard() : tf.askDisable())} aria-label="Two-step verification" />
      </div>
      {tf.nodes}
    </Section>
  );
}

/* ---------- page ---------- */

export function SettingsView({ role, live, livePolicy }: { role: PreviewRole; live?: AccountData; livePolicy?: SecurityPolicyData | null }) {
  const [internalReadOnly, setInternalReadOnly] = React.useState(false);
  const t = TITLES[role];

  const sections = React.useMemo(() => {
    const s: { id: string; label: string }[] = [{ id: 'profile', label: 'Profile' }, { id: 'password', label: 'Password' }];
    if (role === 'admin') s.push({ id: 'security-policy', label: 'Security policy' });
    if (role === 'medical') s.push({ id: 'practice', label: 'Practice' });
    if (role === 'company-admin') s.push({ id: 'company', label: 'Company' }, { id: 'security', label: 'Security' });
    s.push({ id: 'notifications', label: 'Notifications' });
    return s;
  }, [role]);

  const excludeNotif = role === 'provider' || role === 'non-provider' || role === 'attorney' ? ['intake'] : role === 'admin' ? ['records'] : [];

  return (
    <div>
      <PageHeader
        title={t.title}
        description={t.description}
        actions={<Button variant="outline" asChild><Link href={P(role, '/profile')}><UserRound className="h-4 w-4" /> View profile</Link></Button>}
      />

      {role === 'attorney' && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">HIPAA compliance</p>
            <p className="text-blue-800">Your account gives access to protected health information. Keep your password private and sign out on shared computers. Every view and download is logged.</p>
          </div>
        </div>
      )}

      {role === 'internal' && !live && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 text-sm">
          <span className="text-muted-foreground">Preview: provider and non-provider staff of a practice see their profile read-only.</span>
          <label className="flex items-center gap-2 font-medium">
            <Switch checked={internalReadOnly} onCheckedChange={setInternalReadOnly} /> Show read-only version
          </label>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        <div className="hidden lg:block"><SectionNav items={sections} /></div>
        <div className="space-y-6">
          <ProfileFormSection key={String(internalReadOnly)} role={role} readOnlyOverride={role === 'internal' ? internalReadOnly : undefined} live={live} />
          <PasswordSection
            live={!!live}
            description={role === 'provider' || role === 'non-provider' ? 'Must include uppercase, lowercase, a number and a special character.' : undefined}
          />
          {role === 'admin' && <AdminSecuritySection live={!!live} policy={livePolicy} />}
          {role === 'medical' && <PracticeSection live={live?.practice} />}
          {role === 'company-admin' && (
            <>
              <CompanySection live={live?.company} />
              <TwoFactorSwitchSection live={live ? { on: live.profile.mfaEnabled, phone: live.profile.mfaPhone } : undefined} />
            </>
          )}
          <NotificationsSection exclude={excludeNotif} live={!!live} livePrefs={live?.profile.notificationPrefs} />
          {role !== 'company-admin' && (
            <p className="text-sm text-muted-foreground">
              Two-step verification, trusted devices and sessions are on your <Link href={P(role, '/profile')} className="font-medium text-blue-600 hover:underline">profile</Link>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
