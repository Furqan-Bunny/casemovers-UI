'use client';

import { useMemo, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, UserCog, Copy, Check, Mail, Phone, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';

import { Loader } from '@/components/ui/loader';
type Mode = 'invite' | 'promote';

// Shows a company's current admin on the admin portal's company page and lets a
// super admin add one (company created without an admin) or change it — either by
// inviting a new person or by promoting an existing user of this company. All checks
// (company membership, role, sessions) are enforced server-side by
// /api/admin/external-companies/admin.
export function CompanyAdminPanel({ company, members, onChanged }: { company: any; members: any[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('invite');
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [selectedUserId, setSelectedUserId] = useState('');
  const [confirmDomain, setConfirmDomain] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [credentials, setCredentials] = useState<{ email: string; temporaryPassword: string; emailSent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const adminEmail = String(company?.adminEmail || '').toLowerCase();
  const hasAdmin = !!adminEmail;
  const adminMember = useMemo(
    () => (members || []).find((m: any) => String(m.email || '').toLowerCase() === adminEmail),
    [members, adminEmail]
  );

  // Existing company users who can be made admin (server re-validates all of this).
  const eligible = useMemo(
    () => (members || []).filter((m: any) =>
      m.role !== 'company_admin' &&
      m.status !== 'revoked' &&
      m.status !== 'expired' &&
      String(m.email || '').toLowerCase() !== adminEmail
    ),
    [members, adminEmail]
  );

  const isRevoked = company?.status === 'revoked';

  const reset = () => {
    setMode('invite');
    setForm({ name: '', email: '', phone: '' });
    setSelectedUserId('');
    setConfirmDomain(false);
  };

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (!o) reset();
  };

  const submit = async (skipDomainCheck = false) => {
    if (mode === 'invite') {
      if (!form.name.trim() || !form.email.trim()) { toast.error('Name and email are required'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { toast.error('Enter a valid email address'); return; }
      const domain = String(company?.companyDomain || '').toLowerCase();
      const emailDomain = form.email.trim().split('@')[1]?.toLowerCase();
      if (!skipDomainCheck && domain && emailDomain && emailDomain !== domain) { setConfirmDomain(true); return; }
    } else if (!selectedUserId) {
      toast.error('Select a user');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/external-companies/admin', {
        method: 'POST',
        headers: csrfHeaders({ 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(mode === 'invite'
          ? { companyDocId: company.id, mode, adminName: form.name.trim(), adminEmail: form.email.trim(), adminPhone: form.phone.trim() || undefined }
          : { companyDocId: company.id, mode, externalUserId: selectedUserId }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Company admin updated');
        if (data.temporaryPassword) {
          setCredentials({ email: data.admin?.email || form.email.trim(), temporaryPassword: data.temporaryPassword, emailSent: !!data.emailSent });
        }
        setOpen(false);
        reset();
        onChanged();
      } else {
        toast.error(data.error || 'Failed to update company admin');
      }
    } catch {
      toast.error('Failed to update company admin');
    } finally {
      setSubmitting(false);
      setConfirmDomain(false);
    }
  };

  return (
    <>
      <div className="mt-4 rounded-md border bg-gray-50 px-4 py-3 flex items-center gap-3 flex-wrap">
        <span className="h-9 w-9 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
          <ShieldCheck className="h-5 w-5 text-purple-600" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-gray-500">Company Admin</p>
          {hasAdmin ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-gray-900">{company.adminName || adminEmail}</span>
              <span className="text-sm text-gray-500">{adminEmail}</span>
              {adminMember?.status && (
                <Badge variant="outline" className="text-[10px] capitalize">{adminMember.status}</Badge>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-500 italic">No company admin yet</p>
          )}
        </div>
        <Button size="sm" variant={hasAdmin ? 'outline' : 'default'} className="gap-1.5" onClick={() => onOpenChange(true)} disabled={isRevoked}
          title={isRevoked ? 'Restore the company before assigning an admin' : undefined}>
          <UserCog className="h-4 w-4" /> {hasAdmin ? 'Change Admin' : 'Add Admin'}
        </Button>
      </div>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{hasAdmin ? 'Change' : 'Add'} Company Admin — {company?.companyName || 'Company'}</DialogTitle>
            <DialogDescription>
              Invite a new person as the company admin, or choose an existing user of this company.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant={mode === 'invite' ? 'default' : 'outline'} size="sm" onClick={() => { setMode('invite'); setConfirmDomain(false); }}>
                Invite new person
              </Button>
              <Button type="button" variant={mode === 'promote' ? 'default' : 'outline'} size="sm" onClick={() => { setMode('promote'); setConfirmDomain(false); }}>
                Choose existing user
              </Button>
            </div>

            {mode === 'invite' ? (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="ca-name">Full Name <span className="text-red-500">*</span></Label>
                  <Input id="ca-name" placeholder="Andy B" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="ca-email">Email Address <span className="text-red-500">*</span></Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input id="ca-email" type="email" placeholder="andy@company.com" className="pl-10" value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value.toLowerCase() })} />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="ca-phone">Phone Number (Optional)</Label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input id="ca-phone" type="tel" placeholder="+1234567890" className="pl-10" value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <p className="text-xs text-gray-500">For 2FA SMS verification. Include country code.</p>
                </div>
                <p className="text-xs text-gray-500">They will receive an email with their login credentials.</p>
              </>
            ) : (
              <div className="grid gap-2">
                <Label>User <span className="text-red-500">*</span></Label>
                <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={eligible.length === 0}>
                  <SelectTrigger>
                    <SelectValue placeholder={eligible.length > 0 ? 'Select a user of this company' : 'No eligible users in this company'} />
                  </SelectTrigger>
                  <SelectContent>
                    {eligible.map((m: any) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name || m.email}{m.email ? ` (${m.email})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-gray-500">They keep their login and will be signed out once so the new role applies.</p>
              </div>
            )}

            {hasAdmin && (
              <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  <span className="font-medium">{company.adminName || adminEmail}</span> will no longer be the company admin.
                  They will become a regular member (Non-Provider) and be signed out of their current sessions.
                </span>
              </div>
            )}

            {confirmDomain && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                The email domain doesn’t match <span className="font-medium">{company?.companyDomain}</span>. Continue anyway?
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setConfirmDomain(false)}>Cancel</Button>
                  <Button size="sm" onClick={() => submit(true)} disabled={submitting}>Continue</Button>
                </div>
              </div>
            )}
          </div>

          {!confirmDomain && (
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
              <Button onClick={() => submit(false)} disabled={submitting || (mode === 'promote' && !selectedUserId)}>
                {submitting
                  ? <><Loader className="h-4 w-4 mr-2" /> Saving…</>
                  : mode === 'invite' ? 'Send Invitation' : 'Make Company Admin'}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Temp-password credentials (share manually if the invite email didn't arrive) */}
      <Dialog open={!!credentials} onOpenChange={(o) => { if (!o) setCredentials(null); }}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Company admin invited</DialogTitle>
            <DialogDescription>
              {credentials?.emailSent ? 'An invite email was sent. ' : 'The invite email could not be sent. '}
              Share these credentials with the admin if needed.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between rounded-md border px-3 py-2">
              <span className="text-gray-500">Email</span>
              <span className="font-medium">{credentials?.email}</span>
            </div>
            <div className="flex items-center justify-between rounded-md border px-3 py-2">
              <span className="text-gray-500">Temporary password</span>
              <span className="flex items-center gap-2">
                <code className="font-mono">{credentials?.temporaryPassword}</code>
                <button
                  type="button"
                  onClick={() => {
                    if (credentials?.temporaryPassword) {
                      navigator.clipboard.writeText(credentials.temporaryPassword);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }
                  }}
                  className="text-gray-500 hover:text-indigo-600"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </button>
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setCredentials(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
