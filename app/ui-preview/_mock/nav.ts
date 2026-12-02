import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Users, Building2, Layers, Link2, Settings, FileText, ClipboardList, FileInput, Puzzle,
  ShieldCheck, Activity, Cog, Database, FilePlus, Calendar, DollarSign, FolderOpen,
} from 'lucide-react';
import { BOARDS, ROLE_BOARDS, type PreviewRole } from './data';

// Navigation per role in the preview. Mirrors components/dashboard/sidebar.tsx
// (same items, same order, same groups) but links stay inside /ui-preview.

export interface PNavItem {
  name: string;
  href?: string;
  icon: LucideIcon;
  key?: string;
  submenu?: { name: string; href: string; icon: LucideIcon }[];
  badge?: string;
}

export const P = (role: PreviewRole, path = '') => `/ui-preview/${role}${path}`;

const boardIcon = (slug: string): LucideIcon => {
  const b = BOARDS.find(x => x.slug === slug);
  return b?.icon === 'calendar' ? Calendar : b?.icon === 'dollar' ? DollarSign : b?.icon === 'layers' ? Layers : b?.icon === 'file' ? FolderOpen : Database;
};

function boardItems(role: PreviewRole): PNavItem[] {
  return ROLE_BOARDS[role].map(slug => ({
    name: BOARDS.find(b => b.slug === slug)!.name,
    href: P(role, `/boards/${slug}`),
    icon: boardIcon(slug),
    ...(role === 'attorney' && slug === 'patients' ? { badge: '2' } : {}),
  }));
}

export function navFor(role: PreviewRole): PNavItem[] {
  switch (role) {
    case 'admin':
      return [
        { name: 'Dashboard', href: P('admin'), icon: LayoutDashboard },
        {
          name: 'User Management', icon: Users, key: 'users',
          submenu: [
            { name: 'All Users', href: P('admin', '/users'), icon: Users },
            { name: 'Clients', href: P('admin', '/clients'), icon: Building2 },
          ],
        },
        {
          name: 'Monday.com', icon: Layers, key: 'monday',
          submenu: [{ name: 'Configuration', href: P('admin', '/monday'), icon: Link2 }],
        },
        {
          name: 'Stakeholder Setup', icon: Settings, key: 'setup',
          submenu: [
            { name: 'Custom Dashboards', href: P('admin', '/custom-dashboards'), icon: LayoutDashboard },
            { name: 'Law Firm Template', href: P('admin', '/law-firm-template'), icon: LayoutDashboard },
            { name: 'Custom Reports', href: P('admin', '/custom-reports'), icon: FileText },
            { name: 'Intake Forms', href: P('admin', '/intake-forms'), icon: ClipboardList },
            { name: 'Submit Case Setup', href: P('admin', '/submit-case'), icon: FileInput },
            { name: 'Extension Configs', href: P('admin', '/extension-configs'), icon: Puzzle },
          ],
        },
        { name: 'Manage Admins', href: P('admin', '/manage-admins'), icon: ShieldCheck },
        { name: 'Activity Logs', href: P('admin', '/logs'), icon: Activity },
        { name: 'Settings', href: P('admin', '/settings'), icon: Cog },
      ];
    case 'medical':
      return [
        { name: 'Dashboard', href: P('medical'), icon: LayoutDashboard },
        { name: 'User Management', icon: Users, key: 'users', submenu: [{ name: 'All Users', href: P('medical', '/users'), icon: Users }] },
        ...boardItems('medical'),
        { name: 'Role-Based Dashboards', href: P('medical', '/custom-dashboards'), icon: LayoutDashboard },
        { name: 'Intake Forms', href: P('medical', '/intake-forms'), icon: ClipboardList },
        { name: 'Custom Reports', href: P('medical', '/custom-reports'), icon: FileText },
        { name: 'Activity Logs', href: P('medical', '/logs'), icon: Activity },
        { name: 'Settings', href: P('medical', '/settings'), icon: Settings },
      ];
    case 'company-admin':
      return [
        { name: 'Dashboard', href: P(role), icon: LayoutDashboard },
        { name: 'Northside Spine & Pain', icon: Building2, key: 'c1', submenu: ROLE_BOARDS[role].map(s => ({ name: BOARDS.find(b => b.slug === s)!.name, href: P(role, `/boards/${s}`), icon: boardIcon(s) })) },
        { name: 'Harbor Pain Clinic', icon: Building2, key: 'c3', submenu: [{ name: 'Patients', href: P(role, '/boards/patients?practice=c3'), icon: Database }] },
        { name: 'Submit Case', href: P(role, '/submit-case'), icon: FilePlus },
        { name: 'Company Users', href: P(role, '/users'), icon: Users },
        { name: 'Settings', href: P(role, '/settings'), icon: Settings },
      ];
    case 'internal':
      return [{ name: 'Dashboard', href: P(role), icon: LayoutDashboard }, ...boardItems(role), { name: 'Settings', href: P(role, '/settings'), icon: Settings }];
    default:
      return [
        { name: 'Dashboard', href: P(role), icon: LayoutDashboard },
        ...boardItems(role),
        { name: 'Submit Case', href: P(role, '/submit-case'), icon: FilePlus },
        { name: 'Settings', href: P(role, '/settings'), icon: Settings },
      ];
  }
}

// Full site map for the preview home page (incl. pages not in the sidebar).
export function siteMap(): { group: string; role?: PreviewRole; pages: { name: string; href: string; note?: string }[] }[] {
  return [
    {
      group: 'Sign in & public pages',
      pages: [
        { name: 'Sign in', href: '/ui-preview/auth/signin' },
        { name: 'Two-step verification', href: '/ui-preview/auth/signin?step=mfa' },
        { name: 'Forgot password', href: '/ui-preview/auth/forgot-password' },
        { name: 'Reset password', href: '/ui-preview/auth/reset-password' },
        { name: 'Change password (expired)', href: '/ui-preview/auth/change-password' },
        { name: 'Patient intake form (public link)', href: '/ui-preview/intake' },
        { name: 'Unauthorized', href: '/ui-preview/auth/unauthorized' },
      ],
    },
    {
      group: 'Super admin',
      role: 'admin',
      pages: [
        { name: 'Dashboard', href: P('admin') },
        { name: 'All users', href: P('admin', '/users') },
        { name: 'User settings (dashboard editor)', href: P('admin', '/users/u104/settings') },
        { name: 'Clients', href: P('admin', '/clients') },
        { name: 'Client settings', href: P('admin', '/clients/c1/settings') },
        { name: 'Company detail', href: P('admin', '/entity/company/co1') },
        { name: 'Monday.com configuration', href: P('admin', '/monday') },
        { name: 'Custom dashboards', href: P('admin', '/custom-dashboards') },
        { name: 'Law firm template', href: P('admin', '/law-firm-template') },
        { name: 'Custom reports', href: P('admin', '/custom-reports') },
        { name: 'Intake forms', href: P('admin', '/intake-forms') },
        { name: 'Intake form builder', href: P('admin', '/intake-forms/c1') },
        { name: 'Submit case setup', href: P('admin', '/submit-case') },
        { name: 'Extension configs', href: P('admin', '/extension-configs') },
        { name: 'Manage admins', href: P('admin', '/manage-admins') },
        { name: 'Activity logs', href: P('admin', '/logs') },
        { name: 'Settings', href: P('admin', '/settings') },
        { name: 'Profile', href: P('admin', '/profile') },
      ],
    },
    {
      group: 'Medical practice',
      role: 'medical',
      pages: [
        { name: 'Dashboard', href: P('medical') },
        { name: 'All users', href: P('medical', '/users') },
        { name: 'User settings', href: P('medical', '/users/u104/settings') },
        { name: 'Board: Patients', href: P('medical', '/boards/patients') },
        { name: 'Board: Funding batches (row click shows appointments)', href: P('medical', '/boards/funding-batches') },
        { name: 'Patient page', href: P('medical', '/patients/p3') },
        { name: 'Role-based dashboards', href: P('medical', '/custom-dashboards') },
        { name: 'Intake forms', href: P('medical', '/intake-forms') },
        { name: 'Custom reports', href: P('medical', '/custom-reports') },
        { name: 'External companies', href: P('medical', '/external-companies') },
        { name: 'Activity logs', href: P('medical', '/logs') },
        { name: 'Settings', href: P('medical', '/settings') },
        { name: 'Profile', href: P('medical', '/profile') },
      ],
    },
    ...(['internal', 'provider', 'non-provider', 'attorney', 'company-admin'] as PreviewRole[]).map(role => ({
      group: { internal: 'Internal user', provider: 'Provider', 'non-provider': 'Non-provider', attorney: 'Attorney', 'company-admin': 'Company admin' }[role as 'internal'] as string,
      role,
      pages: [
        { name: 'Dashboard', href: P(role) },
        ...ROLE_BOARDS[role].map(s => ({ name: `Board: ${BOARDS.find(b => b.slug === s)!.name}`, href: P(role, `/boards/${s}`) })),
        { name: 'Patient page', href: P(role, '/patients/p3') },
        ...(role !== 'internal' ? [{ name: 'Submit case', href: P(role, '/submit-case') }] : []),
        ...(role === 'company-admin' ? [{ name: 'Company users', href: P(role, '/users') }] : []),
        { name: 'Settings', href: P(role, '/settings') },
        { name: 'Profile', href: P(role, '/profile') },
      ],
    })),
  ];
}
