'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Search, Shield, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Bell, CheckCheck, FileText,
  User, Settings, LogOut, Eye, Map, Check, Timer, Database, Calendar, DollarSign, Layers, FolderOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommandPalette } from '@/components/dashboard/command-palette';
import { PageLoading } from '@/components/layout/page-loading';
import { publishNav, readSidebarCollapsed, writeSidebarCollapsed, type NavEntry } from '@/lib/nav-registry';
import { navFor, P, type PNavItem } from '../_mock/nav';
import { NOTIFICATIONS, ROLE_LABELS, ROLE_PERSON, initials, type PreviewRole } from '../_mock/data';
import { signOut, useViewer } from './viewer';
import { liveFetch } from './live-api';
import type { LiveNotification } from '@/lib/v2/repo/notifications';

/* ---- Header notifications. Live mode: the viewer's rows of the notifications table (GET /api/preview-data/notifications). ---- */
type BellNote = { id: string; title: string; message: string; ago: string; read: boolean };
const agoText = (at: string | null) => {
  if (!at) return '';
  const ms = Date.now() - new Date(at).getTime();
  if (ms < 3_600_000) return `${Math.max(1, Math.round(ms / 60_000))} min ago`;
  if (ms < 86_400_000) return `${Math.round(ms / 3_600_000)} hours ago`;
  if (ms < 2 * 86_400_000) return 'Yesterday';
  if (ms < 7 * 86_400_000) return `${Math.round(ms / 86_400_000)} days ago`;
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};
function useBellNotes(live: boolean) {
  const [notes, setNotes] = React.useState<BellNote[]>(live ? [] : NOTIFICATIONS);
  const [liveUnread, setLiveUnread] = React.useState(0);
  const load = React.useCallback(async () => {
    try {
      const r = await liveFetch<{ items: LiveNotification[]; unread: number }>('/notifications');
      setNotes(r.items.map(n => ({ id: n.id, title: n.title, message: n.message, ago: agoText(n.at), read: n.read })));
      setLiveUnread(r.unread);
    } catch { /* the bell stays as it was */ }
  }, []);
  React.useEffect(() => {
    if (!live) return;
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [live, load]);
  const markOne = (id: string) => {
    const was = notes.find(n => n.id === id);
    setNotes(ns => ns.map(x => (x.id === id ? { ...x, read: true } : x)));
    if (live && was && !was.read) {
      setLiveUnread(u => Math.max(0, u - 1));
      liveFetch(`/notifications/${encodeURIComponent(id)}`, 'PATCH', {}).catch(() => void load());
    }
  };
  const markAll = () => {
    setNotes(ns => ns.map(x => ({ ...x, read: true })));
    if (live) { setLiveUnread(0); liveFetch('/notifications/read-all', 'POST', {}).catch(() => void load()); }
  };
  // Live: the server count also covers unread rows older than the 20 shown.
  const unread = live ? liveUnread : notes.filter(n => !n.read).length;
  return { notes, unread, markOne, markAll };
}

const ROLES = Object.keys(ROLE_LABELS) as PreviewRole[];

export function PreviewShell({ role, children }: { role: PreviewRole; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background">
      <PreviewSidebar role={role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <PreviewHeader role={role} />
        <main key={role} className="flex-1 p-6 lg:p-8">
          <SimulatedPageLoad>{children}</SimulatedPageLoad>
        </main>
      </div>
    </div>
  );
}

/* Preview data is instant, so page changes show the loader briefly, the way a real fetch would.
   Toggle from the "Viewing as" menu; stored in localStorage. */
const SIM_KEY = 'cm.preview.simLoad';
const simListeners = new Set<() => void>();
function readSim() {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(SIM_KEY) !== '0';
}
function writeSim(v: boolean) {
  window.localStorage.setItem(SIM_KEY, v ? '1' : '0');
  simListeners.forEach(l => l());
}
function useSimLoad() {
  return React.useSyncExternalStore(
    l => { simListeners.add(l); return () => simListeners.delete(l); },
    readSim,
    () => true,
  );
}

function SimulatedPageLoad({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const enabled = useSimLoad();
  const [pending, setPending] = React.useState(enabled);
  React.useEffect(() => {
    if (!enabled) { setPending(false); return; }
    setPending(true);
    const t = setTimeout(() => setPending(false), 700);
    return () => clearTimeout(t);
  }, [pathname, enabled]);
  return pending ? <PageLoading /> : <>{children}</>;
}

function isActiveHref(pathname: string, search: string, href?: string) {
  if (!href) return false;
  const [p, q] = href.split('?');
  if (p !== pathname) return false;
  return !q || search.includes(q);
}

/* Live mode: replace the sample board links with the boards the signed-in person can open. */
function useNav(role: PreviewRole): PNavItem[] {
  const viewer = useViewer();
  const items = navFor(role);
  if (!viewer?.boards) return items;
  const isBoard = (href?: string) => !!href && href.includes('/boards/');
  const kept = items
    .map(i => (i.submenu ? { ...i, submenu: i.submenu.filter(s => !isBoard(s.href)) } : i))
    .filter(i => !isBoard(i.href) && !(i.submenu && i.submenu.length === 0));
  const boards: PNavItem[] = viewer.boards.map(b => ({ name: b.name, href: P(role, `/boards/${b.slug}`), icon: BOARD_ICON[b.slug] ?? Database }));
  const at = kept.findIndex(i => i.href === P(role)) + 1;
  return [...kept.slice(0, at), ...boards, ...kept.slice(at)];
}
const BOARD_ICON: Record<string, PNavItem['icon']> = { patients: Database, appointments: Calendar, billing: DollarSign, 'funding-batches': Layers, 'records-requests': FolderOpen };

function PreviewSidebar({ role }: { role: PreviewRole }) {
  const pathname = usePathname() || '';
  const search = useSearchParams()?.toString() || '';
  const items = useNav(role);
  const [collapsed, setCollapsedState] = React.useState(false);
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  React.useEffect(() => setCollapsedState(readSidebarCollapsed()), []);
  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    writeSidebarCollapsed(v);
  };

  React.useEffect(() => {
    const flat: NavEntry[] = [];
    items.forEach(i => (i.submenu ? i.submenu.forEach(s => flat.push({ name: s.name, href: s.href, group: i.name })) : i.href && flat.push({ name: i.name, href: i.href })));
    publishNav(flat);
    // auto-open the group holding this page
    items.forEach(i => {
      if (i.key && i.submenu?.some(s => isActiveHref(pathname, search, s.href))) setOpen(o => ({ ...o, [i.key!]: true }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, pathname]);

  const ActiveBar = () => (
    <motion.span layoutId="pv-nav-active" className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-secondary-400" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />
  );
  const rowBase = 'relative flex w-full items-center rounded-lg text-[13.5px] font-medium transition-colors';

  // Pages deeper than a nav item (e.g. /boards/x/..., /users/u1/settings) light up their parent.
  const activeFor = (href?: string) => {
    if (!href) return false;
    if (isActiveHref(pathname, search, href)) return true;
    const base = href.split('?')[0];
    return base !== P(role) && pathname.startsWith(base + '/');
  };

  return (
    <aside className={cn('sticky top-0 z-30 flex h-screen shrink-0 flex-col bg-ink-900 text-ink-100 transition-[width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]', collapsed ? 'w-[68px]' : 'w-[264px]')}>
      <Link href="/ui-preview" className={cn('flex h-16 shrink-0 items-center', collapsed ? 'justify-center px-2' : 'gap-3 px-4')} title="Preview home">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs">
          <Image src="/brand/mark.png" alt="CaseMovers" width={22} height={28} className="object-contain" priority />
        </span>
        {!collapsed && <Image src="/brand/wordmark-on-dark.png" alt="" width={96} height={37} className="object-contain opacity-95" priority />}
      </Link>

      <div className={cn('px-3 pb-3', collapsed && 'px-2')}>
        <button
          onClick={() => window.dispatchEvent(new CustomEvent('cm:open-command-palette'))}
          className={cn('flex w-full items-center rounded-lg border border-white/10 bg-white/[0.04] text-sm text-ink-200 transition-colors hover:bg-white/[0.08] hover:text-white', collapsed ? 'h-9 justify-center' : 'h-9 gap-2 px-3')}
          title="Search pages (Ctrl+K)"
        >
          <Search className="h-4 w-4 shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Go to…</span>
              <kbd className="rounded border border-white/15 px-1.5 text-[10px] font-medium text-ink-200">Ctrl K</kbd>
            </>
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3">
        <ul className="space-y-0.5">
          {items.map((item: PNavItem) => {
            if (item.submenu) {
              const groupActive = item.submenu.some(s => activeFor(s.href));
              const isOpen = open[item.key!] ?? groupActive;
              return (
                <li key={item.name}>
                  <button
                    onClick={() => {
                      if (collapsed) setCollapsed(false);
                      setOpen(o => ({ ...o, [item.key!]: !isOpen }));
                    }}
                    className={cn(rowBase, collapsed ? 'h-10 justify-center' : 'h-9 gap-3 px-3', groupActive ? 'text-white' : 'text-ink-200 hover:bg-white/[0.06] hover:text-white')}
                    title={collapsed ? item.name : undefined}
                    aria-expanded={!collapsed && isOpen}
                  >
                    {collapsed && groupActive && <ActiveBar />}
                    <item.icon className={cn('h-[18px] w-[18px] shrink-0', groupActive ? 'text-secondary-300' : 'text-ink-300')} />
                    {!collapsed && <span className="flex-1 truncate text-left">{item.name}</span>}
                    {!collapsed && <ChevronDown className={cn('h-4 w-4 shrink-0 text-ink-300 transition-transform duration-200', isOpen ? '' : '-rotate-90')} />}
                  </button>
                  {!collapsed && isOpen && (
                    <ul className="mb-1 ml-[21px] mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
                      {item.submenu.map(s => {
                        const on = activeFor(s.href);
                        return (
                          <li key={s.href}>
                            <Link href={s.href} className={cn(rowBase, 'h-8 gap-2.5 px-3 text-[13px]', on ? 'bg-white/[0.09] text-white' : 'text-ink-200 hover:bg-white/[0.06] hover:text-white')}>
                              {on && <ActiveBar />}
                              <s.icon className={cn('h-4 w-4 shrink-0', on ? 'text-secondary-300' : 'text-ink-300')} />
                              <span className="truncate">{s.name}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            }
            const on = activeFor(item.href);
            return (
              <li key={item.name}>
                <Link
                  href={item.href!}
                  className={cn(rowBase, collapsed ? 'h-10 justify-center' : 'h-9 gap-3 px-3', on ? 'bg-white/[0.09] text-white' : 'text-ink-200 hover:bg-white/[0.06] hover:text-white')}
                  title={collapsed ? item.name : undefined}
                >
                  {on && <ActiveBar />}
                  <item.icon className={cn('h-[18px] w-[18px] shrink-0', on ? 'text-secondary-300' : 'text-ink-300')} />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate">{item.name}</span>
                      {item.badge && <span className="rounded-md bg-secondary-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-secondary-200" title={`Available for ${item.badge} practices`}>{item.badge}</span>}
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        {!collapsed && (
          <div className="mb-2 flex items-start gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-secondary-300" />
            <div>
              <p className="text-xs font-semibold text-white">HIPAA Compliant</p>
              <p className="text-[11px] leading-snug text-ink-200">All activities are logged and encrypted</p>
            </div>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn('flex w-full items-center rounded-lg text-[13px] text-ink-200 transition-colors hover:bg-white/[0.06] hover:text-white', collapsed ? 'h-9 justify-center' : 'h-9 gap-3 px-3')}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}

/* ---------- Header avatar photo + read-only preview banner (live mode only) ---------- */

/** The signed-in person's profile photo: a short-lived presigned URL from /api/preview-data/avatars. */
function useLiveAvatar(live: boolean) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!live) return;
    let off = false;
    fetch('/api/preview-data/avatars', { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : { url: null }))
      .then(d => { if (!off) setUrl(d?.url ?? null); })
      .catch(() => {});
    const onChange = (e: Event) => setUrl((e as CustomEvent<string | null>).detail ?? null);
    window.addEventListener('cm:avatar-changed', onChange);
    return () => { off = true; window.removeEventListener('cm:avatar-changed', onChange); };
  }, [live]);
  return url;
}

interface PreviewStatus { preview: boolean; name?: string; email?: string; by?: string | null; expiresAt?: string | null; adminSession?: boolean }

/** "Read-only preview of <name>" bar for admin live previews, with Exit preview. Checks again every 2 minutes. */
function PreviewBanner({ live }: { live: boolean }) {
  const [st, setSt] = React.useState<PreviewStatus | null>(null);
  const [leaving, setLeaving] = React.useState(false);
  React.useEffect(() => {
    if (!live) return;
    let off = false;
    const load = () => fetch('/api/preview-data/preview/status', { credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!off) setSt(d); })
      .catch(() => {});
    load();
    const t = window.setInterval(load, 120_000);
    return () => { off = true; window.clearInterval(t); };
  }, [live]);
  if (!st?.preview) return null;
  const exit = async () => {
    setLeaving(true);
    const r = await fetch('/api/preview-data/preview/exit', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(x => x.json()).catch(() => null);
    window.location.assign(r?.redirect || '/ui-preview/auth/signin');
  };
  const until = st.expiresAt ? new Date(st.expiresAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
  return (
    <div role="status" className="sticky top-16 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100 px-6 py-2 text-sm text-amber-950">
      <span className="flex items-center gap-2">
        <Eye className="h-4 w-4 shrink-0" />
        <span><span className="font-semibold">Read-only preview of {st.name}</span>{st.email ? ` (${st.email})` : ''}. Changes are blocked.{st.by ? ` Started by ${st.by}.` : ''}{until ? ` Ends at ${until}.` : ''}</span>
      </span>
      <Button size="sm" variant="outline" className="border-amber-400 bg-white hover:bg-amber-50" onClick={exit} disabled={leaving}>
        <LogOut className="h-3.5 w-3.5" /> {leaving ? 'Leaving…' : 'Exit preview'}
      </Button>
    </div>
  );
}

function PreviewHeader({ role }: { role: PreviewRole }) {
  const simLoad = useSimLoad();
  const pathname = usePathname() || '';
  const router = useRouter();
  const viewer = useViewer();
  const person = viewer ? { name: viewer.name, email: viewer.email } : ROLE_PERSON[role];
  const { notes, unread, markOne, markAll } = useBellNotes(!!viewer);
  const avatarUrl = useLiveAvatar(!!viewer);

  // Title from the nav (or the URL).
  const items = useNav(role);
  let title = 'Dashboard';
  let trail: string | undefined;
  const flat: { name: string; href?: string; group?: string }[] = items.flatMap(i =>
    i.submenu ? i.submenu.map(s => ({ name: s.name, href: s.href, group: i.name })) : [{ name: i.name, href: i.href, group: undefined }]
  );
  const exact = flat.find(f => f.href?.split('?')[0] === pathname);
  if (exact) {
    title = exact.name;
    trail = exact.group;
  } else {
    const parent = flat.filter(f => f.href && f.href !== P(role) && pathname.startsWith(f.href.split('?')[0] + '/')).sort((a, b) => b.href!.length - a.href!.length)[0];
    const last = pathname.split('/').filter(Boolean).pop() || '';
    const nice = last.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const idLike = /^[a-z]{0,4}\d+$/i.test(last);
    if (parent) {
      trail = parent.name;
      title = pathname.includes('/patients/') ? 'Patient' : pathname.endsWith('/settings') ? 'Settings' : idLike ? parent.name : nice;
    } else if (pathname.includes('/patients/')) {
      title = 'Patient';
    } else if (pathname !== P(role)) {
      title = nice;
    }
  }

  const switchRole = (r: PreviewRole) => router.push(P(r));

  return (
    <>
      <CommandPalette />
      <header className="sticky top-0 z-20 h-16 border-b border-border/80 bg-white/85 px-6 backdrop-blur-md supports-[backdrop-filter]:bg-white/70">
        <div className="flex h-full items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              {trail && (
                <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
                  {trail} <ChevronRight className="h-3 w-3" />
                </nav>
              )}
              <h1 className="truncate text-[17px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
            </div>
            <Badge variant="success" className="hidden md:inline-flex" title="Your session is encrypted and every action is logged">
              <Shield className="h-3 w-3" /> Secure Session
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Preview-only: switch the role you are looking as (hidden when signed in for real) */}
            {viewer ? (
              <Badge variant="outline" className="hidden border-dashed border-secondary-400 bg-secondary-50 text-secondary-800 lg:inline-flex" title="Reading and writing the AWS test database">
                Test database
              </Badge>
            ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="border-dashed border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100">
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Viewing as</span> {ROLE_LABELS[role]}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="text-xs text-muted-foreground">Preview as role</DropdownMenuLabel>
                {ROLES.map(r => (
                  <DropdownMenuItem key={r} onClick={() => switchRole(r)}>
                    <span className="flex-1">{ROLE_LABELS[r]}</span>
                    {r === role && <Check className="h-4 w-4 text-secondary-600" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={e => { e.preventDefault(); writeSim(!simLoad); }}>
                  <Timer className="h-4 w-4" />
                  <span className="flex-1">Simulate page loading</span>
                  {simLoad && <Check className="h-4 w-4 text-secondary-600" />}
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/ui-preview"><Map className="h-4 w-4" /> All pages (site map)</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            )}

            <button
              onClick={() => window.dispatchEvent(new CustomEvent('cm:open-command-palette'))}
              className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-primary-200 hover:text-foreground xl:flex"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Go to a page…</span>
              <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium">Ctrl K</kbd>
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative text-slate-600" aria-label="Notifications">
                  <Bell className="h-[18px] w-[18px]" />
                  {unread > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white ring-2 ring-white">{unread}</span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[380px] p-0">
                <div className="flex items-center justify-between px-4 py-3">
                  <p className="text-sm font-semibold">Notifications</p>
                  {unread > 0 && (
                    <button className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline" onClick={e => { e.preventDefault(); markAll(); }}>
                      <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
                    </button>
                  )}
                </div>
                <DropdownMenuSeparator className="m-0" />
                <div className="max-h-96 overflow-y-auto p-1">
                  {notes.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted-foreground">You have no notifications.</p>}
                  {notes.map(n => (
                    <DropdownMenuItem key={n.id} className="items-start rounded-md p-3" onClick={() => markOne(n.id)}>
                      <div className="flex w-full items-start gap-3">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50">
                          <FileText className="h-4 w-4 text-blue-600" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-sm', !n.read ? 'font-semibold' : 'text-slate-700')}>{n.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{n.ago}</p>
                        </div>
                        {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-secondary-500" />}
                      </div>
                    </DropdownMenuItem>
                  ))}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex h-11 items-center gap-2.5 rounded-xl px-2">
                  <Avatar className="h-8 w-8 shadow-xs ring-2 ring-white">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt="" className="object-cover" />}
                    <AvatarFallback className="bg-gradient-to-br from-secondary-500 to-primary-500 text-[12px] font-semibold text-white">{initials(person.name)}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left sm:block">
                    <p className="max-w-[160px] truncate text-sm font-medium leading-tight">{person.name}</p>
                    <p className="text-[11px] leading-tight text-muted-foreground">{ROLE_LABELS[role]}</p>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="font-medium">{person.name}</p>
                  <p className="text-sm font-normal text-muted-foreground">{person.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link href={P(role, '/profile')}><User className="h-4 w-4" /> Profile</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href={P(role, '/settings')}><Settings className="h-4 w-4" /> Settings</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                {viewer ? (
                  <DropdownMenuItem onSelect={() => { void signOut(); }}><LogOut className="h-4 w-4" /> Sign Out</DropdownMenuItem>
                ) : (
                  <DropdownMenuItem asChild><Link href="/ui-preview/auth/signin"><LogOut className="h-4 w-4" /> Sign Out</Link></DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <PreviewBanner live={!!viewer} />
    </>
  );
}
