'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Info, Link2, Mail, Plus, Send, Unlink, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PRACTICES } from '../../_mock/data';
import { COMPANY_DIRECTORY, CONTACT_DIRECTORY, DIR_COMPANIES, DIR_USERS, LAW_FIRMS } from '../../_mock/users';
import { CopyDashboardPicker, type DashboardSource } from './dialogs';
import { liveFetch, useLiveAction } from '../live-api';
import type { DirectoryCompany, DirectoryContact } from '@/lib/v2/repo/directory';

/** Live mode: server-side directory search (debounced, at most 20 rows), scoped to the viewer by the API. */
function useDirectorySearch<T>(path: string | null, key: string) {
  const [q, setQ] = React.useState('');
  const [items, setItems] = React.useState<T[] | null>(null);
  const [loading, setLoading] = React.useState(false);
  React.useEffect(() => { setQ(''); setItems(null); }, [key]);
  React.useEffect(() => {
    if (!path) return;
    let off = false;
    setLoading(true);
    const t = window.setTimeout(() => {
      liveFetch<Record<string, T[]>>(`${path}${path.includes('?') ? '&' : '?'}q=${encodeURIComponent(q.trim())}`)
        .then(r => { if (!off) setItems(Object.values(r)[0] ?? []); })
        .catch(() => { if (!off) setItems([]); })
        .finally(() => { if (!off) setLoading(false); });
    }, q ? 250 : 0);
    return () => { off = true; window.clearTimeout(t); };
  }, [path, q]);
  return { q, setQ, items, loading };
}
const KIND_LABEL: Record<DirectoryContact['kind'], string> = { attorney: 'Attorney', external: 'External user', internal: 'Internal user' };

export type InviteKind = 'external' | 'internal' | 'attorney' | 'company';

export interface InviteResult {
  kind: InviteKind;
  name: string;
  email: string;
  phone: string;
  practiceIds: string[];
  role: string;
  company?: string;
  lawFirm?: string;
  companyType?: string;
  domain?: string;
  adminName?: string;
  dashboard?: string;
  /** Live mode: ids instead of names. */
  companyId?: string;
  lawFirmId?: string;
  dashboardSource?: { sourceType: string; sourceId: string; mode: 'linked' | 'independent'; name: string };
}

/** Live mode data for the invite dialog (from the AWS database, scoped to the viewer). */
export interface InviteLiveData {
  practices: { id: string; name: string }[];
  companies: { id: string; name: string; practiceIds: string[]; status?: string }[];
  lawFirms: { id: string; name: string; practiceIds: string[] }[];
  users: { email: string; name: string; status: string }[];
}

const TITLES: Record<InviteKind, string> = {
  external: 'Invite external user',
  internal: 'Invite internal user',
  attorney: 'Add attorney',
  company: 'Invite external company',
};

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

function Field({ label, required, hint, children, htmlFor }: { label: string; required?: boolean; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span className="text-rose-600"> *</span>}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function PracticeChecks({ value, onChange, list = PRACTICES }: { value: string[]; onChange: (v: string[]) => void; list?: { id: string; name: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {list.map(p => (
        <label key={p.id} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', value.includes(p.id) && 'border-primary bg-blue-50/50')}>
          <Checkbox checked={value.includes(p.id)} onCheckedChange={c => onChange(c ? [...value, p.id] : value.filter(x => x !== p.id))} />
          <span className="truncate">{p.name}</span>
        </label>
      ))}
    </div>
  );
}

export function InviteDialog({
  kind,
  scope,
  onClose,
  onCreated,
  live,
  busy = false,
}: {
  kind: InviteKind | null;
  scope: 'admin' | 'medical';
  onClose: () => void;
  onCreated: (r: InviteResult) => void;
  live?: InviteLiveData;
  busy?: boolean;
}) {
  const practiceList = live?.practices ?? PRACTICES;
  const fixedPractice = scope === 'medical' ? (live ? live.practices[0]?.id ?? '' : 'c1') : '';
  const fixedName = live ? live.practices[0]?.name ?? '' : PRACTICES[0].name;
  const [practice, setPractice] = React.useState(fixedPractice);
  const [practices, setPractices] = React.useState<string[]>(fixedPractice ? [fixedPractice] : []);
  const [contact, setContact] = React.useState('manual');
  const [email, setEmail] = React.useState('');
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [role, setRole] = React.useState('');
  const [otherRole, setOtherRole] = React.useState('');
  const [company, setCompany] = React.useState('none');
  const [lawFirm, setLawFirm] = React.useState('none');
  const [error, setError] = React.useState('');
  const [resent, setResent] = React.useState(false);
  // company
  const [step, setStep] = React.useState(0);
  const [dirPick, setDirPick] = React.useState<Record<string, string>>({});
  const [domain, setDomain] = React.useState('');
  const [ctype, setCtype] = React.useState('Law firm');
  const [ctypeOther, setCtypeOther] = React.useState('');
  const [adminName, setAdminName] = React.useState('');
  const [adminEmail, setAdminEmail] = React.useState('');
  const [adminPhone, setAdminPhone] = React.useState('');
  const [copyFrom, setCopyFrom] = React.useState<DashboardSource | null>(null);
  const [copyMode, setCopyMode] = React.useState<'linked' | 'independent'>('linked');
  const [copyName, setCopyName] = React.useState('');
  const [domainWarn, setDomainWarn] = React.useState(false);

  React.useEffect(() => {
    if (!kind) return;
    setPractice(fixedPractice);
    setPractices(fixedPractice ? [fixedPractice] : []);
    setContact('manual');
    setEmail('');
    setName('');
    setPhone('');
    setRole('');
    setOtherRole('');
    setCompany('none');
    setLawFirm('none');
    setError('');
    setResent(false);
    setStep(0);
    setDirPick({});
    setDomain('');
    setCtype('Law firm');
    setCtypeOther('');
    setAdminName('');
    setAdminEmail('');
    setAdminPhone('');
    setCopyFrom(null);
    setCopyMode('linked');
    setCopyName('');
    setDomainWarn(false);
  }, [kind, fixedPractice]);

  const contactPractice = kind === 'attorney' ? practices[0] : practice;
  const contacts = live ? [] : (contactPractice && CONTACT_DIRECTORY[contactPractice]) || [];
  // Live: people from the database (attorneys, external users; internal staff when inviting internal users).
  const dirContacts = useDirectorySearch<DirectoryContact>(
    live && kind && kind !== 'company' ? `/directory/contacts?for=${kind}${contactPractice ? `&practice=${encodeURIComponent(contactPractice)}` : ''}` : null,
    `${kind}:${contactPractice}`,
  );
  const dirCompanies = useDirectorySearch<DirectoryCompany>(
    live && kind === 'company' && step === 1 ? `/directory/companies?practices=${encodeURIComponent(practices.join(','))}` : null,
    `${kind}:${practices.join(',')}`,
  );
  const [picked, setPicked] = React.useState<DirectoryContact | null>(null);
  React.useEffect(() => setPicked(null), [kind]);
  const run = useLiveAction();
  const targetPractices = kind === 'attorney' ? practices : practice ? [practice] : [];
  // Admin: someone who already has an account can be added to this practice instead of invited again.
  const canAddExisting = !!live && scope === 'admin' && !!picked && picked.kind === kind && kind !== 'internal' && targetPractices.length > 0 && targetPractices.some(p => !picked.practiceIds.includes(p));
  const addExisting = async () => {
    if (!picked) return;
    const r = await run(`/users/${encodeURIComponent(picked.id)}`, 'PATCH', { type: picked.kind, action: 'practices', practiceIds: Array.from(new Set([...picked.practiceIds, ...targetPractices])) }, `${picked.name} now has access to the selected practice${targetPractices.length === 1 ? '' : 's'}`);
    if (r) onClose();
  };
  const pickLiveContact = (v: string) => {
    setContact(v);
    if (v === 'manual') { setPicked(null); return; }
    const c = dirContacts.items?.[Number(v)];
    if (!c) return;
    setPicked(c);
    setName(c.name);
    setEmail(c.email);
    setPhone(c.phone);
    if (kind === 'attorney' && c.firmId && live?.lawFirms.some(f => f.id === c.firmId)) setLawFirm(c.firmId);
    if (kind === 'external' && c.firmId && live?.companies.some(co => co.id === c.firmId && co.practiceIds.includes(practice))) setCompany(c.firmId);
  };
  const existing = (live ? live.users : DIR_USERS).find(u => u.email.toLowerCase() === email.trim().toLowerCase());
  const companiesForPractice = live
    ? live.companies.filter(c => c.practiceIds.includes(practice) && c.status !== 'Revoked')
    : DIR_COMPANIES.filter(c => c.practiceIds.includes(practice));
  const lawFirmOptions = live
    ? live.lawFirms.filter(f => scope === 'admin' || f.practiceIds.includes(fixedPractice)).map(f => ({ value: f.id, label: f.name }))
    : LAW_FIRMS.map(f => ({ value: f, label: f }));

  const pickContact = (v: string) => {
    setContact(v);
    if (v === 'manual') return;
    const c = contacts[Number(v)];
    if (c) {
      setName(c.name);
      setEmail(c.email);
      setPhone(c.phone);
      if (kind === 'attorney' && c.firm) setLawFirm(c.firm);
    }
  };

  const submit = () => {
    setError('');
    if (kind === 'company') {
      const adminRequired = scope === 'medical';
      if (!name.trim() || !domain.trim() || !practices.length) return setError('Fill in the practices, company name and email domain.');
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain.trim())) return setError('Please enter a valid domain (e.g., example.com).');
      if (ctype === 'Other' && !ctypeOther.trim()) return setError('Specify the company type.');
      if (adminRequired && (!adminName.trim() || !adminEmail.trim())) return setError('Admin name and email are required.');
      if (!!adminName.trim() !== !!adminEmail.trim()) return setError('Give both the admin name and email, or leave both empty to add an admin later.');
      if (adminEmail && !emailOk(adminEmail)) return setError('Enter a valid admin email.');
      if (adminEmail && !domainWarn && !adminEmail.toLowerCase().endsWith('@' + domain.toLowerCase())) {
        setDomainWarn(true);
        return;
      }
      onCreated({
        kind,
        name: name.trim(),
        email: adminEmail.trim(),
        phone: adminPhone,
        practiceIds: practices,
        role: 'Company',
        companyType: ctype === 'Other' ? ctypeOther : ctype,
        domain: domain.trim(),
        adminName: adminName.trim() || undefined,
        dashboard: copyFrom ? (copyMode === 'independent' && copyName ? copyName : copyFrom.dashboard) : ctype === 'Law firm' ? 'Law Firm Template' : undefined,
        dashboardSource: copyFrom && copyFrom.type ? { sourceType: copyFrom.type, sourceId: copyFrom.id, mode: copyMode, name: copyName } : undefined,
      });
      return;
    }
    const needPractice = kind !== 'attorney';
    if ((needPractice && !practice) || !email.trim() || !name.trim() || (kind !== 'attorney' && !role)) return setError('Fill in every field marked with *.');
    if (!emailOk(email)) return setError('Enter a valid email address.');
    if (role === 'Other' && !otherRole.trim()) return setError('Specify the role.');
    if (existing) return setError(`${existing.email} already has a portal account.`);
    const companyPick = kind === 'external' && company !== 'none' ? company : undefined;
    const firmPick = kind === 'attorney' && lawFirm !== 'none' ? lawFirm : undefined;
    onCreated({
      kind: kind!,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone,
      practiceIds: kind === 'attorney' ? practices : [practice],
      role: kind === 'attorney' ? 'Attorney' : role === 'Other' ? `Other: ${otherRole.trim()}` : role,
      company: live ? companiesForPractice.find(c => c.id === companyPick)?.name : companyPick,
      lawFirm: live ? lawFirmOptions.find(f => f.value === firmPick)?.label : firmPick,
      ...(live ? { companyId: companyPick, lawFirmId: firmPick } : {}),
    });
  };

  const steps = ['Practices', 'Company', 'Admin', ...(scope === 'admin' ? ['Dashboard'] : [])];

  const body = () => {
    if (kind === 'company') {
      return (
        <div className="space-y-4">
          <ol className="flex items-center gap-2 text-xs">
            {steps.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  className={cn('flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium', i === step ? 'bg-primary text-white' : i < step ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}
                >
                  {i < step ? <Check className="h-3 w-3" /> : <span className="tabular">{i + 1}</span>} {s}
                </button>
                {i < steps.length - 1 && <span className="h-px w-4 bg-border" />}
              </li>
            ))}
          </ol>
          {step === 0 && (
            <Field label="Medical practices" required hint={scope === 'medical' ? 'Companies you invite get access to your practice only.' : 'The company sees cases from every practice you tick.'}>
              {scope === 'medical' ? <p className="rounded-lg border bg-slate-50 px-3 py-2 text-sm">{fixedName}</p> : <PracticeChecks value={practices} onChange={setPractices} list={practiceList} />}
            </Field>
          )}
          {step === 1 && (
            <div className="space-y-3">
              {live && (
                <Field label="Company directory" hint={dirCompanies.loading ? 'Searching…' : dirCompanies.items?.length ? `${dirCompanies.items.length} compan${dirCompanies.items.length === 1 ? 'y' : 'ies'} linked to the chosen practices${dirCompanies.items.length === 20 ? ' (first 20; search to narrow)' : ''}` : 'No companies found for these practices.'}>
                  <Input value={dirCompanies.q} onChange={e => dirCompanies.setQ(e.target.value)} placeholder="Search companies by name or domain" aria-label="Search the company directory" />
                  <Select
                    value={dirPick.live || 'manual'}
                    onValueChange={v => {
                      setDirPick(d => ({ ...d, live: v }));
                      const co = dirCompanies.items?.find(x => x.id === v);
                      if (co) {
                        setName(co.name);
                        setDomain(co.domain);
                        if (co.type === 'Law firm') setCtype('Law firm');
                        else { setCtype('Other'); setCtypeOther(co.type); }
                      }
                    }}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="manual">Enter manually</SelectItem>
                      {(dirCompanies.items ?? []).map(co => (
                        <SelectItem key={co.id} value={co.id} disabled={co.linked}>{co.name}{co.domain ? ` (${co.domain})` : ''}{co.linked ? ' · already set up for these practices' : ''}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {!live && practices.map(pid => {
                const dir = COMPANY_DIRECTORY[pid] || [];
                const pname = PRACTICES.find(p => p.id === pid)?.name;
                return (
                  <Field key={pid} label={`Company directory (${pname})`}>
                    {dir.length ? (
                      <Select
                        value={dirPick[pid] || 'manual'}
                        onValueChange={v => {
                          setDirPick(d => ({ ...d, [pid]: v }));
                          if (v !== 'manual') {
                            setName(v);
                            setDomain(v.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-+$/, '') + '.example');
                          }
                        }}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="manual">Enter manually</SelectItem>
                          {dir.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-muted-foreground">No company directory board found for this practice.</p>
                    )}
                  </Field>
                );
              })}
              <Field label="Company name" required htmlFor="co-name"><Input id="co-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Harbor Legal Group" /></Field>
              <Field label="Company email domain" required htmlFor="co-domain" hint="Only people with this domain can be added by the company admin.">
                <Input id="co-domain" value={domain} onChange={e => setDomain(e.target.value)} placeholder="example.com" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Company type" required>
                  <Select value={ctype} onValueChange={setCtype}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Law firm">Law firm</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                {ctype === 'Other' && (
                  <Field label="Specify type" required htmlFor="co-type"><Input id="co-type" value={ctypeOther} onChange={e => setCtypeOther(e.target.value)} placeholder="e.g. Funding company" /></Field>
                )}
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {scope === 'admin' ? 'Optional. Give both name and email, or leave both empty and add an admin later.' : 'The company admin manages the company’s own users.'}
              </p>
              <Field label="Admin name" required={scope === 'medical'} htmlFor="co-an"><Input id="co-an" value={adminName} onChange={e => setAdminName(e.target.value)} /></Field>
              <Field label="Admin email" required={scope === 'medical'} htmlFor="co-ae"><Input id="co-ae" type="email" value={adminEmail} onChange={e => { setAdminEmail(e.target.value); setDomainWarn(false); }} /></Field>
              <Field label="Admin phone" hint="Used for two-step sign-in. Include the country code." htmlFor="co-ap"><Input id="co-ap" value={adminPhone} onChange={e => setAdminPhone(e.target.value)} placeholder="+1 404 555 0100" /></Field>
            </div>
          )}
          {step === 3 && scope === 'admin' && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Optional. {ctype === 'Law firm' ? 'Leave empty to use the Law Firm Template.' : 'Leave empty to use the standard company dashboard.'}
              </p>
              {copyFrom ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-inset ring-emerald-600/20">
                    <span>Copying from <span className="font-medium">{copyFrom.name}</span></span>
                    <Button size="sm" variant="ghost" onClick={() => setCopyFrom(null)}><X className="h-3.5 w-3.5" /> Remove</Button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { id: 'linked', icon: Link2, t: 'Linked copy', d: 'Stays in sync with the source.' },
                      { id: 'independent', icon: Unlink, t: 'Independent copy', d: 'Standalone; can be renamed.' },
                    ] as const).map(o => (
                      <button key={o.id} type="button" onClick={() => setCopyMode(o.id)} className={cn('rounded-lg border p-3 text-left', copyMode === o.id ? 'border-primary bg-blue-50/60 ring-1 ring-primary' : 'hover:bg-slate-50')}>
                        <p className="flex items-center gap-1.5 text-sm font-medium"><o.icon className="h-4 w-4" /> {o.t}</p>
                        <p className="text-xs text-muted-foreground">{o.d}</p>
                      </button>
                    ))}
                  </div>
                  {copyMode === 'independent' && (
                    <Field label="Dashboard name" htmlFor="co-dn"><Input id="co-dn" value={copyName} onChange={e => setCopyName(e.target.value)} placeholder="e.g. Harbor intake dashboard" /></Field>
                  )}
                </div>
              ) : (
                <CopyDashboardPicker scope="admin" targetPracticeIds={practices} onCopy={setCopyFrom} />
              )}
            </div>
          )}
          {domainWarn && (
            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/25">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> The admin email does not match {domain}. Send the invitation anyway?
            </p>
          )}
          <p className="flex gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" /> The admin gets an email with sign-in details and must change the password at first sign-in.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {kind === 'attorney' && scope === 'admin' && (
          <Field label="Medical practices" hint="Optional. The attorney sees cases from the practices you tick.">
            <PracticeChecks value={practices} onChange={setPractices} list={practiceList} />
          </Field>
        )}
        {kind !== 'attorney' && (
          <Field label="Medical practice" required>
            {scope === 'medical' ? (
              <p className="rounded-lg border bg-slate-50 px-3 py-2 text-sm">{fixedName}</p>
            ) : (
              <Select value={practice} onValueChange={v => { setPractice(v); setCompany('none'); setContact('manual'); }}>
                <SelectTrigger><SelectValue placeholder="Choose a practice" /></SelectTrigger>
                <SelectContent>{practiceList.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Field>
        )}
        {live && (
          <Field
            label="Pick from the contact directory"
            hint={dirContacts.loading ? 'Searching…' : dirContacts.items?.length ? `${dirContacts.items.length} ${dirContacts.items.length === 1 ? 'person' : 'people'}${dirContacts.items.length === 20 ? ' (first 20; search to narrow)' : ''} you can see. Picking one fills in their details.` : 'Nobody found. Enter the details by hand.'}
          >
            <Input value={dirContacts.q} onChange={e => dirContacts.setQ(e.target.value)} placeholder="Search people by name or email" aria-label="Search the contact directory" />
            <Select value={contact} onValueChange={pickLiveContact}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Enter manually</SelectItem>
                {(dirContacts.items ?? []).map((c, i) => (
                  <SelectItem key={`${c.kind}:${c.id}`} value={String(i)} disabled={c.inPractice}>
                    {c.name} ({c.email}) · {KIND_LABEL[c.kind]}{c.firm ? `, ${c.firm}` : ''}{c.inPractice ? ' · already has access' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {kind !== 'internal' && !live && (
          <Field label="Pick from the contact directory" hint={contactPractice ? (contacts.length ? `${contacts.length} contacts available` : 'No contact directory found for this practice') : 'Choose a practice first'}>
            <Select value={contact} onValueChange={pickContact} disabled={!contactPractice}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Enter manually</SelectItem>
                {contacts.map((c, i) => (
                  <SelectItem key={c.email} value={String(i)} disabled={c.invited}>
                    {c.name} ({c.email}){c.invited ? ' · already invited' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Full name" required htmlFor="inv-name"><Input id="inv-name" value={name} onChange={e => setName(e.target.value)} /></Field>
          <Field label="Email" required htmlFor="inv-email"><Input id="inv-email" type="email" value={email} onChange={e => { setEmail(e.target.value); setResent(false); }} /></Field>
        </div>
        {existing && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/25">
            <span><span className="font-medium">{existing.name}</span> already has an account ({existing.status.toLowerCase()}).</span>
            {canAddExisting && picked?.email.toLowerCase() === existing.email.toLowerCase() && <Button size="sm" variant="outline" onClick={addExisting} disabled={busy}><Plus className="h-3.5 w-3.5" /> Add to practice</Button>}
            {!live && <Button size="sm" variant="outline" disabled={resent} onClick={() => { setResent(true); toast.success(`Invitation re-sent to ${existing.email}`); }}>
              {resent ? <><Check className="h-3.5 w-3.5" /> Sent</> : <><Mail className="h-3.5 w-3.5" /> Resend invite</>}
            </Button>}
          </div>
        )}
        <Field label="Phone" hint="Optional. Used for two-step sign-in. Include the country code." htmlFor="inv-phone"><Input id="inv-phone" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 404 555 0100" /></Field>
        {kind !== 'attorney' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role" required>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger><SelectValue placeholder="Choose a role" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Provider">Provider</SelectItem>
                  <SelectItem value="Non-provider">Non-provider</SelectItem>
                  {kind === 'external' && <SelectItem value="Other">Other</SelectItem>}
                </SelectContent>
              </Select>
            </Field>
            {role === 'Other' && <Field label="Specify role" required htmlFor="inv-other"><Input id="inv-other" value={otherRole} onChange={e => setOtherRole(e.target.value)} placeholder="e.g. Funder" /></Field>}
          </div>
        )}
        {kind === 'external' && (
          <Field label="External company" hint="Link this user to a company, or leave blank for direct access.">
            <Select value={company} onValueChange={setCompany} disabled={!practice}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (direct user)</SelectItem>
                {companiesForPractice.map(c => <SelectItem key={c.id} value={live ? c.id : c.name}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
        {kind === 'attorney' && (
          <Field label="Law firm" hint="Optional.">
            <Select value={lawFirm} onValueChange={setLawFirm}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None (solo attorney)</SelectItem>
                {lawFirmOptions.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
        {kind === 'attorney' && (
          <p className="flex gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800 ring-1 ring-inset ring-blue-600/20">
            <Info className="mt-px h-3.5 w-3.5 shrink-0" /> The attorney gets an email with a temporary password and sees only cases linked to them.
          </p>
        )}
      </div>
    );
  };

  const lastStep = kind !== 'company' || step === steps.length - 1;
  return (
    <Dialog open={!!kind} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{kind && (scope === 'medical' && kind === 'attorney' ? 'Invite attorney' : TITLES[kind])}</DialogTitle>
          <DialogDescription>
            {kind === 'company' ? 'Give a law firm or other partner its own space with an admin who manages its users.' : 'They get an email with a temporary password.'}
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p className="flex gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 ring-1 ring-inset ring-rose-600/20">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
        {body()}
        <DialogFooter className="gap-2">
          {kind === 'company' && step > 0 && (
            <Button variant="ghost" className="mr-auto" onClick={() => setStep(s => s - 1)}><ArrowLeft className="h-4 w-4" /> Back</Button>
          )}
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {lastStep ? (
            <Button onClick={submit} disabled={busy}>
              {kind === 'attorney' ? <Plus className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              {domainWarn ? 'Yes, send invitation' : kind === 'attorney' ? 'Add attorney' : 'Send invitation'}
            </Button>
          ) : (
            <Button onClick={() => setStep(s => s + 1)} disabled={step === 0 && !practices.length}>Next <ArrowRight className="h-4 w-4" /></Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Add / remove client (practice) for a company or attorney ---------------- */

export function ManageClientsDialog({
  target,
  onClose,
  onChange,
  confirmRemove,
  practices: practiceList = PRACTICES,
}: {
  target: { id: string; name: string; kindLabel: 'company' | 'attorney'; practiceIds: string[] } | null;
  onClose: () => void;
  onChange: (id: string, practiceIds: string[]) => void;
  confirmRemove: (practiceName: string, run: () => void) => void;
  practices?: { id: string; name: string }[];
}) {
  const [pick, setPick] = React.useState('');
  React.useEffect(() => setPick(''), [target]);
  if (!target) return <Dialog open={false} />;
  const free = practiceList.filter(p => !target.practiceIds.includes(p.id));
  return (
    <Dialog open={!!target} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Practices for {target.name}</DialogTitle>
          <DialogDescription>The {target.kindLabel} sees cases from each practice listed here.</DialogDescription>
        </DialogHeader>
        <div>
          <p className="mb-2 text-sm font-medium">Current practices</p>
          <div className="flex flex-wrap gap-1.5">
            {target.practiceIds.length === 0 && <span className="text-sm text-muted-foreground">None yet</span>}
            {target.practiceIds.map(id => {
              const p = practiceList.find(x => x.id === id) ?? { id, name: id };
              return (
                <Badge key={id} variant="info" className="gap-1 pr-1">
                  {p.name}
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    className="rounded p-0.5 hover:bg-blue-100"
                    onClick={() => confirmRemove(p.name, () => onChange(target.id, target.practiceIds.filter(x => x !== id)))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              );
            })}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Add a medical practice</Label>
          <Select value={pick} onValueChange={setPick} disabled={!free.length}>
            <SelectTrigger><SelectValue placeholder={free.length ? 'Choose a practice' : 'Already linked to every practice'} /></SelectTrigger>
            <SelectContent>{free.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button
            disabled={!pick}
            onClick={() => {
              onChange(target.id, [...target.practiceIds, pick]);
              toast.success(`Added ${practiceList.find(p => p.id === pick)?.name}`);
              setPick('');
            }}
          >
            <Plus className="h-4 w-4" /> Add practice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
