'use client';

import { useMemo, useState } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserPlus, Copy, Check, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import { ExistingUserResend, type ExistingUser } from '@/components/admin/existing-user-resend';

import { Loader } from '@/components/ui/loader';
type Role = 'attorney' | 'provider' | 'non-provider' | 'other';

interface MergedContact {
  key: string;            // `${clientId}:${mondayItemId}`
  mondayItemId: string;
  contactName: string;
  email: string;
  portalId: string;
  clientId: string;
  clientName: string;
  clientNames: string[];  // every practice this contact appears in (merged occurrences)
  boardId: string;
  portalIdColumnId: string | null;
}

export interface InviteEndpoints {
  contactDirectory: (companyId: string) => string;
  inviteExternal: string;
  inviteAttorney: string;
}

const ADMIN_ENDPOINTS: InviteEndpoints = {
  contactDirectory: (companyId: string) => `/api/admin/companies/${encodeURIComponent(companyId)}/contact-directory`,
  inviteExternal: '/api/admin/external-users/invite',
  inviteAttorney: '/api/admin/attorneys/invite',
};

// Invite a user directly into a company. Mirrors the company-admin "Add User"
// modal: Monday.com Contact Directory picker (auto-fill name/email), role
// (Attorney/Provider/Non-Provider/Other), and an email invite. Scopes the new
// user to this company. Endpoints are configurable so the same dialog works on
// both the admin and medical-practice sides.
export function CompanyInviteUserDialog({ company, onInvited, endpoints = ADMIN_ENDPOINTS }: { company: any; onInvited: () => void; endpoints?: InviteEndpoints }) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const clientList = useMemo(() => {
    const list: { clientId: string; clientName: string }[] = Array.isArray(company?.clients) && company.clients.length > 0
      ? company.clients.map((c: any) => ({ clientId: String(c.clientId), clientName: c.clientName || String(c.clientId) }))
      : (company?.clientId ? [{ clientId: String(company.clientId), clientName: company.clientName || 'Practice' }] : []);
    const seen = new Set<string>();
    return list.filter(c => c.clientId && !seen.has(c.clientId) && seen.add(c.clientId));
  }, [company]);

  const [contacts, setContacts] = useState<MergedContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [selectedContact, setSelectedContact] = useState('manual');

  const emptyForm = {
    name: '', email: '', role: 'attorney' as Role, customRole: '',
    clientId: clientList[0]?.clientId || '',
    mondayItemId: '', mondayBoardId: '', portalIdColumnId: '',
  };
  const [form, setForm] = useState(emptyForm);
  const [confirmDomain, setConfirmDomain] = useState(false);
  // Set when the server reports the email already belongs to a portal user.
  const [existingUser, setExistingUser] = useState<ExistingUser | null>(null);
  const [credentials, setCredentials] = useState<{ email: string; temporaryPassword: string; emailSent: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  // Manual invite: which linked practices' Monday Contact Directory to create the
  // new contact in. Defaults to ALL of the company's clients.
  const [dirClientIds, setDirClientIds] = useState<string[]>(clientList.map(c => c.clientId));

  const reset = () => {
    setForm({ ...emptyForm, clientId: clientList[0]?.clientId || '' });
    setSelectedContact('manual');
    setConfirmDomain(false);
    setExistingUser(null);
    setDirClientIds(clientList.map(c => c.clientId));
  };
  const toggleDirClient = (id: string) =>
    setDirClientIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  // Fetch the company-scoped Monday Contact Directory (already filtered to this
  // company across all its linked practices — not every contact on the board).
  const loadContacts = async () => {
    if (!company?.companyId) return;
    setLoadingContacts(true);
    try {
      const res = await fetch(endpoints.contactDirectory(company.companyId), { credentials: 'include' });
      const data = res.ok ? await res.json() : null;
      const list: MergedContact[] = (data?.contacts || []).map((ct: any): MergedContact => ({
        key: `${ct.clientId}:${ct.mondayItemId}`,
        mondayItemId: String(ct.mondayItemId),
        contactName: ct.contactName || '',
        email: (ct.email || '').toLowerCase(),
        portalId: ct.portalId || '',
        clientId: String(ct.clientId || ''),
        clientName: ct.clientName || '',
        // Every practice this contact exists in (a contact can be on several linked
        // practices' boards) — shown so the admin sees the same as the company-admin view.
        clientNames: Array.from(new Set(
          (Array.isArray(ct.occurrences) && ct.occurrences.length > 0
            ? ct.occurrences.map((o: any) => o.clientName)
            : [ct.clientName]
          ).filter(Boolean)
        )),
        boardId: String(ct.boardId || ''),
        portalIdColumnId: ct.portalIdColumnId || null,
      }));
      setContacts(list);
    } catch {
      setContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  };

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (o) { reset(); setContacts([]); loadContacts(); }
    else reset();
  };

  const handleSelectContact = (val: string) => {
    setSelectedContact(val);
    if (val === 'manual') {
      setForm(f => ({ ...f, mondayItemId: '', mondayBoardId: '', portalIdColumnId: '', clientId: clientList[0]?.clientId || '' }));
      return;
    }
    const ct = contacts.find(c => c.key === val);
    if (!ct) return;
    setForm(f => ({
      ...f,
      name: ct.contactName || f.name,
      email: ct.email || f.email,
      clientId: ct.clientId,
      mondayItemId: ct.mondayItemId,
      mondayBoardId: ct.boardId,
      portalIdColumnId: ct.portalIdColumnId || '',
    }));
  };

  const submit = async (skipDomainCheck = false) => {
    if (!form.name.trim() || !form.email.trim()) { toast.error('Name and email are required'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) { toast.error('Enter a valid email address'); return; }
    if (form.role === 'other' && !form.customRole.trim()) { toast.error('Enter a custom role for "Other"'); return; }

    const domain = (company?.companyDomain || '').toLowerCase();
    const emailDomain = form.email.split('@')[1]?.toLowerCase();
    if (!skipDomainCheck && domain && emailDomain && emailDomain !== domain) { setConfirmDomain(true); return; }

    setSubmitting(true);
    try {
      const monday = form.mondayItemId
        ? { mondayItemId: form.mondayItemId, mondayBoardId: form.mondayBoardId, portalIdColumnId: form.portalIdColumnId || undefined }
        : {};
      // Manual invite → create Monday Contact Directory entries in the chosen practices.
      const manualInvite = !form.mondayItemId && dirClientIds.length > 0;
      const manualDirectory = manualInvite ? { directoryClientIds: dirClientIds } : {};
      // The user's PRIMARY clientId must be one of the practices actually selected —
      // on a manual invite `form.clientId` is still the company's first client, which
      // may be a practice the admin unchecked. If so, fall back to the first selected
      // practice. Otherwise the user is scoped to a practice they didn't pick, breaking
      // the Practice column AND later dashboard assignment (cross-client guard).
      const primaryClientId = (manualInvite && !dirClientIds.includes(form.clientId))
        ? dirClientIds[0]
        : form.clientId;
      let res: Response;
      if (form.role === 'attorney') {
        // Attorneys are a separate stakeholder type — invite via the attorney
        // endpoint, tied to the practices the admin selected (or all linked practices).
        const attorneyClientIds = manualInvite
          ? dirClientIds
          : (form.clientId ? [form.clientId] : clientList.map(c => c.clientId));
        res = await fetch(endpoints.inviteAttorney, {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim(),
            clientIds: attorneyClientIds,
            companyId: company?.companyId,
            ...monday,
            ...manualDirectory,
          }),
        });
      } else {
        if (!primaryClientId) { toast.error('This company has no linked practice to assign the user to'); setSubmitting(false); return; }
        res = await fetch(endpoints.inviteExternal, {
          method: 'POST',
          headers: csrfHeaders({ 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({
            name: form.name.trim(),
            email: form.email.trim(),
            role: form.role,
            customRole: form.role === 'other' ? form.customRole.trim() : undefined,
            clientId: primaryClientId,
            companyId: company?.companyId,
            ...monday,
            ...manualDirectory,
          }),
        });
      }
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Invitation sent');
        onInvited();
        if (data.temporaryPassword) {
          setCredentials({ email: form.email.trim(), temporaryPassword: data.temporaryPassword, emailSent: !!data.emailSent });
        }
        setOpen(false);
        reset();
      } else if (data.existingUser) {
        setExistingUser(data.existingUser);
      } else {
        toast.error(data.error || 'Failed to send invitation');
      }
    } catch {
      toast.error('Failed to send invitation');
    } finally {
      setSubmitting(false);
      setConfirmDomain(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => onOpenChange(true)} className="gap-1.5">
        <UserPlus className="h-4 w-4" /> Add User
      </Button>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Add User to {company?.companyName || 'company'}</DialogTitle>
            <DialogDescription>
              Invite a new user to this organization. They will receive an email with login credentials.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            {/* Monday.com Contact Directory */}
            <div className="grid gap-2">
              <Label>Monday.com Contact Directory</Label>
              <Select value={selectedContact} onValueChange={handleSelectContact} disabled={loadingContacts}>
                <SelectTrigger>
                  <SelectValue placeholder={loadingContacts ? 'Loading contacts…' : contacts.length > 0 ? 'Select from Contact Directory' : 'No contacts found'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Enter Manually</SelectItem>
                  {contacts.map((ct) => {
                    const alreadyInvited = !!ct.portalId && ct.portalId.trim() !== '';
                    return (
                      <SelectItem key={ct.key} value={ct.key} disabled={alreadyInvited}>
                        {ct.contactName}{ct.email ? ` (${ct.email})` : ''}{ct.clientNames.length > 0 ? ` — ${ct.clientNames.join(', ')}` : ''}{alreadyInvited ? ' - Already Invited' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {loadingContacts && (
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader className="h-3 w-3" /> Fetching contacts from Monday.com…
                </div>
              )}
              <p className="text-xs text-gray-500">Select a contact to auto-fill name and email, or enter manually.</p>
            </div>

            {/* Manual invite: choose which practices' Monday Contact Directory to create the entry in. */}
            {selectedContact === 'manual' && clientList.length > 0 && (
              <div className="grid gap-2">
                <Label>Create Contact Directory entry in</Label>
                <div className="rounded-md border p-2 space-y-1.5">
                  {clientList.map((c) => (
                    <label key={c.clientId} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={dirClientIds.includes(c.clientId)}
                        onChange={() => toggleDirClient(c.clientId)}
                      />
                      <span>{c.clientName}</span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-500">
                  A new Monday contact (linked to {company?.companyName || 'this company'}) is created in each selected practice's Contact Directory.
                </p>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="inv-name">Full Name <span className="text-red-500">*</span></Label>
              <Input id="inv-name" placeholder="John Doe" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="inv-email">Email Address <span className="text-red-500">*</span></Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input id="inv-email" type="email" placeholder="user@example.com" className="pl-10" value={form.email} onChange={(e) => { setForm({ ...form, email: e.target.value.toLowerCase() }); setExistingUser(null); }} />
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Role <span className="text-red-500">*</span></Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as Role })}>
                <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="attorney">Attorney</SelectItem>
                  <SelectItem value="provider">Provider</SelectItem>
                  <SelectItem value="non-provider">Non-Provider</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              {form.role === 'other' && (
                <div className="grid gap-2 mt-1">
                  <Label htmlFor="inv-custom">Custom Role <span className="text-red-500">*</span></Label>
                  <Input id="inv-custom" placeholder="e.g. Paralegal, Case Manager" value={form.customRole} onChange={(e) => setForm({ ...form, customRole: e.target.value })} />
                  <p className="text-xs text-gray-500">This title is shown to the user and in their invitation email. They receive standard external (Non-Provider) access.</p>
                </div>
              )}
            </div>

            {existingUser && (
              <ExistingUserResend
                user={existingUser}
                side={endpoints.inviteExternal.startsWith('/api/medical') ? 'medical' : 'admin'}
                onResent={onInvited}
              />
            )}

            {confirmDomain && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                The email domain doesn’t match <span className="font-medium">{company?.companyDomain}</span>. Invite anyway?
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setConfirmDomain(false)}>Cancel</Button>
                  <Button size="sm" onClick={() => submit(true)} disabled={submitting}>Invite anyway</Button>
                </div>
              </div>
            )}
          </div>

          {!confirmDomain && (
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
              <Button onClick={() => submit(false)} disabled={submitting}>
                {submitting ? <><Loader className="h-4 w-4 mr-2" /> Sending…</> : 'Send Invitation'}
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>

      {/* Temp-password credentials (share manually if the invite email didn't arrive) */}
      <Dialog open={!!credentials} onOpenChange={(o) => { if (!o) setCredentials(null); }}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Invitation created</DialogTitle>
            <DialogDescription>
              {credentials?.emailSent ? 'An invite email was sent. ' : 'The invite email could not be sent. '}
              Share these credentials with the user if needed.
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
