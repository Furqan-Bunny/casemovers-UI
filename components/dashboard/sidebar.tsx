'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { publishNav, readSidebarCollapsed, writeSidebarCollapsed, type NavEntry } from '@/lib/nav-registry';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/use-auth';
import { AdminAuthService } from '@/lib/admin-auth';
import { pageRequiredPerm, hasAdminPerm } from '@/lib/admin-permissions';
import { LAW_FIRM_TEMPLATE_NAME, LAW_FIRM_TEMPLATE_HREF } from '@/lib/dashboard-template-ids';
import {
  LayoutDashboard,
  Briefcase,
  FileText,
  CreditCard,
  Settings,
  ChevronLeft,
  ChevronRight,
  Shield,
  Activity,
  Database,
  Building2,
  Users,
  Mail,
  Link2,
  Cog,
  Calendar,
  Upload,
  UserCheck,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Layers,
  FilePlus,
  FileInput,
  ClipboardList,
  ShieldCheck,
  Puzzle,
  PanelLeftClose,
  PanelLeftOpen,
  Search
} from 'lucide-react';

// In-memory only (never storage), keyed by the signed-in user's id.
let dashboardCache: { userKey: string; result: any } | null = null;
let submitCaseCache: { userKey: string; enabled: boolean } | null = null;

interface SidebarProps {
  userRole: 'attorney' | 'medical' | 'super_admin' | 'provider' | 'non-provider' | 'company_admin' | 'internal_user';
  activeClientId?: string | null;
}

export function Sidebar({ userRole: rawUserRole, activeClientId }: SidebarProps) {
  // Normalize role string: some pages pass 'non_provider' (underscore) while the rest
  // of the app uses 'non-provider' (hyphen). Treat them as equivalent so the sidebar
  // (fetch gate + nav rendering) works regardless of which form the page passes.
  const userRole = rawUserRole === 'non_provider' ? 'non-provider' : rawUserRole;
  const [collapsed, setCollapsedState] = useState(false);
  useEffect(() => { setCollapsedState(readSidebarCollapsed()); }, []);
  const setCollapsed = (v: boolean) => { setCollapsedState(v); writeSidebarCollapsed(v); };
  const [userManagementOpen, setUserManagementOpen] = useState(false);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const [stakeholderSetupOpen, setStakeholderSetupOpen] = useState(false);
  const [medicalBoards, setMedicalBoards] = useState<any[]>([]);
  const [stakeholderBoards, setStakeholderBoards] = useState<any[]>([]);
  const [clientDashboardGroups, setClientDashboardGroups] = useState<any[]>([]);
  const [isMultiClient, setIsMultiClient] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [loadingBoards, setLoadingBoards] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  // Page permissions of the current admin ('all' => full access). Used to filter
  // the admin sidebar so scoped admins (e.g. user-management-only) see only their
  // pages. null => not yet resolved (treated as no filtering to avoid flicker).
  const [adminPerms, setAdminPerms] = useState<string[] | null>(null);
  // Whether the Submit Case page/link is available for this user's company (super-admin
  // controlled). Defaults on so nothing hides for firms without an explicit setting.
  // Start hidden and reveal only once submit-config resolves — otherwise "Submit Case" flashes
  // in the sidebar on first load and then vanishes for users whose company has it disabled.
  // (All 4 roles that render this item also fetch the config below.) On fetch failure we fall
  // back to shown, preserving the previous permissive behavior.
  const [submitCasePageEnabled, setSubmitCasePageEnabled] = useState(false);
  const pathname = usePathname();
  const { user } = useAuth();

  // Resolve the current admin's role + page permissions (for showing Manage
  // Admins and filtering the sidebar for scoped admins).
  useEffect(() => {
    if (userRole !== 'super_admin') return;
    const apply = (admin: any) => {
      setIsSuperAdmin(admin?.role === 'super_admin');
      setAdminPerms(Array.isArray(admin?.permissions) ? admin.permissions : []);
    };
    const cached = AdminAuthService.getAdmin();
    if (cached) {
      apply(cached);
    } else {
      // Guard normally populates this before the sidebar mounts; fetch as a fallback.
      AdminAuthService.verifySession().then(r => apply(r.admin)).catch(() => {});
    }
  }, [userRole]);

  // Filter the admin nav to the pages this admin was granted. super_admin / 'all'
  // (or not-yet-resolved) => unfiltered. Groups are hidden when all their
  // submenu items are filtered out.
  const filterAdminNav = (items: any[]): any[] => {
    if (isSuperAdmin || !adminPerms || adminPerms.includes('all')) return items;
    const allowedHref = (href?: string) => {
      if (!href) return true;
      const key = pageRequiredPerm(href);
      return !key || hasAdminPerm(adminPerms, key);
    };
    return items
      .map(item => {
        if (item.submenu) {
          return { ...item, submenu: item.submenu.filter((s: any) => allowedHref(s.href)) };
        }
        return item;
      })
      .filter(item => (item.submenu ? item.submenu.length > 0 : allowedHref(item.href)));
  };

  // Medical practice now uses stakeholder flow (same as attorneys, providers, etc.)

  // Fetch stakeholder boards for attorney, provider, non-provider, company_admin, internal_user, medical
  // Wait for auth user to be ready before fetching to ensure session cookie is available
  useEffect(() => {
    const stakeholderRoles = ['attorney', 'provider', 'non-provider', 'company_admin', 'internal_user', 'medical'];
    // Only fetch when user is ready (auth context has set the user)
    if (stakeholderRoles.includes(userRole) && user) {
      fetchStakeholderDashboards();
    }
  }, [userRole, user]);

  // Whether this company's users may see the Submit Case page
  // (attorney / company_admin / provider / non-provider).
  useEffect(() => {
    if (
      (userRole === 'attorney' ||
        userRole === 'company_admin' ||
        userRole === 'provider' ||
        userRole === 'non-provider' ||
        userRole === 'non_provider') &&
      user
    ) {
      const userKey = String(user?.uid || '');
      if (submitCaseCache && submitCaseCache.userKey === userKey) {
        setSubmitCasePageEnabled(submitCaseCache.enabled);
      }
      (async () => {
        try {
          const res = await fetch('/api/stakeholder/cases/submit-config', { credentials: 'include' });
          if (res.ok) {
            const d = await res.json();
            setSubmitCasePageEnabled(d.pageEnabled !== false);
            submitCaseCache = { userKey, enabled: d.pageEnabled !== false };
          } else {
            setSubmitCasePageEnabled(true); // non-OK response → fall back to shown
          }
        } catch {
          setSubmitCasePageEnabled(true); // network failure → fall back to shown
        }
      })();
    }
  }, [userRole, user]);

  const fetchMedicalBoards = async () => {
    try {
      setLoadingBoards(true);
      const csrfToken = document.cookie
        .split('; ')
        .find(row => row.startsWith('csrf-token='))
        ?.split('=')[1];

      const response = await fetch(`/api/medical/boards-list`, {
        headers: {
          'Content-Type': 'application/json',
          'x-csrf-token': csrfToken || ''
        },
        credentials: 'include'
      });

      if (response.ok) {
        const result = await response.json();
        setMedicalBoards(result.boards || []);
      }
    } catch (error) {
      console.error('Error fetching medical boards:', error);
    } finally {
      setLoadingBoards(false);
    }
  };

  const fetchStakeholderDashboards = async () => {
    const userKey = String(user?.uid || '');
    if (dashboardCache && dashboardCache.userKey === userKey) {
      applyStakeholderDashboards(dashboardCache.result);
    }
    try {
      setLoadingBoards(true);
      const response = await fetch(`/api/stakeholder/dashboard-config`, {
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'include'
      });

      if (response.ok) {
        const result = await response.json();
        dashboardCache = { userKey, result };
        applyStakeholderDashboards(result);
      }
    } catch (error) {
      console.error('Error fetching stakeholder dashboards:', error);
    } finally {
      setLoadingBoards(false);
    }
  };

  const applyStakeholderDashboards = (result: any) => {
      {
        // Extract all boards from all dashboards
        const allBoards: any[] = [];
        if (result.dashboards && Array.isArray(result.dashboards)) {
          result.dashboards.forEach((dashboard: any) => {
            if (dashboard.boards && Array.isArray(dashboard.boards)) {
              dashboard.boards.forEach((board: any) => {
                if (board.enabled !== false) {
                  allBoards.push({
                    boardId: board.boardId,
                    boardName: board.boardName,
                    boardLabel: board.boardLabel,
                    boardSlug: board.boardSlug,
                    visibleColumns: board.visibleColumns || [],
                    clientId: board.clientId,
                    clientName: board.clientName,
                    // Include filter configs to determine board type
                    filterConfig: board.filterConfig || null,
                    cascadeFilterConfig: board.cascadeFilterConfig || null,
                    // Include showInSidebar setting
                    showInSidebar: board.showInSidebar
                  });
                }
              });
            }
          });
        }
        setStakeholderBoards(allBoards);

        // Store multi-client grouping data for grouped sidebar rendering
        if (result.multiClient && result.clientDashboards) {
          setClientDashboardGroups(result.clientDashboards);
          setIsMultiClient(true);
          // Default all client groups to expanded
          const defaultExpanded: Record<string, boolean> = {};
          result.clientDashboards.forEach((cd: any) => {
            defaultExpanded[`client_${cd.clientId}`] = true;
          });
          setExpandedGroups(prev => ({ ...defaultExpanded, ...prev }));
        } else {
          setClientDashboardGroups([]);
          setIsMultiClient(false);
        }
      }
  };

  // Admin navigation items
  const adminNavItems = [
    { name: 'Dashboard', href: '/dashboard/admin', icon: LayoutDashboard },
    {
      name: 'User Management',
      icon: Users,
      hasSubmenu: true,
      key: 'userManagement',
      submenu: [
        { name: 'All Users', href: '/dashboard/admin/users', icon: Users },
        { name: 'Clients', href: '/dashboard/admin/clients', icon: Building2 },
        // Hidden: Individual user management pages moved to /dashboard/admin/users
        // { name: 'Internal Users', href: '/dashboard/admin/internal-users', icon: UserCheck },
        // { name: 'External Companies', href: '/dashboard/admin/external-companies', icon: Building2 },
        // { name: 'External Users', href: '/dashboard/admin/external-users', icon: UserCheck },
        // { name: 'Attorneys', href: '/dashboard/admin/attorneys', icon: Briefcase },
      ]
    },
    // { name: 'Patients', href: '/dashboard/admin/patients', icon: Users },
    {
      name: 'Monday.com',
      icon: Layers,
      hasSubmenu: true,
      key: 'boards',
      submenu: [
        { name: 'Configuration', href: '/dashboard/admin/monday', icon: Link2 },
        // { name: 'View All Boards', href: '/dashboard/admin/boards', icon: Database },
      ]
    },
    {
      name: 'Stakeholder Setup',
      icon: Settings,
      hasSubmenu: true,
      key: 'stakeholderSetup',
      submenu: [
        { name: 'Custom Dashboards', href: '/dashboard/admin/custom-dashboards', icon: LayoutDashboard },
        { name: LAW_FIRM_TEMPLATE_NAME, href: LAW_FIRM_TEMPLATE_HREF, icon: LayoutDashboard },
        { name: 'Custom Reports', href: '/dashboard/admin/custom-reports', icon: FileText },
        { name: 'Intake Forms', href: '/dashboard/admin/intake-forms', icon: ClipboardList },
        { name: 'Submit Case Setup', href: '/dashboard/admin/submit-case', icon: FileInput },
        { name: 'Extension Configs', href: '/dashboard/admin/extension-configs', icon: Puzzle },
      ]
    },
    ...(isSuperAdmin ? [{ name: 'Manage Admins', href: '/dashboard/admin/manage-admins', icon: ShieldCheck }] : []),
    { name: 'Activity Logs', href: '/dashboard/admin/logs', icon: Activity },
    { name: 'Settings', href: '/dashboard/admin/settings', icon: Cog },
  ];

  // Attorney navigation items - now dynamic
  // Only show boards that:
  // 1. Don't have cascadeFilterConfig (patient-linked boards shown in patient detail)
  // 2. Have showInSidebar !== false (respect the showInSidebar setting)
  const getAttorneyNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/attorney', icon: LayoutDashboard }
    ];

    // Filter out:
    // - boards with cascadeFilterConfig (patient-linked boards)
    // - boards with showInSidebar === false
    const standaloneBoards = stakeholderBoards.filter(board =>
      !board.cascadeFilterConfig && board.showInSidebar !== false && board.boardSlug
    );

    // For multi-client attorneys, group boards and show unique board names
    // (Multiple clients may have same board slug like "case-management")
    const uniqueBoards = new Map();
    standaloneBoards.forEach(board => {
      if (!uniqueBoards.has(board.boardSlug)) {
        uniqueBoards.set(board.boardSlug, {
          boardName: board.boardName,
          boardLabel: board.boardLabel,
          boardSlug: board.boardSlug,
          clientCount: 1,
          clients: [board.clientName]
        });
      } else {
        const existing = uniqueBoards.get(board.boardSlug);
        existing.clientCount++;
        if (!existing.clients.includes(board.clientName)) {
          existing.clients.push(board.clientName);
        }
      }
    });

    // Add dynamic board items
    const boardItems = Array.from(uniqueBoards.values()).map(board => ({
      name: board.boardLabel || board.boardName,
      href: `/dashboard/attorney/boards/${board.boardSlug}`,
      icon: Database,
      // Show badge if multiple clients have this board
      badge: board.clientCount > 1 ? `${board.clientCount}` : undefined
    }));

    // Action items (Submit Case, etc.) — hidden if the company's page is turned off.
    const actionItems = submitCasePageEnabled
      ? [{ name: 'Submit Case', href: '/dashboard/attorney/submit-case', icon: FilePlus }]
      : [];

    const otherItems = [
      { name: 'Settings', href: '/dashboard/attorney/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...actionItems, ...otherItems];
  };

  const baseNavItems = [
    { name: 'Dashboard', href: `/dashboard/${userRole}`, icon: LayoutDashboard },
    { name: 'My Cases', href: `/dashboard/${userRole}/cases`, icon: Briefcase },
    { name: 'Documents', href: `/dashboard/${userRole}/documents`, icon: FileText },
    { name: 'Billing', href: `/dashboard/${userRole}/billing`, icon: CreditCard },
    { name: 'Settings', href: `/dashboard/${userRole}/settings`, icon: Settings },
  ];

  // Board type icons mapping
  const boardIconMap: Record<string, any> = {
    cases: Briefcase,
    appointments: Calendar,
    patients: UserCheck,
    contacts: Users,
    documents: FileText,
    custom: Database
  };

  // Medical-specific navigation items (now using stakeholder boards - same as other roles)
  const getMedicalNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/medical', icon: LayoutDashboard },
      {
        name: 'User Management',
        icon: Users,
        hasSubmenu: true,
        key: 'userManagement',
        submenu: [
          { name: 'All Users', href: '/dashboard/medical/users', icon: Users },
        ]
      }
    ];

    // Add dynamic board items from stakeholder boards (filtered by showInSidebar)
    const boardItems = stakeholderBoards
      .filter(board => board.showInSidebar !== false && board.boardSlug)
      .map(board => ({
        name: board.boardLabel || board.boardName,
        href: `/dashboard/medical/boards/${board.boardSlug}`,
        icon: Database
      }));

    const otherItems = [
      { name: 'Role-Based Dashboards', href: '/dashboard/medical/custom-dashboards', icon: LayoutDashboard },
      { name: 'Intake Forms', href: '/dashboard/medical/intake-forms', icon: ClipboardList },
      { name: 'Custom Reports', href: '/dashboard/medical/custom-reports', icon: FileText },
      { name: 'Activity Logs', href: '/dashboard/medical/logs', icon: Activity },
      { name: 'Settings', href: '/dashboard/medical/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...otherItems];
  };

  const medicalNavItems = getMedicalNavItems();

  // Provider-specific navigation items - now dynamic
  // Filter out boards where showInSidebar === false
  const getProviderNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/provider', icon: LayoutDashboard }
    ];

    let boardItems: any[] = [];

    if (isMultiClient && clientDashboardGroups.length > 0) {
      // Multi-client (e.g. inherited company config spanning clients): group boards under
      // collapsible per-client sections, same as the company admin.
      boardItems = clientDashboardGroups
        .filter(group => group.dashboards && group.dashboards.length > 0)
        .map(group => {
          const seenSlugs = new Set<string>();
          const boards = group.dashboards
            .flatMap((dashboard: any) => dashboard.boards || [])
            .filter((board: any) => board.showInSidebar !== false && board.enabled !== false && board.boardSlug)
            .filter((board: any) => {
              if (seenSlugs.has(board.boardSlug)) return false;
              seenSlugs.add(board.boardSlug);
              return true;
            })
            .map((board: any) => ({
              name: board.boardLabel || board.boardName,
              href: `/dashboard/provider/boards/${board.boardSlug}?clientId=${group.clientId}`,
              icon: Database
            }));
          return { name: group.clientName, icon: Building2, hasSubmenu: true, key: `client_${group.clientId}`, submenu: boards };
        })
        .filter(group => group.submenu.length > 0);
    } else {
      const seenSlugs = new Set<string>();
      boardItems = stakeholderBoards
        .filter(board => board.showInSidebar !== false && board.boardSlug)
        .filter(board => {
          if (seenSlugs.has(board.boardSlug)) return false;
          seenSlugs.add(board.boardSlug);
          return true;
        })
        .map(board => ({
          name: board.boardLabel || board.boardName,
          href: `/dashboard/provider/boards/${board.boardSlug}`,
          icon: Database
        }));
    }

    const actionItems = submitCasePageEnabled
      ? [{ name: 'Submit Case', href: '/dashboard/provider/submit-case', icon: FilePlus }]
      : [];

    const otherItems = [
      { name: 'Settings', href: '/dashboard/provider/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...actionItems, ...otherItems];
  };

  // Non-Provider navigation items - now dynamic
  // Filter out boards where showInSidebar === false
  const getNonProviderNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/non-provider', icon: LayoutDashboard }
    ];

    let boardItems: any[] = [];

    if (isMultiClient && clientDashboardGroups.length > 0) {
      // Multi-client (e.g. inherited company config spanning clients): group boards under
      // collapsible per-client sections, same as the company admin.
      boardItems = clientDashboardGroups
        .filter(group => group.dashboards && group.dashboards.length > 0)
        .map(group => {
          const seenSlugs = new Set<string>();
          const boards = group.dashboards
            .flatMap((dashboard: any) => dashboard.boards || [])
            .filter((board: any) => board.showInSidebar !== false && board.enabled !== false && board.boardSlug)
            .filter((board: any) => {
              if (seenSlugs.has(board.boardSlug)) return false;
              seenSlugs.add(board.boardSlug);
              return true;
            })
            .map((board: any) => ({
              name: board.boardLabel || board.boardName,
              href: `/dashboard/non-provider/boards/${board.boardSlug}?clientId=${group.clientId}`,
              icon: Database
            }));
          return { name: group.clientName, icon: Building2, hasSubmenu: true, key: `client_${group.clientId}`, submenu: boards };
        })
        .filter(group => group.submenu.length > 0);
    } else {
      const seenSlugs = new Set<string>();
      boardItems = stakeholderBoards
        .filter(board => board.showInSidebar !== false && board.boardSlug)
        .filter(board => {
          if (seenSlugs.has(board.boardSlug)) return false;
          seenSlugs.add(board.boardSlug);
          return true;
        })
        .map(board => ({
          name: board.boardLabel || board.boardName,
          href: `/dashboard/non-provider/boards/${board.boardSlug}`,
          icon: Database
        }));
    }

    const actionItems = submitCasePageEnabled
      ? [{ name: 'Submit Case', href: '/dashboard/non-provider/submit-case', icon: FilePlus }]
      : [];

    const otherItems = [
      { name: 'Settings', href: '/dashboard/non-provider/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...actionItems, ...otherItems];
  };

  // Company Admin navigation items - now dynamic
  // For multi-client: group boards under collapsible client name sections
  // For single-client: flat list like before
  const getCompanyAdminNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/company-admin', icon: LayoutDashboard }
    ];

    let boardItems: any[] = [];

    if (isMultiClient && clientDashboardGroups.length > 0) {
      // Group boards by client in collapsible sections
      boardItems = clientDashboardGroups
        .filter(group => group.dashboards && group.dashboards.length > 0)
        .map(group => {
          // Dedupe by boardSlug: the same board can appear in more than one dashboard
          // config for a client (e.g. a company_admin + external_user config both listing
          // it), which would otherwise render the board twice in the sidebar.
          const seenSlugs = new Set<string>();
          const boards = group.dashboards
            .flatMap((dashboard: any) => dashboard.boards || [])
            .filter((board: any) => board.showInSidebar !== false && board.enabled !== false && board.boardSlug)
            .filter((board: any) => {
              if (seenSlugs.has(board.boardSlug)) return false;
              seenSlugs.add(board.boardSlug);
              return true;
            })
            .map((board: any) => ({
              name: board.boardLabel || board.boardName,
              href: `/dashboard/company-admin/boards/${board.boardSlug}?clientId=${group.clientId}`,
              icon: Database
            }));

          return {
            name: group.clientName,
            icon: Building2,
            hasSubmenu: true,
            key: `client_${group.clientId}`,
            submenu: boards
          };
        })
        .filter(group => group.submenu.length > 0);
    } else {
      // Single client - flat list (dedupe by boardSlug so a board listed in more than
      // one matching dashboard config doesn't render twice)
      const seenSlugs = new Set<string>();
      boardItems = stakeholderBoards
        .filter(board => board.showInSidebar !== false && board.boardSlug)
        .filter(board => {
          if (seenSlugs.has(board.boardSlug)) return false;
          seenSlugs.add(board.boardSlug);
          return true;
        })
        .map(board => ({
          name: board.boardLabel || board.boardName,
          href: `/dashboard/company-admin/boards/${board.boardSlug}`,
          icon: Database
        }));
    }

    const actionItems = submitCasePageEnabled
      ? [{ name: 'Submit Case', href: '/dashboard/company-admin/submit-case', icon: FilePlus }]
      : [];

    const otherItems = [
      { name: 'Company Users', href: '/dashboard/company-admin/users', icon: Users },
      { name: 'Settings', href: '/dashboard/company-admin/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...actionItems, ...otherItems];
  };

  // Internal User navigation items - now dynamic
  // Filter out boards where showInSidebar === false
  const getInternalUserNavItems = () => {
    const baseItems = [
      { name: 'Dashboard', href: '/dashboard/internal', icon: LayoutDashboard }
    ];

    const boardItems = stakeholderBoards
      .filter(board => board.showInSidebar !== false && board.boardSlug)
      .map(board => ({
        name: board.boardLabel || board.boardName,
        href: `/dashboard/internal/boards/${board.boardSlug}`,
        icon: Database
      }));

    const otherItems = [
      { name: 'Settings', href: '/dashboard/internal/settings', icon: Settings },
    ];

    return [...baseItems, ...boardItems, ...otherItems];
  };

  const attorneyNavItems = getAttorneyNavItems();
  const providerNavItems = getProviderNavItems();
  const nonProviderNavItems = getNonProviderNavItems();
  const companyAdminNavItems = getCompanyAdminNavItems();
  const internalUserNavItems = getInternalUserNavItems();

  // Valid roles list
  const validRoles = ['super_admin', 'medical', 'attorney', 'provider', 'non-provider', 'company_admin', 'internal_user'];
  const isValidRole = validRoles.includes(userRole);

  // Select navigation items based on role
  let navItems;
  if (userRole === 'super_admin') {
    navItems = filterAdminNav(adminNavItems);
  } else if (userRole === 'medical') {
    navItems = medicalNavItems;
  } else if (userRole === 'attorney') {
    navItems = attorneyNavItems;
  } else if (userRole === 'provider') {
    navItems = providerNavItems;
  } else if (userRole === 'non-provider') {
    navItems = nonProviderNavItems;
  } else if (userRole === 'company_admin') {
    navItems = companyAdminNavItems;
  } else if (userRole === 'internal_user') {
    navItems = internalUserNavItems;
  } else {
    // Invalid role - will show loading skeleton
    navItems = [];
  }

  // Publish what this user can reach, for the command palette (Ctrl/Cmd+K).
  useEffect(() => {
    const flat: NavEntry[] = [];
    (navItems || []).forEach((item: any) => {
      if (item.hasSubmenu) {
        (item.submenu || []).forEach((sub: any) => sub.href && flat.push({ name: sub.name, href: sub.href, group: item.name }));
      } else if (item.href) {
        flat.push({ name: item.name, href: item.href });
      }
    });
    publishNav(flat);
  });

  // Open the group that holds the current page (once per page).
  useEffect(() => {
    (navItems || []).forEach((item: any) => {
      if (!item.hasSubmenu || !item.submenu?.some((sub: any) => sub.href === pathname)) return;
      if (item.key === 'userManagement') setUserManagementOpen(true);
      else if (item.key === 'boards') setBoardsOpen(true);
      else if (item.key === 'stakeholderSetup') setStakeholderSetupOpen(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, navItems.length]);

  const openPalette = () => window.dispatchEvent(new CustomEvent('cm:open-command-palette'));

  const ActiveBar = () => (
    <motion.span
      layoutId="cm-nav-active"
      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-secondary-400"
      transition={{ type: 'spring', stiffness: 520, damping: 40 }}
    />
  );

  return (
    <aside
      className={cn(
        "sticky top-0 h-screen shrink-0 bg-ink-900 text-ink-100 transition-[width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] flex flex-col z-30",
        collapsed ? "w-[68px]" : "w-[264px]"
      )}
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className={cn("flex items-center h-16 shrink-0", collapsed ? "justify-center px-2" : "px-4 gap-3")}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs">
          <Image src="/brand/mark.png" alt="CaseMovers" width={22} height={28} className="object-contain" priority />
        </span>
        {!collapsed && (
          <Image src="/brand/wordmark-on-dark.png" alt="" width={100} height={38} className="object-contain opacity-95" priority />
        )}
      </div>

      {/* Quick find */}
      <div className={cn("px-3 pb-3", collapsed && "px-2")}>
        <button
          onClick={openPalette}
          className={cn(
            "group flex w-full items-center rounded-lg border border-white/10 bg-white/[0.04] text-sm text-ink-200 transition-colors hover:bg-white/[0.08] hover:text-white",
            collapsed ? "justify-center h-9" : "h-9 gap-2 px-3"
          )}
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

      {/* Navigation */}
      <nav className="cm-nav-scroll flex-1 overflow-y-auto px-3 pb-3">
        {!isValidRole ? (
          <div className="space-y-2 pt-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className={cn("flex items-center rounded-lg", collapsed ? "justify-center py-2.5" : "gap-3 px-3 py-2")}>
                <div className="h-4 w-4 rounded bg-white/10 animate-pulse" />
                {!collapsed && <div className="h-3 flex-1 rounded bg-white/10 animate-pulse" />}
              </div>
            ))}
          </div>
        ) : (
        <ul className="space-y-0.5">
          {navItems.map((item: any) => {
            const isActive = item.href ? pathname === item.href : false;
            const isActiveClient = activeClientId && item.key === `client_${activeClientId}`;
            const hasActiveSubmenu = isActiveClient || (item.hasSubmenu && item.submenu?.some((sub: any) => pathname === sub.href));

            const isSubmenuOpen = item.key === 'userManagement' ? userManagementOpen :
                                  item.key === 'boards' ? boardsOpen :
                                  item.key === 'stakeholderSetup' ? stakeholderSetupOpen :
                                  expandedGroups[item.key] ?? true;
            const groupOpen = isSubmenuOpen;

            const rowBase = "relative flex w-full items-center rounded-lg text-[13.5px] font-medium transition-colors";
            return (
              <li key={item.name}>
                {item.hasSubmenu ? (
                  <div>
                    <button
                      onClick={() => {
                        if (collapsed) { setCollapsed(false); }
                        if (item.key === 'userManagement') {
                          setUserManagementOpen(!userManagementOpen);
                        } else if (item.key === 'boards') {
                          setBoardsOpen(!boardsOpen);
                        } else if (item.key === 'stakeholderSetup') {
                          setStakeholderSetupOpen(!stakeholderSetupOpen);
                        } else if (item.key) {
                          setExpandedGroups(prev => ({ ...prev, [item.key]: !(prev[item.key] ?? true) }));
                        }
                      }}
                      aria-expanded={!collapsed && groupOpen}
                      className={cn(
                        rowBase,
                        collapsed ? "justify-center h-10" : "gap-3 px-3 h-9",
                        hasActiveSubmenu ? "text-white" : "text-ink-200 hover:bg-white/[0.06] hover:text-white"
                      )}
                      title={collapsed ? item.name : undefined}
                    >
                      {collapsed && hasActiveSubmenu && <ActiveBar />}
                      <item.icon className={cn("h-[18px] w-[18px] shrink-0", hasActiveSubmenu ? "text-secondary-300" : "text-ink-300")} />
                      {!collapsed && <span className="flex-1 truncate text-left">{item.name}</span>}
                      {!collapsed && (
                        <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-300 transition-transform duration-200", groupOpen ? "rotate-0" : "-rotate-90")} />
                      )}
                    </button>

                    {!collapsed && groupOpen && item.submenu && (
                      <ul className="relative mt-0.5 mb-1 ml-[21px] space-y-0.5 border-l border-white/10 pl-2">
                        {item.submenu.map((subItem: any) => {
                          const isSubActive = pathname === subItem.href;
                          return (
                            <li key={subItem.name}>
                              <Link
                                href={subItem.href}
                                className={cn(
                                  rowBase,
                                  "gap-2.5 px-3 h-8 text-[13px]",
                                  isSubActive
                                    ? "bg-white/[0.09] text-white"
                                    : "text-ink-200 hover:bg-white/[0.06] hover:text-white"
                                )}
                                aria-current={isSubActive ? 'page' : undefined}
                              >
                                {isSubActive && <ActiveBar />}
                                <subItem.icon className={cn("h-4 w-4 shrink-0", isSubActive ? "text-secondary-300" : "text-ink-300")} />
                                <span className="truncate">{subItem.name}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : (
                  <Link
                    href={item.href}
                    className={cn(
                      rowBase,
                      collapsed ? "justify-center h-10" : "gap-3 px-3 h-9",
                      isActive
                        ? "bg-white/[0.09] text-white"
                        : "text-ink-200 hover:bg-white/[0.06] hover:text-white"
                    )}
                    title={collapsed ? item.name : undefined}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {isActive && <ActiveBar />}
                    <item.icon className={cn("h-[18px] w-[18px] shrink-0", isActive ? "text-secondary-300" : "text-ink-300")} />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate">{item.name}</span>
                        {(item as any).badge && (
                          <span
                            className="ml-2 rounded-md bg-secondary-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-secondary-200"
                            title={`Available for ${(item as any).badge} practices`}
                          >
                            {(item as any).badge}
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                )}
              </li>
            );
          })}
          {loadingBoards && navItems.length <= 3 && !collapsed && (
            <li className="space-y-2 px-3 py-2" aria-hidden>
              <div className="h-3 w-3/4 rounded bg-white/10 animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-white/10 animate-pulse" />
            </li>
          )}
        </ul>
        )}
      </nav>

      {/* Footer: compliance note + collapse */}
      <div className="shrink-0 border-t border-white/10 p-3">
        {!collapsed && (
          <div className="mb-2 flex items-start gap-2.5 rounded-lg bg-white/[0.04] px-3 py-2.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-secondary-300" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">HIPAA Compliant</p>
              <p className="text-[11px] leading-snug text-ink-200">All activities are logged and encrypted</p>
            </div>
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            "flex w-full items-center rounded-lg text-[13px] text-ink-200 transition-colors hover:bg-white/[0.06] hover:text-white",
            collapsed ? "justify-center h-9" : "gap-3 px-3 h-9"
          )}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" /> : <PanelLeftClose className="h-[18px] w-[18px]" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
