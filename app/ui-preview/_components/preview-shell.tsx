'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Search, Shield, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Bell, CheckCheck, FileText,
  User, Settings, LogOut, Eye, Map, Check, Timer,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CommandPalette } from '@/components/dashboard/command-palette';
import { PageLoading } from '@/components/layout/page-loading';
import { publishNav, readSidebarCollapsed, writeSidebarCollapsed, type NavEntry } from '@/lib/nav-registry';
import { navFor, P, type PNavItem } from '../_mock/nav';
import { NOTIFICATIONS, ROLE_LABELS, ROLE_PERSON, initials, type PreviewRole } from '../_mock/data';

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

function PreviewSidebar({ role }: { role: PreviewRole }) {
  const pathname = usePathname() || '';
  const search = useSearchParams()?.toString() || '';
  const items = navFor(role);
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

function PreviewHeader({ role }: { role: PreviewRole }) {
  const simLoad = useSimLoad();
  const pathname = usePathname() || '';
  const router = useRouter();
  const person = ROLE_PERSON[role];
  const [notes, setNotes] = React.useState(NOTIFICATIONS);
  const unread = notes.filter(n => !n.read).length;

  // Title from the nav (or the URL).
  const items = navFor(role);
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
            {/* Preview-only: switch the role you are looking as */}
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
                    <button className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline" onClick={e => { e.preventDefault(); setNotes(n => n.map(x => ({ ...x, read: true }))); }}>
                      <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
                    </button>
                  )}
                </div>
                <DropdownMenuSeparator className="m-0" />
                <div className="p-1">
                  {notes.map(n => (
                    <DropdownMenuItem key={n.id} className="items-start rounded-md p-3" onClick={() => setNotes(ns => ns.map(x => (x.id === n.id ? { ...x, read: true } : x)))}>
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
                <DropdownMenuItem asChild><Link href="/ui-preview/auth/signin"><LogOut className="h-4 w-4" /> Sign Out</Link></DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    </>
  );
}
