// Extra sample data for the users pages of the design preview. Built on data.ts (read-only).
// Every name, email and number is made up. Deterministic so pages look the same on every load.

import { BOARDS, COMPANIES, PRACTICES, USERS, seeded, type PreviewRole, type PreviewUser } from './data';

export type DirStatus = 'Active' | 'Pending' | 'Expired' | 'Revoked';
export type DirKind = 'external' | 'attorney' | 'internal';

export interface DirDashboard {
  name: string;
  source: 'Custom' | 'Company' | 'Role-based' | 'Assigned';
  boards: number;
  practice: string;
}

export interface DirUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  kind: DirKind;
  role: string; // Provider, Non-provider, Attorney, Other: Paralegal ...
  practiceIds: string[];
  practices: string[];
  company?: string;
  lawFirm?: string;
  status: DirStatus;
  mfa: boolean;
  dashboards: DirDashboard[];
  hasCustom: boolean;
  customName?: string;
  copiedFrom?: string;
  independent?: boolean;
  isPracticeAdmin?: boolean;
  lastPortal?: string;
  lastExtension?: string;
  created: string;
  logins30d: number;
}

const toStatus = (s: PreviewUser['status']): DirStatus =>
  s === 'Active' ? 'Active' : s === 'Invited' ? 'Pending' : s === 'Password expired' ? 'Expired' : 'Revoked';

const OTHER_ROLES = ['Other: Paralegal', 'Other: Case manager', 'Other: Funder'];

export const DIR_USERS: DirUser[] = USERS.filter(u => u.type !== 'Company admin').map((u, i) => {
  const kind: DirKind = u.type === 'Attorney' ? 'attorney' : u.type === 'Internal' || u.type === 'Practice admin' ? 'internal' : 'external';
  const extraCand = PRACTICES[(i + 1) % 3];
  const extraPractice = kind !== 'internal' && seeded(i * 41) > 0.7 && extraCand.id !== u.practiceId ? extraCand : null;
  const practices = [PRACTICES.find(p => p.id === u.practiceId)!, ...(extraPractice ? [extraPractice] : [])];
  const status = toStatus(u.status);
  const hasCustom = u.dashboard === 'Custom' || seeded(i * 43) > 0.85;
  const role =
    kind === 'attorney' ? 'Attorney' : kind === 'internal' ? (u.subRole === 'Provider' ? 'Provider' : 'Non-provider') : seeded(i * 47) > 0.85 ? OTHER_ROLES[i % 3] : u.subRole === 'Provider' ? 'Provider' : 'Non-provider';
  const dashboards: DirDashboard[] = hasCustom
    ? [{ name: seeded(i * 53) > 0.5 ? 'Intake team dashboard' : 'Custom', source: 'Custom', boards: 3, practice: practices[0].name }]
    : u.company && kind !== 'internal' && seeded(i * 59) > 0.5
      ? [{ name: `${u.company} dashboard`, source: 'Company', boards: 3, practice: practices[0].name }]
      : status === 'Pending' && seeded(i * 61) > 0.6
        ? []
        : [{ name: u.dashboard === 'Custom' ? 'External – provider' : u.dashboard, source: 'Role-based', boards: 2, practice: practices[0].name }];
  if (extraPractice && dashboards.length) dashboards.push({ name: 'External – provider', source: 'Role-based', boards: 2, practice: extraPractice.name });
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.mfa ? `+1 404 555 ${String(1000 + i * 37).slice(-4)}` : '',
    kind,
    role,
    practiceIds: practices.map(p => p.id),
    practices: practices.map(p => p.name),
    company: kind === 'attorney' ? undefined : u.company,
    lawFirm: kind === 'attorney' ? (seeded(i * 67) > 0.2 ? u.company || 'Mercer & Associates' : undefined) : undefined,
    status,
    mfa: status === 'Active' ? u.mfa : false,
    dashboards,
    hasCustom,
    customName: hasCustom && dashboards[0]?.name !== 'Custom' ? dashboards[0]?.name : undefined,
    copiedFrom: hasCustom && seeded(i * 71) > 0.6 ? 'Avery Lane' : undefined,
    independent: hasCustom && seeded(i * 73) > 0.8,
    isPracticeAdmin: u.type === 'Practice admin',
    lastPortal: status === 'Pending' ? undefined : u.lastSignIn,
    lastExtension: kind === 'internal' && status === 'Active' && seeded(i * 79) > 0.3 ? new Date(new Date(u.lastSignIn).getTime() - 3600_000 * 5).toISOString() : undefined,
    created: u.created,
    logins30d: status === 'Active' ? Math.round(seeded(i * 83) * 60) : 0,
  };
});

export interface DirCompany {
  id: string;
  name: string;
  type: string;
  domain: string;
  adminName?: string;
  adminEmail?: string;
  practiceIds: string[];
  practices: string[];
  status: DirStatus;
  mfa: boolean;
  dashboard: { name: string; source: 'Template' | 'Custom' | 'Role-based' };
  totalUsers: number;
  activeUsers: number;
  joined: string;
}

export const DIR_COMPANIES: DirCompany[] = [
  ...COMPANIES.map((c, i) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    domain: c.name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-+$/, '') + '.example',
    adminName: ['Grace Kim', 'Daniel Mercer', 'Owen Pratt', undefined][i],
    adminEmail: ['grace@harbor-legal.example', 'daniel@mercer-law.example', 'owen@bridgeway.example', undefined][i],
    practiceIds: c.practices,
    practices: c.practices.map(id => PRACTICES.find(p => p.id === id)!.name),
    status: (['Active', 'Active', 'Active', 'Pending'] as DirStatus[])[i],
    mfa: i < 2,
    dashboard: c.type === 'Law firm' ? { name: 'Law Firm Template', source: 'Template' as const } : i === 2 ? { name: 'Funding partner', source: 'Custom' as const } : { name: 'Company overview', source: 'Role-based' as const },
    totalUsers: c.users,
    activeUsers: Math.max(0, c.users - 1 - i),
    joined: new Date(2026, 2 + i * 2, 4 + i * 5).toISOString(),
  })),
  {
    id: 'co5',
    name: 'Grant Injury Law',
    type: 'Law firm',
    domain: 'grant-injury.example',
    adminName: 'Sofia Grant',
    adminEmail: 'sofia@grant-injury.example',
    practiceIds: ['c2', 'c3'],
    practices: ['Lakeview Orthopedics', 'Harbor Pain Clinic'],
    status: 'Revoked',
    mfa: false,
    dashboard: { name: 'Law Firm Template', source: 'Template' },
    totalUsers: 2,
    activeUsers: 0,
    joined: new Date(2026, 1, 12).toISOString(),
  },
];

export interface Invite {
  id: string;
  name: string;
  email: string;
  practice: string;
  practiceId: string;
  type: 'External user' | 'Internal user' | 'Company' | 'Attorney';
  invited: string;
  status: 'Pending' | 'Expired';
}

export const INVITES: Invite[] = [
  ...DIR_USERS.filter(u => u.status === 'Pending' || u.status === 'Expired').map(u => ({
    id: `inv-${u.id}`,
    name: u.name,
    email: u.email,
    practice: u.practices[0],
    practiceId: u.practiceIds[0],
    type: (u.kind === 'attorney' ? 'Attorney' : u.kind === 'internal' ? 'Internal user' : 'External user') as Invite['type'],
    invited: u.created,
    status: u.status as 'Pending' | 'Expired',
  })),
  ...DIR_COMPANIES.filter(c => c.status === 'Pending').map(c => ({
    id: `inv-${c.id}`,
    name: c.name,
    email: c.adminEmail || `admin@${c.domain}`,
    practice: c.practices[0],
    practiceId: c.practiceIds[0],
    type: 'Company' as const,
    invited: c.joined,
    status: 'Pending' as const,
  })),
];

export const LAW_FIRMS = ['Mercer & Associates', 'Harbor Legal Group', 'Grant Injury Law', 'Ito & Lowe'];

export const CONTACT_DIRECTORY: Record<string, { name: string; email: string; phone: string; invited?: boolean; firm?: string }[]> = {
  c1: [
    { name: 'Ruth Abara', email: 'ruth@abara-law.example', phone: '+1 404 555 0141', firm: 'Harbor Legal Group' },
    { name: 'Kevin Lowe', email: 'kevin@itolowe.example', phone: '+1 404 555 0177', firm: 'Ito & Lowe', invited: true },
    { name: 'Tara Vance', email: 'tara@atlas-cm.example', phone: '+1 404 555 0110' },
  ],
  c2: [
    { name: 'Paul Ito', email: 'paul@itolowe.example', phone: '+1 312 555 0190', firm: 'Ito & Lowe' },
    { name: 'Hannah Cole', email: 'hannah@bridgeway.example', phone: '+1 312 555 0102' },
  ],
  c3: [{ name: 'Sofia Grant', email: 'sofia@grant-injury.example', phone: '+1 813 555 0122', firm: 'Grant Injury Law', invited: true }],
  c4: [],
};

export const COMPANY_DIRECTORY: Record<string, string[]> = {
  c1: ['Harbor Legal Group', 'Mercer & Associates', 'Atlas Case Management', 'Pinecrest Law'],
  c2: ['Mercer & Associates', 'Bridgeway Funding', 'Ito & Lowe'],
  c3: ['Harbor Legal Group', 'Grant Injury Law'],
  c4: [],
};

/* ---------------- Company-admin page ---------------- */

export interface CompanyMember {
  id: string;
  name: string;
  email: string;
  role: 'Company admin' | 'Attorney' | 'Provider' | 'Non-provider' | string;
  status: DirStatus;
  lastLogin?: string;
  you?: boolean;
}

const MEMBER_NAMES = ['Ruth Abara', 'Jonah Weiss', 'Lena Ortiz', 'Marcus Hale', 'Priya Shah', 'Colin Brandt', 'Ava Novak', 'Theo Grant', 'Isla Moreau', 'Felix Duarte'];
export const COMPANY_MEMBERS: CompanyMember[] = [
  { id: 'cm0', name: 'Grace Kim', email: 'grace@harbor-legal.example', role: 'Company admin', status: 'Active', lastLogin: new Date(2026, 11, 2, 9, 14).toISOString(), you: true },
  ...MEMBER_NAMES.map((n, i) => {
    const st = seeded(i * 97 + 5);
    return {
      id: `cm${i + 1}`,
      name: n,
      email: n.toLowerCase().replace(' ', '.') + '@harbor-legal.example',
      role: ['Attorney', 'Attorney', 'Non-provider', 'Other: Paralegal', 'Attorney', 'Other: Case manager', 'Attorney', 'Non-provider', 'Attorney', 'Provider'][i],
      status: (st > 0.82 ? 'Pending' : st > 0.72 ? 'Revoked' : 'Active') as DirStatus,
      lastLogin: st > 0.82 ? undefined : new Date(2026, 10, 3 + Math.floor(seeded(i * 7) * 27), 10, 5).toISOString(),
    };
  }),
];

export const COMPANY_CONTACTS = [
  { name: 'Nadia Freeman', email: 'nadia@harbor-legal.example', practices: 'Northside Spine & Pain' },
  { name: 'Victor Lam', email: 'victor@harbor-legal.example', practices: 'Northside Spine & Pain, Harbor Pain Clinic' },
  { name: 'Ruth Abara', email: 'ruth.abara@harbor-legal.example', practices: 'Harbor Pain Clinic', invited: true },
];

/* ---------------- Extension configs ---------------- */

export const EXTENSION_CONFIGS = [
  { id: 'x1', name: 'Front desk intake', description: 'Adds intake and scheduling panels to Athena.', version: 7 },
  { id: 'x2', name: 'Billing review', description: 'Shows balances and funding status beside the chart.', version: 3 },
  { id: 'x3', name: 'Records requests', description: 'One-click records request from the patient chart.', version: 12 },
];

/* ---------------- Settings editor boards (richer columns than data.ts) ---------------- */

export interface SColumn {
  id: string;
  title: string;
  type: string;
  labels?: string[]; // status / dropdown labels
  subitem?: boolean;
}
export interface SBoard {
  id: string; // same as slug so widgets/tabGroups can reference it
  name: string;
  practice: string;
  columns: SColumn[];
}

const STATUS_LABELS: Record<string, string[]> = {
  patients: ['New lead', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold'],
  appointments: ['Scheduled', 'Checked in', 'Completed', 'No show', 'Cancelled'],
  billing: ['Paid', 'Partial', 'Pending'],
  'funding-batches': ['Funded', 'Pending', 'Partial'],
  'records-requests': ['Requested', 'Sent', 'Received'],
};

const EXTRA_COLUMNS: Record<string, SColumn[]> = {
  patients: [
    { id: 'attorney_email', title: 'Attorney email', type: 'email' },
    { id: 'law_firm_link', title: 'Law firm (company)', type: 'board_relation' },
    { id: 'firm_mirror', title: 'Firm portal ID', type: 'mirror' },
    { id: 'phone', title: 'Phone', type: 'phone' },
    { id: 'insurance', title: 'Insurance', type: 'dropdown', labels: ['PIP', 'LOP', 'Med pay', 'Health insurance'] },
    { id: 'item_id', title: 'Item ID', type: 'item_id' },
  ],
  appointments: [
    { id: 'location', title: 'Location', type: 'dropdown', labels: ['Midtown', 'Decatur', 'Marietta'] },
    { id: 'bill_file', title: 'Bill', type: 'file' },
    { id: 'notes', title: 'Visit notes', type: 'long_text' },
  ],
  billing: [{ id: 'attorney_email', title: 'Attorney email', type: 'email' }],
  'funding-batches': [
    { id: 'sub_patient', title: 'Patient', type: 'text', subitem: true },
    { id: 'sub_amount', title: 'Amount', type: 'numbers', subitem: true },
    { id: 'sub_date', title: 'Visit date', type: 'date', subitem: true },
  ],
  'records-requests': [{ id: 'due', title: 'Due by', type: 'date' }],
};

export const SETTINGS_BOARDS: SBoard[] = BOARDS.map((b, i) => ({
  id: b.slug,
  name: b.name,
  practice: PRACTICES[i === 4 ? 1 : 0].name,
  columns: [
    ...b.columns.map(c => ({ id: c.id, title: c.title, type: c.type, labels: c.type === 'status' ? STATUS_LABELS[b.slug] : c.type === 'dropdown' ? ['New patient', 'Follow-up', 'Injection', 'MRI review', 'Physical therapy'] : undefined })),
    ...(EXTRA_COLUMNS[b.slug] || []),
  ],
}));

/** Preview role a user lands on when an admin opens "Live preview". */
export function previewRoleFor(u: DirUser): PreviewRole {
  if (u.kind === 'attorney') return 'attorney';
  if (u.kind === 'internal') return u.isPracticeAdmin ? 'medical' : 'internal';
  return u.role === 'Provider' ? 'provider' : 'non-provider';
}

export const PRACTICE_OF_MEDICAL = PRACTICES[0];
