'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, ShieldCheck, Smartphone, Monitor, Puzzle, LogOut, Laptop, MessageSquare, Mail, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Section } from '@/components/layout/page-kit';
import { SESSIONS, TRUSTED_DEVICES, PASSWORD_RULES } from '../../_mock/admin';
import { Field, PasswordInput, PasswordChecklist, passwordOk, useConfirm, maskPhone } from './shared';
import { useLiveAction } from '../live-api';
import type { AccountDevice, AccountSession } from '@/lib/v2/repo/account';

import { Loader } from '@/components/ui/loader';
/** Fake async save: short spinner then toast. */
export function useFakeSave() {
  const [busy, setBusy] = React.useState(false);
  const run = (after?: () => void, message = 'Saved (preview)') => {
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      after?.();
      toast.success(message);
    }, 700);
  };
  return [busy, run] as const;
}

/* ---------------- Password change ---------------- */

/** live: change the signed-in person's password on the AWS database (verifies the current one, ends other sessions). */
export function PasswordSection({ id = 'password', description, live }: { id?: string; description?: string; live?: boolean }) {
  const [cur, setCur] = React.useState('');
  const [next, setNext] = React.useState('');
  const [conf, setConf] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [fakeBusy, save] = useFakeSave();
  const [liveBusy, setLiveBusy] = React.useState(false);
  const busy = fakeBusy || liveBusy;
  const run = useLiveAction();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!cur) er.cur = 'Enter your current password.';
    if (!passwordOk(next)) er.next = 'The new password does not meet every rule below.';
    else if (next === cur) er.next = 'The new password must be different from the current one.';
    if (conf !== next) er.conf = 'The passwords do not match.';
    if (!live && cur && cur.length < 4) er.cur = 'The current password is not correct.';
    setErrors(er);
    if (Object.keys(er).length) return;
    if (live) {
      setLiveBusy(true);
      const r = await run<{ sessionsEnded: number }>('/account/password', 'POST', { current: cur, next },
        x => `Password changed. ${x.sessionsEnded ? `${x.sessionsEnded} other session${x.sessionsEnded === 1 ? ' was' : 's were'} signed out.` : 'You had no other sessions.'}`);
      setLiveBusy(false);
      if (r) { setCur(''); setNext(''); setConf(''); }
      return;
    }
    save(() => {
      setCur('');
      setNext('');
      setConf('');
    }, 'Password changed (preview). Other sessions were signed out.');
  };

  return (
    <Section id={id} title="Password" description={description || 'Use a password you do not use anywhere else. Changing it signs out your other sessions.'}>
      <form onSubmit={submit} className="grid max-w-xl gap-4">
        <Field label="Current password" error={errors.cur} htmlFor={`${id}-cur`}>
          <PasswordInput id={`${id}-cur`} value={cur} onChange={setCur} autoComplete="current-password" />
        </Field>
        <Field label="New password" error={errors.next} htmlFor={`${id}-new`}>
          <PasswordInput id={`${id}-new`} value={next} onChange={setNext} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" error={errors.conf} htmlFor={`${id}-conf`}>
          <PasswordInput id={`${id}-conf`} value={conf} onChange={setConf} autoComplete="new-password" />
        </Field>
        <PasswordChecklist value={next} confirm={conf} />
        <div>
          <Button type="submit" disabled={busy} className="min-w-[160px]">
            {busy ? <Loader className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {busy ? 'Changing…' : 'Change password'}
          </Button>
        </div>
      </form>
    </Section>
  );
}

/* ---------------- Two-factor wizard ---------------- */

/** live: no text message is sent (no SMS provider in the new UI yet); the number is saved and 2FA is marked on. */
export function TwoFactorWizard({ open, onOpenChange, onEnabled, live }: { open: boolean; onOpenChange: (o: boolean) => void; onEnabled: (phone: string) => void | Promise<boolean | void>; live?: boolean }) {
  const [step, setStep] = React.useState<'phone' | 'verify'>('phone');
  const [phone, setPhone] = React.useState('+1 ');
  const [code, setCode] = React.useState('');
  const [err, setErr] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [countdown, setCountdown] = React.useState(0);

  React.useEffect(() => {
    if (!open) {
      setStep('phone');
      setCode('');
      setErr('');
    }
  }, [open]);
  React.useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const normalized = '+' + phone.replace(/\D/g, '');
  const sendCode = () => {
    if (!/^\+[1-9]\d{10,14}$/.test(normalized)) {
      setErr('Enter a valid mobile number with country code, for example +1 404 555 0134.');
      return;
    }
    setErr('');
    if (live) {
      setBusy(true);
      Promise.resolve(onEnabled(normalized)).then(ok => { setBusy(false); if (ok !== false) onOpenChange(false); });
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setStep('verify');
      setCountdown(30);
      toast.success(`Code sent to ${maskPhone(normalized)} (preview: use any 6 digits)`);
    }, 600);
  };
  const verify = () => {
    if (!/^\d{6}$/.test(code)) {
      setErr('Enter the 6-digit code.');
      return;
    }
    if (code === '000000') {
      setErr('That code is not correct. Check the text message and try again.');
      return;
    }
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      onEnabled(normalized);
      onOpenChange(false);
      toast.success('Two-step verification is on');
    }, 600);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Turn on two-step verification</DialogTitle>
          <DialogDescription>
            {live
              ? 'Test database: no text message is sent from the new UI yet. The number is saved and two-step verification is marked on.'
              : step === 'phone' ? 'We will text a code to this number each time you sign in from a new device.' : `Enter the 6-digit code sent to ${maskPhone(normalized)}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="mb-1 flex gap-1.5">
          {['Phone number', 'Verify code'].map((s, i) => (
            <div key={s} className="flex-1">
              <div className={cn('h-1 rounded-full', (step === 'verify' ? 1 : 0) >= i ? 'bg-secondary-500' : 'bg-slate-200')} />
              <p className="mt-1 text-[11px] text-muted-foreground">{i + 1}. {s}</p>
            </div>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.15 }}>
            {step === 'phone' ? (
              <Field label="Mobile number" error={err} hint="Include the country code. US numbers start with +1.">
                <Input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+1 404 555 0134" autoFocus />
              </Field>
            ) : (
              <div className="space-y-3">
                <Field label="Verification code" error={err}>
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="text-center font-mono text-lg tracking-[0.5em]"
                    autoFocus
                  />
                </Field>
                <p className="text-xs text-muted-foreground">
                  Did not get it?{' '}
                  {countdown > 0 ? (
                    <span className="tabular">Resend in {countdown}s</span>
                  ) : (
                    <button
                      type="button"
                      className="font-medium text-blue-600 hover:underline"
                      onClick={() => {
                        setCountdown(30);
                        toast.success('A new code is on its way');
                      }}
                    >
                      Resend code
                    </button>
                  )}
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
        <DialogFooter className="gap-2">
          {step === 'phone' ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={sendCode} disabled={busy}>{busy && <Loader className="h-4 w-4" />} {live ? 'Save and turn on' : 'Send code'}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => { setStep('phone'); setErr(''); }}>Back</Button>
              <Button onClick={verify} disabled={busy || code.length !== 6}>{busy && <Loader className="h-4 w-4" />} Verify and turn on</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** live = { on, phone (already masked) }: reads and writes mfa_enabled / mfa_phone on the AWS database. */
export function useTwoFactor(initialOn: boolean, initialPhone = '+14045550134', live?: { on: boolean; phone: string }) {
  const [on, setOn] = React.useState(live ? live.on : initialOn);
  const [phone, setPhone] = React.useState(live ? live.phone : initialOn ? initialPhone : '');
  React.useEffect(() => { if (live) { setOn(live.on); setPhone(live.phone); } }, [live?.on, live?.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [wizard, setWizard] = React.useState(false);
  const [confirm, confirmNode] = useConfirm();
  const run = useLiveAction();
  const askDisable = () =>
    confirm({
      title: 'Turn off two-step verification?',
      description: 'You will sign in with your password only. Anyone with your password could get into your account.',
      confirmLabel: 'Turn off',
      destructive: true,
      onConfirm: async () => {
        if (live) {
          const r = await run('/account/mfa', 'PUT', { enabled: false }, 'Two-step verification is off');
          if (r) { setOn(false); setPhone(''); }
          return;
        }
        setOn(false);
        setPhone('');
        toast.success('Two-step verification is off');
      },
    });
  const enable = async (p: string) => {
    if (!live) { setOn(true); setPhone(p); return; }
    const r = await run<{ phone: string }>('/account/mfa', 'PUT', { enabled: true, phone: p }, 'Two-step verification is on');
    if (!r) return false;
    setOn(true);
    setPhone(r.phone);
    return true;
  };
  const nodes = (
    <>
      <TwoFactorWizard open={wizard} onOpenChange={setWizard} onEnabled={enable} live={!!live} />
      {confirmNode}
    </>
  );
  return { on, phone, openWizard: () => setWizard(true), askDisable, nodes };
}

export function TwoFactorSection({ id = 'two-factor', initialOn = true, live }: { id?: string; initialOn?: boolean; live?: { on: boolean; phone: string } }) {
  const tf = useTwoFactor(initialOn, undefined, live);
  return (
    <Section id={id} title="Two-step verification" description="A text-message code when you sign in from a new device.">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tf.on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>
            <MessageSquare className="h-4 w-4" />
          </span>
          <div>
            <p className="flex items-center gap-2 text-sm font-medium">SMS verification {tf.on ? <Badge variant="success">On</Badge> : <Badge variant="neutral">Off</Badge>}</p>
            <p className="text-sm text-muted-foreground">{tf.on ? (tf.phone ? `Codes go to ${maskPhone(tf.phone)}.` : 'On, but no phone number is saved.') : 'Add a mobile number to protect your account.'}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {tf.on ? (
            <>
              <Button variant="outline" size="sm" onClick={tf.openWizard}>Change number</Button>
              <Button variant="outline" size="sm" onClick={tf.askDisable}>Turn off</Button>
            </>
          ) : (
            <Button size="sm" onClick={tf.openWizard}><ShieldCheck className="h-4 w-4" /> Turn on</Button>
          )}
        </div>
      </div>
      {tf.on && <p className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">You will be asked for a code when you sign in from a device you have not trusted.</p>}
      {tf.nodes}
    </Section>
  );
}

/* ---------------- Trusted devices ---------------- */

export function TrustedDevicesSection({ id = 'devices', live }: { id?: string; live?: AccountDevice[] }) {
  const [devices, setDevices] = React.useState<{ id: string; device: string; added: string; expires: string; current: boolean; expired?: boolean }[]>(live ?? TRUSTED_DEVICES);
  React.useEffect(() => { if (live) setDevices(live); }, [live]);
  const [confirm, confirmNode] = useConfirm();
  const run = useLiveAction();
  const forgetAll = async () => {
    if (live) { await run('/account/devices', 'DELETE', undefined, 'All devices forgotten'); return; }
    setDevices([]);
    toast.success('All devices forgotten');
  };
  const forget = async (d: { id: string }) => {
    if (live) { await run(`/account/devices/${encodeURIComponent(d.id)}`, 'DELETE', undefined, 'Device forgotten'); return; }
    setDevices(ds => ds.filter(x => x.id !== d.id));
    toast.success('Device forgotten');
  };
  return (
    <Section
      id={id}
      title="Trusted devices"
      description="These devices skip the text-message code for 30 days."
      actions={
        devices.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => confirm({ title: 'Forget all trusted devices?', description: 'Every device, including this one, will need a code at the next sign-in.', confirmLabel: 'Forget all', destructive: true, onConfirm: () => { void forgetAll(); } })}>
            Forget all
          </Button>
        )
      }
    >
      {devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">No trusted devices. You will be asked for a code at every new sign-in.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          <AnimatePresence initial={false}>
            {devices.map(d => (
              <motion.li key={d.id} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 px-4 py-3">
                <Laptop className="h-4 w-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{d.device} {d.current && <Badge variant="brand" className="ml-1">This device</Badge>}</p>
                  <p className="text-xs text-muted-foreground tabular">Trusted {d.added} · {d.expired ? 'expired' : 'expires'} {d.expires}</p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => void forget(d)}>Remove</Button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {confirmNode}
    </Section>
  );
}

/* ---------------- Sessions ---------------- */

export function SessionsSection({ id = 'sessions', live }: { id?: string; live?: AccountSession[] }) {
  const [sessions, setSessions] = React.useState<{ id: string; device: string; location: string; ip: string; lastActive: string; current: boolean; kind: string }[]>(live ?? SESSIONS);
  React.useEffect(() => { if (live) setSessions(live); }, [live]);
  const [confirm, confirmNode] = useConfirm();
  const run = useLiveAction();
  const signOutOthers = async () => {
    if (live) { await run<{ sessionsEnded: number }>('/account/sessions', 'DELETE', undefined, r => `${r.sessionsEnded} other session${r.sessionsEnded === 1 ? '' : 's'} signed out`); return; }
    setSessions(s => s.filter(x => x.current));
    toast.success('Other sessions signed out');
  };
  const signOutOne = async (sid: string) => {
    if (live) { await run(`/account/sessions/${encodeURIComponent(sid)}`, 'DELETE', undefined, 'Session signed out'); return; }
    setSessions(ss => ss.filter(x => x.id !== sid));
    toast.success('Session signed out');
  };
  const others = sessions.filter(s => !s.current);
  return (
    <Section
      id={id}
      title="Where you are signed in"
      description="Portal and Chrome extension sessions. Sessions end after 15 minutes without activity."
      actions={
        others.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => confirm({ title: `Sign out ${others.length} other session${others.length === 1 ? '' : 's'}?`, description: 'The extension signs out within a minute. You stay signed in here.', confirmLabel: 'Sign out others', destructive: true, onConfirm: () => { void signOutOthers(); } })}>
            <LogOut className="h-4 w-4" /> Sign out all others
          </Button>
        )
      }
    >
      <ul className="divide-y rounded-lg border">
        <AnimatePresence initial={false}>
          {sessions.map(s => (
            <motion.li key={s.id} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                {s.kind === 'Extension' ? <Puzzle className="h-4 w-4" /> : s.device.includes('iPhone') ? <Smartphone className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{s.device} {s.current && <Badge variant="success" className="ml-1">This session</Badge>}</p>
                <p className="text-xs text-muted-foreground tabular">{s.location} · {s.ip} · {s.lastActive}</p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" onClick={() => void signOutOne(s.id)}>Sign out</Button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {confirmNode}
    </Section>
  );
}

/* ---------------- Notifications ---------------- */

const NOTIF_ROWS = [
  { key: 'weekly', label: 'Weekly activity report', hint: 'Every Monday morning.' },
  { key: 'newCase', label: 'New case submitted', hint: 'When a law firm or partner submits a case.' },
  { key: 'intake', label: 'Intake form completed', hint: 'When a patient finishes the intake form.' },
  { key: 'records', label: 'Records received', hint: 'When requested records arrive.' },
  { key: 'security', label: 'Security alerts', hint: 'New sign-ins, password and 2FA changes. Always on.', locked: true },
];

/** live: true = save to the AWS database (extra.notificationPrefs on the person's row); livePrefs = what is saved now. */
export function NotificationsSection({ id = 'notifications', exclude = [] as string[], live, livePrefs }: { id?: string; exclude?: string[]; live?: boolean; livePrefs?: Record<string, { email: boolean; app: boolean }> | null }) {
  const rows = NOTIF_ROWS.filter(r => !exclude.includes(r.key));
  const defaults = () => Object.fromEntries(NOTIF_ROWS.map((r, i) => [r.key, { email: !!r.locked || i % 2 === 0, app: true }])) as Record<string, { email: boolean; app: boolean }>;
  const [prefs, setPrefs] = React.useState<Record<string, { email: boolean; app: boolean }>>(() => ({ ...defaults(), ...(livePrefs ?? {}) }));
  React.useEffect(() => { if (live) setPrefs({ ...defaults(), ...(livePrefs ?? {}) }); }, [live, livePrefs]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dirty, setDirty] = React.useState(false);
  const [fakeBusy, save] = useFakeSave();
  const [liveBusy, setLiveBusy] = React.useState(false);
  const busy = fakeBusy || liveBusy;
  const run = useLiveAction();
  const onSave = async () => {
    if (!live) { save(() => setDirty(false)); return; }
    setLiveBusy(true);
    const r = await run('/account/notification-prefs', 'PUT', { prefs }, 'Notification preferences saved');
    setLiveBusy(false);
    if (r) setDirty(false);
  };
  const set = (k: string, ch: 'email' | 'app', v: boolean) => {
    setPrefs(p => ({ ...p, [k]: { ...p[k], [ch]: v } }));
    setDirty(true);
  };
  return (
    <Section
      id={id}
      title="Notifications"
      description="Choose what reaches you by email and in the bell menu."
      actions={<Button size="sm" disabled={!dirty || busy} onClick={() => void onSave()}>{busy && <Loader className="h-4 w-4" />} Save</Button>}
    >
      <div className="overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-slate-50/80 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-2 text-left font-semibold">Notification</th>
              <th className="w-20 px-3 py-2 text-center font-semibold"><Mail className="mx-auto h-3.5 w-3.5" /><span className="sr-only">Email</span></th>
              <th className="w-20 px-3 py-2 text-center font-semibold"><Bell className="mx-auto h-3.5 w-3.5" /><span className="sr-only">In app</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.key} className="border-t">
                <td className="px-4 py-3">
                  <p className="font-medium">{r.label}</p>
                  <p className="text-xs text-muted-foreground">{r.hint}</p>
                </td>
                <td className="px-3 py-3 text-center"><Switch aria-label={`${r.label} by email`} checked={prefs[r.key].email} disabled={r.locked} onCheckedChange={v => set(r.key, 'email', v)} /></td>
                <td className="px-3 py-3 text-center"><Switch aria-label={`${r.label} in app`} checked={prefs[r.key].app} disabled={r.locked} onCheckedChange={v => set(r.key, 'app', v)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export { PASSWORD_RULES };
