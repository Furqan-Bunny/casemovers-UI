'use client';

import { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { CommandPalette } from '@/components/dashboard/command-palette';
import { useNavEntries } from '@/lib/nav-registry';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Bell, LogOut, Settings, User, Shield, FileText, Search, ChevronRight, CheckCheck } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useNotifications } from '@/hooks/use-notifications';
import { AdminAuthService } from '@/lib/admin-auth';
import { auth } from '@/lib/firebase';

import { Loader, BrandLoader } from '@/components/ui/loader';
export function Header() {
  const router = useRouter();
  const { user, signOutUser } = useAuth();
  const [adminInfo, setAdminInfo] = useState<any>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const pathname = usePathname() || '';
  const navEntries = useNavEntries();
  
  // Check for admin session on mount
  useEffect(() => {
    const checkAdminSession = async () => {
      const info = AdminAuthService.getAdmin();
      if (!info) {
        // Try to verify session if not in memory
        const result = await AdminAuthService.verifySession();
        if (result.valid) {
          setAdminInfo(result.admin);
        }
      } else {
        setAdminInfo(info);
      }
    };
    checkAdminSession();
  }, []);
  
  // Get user data from auth context or admin session
  const userName = adminInfo?.displayName || user?.profile?.displayName || user?.displayName || 'User';
  const userEmail = adminInfo?.email || user?.email || '';
  
  // Format role display
  const getRoleDisplay = (role: string | undefined) => {
    if (adminInfo?.role === 'super_admin') return 'Administrator';
    if (adminInfo?.role === 'admin') return 'Administrator';
    if (adminInfo?.role === 'auditor') return 'Auditor';
    switch (role) {
      case 'attorney': return 'Attorney';
      case 'medical': return 'Medical Practice';
      case 'case_manager': return 'Case Manager';
      case 'funding': return 'Funding Company';
      case 'provider': return 'Provider';
      case 'non-provider': return 'Non-Provider';
      case 'company_admin': return 'Company Admin';
      case 'internal_user': {
        // For internal users, show their actual role (provider/non-provider)
        const internalRole = user?.profile?.internalRole;
        if (internalRole === 'provider') return 'Provider';
        if (internalRole === 'non-provider') return 'Non-Provider';
        return 'Internal User';
      }
      default: return 'User';
    }
  };
  
  // Get the actual role - check both user.role and user.profile.role
  const actualRole = adminInfo?.role || user?.profile?.role || user?.role;
  const userRole = getRoleDisplay(actualRole);

  // Get notifications for medical practice users
  const getUserType = () => {
    if (adminInfo) return 'admin';
    if (actualRole === 'medical' || actualRole === 'practice_admin') return 'medical_practice';
    return actualRole;
  };

  // Get the actual Firebase Auth UID
  const getActualUserId = () => {
    if (adminInfo?.uid) return adminInfo.uid;
    // For medical practice, use Firebase currentUser UID instead of stored uid
    if (actualRole === 'medical' || actualRole === 'practice_admin') {
      return auth.currentUser?.uid || user?.uid;
    }
    return user?.uid;
  };

  const actualUserId = getActualUserId();


  const { notifications, unreadCount, markAsRead } = useNotifications(
    actualUserId,
    getUserType()
  );

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'activity_report':
        return <FileText className="h-4 w-4 text-blue-600" />;
      default:
        return <Bell className="h-4 w-4 text-gray-600" />;
    }
  };

  const getTimeAgo = (createdAt: any) => {
    if (!createdAt) return 'Just now';

    const date = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hour${Math.floor(diffInSeconds / 3600) > 1 ? 's' : ''} ago`;
    return `${Math.floor(diffInSeconds / 86400)} day${Math.floor(diffInSeconds / 86400) > 1 ? 's' : ''} ago`;
  };

  const handleNotificationClick = async (notification: any) => {
    // Mark as read
    if (!notification.read) {
      await markAsRead(notification.id);
    }

    // Navigate to link if provided
    if (notification.link) {
      router.push(notification.link);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      // Clear admin session if exists
      await AdminAuthService.logout();
    } catch (error) {
    }

    // Always call signOutUser to clear Firebase auth and localStorage
    await signOutUser();
  };

  const prettify = (seg: string) =>
    decodeURIComponent(seg).replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const currentEntry = navEntries.find(e => e.href.split('?')[0] === pathname);
  const pathSegs = pathname.split('/').filter(Boolean).slice(1); // drop "dashboard"
  const looksLikeId = (seg: string) => /^[A-Za-z0-9_-]{16,}$/.test(seg) || /^\d{5,}$/.test(seg);
  const pageTitle = currentEntry?.name
    || (pathSegs.length > 1 ? prettify([...pathSegs].reverse().find(seg => !looksLikeId(seg)) || 'Dashboard') : 'Dashboard');
  const trail: string[] = currentEntry?.group
    ? [currentEntry.group]
    : pathSegs.length > 2 ? [prettify(pathSegs[1])] : [];
  const unread = notifications.filter((n: any) => !n.read);

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase();
  };

  return (
    <>
    {loggingOut && (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/80 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-3">
          <BrandLoader label="Signing out" />
        </div>
      </div>
    )}
    <CommandPalette />
    <header className="sticky top-0 z-20 h-16 border-b border-border/80 bg-white/85 px-6 backdrop-blur-md supports-[backdrop-filter]:bg-white/70">
      <div className="flex h-full items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            {trail.length > 0 && (
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-muted-foreground">
                {trail.map(t => (
                  <span key={t} className="flex items-center gap-1 truncate">
                    {t}
                    <ChevronRight className="h-3 w-3" />
                  </span>
                ))}
              </nav>
            )}
            <h1 className="truncate text-[17px] font-semibold leading-tight tracking-[-0.01em] text-foreground">{pageTitle}</h1>
          </div>
          <Badge variant="success" className="hidden md:inline-flex" title="Your session is encrypted and every action is logged">
            <Shield className="h-3 w-3" />
            Secure Session
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('cm:open-command-palette'))}
            className="hidden lg:flex h-9 w-64 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-primary-200 hover:text-foreground"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-left">Go to a page or board…</span>
            <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium">Ctrl K</kbd>
          </button>

          {/* Notifications */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative text-slate-600" aria-label={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}>
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-[380px] p-0">
              <div className="flex items-center justify-between px-4 py-3">
                <DropdownMenuLabel className="p-0 text-sm font-semibold">Notifications</DropdownMenuLabel>
                {unread.length > 0 && (
                  <button
                    className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                    onClick={(e) => { e.preventDefault(); unread.forEach((n: any) => markAsRead(n.id)); }}
                  >
                    <CheckCheck className="h-3.5 w-3.5" /> Mark all as read
                  </button>
                )}
              </div>
              <DropdownMenuSeparator className="m-0" />
              <div className="max-h-[420px] overflow-y-auto p-1">
              {notifications.length > 0 ? (
                notifications.map((notification) => (
                  <DropdownMenuItem
                    key={notification.id}
                    className="cursor-pointer items-start rounded-md p-3"
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div className="flex items-start gap-3 w-full">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50">
                        {getNotificationIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm ${!notification.read ? 'font-semibold text-foreground' : 'font-normal text-slate-700'}`}>
                          {notification.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {getTimeAgo(notification.createdAt)}
                        </p>
                      </div>
                      {!notification.read && (
                        <div className="h-2 w-2 bg-secondary-500 rounded-full flex-shrink-0 mt-1.5" />
                      )}
                    </div>
                  </DropdownMenuItem>
                ))
              ) : (
                <div className="px-6 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted">
                    <Bell className="h-5 w-5 text-slate-400" />
                  </div>
                  <p className="text-sm font-medium text-foreground">You're all caught up</p>
                  <p className="mt-1 text-xs text-muted-foreground">New activity reports and alerts show up here.</p>
                </div>
              )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Profile Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="flex h-11 items-center gap-2.5 rounded-xl px-2">
                <Avatar className="h-8 w-8 ring-2 ring-white shadow-xs">
                  <AvatarImage src="" />
                  <AvatarFallback className="bg-gradient-to-br from-secondary-500 to-primary-500 text-[12px] font-semibold text-white">
                    {getInitials(userName)}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden text-left sm:block">
                  <p className="max-w-[160px] truncate text-sm font-medium leading-tight">{userName}</p>
                  <p className="text-[11px] leading-tight text-muted-foreground">{userRole}</p>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div>
                  <p className="font-medium">{userName}</p>
                  <p className="text-sm text-gray-500">{userEmail}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => {
                // Determine correct profile path based on user type
                let profilePath = '/dashboard/profile'; // Generic profile
                const userRole = actualRole || user?.role || user?.profile?.role;
                if (adminInfo) {
                  profilePath = '/dashboard/admin/profile';
                } else if (userRole === 'medical_practice' || userRole === 'practice_admin' || userRole === 'medical') {
                  profilePath = '/dashboard/medical/profile';
                } else if (userRole === 'attorney') {
                  profilePath = '/dashboard/attorney/profile';
                } else if (userRole === 'case_manager') {
                  profilePath = '/dashboard/case-manager/profile';
                } else if (userRole === 'funding') {
                  profilePath = '/dashboard/funding/profile';
                } else if (userRole === 'provider') {
                  profilePath = '/dashboard/provider/profile';
                } else if (userRole === 'non_provider') {
                  profilePath = '/dashboard/non-provider/profile';
                } else if (userRole === 'internal') {
                  profilePath = '/dashboard/internal/profile';
                } else if (userRole === 'company_admin') {
                  profilePath = '/dashboard/company-admin/profile';
                }
                router.push(profilePath);
              }}>
                <User className="h-4 w-4 mr-2" />
                Profile
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => {
                // Determine correct settings path based on user type
                let settingsPath = '/dashboard/settings'; // Generic settings
                const userRole = actualRole || user?.role || user?.profile?.role;
                if (adminInfo) {
                  settingsPath = '/dashboard/admin/settings';
                } else if (userRole === 'medical_practice' || userRole === 'practice_admin' || userRole === 'medical') {
                  settingsPath = '/dashboard/medical/settings';
                } else if (userRole === 'attorney') {
                  settingsPath = '/dashboard/attorney/settings';
                } else if (userRole === 'company_admin') {
                  settingsPath = '/dashboard/company-admin/settings';
                } else if (userRole === 'internal_user') {
                  settingsPath = '/dashboard/internal/settings';
                } else if (userRole === 'case_manager') {
                  settingsPath = '/dashboard/case-manager/settings';
                } else if (userRole === 'funding') {
                  settingsPath = '/dashboard/funding/settings';
                }
                router.push(settingsPath);
              }}>
                <Settings className="h-4 w-4 mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} disabled={loggingOut}>
                {loggingOut ? (
                  <Loader className="h-4 w-4 mr-2" />
                ) : (
                  <LogOut className="h-4 w-4 mr-2" />
                )}
                {loggingOut ? 'Signing out...' : 'Sign Out'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
    </>
  );
}