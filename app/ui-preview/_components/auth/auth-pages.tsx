'use client';

/* eslint-disable @next/next/no-img-element */
import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, MailCheck, ShieldCheck, ShieldX, Smartphone, KeyRound, XCircle, Clock,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ROLE_LABELS, type PreviewRole } from '../../_mock/data';
import { AuthHeading, AuthShell, PasswordChecklist, passwordOk } from './auth-shell';

import { Loader } from '@/components/ui/loader';
const A = (p: string) => `/ui-preview/auth${p}`;

function PasswordInput({ id, value, onChange, placeholder, autoFocus, invalid }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; invalid?: boolean }) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input id={id} type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} className="h-11 pl-9 pr-10" aria-invalid={invalid} />
      <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{children}</span>
    </motion.div>
  );
}

function Steps({ step }: { step: number }) {
  return (
    <ol className="mb-8 flex items-center gap-2 text-xs" aria-label="Sign-in steps">
      {['Email', 'Password', 'Verify'].map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold tabular', i < step ? 'bg-secondary-500 text-white' : i === step ? 'bg-ink text-white' : 'bg-slate-100 text-slate-500')}>
            {i < step ? <CheckCircle2 className="h-3 w-3" /> : i + 1}
          </span>
          <span className={cn(i === step ? 'font-medium text-foreground' : 'text-muted-foreground')}>{s}</span>
          {i < 2 && <span className="h-px w-6 bg-border" />}
        </li>
      ))}
    </ol>
  );
}

/* ================= Sign in ================= */

export function SignIn({ live = false }: { live?: boolean }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [step, setStep] = React.useState<'email' | 'password' | 'mfa'>(sp.get('step') === 'mfa' ? 'mfa' : 'email');
  const [email, setEmail] = React.useState(sp.get('step') === 'mfa' ? 'priya@northside-spine.example' : '');
  const [password, setPassword] = React.useState('');
  const [remember, setRemember] = React.useState(true);
  const [code, setCode] = React.useState('');
  const [trust, setTrust] = React.useState(true);
  const [role, setRole] = React.useState<PreviewRole>('medical');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [fails, setFails] = React.useState(0);
  const [lockedFor, setLockedFor] = React.useState(0);
  const [resendIn, setResendIn] = React.useState(0);

  React.useEffect(() => {
    const reason = sp.get('reason');
    if (reason === 'idle') toast.info('You were signed out after 15 minutes of inactivity.');
    if (reason === 'expired') toast.info('Your session expired. Please sign in again.');
  }, [sp]);
  React.useEffect(() => { if (step === 'mfa') setResendIn(30); }, [step]);
  React.useEffect(() => {
    if (resendIn <= 0 && lockedFor <= 0) return;
    const t = setInterval(() => { setResendIn(s => Math.max(0, s - 1)); setLockedFor(s => Math.max(0, s - 1)); }, 1000);
    return () => clearInterval(t);
  }, [resendIn, lockedFor]);

  const wait = (fn: () => void, ms = 600) => { setBusy(true); setError(''); setTimeout(() => { setBusy(false); fn(); }, ms); };

  const submitEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Enter the email address you use for CaseMovers.'); return; }
    wait(() => setStep('password'), 400);
  };
  const submitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedFor > 0) return;
    if (!password) { setError('Please enter your password.'); return; }
    if (live) {
      // Test database: check the password against the AWS tables and start a real session.
      setBusy(true); setError('');
      fetch('/api/preview-data/auth/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
        .then(async r => {
          const data = await r.json().catch(() => ({}));
          if (r.status === 409 && data.mustChange && data.token) {
            // Invited account: keep the one-time token out of the URL.
            sessionStorage.setItem('cm.firstLogin', JSON.stringify({ token: data.token, name: data.name || '' }));
            router.push('/ui-preview/auth/change-password?first=1');
            return;
          }
          if (!r.ok) { setBusy(false); setError(data.error || 'Sign-in failed. Please try again.'); if (r.status === 429) setLockedFor(900); return; }
          toast.success(`Welcome back, ${String(data.name || '').split(' ')[0] || 'there'}!`);
          router.replace(`/ui-preview/${data.role}`);
          router.refresh();
        })
        .catch(() => { setBusy(false); setError('Could not reach the server. Check your connection and try again.'); });
      return;
    }
    wait(() => {
      if (password.toLowerCase() === 'wrong') {
        const n = fails + 1;
        setFails(n);
        if (n >= 3) { setLockedFor(60); setError('Too many sign-in attempts. Please try again in 1 minute.'); }
        else setError('Invalid email or password.');
        return;
      }
      setStep('mfa');
      toast.success('Verification code sent to your phone');
    });
  };
  const verify = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6) return;
    wait(() => {
      if (code === '000000') { setError('That code is not right. Check the latest text message and try again.'); setCode(''); return; }
      toast.success('Welcome back!', { description: trust ? 'This device is trusted for 30 days.' : undefined });
      router.push(`/ui-preview/${role}`);
    }, 700);
  };

  const idx = step === 'email' ? 0 : step === 'password' ? 1 : 2;

  return (
    <AuthShell
      footer={
        <p className="mb-3">
          {live ? (
            <>Test database: sign in with a seeded account (see db/README.md). Two-step codes are skipped here.</>
          ) : (
            <>
              Preview: any password signs in; type <code className="rounded bg-muted px-1">wrong</code> to see errors, code <code className="rounded bg-muted px-1">000000</code> fails.
              {' '}<Link href={A('/change-password')} className="text-blue-700 hover:underline">Expired password</Link>
            </>
          )}
        </p>
      }
    >
      <Steps step={idx} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }}>
          {error && <ErrorNote>{error}</ErrorNote>}

          {step === 'email' && (
            <form onSubmit={submitEmail} noValidate>
              <AuthHeading title="Sign in to CaseMovers" description="Use the email your practice or firm invited." />
              <Label htmlFor="si-email">Email</Label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="si-email" type="email" autoComplete="email" autoFocus value={email} onChange={e => setEmail(e.target.value)} placeholder="john.smith@lawfirm.com" className="h-11 pl-9" />
              </div>
              <Button type="submit" className="mt-5 h-11 w-full" disabled={busy}>{busy ? <Loader className="h-4 w-4" /> : <>Continue <ArrowRight className="h-4 w-4" /></>}</Button>
            </form>
          )}

          {step === 'password' && (
            <form onSubmit={submitPassword} noValidate>
              <AuthHeading title="Enter your password" />
              <button type="button" onClick={() => { setStep('email'); setPassword(''); setError(''); }} className="mb-5 flex w-full items-center gap-2 rounded-lg border bg-slate-50 px-3 py-2 text-left text-sm hover:bg-slate-100">
                <Mail className="h-4 w-4 text-muted-foreground" /> <span className="flex-1 truncate">{email}</span> <span className="text-xs text-blue-700">Change</span>
              </button>
              <div className="flex items-center justify-between">
                <Label htmlFor="si-pass">Password</Label>
                <Link href={A('/forgot-password')} className="text-xs font-medium text-blue-700 hover:underline">Forgot password?</Link>
              </div>
              <div className="mt-1.5"><PasswordInput id="si-pass" value={password} onChange={setPassword} placeholder="Enter your password" autoFocus invalid={!!error} /></div>
              <label className="mt-4 flex items-center gap-2 text-sm"><Checkbox checked={remember} onCheckedChange={v => setRemember(!!v)} /> Keep me signed in on this device</label>
              {!live && (
              <div className="mt-4">
                <Label className="text-xs text-muted-foreground">Open the preview as</Label>
                <Select value={role} onValueChange={v => setRole(v as PreviewRole)}>
                  <SelectTrigger className="mt-1 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(ROLE_LABELS) as PreviewRole[]).map(r => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              )}
              <Button type="submit" className="mt-5 h-11 w-full" disabled={busy || lockedFor > 0}>
                {busy ? <><Loader className="h-4 w-4" /> Signing in…</> : lockedFor > 0 ? <><Clock className="h-4 w-4" /> Try again in {lockedFor}s</> : 'Sign in'}
              </Button>
            </form>
          )}

          {step === 'mfa' && (
            <form onSubmit={verify}>
              <button type="button" onClick={() => { setStep('password'); setCode(''); setError(''); }} className="mb-5 flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to sign in</button>
              <AuthHeading icon={Smartphone} title="Check your phone" description={<>Enter the 6-digit code we sent to <span className="font-medium text-foreground tabular">(•••) •••-0142</span>.</>} />
              <InputOTP maxLength={6} value={code} onChange={v => { setCode(v.replace(/\D/g, '')); setError(''); }} onComplete={() => setTimeout(() => verify(), 0)} autoFocus containerClassName="justify-between" aria-label="Verification code">
                <InputOTPGroup className="gap-2">
                  {Array.from({ length: 6 }, (_, i) => (
                    <InputOTPSlot key={i} index={i} className="h-12 w-12 rounded-lg border text-lg font-semibold tabular first:rounded-lg last:rounded-lg sm:h-14 sm:w-14" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
              <label className="mt-5 flex items-start gap-2.5 rounded-lg border p-3 text-sm">
                <Checkbox checked={trust} onCheckedChange={v => setTrust(!!v)} className="mt-0.5" />
                <span>
                  <span className="font-medium">Trust this device for 30 days</span>
                  <span className="block text-xs text-muted-foreground">You won&apos;t be asked for a code on this browser until then. Don&apos;t tick this on a shared computer.</span>
                </span>
              </label>
              <Button type="submit" className="mt-5 h-11 w-full" disabled={code.length !== 6 || busy}>{busy ? <><Loader className="h-4 w-4" /> Verifying…</> : <><ShieldCheck className="h-4 w-4" /> Verify and sign in</>}</Button>
              <p className="mt-4 text-center text-sm text-muted-foreground">
                Didn&apos;t get it?{' '}
                {resendIn > 0 ? <span className="tabular">Resend in {resendIn}s</span> : (
                  <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => { setResendIn(30); toast.success('New verification code sent'); }}>Resend code</button>
                )}
              </p>
              <div className="mt-4">
                <Label className="text-xs text-muted-foreground">Open the preview as</Label>
                <Select value={role} onValueChange={v => setRole(v as PreviewRole)}>
                  <SelectTrigger className="mt-1 h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>{(Object.keys(ROLE_LABELS) as PreviewRole[]).map(r => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </form>
          )}
        </motion.div>
      </AnimatePresence>
    </AuthShell>
  );
}

/* ================= Forgot password ================= */

export function ForgotPassword() {
  const [email, setEmail] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) { setError('Please enter your email address.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('That email address does not look right.'); return; }
    setError('');
    setBusy(true);
    setTimeout(() => { setBusy(false); setSent(true); }, 700);
  };
  return (
    <AuthShell>
      <Link href={A('/signin')} className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to sign in</Link>
      {sent ? (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <AuthHeading icon={MailCheck} title="Check your email" description={<>If an account exists for <span className="font-medium text-foreground">{email}</span>, we sent a link to reset your password. It works for 1 hour.</>} />
          <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-muted-foreground">Nothing after a few minutes? Check your spam folder, or <button className="font-medium text-blue-700 hover:underline" onClick={() => { setSent(false); }}>try a different email</button>.</p>
          <Button asChild className="mt-6 h-11 w-full"><Link href={A('/signin')}>Back to sign in</Link></Button>
          <Link href={A('/reset-password?token=demo')} className="mt-3 block text-center text-xs text-blue-700 hover:underline">Open the reset link (preview)</Link>
        </motion.div>
      ) : (
        <form onSubmit={submit} noValidate>
          <AuthHeading icon={KeyRound} title="Reset your password" description="Enter your email and we'll send you a link to choose a new password." />
          {error && <ErrorNote>{error}</ErrorNote>}
          <Label htmlFor="fp-email">Email</Label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="fp-email" type="email" value={email} onChange={e => setEmail(e.target.value)} autoFocus placeholder="you@practice.com" className="h-11 pl-9" />
          </div>
          <Button type="submit" className="mt-5 h-11 w-full" disabled={busy}>{busy ? <><Loader className="h-4 w-4" /> Sending…</> : 'Send reset link'}</Button>
          <p className="mt-5 text-center text-sm text-muted-foreground">Remember your password? <Link href={A('/signin')} className="font-medium text-blue-700 hover:underline">Sign in</Link></p>
        </form>
      )}
    </AuthShell>
  );
}

/* ================= Reset password (from email link) ================= */

export function ResetPassword() {
  const router = useRouter();
  const sp = useSearchParams();
  const token = sp.get('token') ?? 'demo';
  const [phase, setPhase] = React.useState<'verifying' | 'invalid' | 'form' | 'done'>('verifying');
  const [pw, setPw] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [countdown, setCountdown] = React.useState(3);

  React.useEffect(() => {
    const t = setTimeout(() => setPhase(token === 'expired' ? 'invalid' : 'form'), 700);
    return () => clearTimeout(t);
  }, [token]);
  React.useEffect(() => {
    if (phase !== 'done') return;
    if (countdown <= 0) { router.push(A('/signin')); return; }
    const t = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, countdown, router]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) return setError('Please enter a new password.');
    if (!passwordOk(pw)) return setError('Password must meet all security requirements.');
    if (pw !== confirm) return setError('Passwords do not match.');
    setError('');
    setBusy(true);
    setTimeout(() => { setBusy(false); setPhase('done'); toast.success('Saved (preview)'); }, 700);
  };

  return (
    <AuthShell footer={<p className="mb-3">Preview: add <Link href={A('/reset-password?token=expired')} className="text-blue-700 hover:underline">?token=expired</Link> to see an expired link.</p>}>
      {phase === 'verifying' && (
        <div className="flex flex-col items-center py-10 text-center text-sm text-muted-foreground"><Loader className="mb-3 h-6 w-6 text-secondary-500" /> Checking your reset link…</div>
      )}
      {phase === 'invalid' && (
        <div>
          <AuthHeading icon={XCircle} title="This link has expired" description="Reset links work for 1 hour and only once. Ask for a new one and use the latest email." />
          <Button asChild className="h-11 w-full"><Link href={A('/forgot-password')}>Send a new reset link</Link></Button>
          <Link href={A('/signin')} className="mt-4 block text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
        </div>
      )}
      {phase === 'form' && (
        <form onSubmit={submit} noValidate>
          <AuthHeading icon={KeyRound} title="Choose a new password" />
          <p className="-mt-4 mb-5 rounded-lg bg-slate-50 px-3 py-2 text-sm">Resetting the password for <span className="font-medium">priya@northside-spine.example</span></p>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="space-y-4">
            <div><Label htmlFor="rp-new">New password</Label><div className="mt-1.5"><PasswordInput id="rp-new" value={pw} onChange={setPw} placeholder="Create a strong password" autoFocus /></div></div>
            <div><Label htmlFor="rp-confirm">Confirm new password</Label><div className="mt-1.5"><PasswordInput id="rp-confirm" value={confirm} onChange={setConfirm} placeholder="Type it again" invalid={!!confirm && confirm !== pw} /></div></div>
            <PasswordChecklist password={pw} confirm={confirm} />
          </div>
          <Button type="submit" className="mt-5 h-11 w-full" disabled={busy || !passwordOk(pw) || pw !== confirm}>{busy ? <><Loader className="h-4 w-4" /> Saving…</> : 'Reset password'}</Button>
          <Link href={A('/signin')} className="mt-4 block text-center text-sm text-muted-foreground hover:text-foreground">Back to sign in</Link>
        </form>
      )}
      {phase === 'done' && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <AuthHeading icon={CheckCircle2} title="Password reset" description={<>You can sign in with your new password. Taking you to sign in in <span className="tabular">{countdown}</span>s.</>} />
          <Button asChild className="h-11 w-full"><Link href={A('/signin')}>Back to sign in</Link></Button>
        </motion.div>
      )}
    </AuthShell>
  );
}

/* ================= Change password (temporary or expired) ================= */

export function ChangePassword({ live = false }: { live?: boolean }) {
  const router = useRouter();
  const [first, setFirst] = React.useState<{ token: string; name: string } | null>(null);
  React.useEffect(() => {
    if (!live) return;
    try { const raw = sessionStorage.getItem('cm.firstLogin'); if (raw) setFirst(JSON.parse(raw)); } catch { /* ignore */ }
  }, [live]);
  const [current, setCurrent] = React.useState('');
  const [pw, setPw] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const ready = !!current && passwordOk(pw) && pw === confirm;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== confirm) return setError('New passwords do not match.');
    if (!passwordOk(pw)) return setError('Please meet all password requirements.');
    if (pw === current) return setError('Choose a password you have not used before.');
    setError('');
    setBusy(true);
    if (live) {
      if (!first) { setBusy(false); setError('This step expired. Sign in again with your temporary password.'); return; }
      fetch('/api/preview-data/auth/first-password', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: first.token, current, password: pw }) })
        .then(async r => {
          const data = await r.json().catch(() => ({}));
          setBusy(false);
          if (!r.ok) { setError(data.error || 'Could not change the password.'); return; }
          sessionStorage.removeItem('cm.firstLogin');
          setDone(true);
          toast.success('Password set. Welcome to CaseMovers!');
          setTimeout(() => { router.replace(`/ui-preview/${data.role}`); router.refresh(); }, 1200);
        })
        .catch(() => { setBusy(false); setError('Could not reach the server. Try again.'); });
      return;
    }
    setTimeout(() => {
      setBusy(false);
      setDone(true);
      toast.success('Saved (preview)');
      setTimeout(() => router.push('/ui-preview/medical'), 1800);
    }, 700);
  };

  return (
    <AuthShell>
      {done ? (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <AuthHeading icon={CheckCircle2} title="Password changed" description="Taking you to your dashboard…" />
          <Loader className="h-5 w-5 text-secondary-500" />
        </motion.div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-inset ring-amber-600/20">
            {live ? (
              <>
                <p className="font-medium">Welcome{first?.name ? `, ${first.name.split(' ')[0]}` : ''}</p>
                <p className="mt-0.5 text-amber-800">You signed in with a temporary password. Choose your own password to finish setting up your account.</p>
              </>
            ) : (
              <>
                <p className="font-medium">Your password has expired</p>
                <p className="mt-0.5 text-amber-800">Hi Priya, for your security passwords are changed every 90 days. Choose a new one to continue.</p>
              </>
            )}
          </div>
          <AuthHeading icon={ShieldCheck} title="Set a new password" />
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="space-y-4">
            <div><Label htmlFor="cp-cur">Current or temporary password</Label><div className="mt-1.5"><PasswordInput id="cp-cur" value={current} onChange={setCurrent} placeholder="Enter your current password" autoFocus /></div></div>
            <div><Label htmlFor="cp-new">New password</Label><div className="mt-1.5"><PasswordInput id="cp-new" value={pw} onChange={setPw} placeholder="Create a strong password" /></div></div>
            <div><Label htmlFor="cp-confirm">Confirm new password</Label><div className="mt-1.5"><PasswordInput id="cp-confirm" value={confirm} onChange={setConfirm} placeholder="Type it again" invalid={!!confirm && confirm !== pw} /></div></div>
            <PasswordChecklist password={pw} confirm={confirm} />
          </div>
          <Button type="submit" className="mt-5 h-11 w-full" disabled={!ready || busy}>{busy ? <><Loader className="h-4 w-4" /> Saving…</> : 'Change password'}</Button>
          <Button type="button" variant="ghost" className="mt-2 w-full text-muted-foreground" onClick={() => { toast('Signed out'); router.push(A('/signin')); }}>Cancel and sign out</Button>
        </form>
      )}
    </AuthShell>
  );
}

/* ================= Unauthorized ================= */

export function Unauthorized() {
  const router = useRouter();
  return (
    <AuthShell>
      <AuthHeading icon={ShieldX} title="You don't have access to this page" description="Your account doesn't include this area of the portal. If you think it should, ask your practice administrator to update your access." />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="outline" className="h-11 flex-1" onClick={() => (window.history.length > 1 ? router.back() : router.push('/ui-preview'))}><ArrowLeft className="h-4 w-4" /> Go back</Button>
        <Button asChild className="h-11 flex-1"><Link href={A('/signin')}>Sign in as someone else</Link></Button>
      </div>
      <p className="mt-6 text-xs text-muted-foreground">This attempt was recorded in the activity log. Contact your system administrator if you need help.</p>
    </AuthShell>
  );
}
