'use client';

import * as React from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Camera, Pencil, Info, Mail, Phone, Building2, MapPin, Calendar, Briefcase, Scale, IdCard, User, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { PageHeader, Section, SectionNav } from '@/components/layout/page-kit';
import { ROLE_LABELS, ROLE_PERSON, type PreviewRole } from '../../_mock/data';
import { P } from '../../_mock/nav';
import { Avatar } from './shared';
import { PasswordSection, SessionsSection, TrustedDevicesSection, TwoFactorSection, useFakeSave } from './account-security';

import { Loader } from '@/components/ui/loader';
type FieldDef = { key: string; label: string; icon: React.ComponentType<{ className?: string }>; editable?: boolean };

const F = {
  name: { key: 'name', label: 'Full name', icon: User, editable: true },
  email: { key: 'email', label: 'Email', icon: Mail },
  phone: { key: 'phone', label: 'Phone', icon: Phone, editable: true },
  location: { key: 'location', label: 'Location', icon: MapPin, editable: true },
  since: { key: 'since', label: 'Member since', icon: Calendar },
};

export const PROFILE_CONFIG: Record<PreviewRole, { badge: string; badgeVariant: 'info' | 'brand' | 'warning' | 'neutral'; readOnly: boolean; fields: FieldDef[]; values: Record<string, string> }> = {
  admin: {
    badge: 'Super admin', badgeVariant: 'info', readOnly: false,
    fields: [F.name, F.email, F.phone, { key: 'department', label: 'Department', icon: Briefcase, editable: true }, F.location, F.since],
    values: { phone: '+1 (404) 555-0134', department: 'Administration', location: 'Atlanta, GA', since: 'Feb 1, 2025' },
  },
  medical: {
    badge: 'Practice admin', badgeVariant: 'brand', readOnly: false,
    fields: [{ ...F.name, label: 'Practice name' }, F.email, F.phone, F.location, { key: 'account', label: 'Account type', icon: IdCard }, F.since],
    values: { name: 'Northside Spine & Pain', phone: '+1 (404) 555-0190', location: 'Atlanta, GA', account: 'Medical portal', since: 'Apr 12, 2025' },
  },
  internal: {
    badge: 'Non-provider staff', badgeVariant: 'neutral', readOnly: true,
    fields: [F.name, F.email, F.phone, { key: 'company', label: 'Practice', icon: Building2 }, F.location],
    values: { phone: '+1 (404) 555-0147', company: 'Northside Spine & Pain', location: 'Atlanta, GA' },
  },
  provider: {
    badge: 'Provider', badgeVariant: 'brand', readOnly: true,
    fields: [F.name, F.email, F.phone, { key: 'company', label: 'Practice', icon: Building2 }, F.location],
    values: { phone: '+1 (312) 555-0122', company: 'Lakeview Orthopedics', location: 'Chicago, IL' },
  },
  'non-provider': {
    badge: 'Staff member', badgeVariant: 'warning', readOnly: true,
    fields: [F.name, F.email, F.phone, { key: 'company', label: 'Practice', icon: Building2 }, F.location],
    values: { phone: '+1 (813) 555-0177', company: 'Harbor Legal Group', location: 'Tampa, FL' },
  },
  attorney: {
    badge: 'Attorney', badgeVariant: 'warning', readOnly: false,
    fields: [
      F.name, F.email, F.phone,
      { key: 'firm', label: 'Law firm', icon: Building2 },
      { key: 'area', label: 'Practice area', icon: Scale, editable: true },
      { key: 'bar', label: 'Bar number', icon: IdCard, editable: true },
      F.location,
      { key: 'account', label: 'Account type', icon: Briefcase },
    ],
    values: { phone: '+1 (404) 555-0111', firm: 'Mercer & Associates', area: 'Personal injury', bar: 'GA 448812', location: 'Atlanta, GA', account: 'Attorney portal' },
  },
  'company-admin': {
    badge: 'Company admin', badgeVariant: 'warning', readOnly: false,
    fields: [F.name, F.email, F.phone, { key: 'company', label: 'Company', icon: Building2 }, F.location],
    values: { phone: '+1 (813) 555-0102', company: 'Harbor Legal Group', location: 'Tampa, FL' },
  },
};

export function ProfileView({ role }: { role: PreviewRole }) {
  const cfg = PROFILE_CONFIG[role];
  const person = ROLE_PERSON[role];
  const initial = React.useMemo(() => ({ name: person.name, email: person.email, ...cfg.values }), [person, cfg]);
  const [values, setValues] = React.useState<Record<string, string>>(initial);
  const [draft, setDraft] = React.useState<Record<string, string>>(initial);
  const [editing, setEditing] = React.useState(false);
  const [nameErr, setNameErr] = React.useState('');
  const [photo, setPhoto] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [busy, save] = useFakeSave();

  const sections = React.useMemo(
    () => [
      { id: 'details', label: 'Details' },
      { id: 'password', label: 'Password' },
      { id: 'two-factor', label: 'Two-step verification' },
      { id: 'devices', label: 'Trusted devices' },
      { id: 'sessions', label: 'Sessions' },
    ],
    []
  );

  const onSave = () => {
    if (!draft.name?.trim()) {
      setNameErr('Name is required.');
      return;
    }
    setNameErr('');
    save(() => {
      setValues(draft);
      setEditing(false);
    });
  };

  return (
    <div>
      <PageHeader
        title="My profile"
        description="Your account information and how you sign in."
        actions={<Button variant="outline" asChild><Link href={P(role, '/settings')}><Settings className="h-4 w-4" /> Settings</Link></Button>}
      />

      <div className="mb-6 flex flex-col gap-5 rounded-xl border bg-card p-5 shadow-surface sm:flex-row sm:items-center">
        <div className="relative w-fit">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-20 w-20 rounded-full object-cover" />
          ) : (
            <Avatar name={values.name} className="h-20 w-20 text-xl" />
          )}
          <button
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border bg-card shadow-xs hover:bg-accent"
            aria-label="Change photo"
          >
            <Camera className="h-4 w-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 2 * 1024 * 1024) {
                toast.error('Choose an image under 2 MB');
                return;
              }
              setPhoto(URL.createObjectURL(f));
              toast.success('Photo updated (preview)');
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-semibold tracking-[-0.01em]">{values.name}</p>
          <p className="text-sm text-muted-foreground">{values.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant={cfg.badgeVariant}>{cfg.badge}</Badge>
            <Badge variant="outline">{ROLE_LABELS[role]}</Badge>
          </div>
        </div>
        {photo && (
          <Button variant="ghost" size="sm" onClick={() => setPhoto(null)}>Remove photo</Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
        <div className="hidden lg:block"><SectionNav items={sections} /></div>
        <div className="space-y-6">
          <Section
            id="details"
            title="Details"
            description={cfg.readOnly ? 'Managed by your practice administrator.' : 'Shown to people you work with.'}
            actions={
              !cfg.readOnly &&
              (editing ? (
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={() => { setDraft(values); setEditing(false); setNameErr(''); }}>Cancel</Button>
                  <Button size="sm" onClick={onSave} disabled={busy}>{busy && <Loader className="h-4 w-4" />} Save</Button>
                </div>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>
              ))
            }
          >
            {cfg.readOnly && (
              <p className="mb-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" /> To update your profile details, please contact your practice administrator.
              </p>
            )}
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {cfg.fields.map(f => {
                const Icon = f.icon;
                const canEdit = editing && f.editable;
                return (
                  <div key={f.key} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                      <dt className="text-xs text-muted-foreground">{f.label}</dt>
                      {canEdit ? (
                        <>
                          <Input className="mt-1 h-8" value={draft[f.key] || ''} onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))} aria-label={f.label} />
                          {f.key === 'name' && nameErr && <p className="mt-1 text-xs text-rose-600">{nameErr}</p>}
                        </>
                      ) : (
                        <dd className="truncate text-sm font-medium">{values[f.key] || '—'}</dd>
                      )}
                    </div>
                  </div>
                );
              })}
            </dl>
          </Section>
          <PasswordSection />
          <TwoFactorSection initialOn={role !== 'provider' && role !== 'non-provider'} />
          <TrustedDevicesSection />
          <SessionsSection />
        </div>
      </div>
    </div>
  );
}
