// Extra sample data for the admin / management preview pages. Made up, deterministic.
import { COMPANIES, PRACTICES, USERS, seeded, type PreviewUser } from './data';

const pickS = <T,>(arr: T[], i: number) => arr[Math.floor(seeded(i) * arr.length) % arr.length];

/* ---------------- Clients (medical practices) ---------------- */

export type ClientStatus = 'Active' | 'Inactive' | 'Pending setup' | 'Invited';
export type MondayState = 'Connected' | 'Pending' | 'Not configured';

export interface PreviewClient {
  id: string;
  name: string;
  type: string;
  status: ClientStatus;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  emr: string;
  specialties: string[];
  mfaEnabled: boolean;
  mfaPhone: string;
  monday: MondayState;
  lastSync: string | null;
  workspaceId: string;
  boards: number;
  users: number;
  patients: number;
  created: string;
  invitedBy: string;
  lastLogin: string | null;
  totalLogins: number;
  firstLogin: string | null;
  intakeSms: boolean;
  submitCase: boolean;
  extensionEnabled: boolean;
}

export const EMR_OPTIONS = [
  'Athenahealth (Athena)', 'AdvancedMD', 'DrChrono', 'Kareo / Tebra', 'Epic', 'Cerner / Oracle Health', 'eClinicalWorks (eCW)',
  'NextGen Healthcare', 'Allscripts / Veradigm', 'Practice Fusion', 'Amazing Charts', 'Greenway Health (Intergy / Prime Suite)', 'RXNT',
  'CharmHealth', 'CareCloud', 'ModMed (Modernizing Medicine)', 'Office Ally', 'PrognoCIS', 'Meditech', 'OpenEMR', 'Other',
];

export const SPECIALTIES = [
  'Orthopedics', 'Pain Management', 'Neurology', 'PM&R', 'Physical Therapy', 'Imaging / Radiology', 'Primary Care', 'Sports Medicine',
  'Rheumatology', 'Spine Surgery', 'Neurosurgery', 'Chiropractic', 'Occupational Therapy', 'Podiatry', 'Cardiology', 'General Surgery',
  'Psychiatry', 'Pediatrics', 'OB/GYN', 'Dermatology',
];

const EXTRA_PRACTICES = [
  { name: 'Riverbend Neurology', city: 'Austin, TX' },
  { name: 'Coastal Imaging Center', city: 'San Diego, CA' },
  { name: 'Pinecrest Physical Therapy', city: 'Portland, OR' },
  { name: 'Metro Sports Medicine', city: 'Phoenix, AZ' },
  { name: 'Brightwater Rehab', city: 'Orlando, FL' },
  { name: 'Ironwood Spine Institute', city: 'Dallas, TX' },
  { name: 'Willow Creek Pain Center', city: 'Nashville, TN' },
  { name: 'Granite Peak Orthopedics', city: 'Salt Lake City, UT' },
  { name: 'Bayside Chiropractic', city: 'Boston, MA' },
  { name: 'Cedar Valley Medical Group', city: 'Columbus, OH' },
];

const CONTACTS = ['Dr. Priya Raman', 'Dr. Sam Whitfield', 'Dana Ortiz', 'Dr. Kofi Osei', 'Helen Park', 'Dr. Ines Lindqvist', 'Mark Duarte', 'Ruth Abara', 'Dr. Leo Becker', 'Anita Shah', 'Tom Novak', 'Dr. June Ellis', 'Carla Reyes', 'Dr. Owen Hart'];

function slug(s: string) {
  return s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const usersFor = (id: string) => USERS.filter(u => u.practiceId === id).length;

export const CLIENTS: PreviewClient[] = [
  ...PRACTICES.map((p, i) => ({ id: p.id, name: p.name, city: p.city, status: (p.status === 'Active' ? 'Active' : 'Pending setup') as ClientStatus, monday: p.monday, patients: p.patients, i })),
  ...EXTRA_PRACTICES.map((p, k) => {
    const i = k + 4;
    const st = seeded(i * 41);
    return {
      id: `c${i + 1}`,
      name: p.name,
      city: p.city,
      status: (st > 0.82 ? 'Inactive' : st > 0.7 ? 'Invited' : st > 0.6 ? 'Pending setup' : 'Active') as ClientStatus,
      monday: st <= 0.6 || seeded(i * 7) > 0.5,
      patients: Math.round(30 + seeded(i * 13) * 380),
      i,
    };
  }),
].map(p => {
  const i = p.i;
  const contact = CONTACTS[i % CONTACTS.length];
  const domain = `${slug(p.name)}.example`;
  const monday: MondayState = p.monday ? 'Connected' : p.status === 'Pending setup' || p.status === 'Invited' ? 'Pending' : 'Not configured';
  const created = new Date(2025, 3 + Math.floor(seeded(i * 3) * 18), 1 + Math.floor(seeded(i * 5) * 27));
  const neverLoggedIn = p.status === 'Invited';
  return {
    id: p.id,
    name: p.name,
    type: i === 9 ? 'Imaging center' : 'Medical practice',
    status: p.status,
    contactName: contact,
    email: `office@${domain}`,
    phone: `+1 (${400 + ((i * 37) % 500)}) 555-${String(1000 + ((i * 271) % 8999)).slice(0, 4)}`,
    website: `https://${domain}`,
    address: `${100 + i * 17} ${pickS(['Main St', 'Oak Ave', 'Peachtree Rd', 'Lake Shore Dr', 'Market St'], i)}, ${p.city}`,
    emr: EMR_OPTIONS[(i * 3) % (EMR_OPTIONS.length - 1)],
    specialties: [SPECIALTIES[i % 20], SPECIALTIES[(i * 3 + 1) % 20], ...(i % 2 ? [SPECIALTIES[(i * 7 + 2) % 20]] : [])],
    mfaEnabled: seeded(i * 19) > 0.35 && p.status === 'Active',
    mfaPhone: '+1404555' + String(1000 + i * 7).slice(-4),
    monday,
    lastSync: monday === 'Connected' ? new Date(2026, 11, 2, 9, 40 - i * 3).toISOString() : null,
    workspaceId: monday === 'Connected' ? String(9810000 + i * 1311) : '',
    boards: monday === 'Connected' ? 4 + (i % 6) : 0,
    users: i < 3 ? usersFor(p.id) : neverLoggedIn ? 0 : Math.round(2 + seeded(i * 23) * 14),
    patients: neverLoggedIn ? 0 : p.patients,
    created: created.toISOString(),
    invitedBy: i % 3 === 0 ? 'Morgan Hale' : 'Jess Varga',
    lastLogin: neverLoggedIn ? null : new Date(2026, 10, 1 + Math.floor(seeded(i * 29) * 30), 9 + (i % 8), (i * 13) % 60).toISOString(),
    totalLogins: neverLoggedIn ? 0 : Math.round(40 + seeded(i * 31) * 900),
    firstLogin: neverLoggedIn ? null : new Date(created.getTime() + 86400000 * 2).toISOString(),
    intakeSms: seeded(i * 43) > 0.4,
    submitCase: i < 3 || seeded(i * 47) > 0.5,
    extensionEnabled: i < 4 || seeded(i * 53) > 0.5,
  };
});

export const clientById = (id: string) => CLIENTS.find(c => c.id === id);

/* ---------------- Monday boards & columns ---------------- */

export interface MCol { id: string; title: string; type: string }
export interface MBoard { id: string; name: string; workspace: string; items: number; columns: MCol[] }

const COLSETS: Record<string, MCol[]> = {
  patients: [
    { id: 'name', title: 'Patient', type: 'name' }, { id: 'status', title: 'Case status', type: 'status' }, { id: 'date4', title: 'Date of injury', type: 'date' },
    { id: 'text1', title: 'Attorney', type: 'text' }, { id: 'email1', title: 'Attorney email', type: 'email' }, { id: 'text2', title: 'Law firm', type: 'text' },
    { id: 'numbers', title: 'Total charges', type: 'numbers' }, { id: 'numbers2', title: 'Visits', type: 'numbers' }, { id: 'files', title: 'Records', type: 'file' },
    { id: 'phone', title: 'Phone', type: 'phone' }, { id: 'connect_boards', title: 'Appointments', type: 'board_relation' }, { id: 'mirror', title: 'Provider email', type: 'mirror' },
    { id: 'long_text', title: 'Notes', type: 'long_text' }, { id: 'people', title: 'Case manager', type: 'people' },
  ],
  appointments: [
    { id: 'name', title: 'Appointment', type: 'name' }, { id: 'connect_boards', title: 'Patient', type: 'board_relation' }, { id: 'date', title: 'Visit date', type: 'date' },
    { id: 'dropdown', title: 'Visit type', type: 'dropdown' }, { id: 'people', title: 'Provider', type: 'people' }, { id: 'status', title: 'Visit status', type: 'status' },
    { id: 'numbers', title: 'Charges', type: 'numbers' }, { id: 'checkbox', title: 'Patient seen', type: 'checkbox' }, { id: 'email', title: 'Provider email', type: 'email' },
  ],
  billing: [
    { id: 'name', title: 'Invoice', type: 'name' }, { id: 'connect_boards', title: 'Patient', type: 'board_relation' }, { id: 'numbers', title: 'Billed', type: 'numbers' },
    { id: 'numbers2', title: 'Paid', type: 'numbers' }, { id: 'status', title: 'Payment status', type: 'status' }, { id: 'date', title: 'Sent on', type: 'date' }, { id: 'files', title: 'Bill PDF', type: 'file' },
  ],
  contacts: [
    { id: 'name', title: 'Contact', type: 'name' }, { id: 'email', title: 'Email', type: 'email' }, { id: 'phone', title: 'Phone', type: 'phone' },
    { id: 'text', title: 'Company', type: 'text' }, { id: 'text9', title: 'CaseMoversPortalID', type: 'text' }, { id: 'dropdown', title: 'Role', type: 'dropdown' },
  ],
  generic: [
    { id: 'name', title: 'Item', type: 'name' }, { id: 'status', title: 'Status', type: 'status' }, { id: 'date', title: 'Date', type: 'date' },
    { id: 'text', title: 'Owner', type: 'text' }, { id: 'connect_boards', title: 'Patient', type: 'board_relation' }, { id: 'files', title: 'Files', type: 'file' },
  ],
};

const BOARD_DEFS: [string, string, keyof typeof COLSETS][] = [
  ['Patients', 'Case management', 'patients'],
  ['Appointments', 'Scheduling', 'appointments'],
  ['Billing', 'Finance', 'billing'],
  ['Funding batches', 'Finance', 'generic'],
  ['Records requests', 'Case management', 'generic'],
  ['Contact directory', 'Directories', 'contacts'],
  ['Law firms', 'Directories', 'contacts'],
  ['Locations', 'Directories', 'generic'],
  ['Orders & procedures', 'Case management', 'generic'],
  ['Deposition requests', 'Case management', 'generic'],
  ['Documents', 'Case management', 'generic'],
  ['Intake leads', 'Front desk', 'generic'],
  ['Provider schedule', 'Scheduling', 'appointments'],
  ['Marketing contacts', 'Marketing', 'contacts'],
  ['Old patients 2023', 'Archive', 'patients'],
  ['Staff onboarding', 'Operations', 'generic'],
];

export const MONDAY_BOARDS: MBoard[] = BOARD_DEFS.map(([name, workspace, set], i) => ({
  id: String(5120000000 + i * 7919),
  name,
  workspace,
  items: Math.round(20 + seeded(i * 61) * 1400),
  columns: COLSETS[set],
}));

export const BOARD_PURPOSES = [
  'Case management', 'Appointments', 'Scheduling', 'Contact directory', 'Company directory', 'Location directory', 'Orders & procedures', 'Deposition requests', 'Documents', 'Custom',
];

export function guessPurpose(name: string) {
  const n = name.toLowerCase();
  if (n.includes('patient') || n.includes('case')) return 'Case management';
  if (n.includes('appointment')) return 'Appointments';
  if (n.includes('schedule')) return 'Scheduling';
  if (n.includes('contact')) return 'Contact directory';
  if (n.includes('firm') || n.includes('compan')) return 'Company directory';
  if (n.includes('location')) return 'Location directory';
  if (n.includes('order') || n.includes('procedure')) return 'Orders & procedures';
  if (n.includes('deposition')) return 'Deposition requests';
  if (n.includes('document') || n.includes('record')) return 'Documents';
  return 'Custom';
}

/* ---------------- OAuth apps (extension) ---------------- */

export interface OAuthApp { appId: string; clientId: string; name: string; redirectUrls: string[]; scopes: string; tokenUrl: string; isDefault: boolean; created: string }
export const OAUTH_APPS: Record<string, OAuthApp[]> = {
  c1: [
    { appId: '10234871', clientId: '7f3c1b0e9a4d2c6b8e1f', name: 'CaseMovers extension (prod)', redirectUrls: ['https://abcdefghijklmnop.chromiumapp.org/'], scopes: 'boards:read, boards:write, users:read', tokenUrl: 'https://auth.monday.com/oauth2/token', isDefault: true, created: '2026-06-14' },
    { appId: '10234990', clientId: '2a9d4e7c1b3f5a8e0d6c', name: 'Staging extension', redirectUrls: ['https://qrstuvwxyzabcdef.chromiumapp.org/'], scopes: 'boards:read', tokenUrl: '', isDefault: false, created: '2026-09-02' },
  ],
  c2: [{ appId: '10301122', clientId: '5c8e2f1a7d3b9c4e6a0f', name: 'Lakeview extension', redirectUrls: ['https://lmnopqrstuvwxyza.chromiumapp.org/'], scopes: 'boards:read, boards:write', tokenUrl: '', isDefault: true, created: '2026-07-21' }],
};

/* ---------------- External companies ---------------- */

export type CompanyStatus = 'Active' | 'Pending' | 'Suspended' | 'Revoked';
export interface PreviewCompany {
  id: string;
  name: string;
  type: string;
  domain: string;
  status: CompanyStatus;
  adminName: string;
  adminEmail: string;
  adminPhone: string;
  practices: string[];
  created: string;
  activated: string | null;
  lastActivity: string | null;
  invitedBy: string;
}

const EXTRA_COMPANIES: [string, string][] = [
  ['Grant Injury Law', 'Law firm'], ['Ito & Lowe', 'Law firm'], ['Keystone Medical Funding', 'Funding company'], ['Summit Capital', 'Funding company'],
  ['Clearpath Insurance', 'Insurance'], ['Northgate Legal', 'Law firm'], ['Pioneer Case Partners', 'Case management'], ['Redwood Trial Lawyers', 'Law firm'],
];

export const EXT_COMPANIES: PreviewCompany[] = [
  ...COMPANIES.map(c => ({ id: c.id, name: c.name, type: c.type, practices: c.practices })),
  ...EXTRA_COMPANIES.map(([name, type], k) => ({ id: `co${k + 5}`, name, type, practices: [`c${1 + (k % 3)}`, ...(k % 3 === 0 ? ['c2'] : [])].filter((v, i, a) => a.indexOf(v) === i) })),
].map((c, i) => {
  const domain = `${slug(c.name).replace(/-and-/g, '-').split('-').slice(0, 2).join('')}.example`;
  const st = seeded(i * 71);
  const status: CompanyStatus = i < 4 ? 'Active' : st > 0.85 ? 'Revoked' : st > 0.7 ? 'Suspended' : st > 0.5 ? 'Pending' : 'Active';
  const admin = i === 0 ? 'Grace Kim' : `${pickS(['Paul', 'Sofia', 'Ruth', 'Kevin', 'Alana', 'Victor', 'Imani', 'Hugo'], i * 3)} ${pickS(['Grant', 'Ito', 'Lowe', 'Abara', 'Stone', 'Vance', 'Cole'], i * 5)}`;
  const created = new Date(2025, 6 + Math.floor(seeded(i * 11) * 16), 1 + Math.floor(seeded(i * 13) * 27));
  return {
    ...c,
    domain: i === 0 ? 'harbor-legal.example' : domain,
    status,
    adminName: admin,
    adminEmail: `${admin.split(' ')[0].toLowerCase()}@${i === 0 ? 'harbor-legal.example' : domain}`,
    adminPhone: '',
    created: created.toISOString(),
    activated: status === 'Pending' ? null : new Date(created.getTime() + 86400000 * 3).toISOString(),
    lastActivity: status === 'Pending' ? null : new Date(2026, 10, 1 + Math.floor(seeded(i * 17) * 30)).toISOString(),
    invitedBy: i % 2 ? 'Dr. Priya Raman' : 'Morgan Hale',
  };
});

export const companyById = (id: string) => EXT_COMPANIES.find(c => c.id === id);

export interface CompanyMember {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'Active' | 'Pending' | 'Expired' | 'Revoked' | 'Locked';
  dashboard: string;
  lastLogin: string | null;
  logins: number;
  docs: number;
  mfa: boolean;
  isAdmin: boolean;
  memberType: 'external' | 'attorney';
}

export function companyMembers(companyId: string): CompanyMember[] {
  const co = companyById(companyId);
  if (!co) return [];
  const fromUsers = USERS.filter(u => u.company === co.name);
  const base: PreviewUser[] = fromUsers.length ? fromUsers : USERS.filter((_, i) => i % 9 === Number(co.id.replace('co', '')) % 9).slice(0, 6);
  const members: CompanyMember[] = base.map((u, i) => {
    const role = u.type === 'Attorney' ? 'Attorney' : u.type === 'Company admin' ? 'Paralegal' : u.subRole;
    const st: CompanyMember['status'] = u.status === 'Active' ? 'Active' : u.status === 'Invited' ? 'Pending' : u.status === 'Disabled' ? 'Revoked' : 'Expired';
    return {
      id: u.id,
      name: u.name,
      email: u.email.replace('@example.com', `@${co.domain}`),
      role,
      status: st,
      dashboard: u.type === 'Attorney' ? 'Law Firm Template' : seeded(i * 7 + 3) > 0.6 ? 'Custom' : seeded(i * 5) > 0.3 ? 'External – provider' : 'Not assigned',
      lastLogin: st === 'Pending' ? null : u.lastSignIn,
      logins: st === 'Pending' ? 0 : Math.round(3 + seeded(i * 11) * 180),
      docs: Math.round(seeded(i * 13) * 40),
      mfa: u.mfa,
      isAdmin: false,
      memberType: u.type === 'Attorney' ? 'attorney' : 'external',
    };
  });
  return [
    { id: `${co.id}-admin`, name: co.adminName, email: co.adminEmail, role: 'Company admin', status: co.status === 'Pending' ? 'Pending' : 'Active', dashboard: 'Company overview', lastLogin: co.lastActivity, logins: 214, docs: 31, mfa: true, isAdmin: true, memberType: 'external' },
    ...members,
  ];
}

/* ---------------- Extension configs ---------------- */

export interface ExtVersion { version: number; published: string; by: string; notes: string; sizeKb: number; minExt?: string }
export interface ExtConfig {
  id: string;
  clientId: string;
  name: string;
  description: string;
  isDefault: boolean;
  wholeCompany: boolean;
  assigned: string[];
  versions: ExtVersion[];
}

export const EXT_CONFIGS: ExtConfig[] = [
  {
    id: 'x1', clientId: 'c1', name: 'Front desk – full', description: 'Intake, scheduling and records panels for the front desk team.', isDefault: true, wholeCompany: false,
    assigned: ['u100', 'u103', 'u106', 'u109', 'u112', 'u115', 'u118'],
    versions: [
      { version: 6, published: '2026-11-28T15:20:00Z', by: 'Morgan Hale', notes: 'Adds deposition quick-report form.', sizeKb: 48.2, minExt: '4.30.0' },
      { version: 5, published: '2026-11-06T10:02:00Z', by: 'Morgan Hale', notes: 'Column order for Appointments.', sizeKb: 46.9, minExt: '4.30.0' },
      { version: 4, published: '2026-10-21T18:44:00Z', by: 'Jess Varga', notes: 'Mirror columns for Kathleen board.', sizeKb: 45.1 },
      { version: 3, published: '2026-09-30T09:15:00Z', by: 'Jess Varga', notes: '', sizeKb: 41.0 },
      { version: 2, published: '2026-08-12T12:00:00Z', by: 'Morgan Hale', notes: 'First cleaned-up export.', sizeKb: 39.4 },
      { version: 1, published: '2026-07-01T08:30:00Z', by: 'Morgan Hale', notes: 'Initial upload.', sizeKb: 52.7 },
    ],
  },
  {
    id: 'x2', clientId: 'c1', name: 'Providers – read only', description: 'Trimmed view for providers: patient lookup and records.', isDefault: false, wholeCompany: false,
    assigned: ['u101', 'u104', 'u107'],
    versions: [
      { version: 3, published: '2026-11-19T11:00:00Z', by: 'Jess Varga', notes: 'Hide billing panel.', sizeKb: 21.6, minExt: '4.28.0' },
      { version: 2, published: '2026-10-02T16:30:00Z', by: 'Jess Varga', notes: '', sizeKb: 20.9 },
      { version: 1, published: '2026-09-11T14:12:00Z', by: 'Morgan Hale', notes: 'Initial upload.', sizeKb: 20.1 },
    ],
  },
  {
    id: 'x3', clientId: 'c1', name: 'Billing team', description: '', isDefault: false, wholeCompany: true,
    assigned: [],
    versions: [{ version: 1, published: '2026-11-30T09:45:00Z', by: 'Morgan Hale', notes: 'Draft for billing pilot.', sizeKb: 18.4 }],
  },
  {
    id: 'x4', clientId: 'c2', name: 'Lakeview default', description: 'Standard Lakeview layout.', isDefault: true, wholeCompany: false,
    assigned: ['u102', 'u105', 'u108', 'u111'],
    versions: [
      { version: 2, published: '2026-11-11T13:00:00Z', by: 'Morgan Hale', notes: 'Funding batch drill.', sizeKb: 33.0, minExt: '4.32.0' },
      { version: 1, published: '2026-08-02T10:00:00Z', by: 'Morgan Hale', notes: 'Initial upload.', sizeKb: 31.8 },
    ],
  },
  {
    id: 'x5', clientId: 'c3', name: 'Harbor standard', description: 'Patients + appointments only.', isDefault: true, wholeCompany: false,
    assigned: ['u113', 'u116'],
    versions: [{ version: 1, published: '2026-10-14T10:00:00Z', by: 'Jess Varga', notes: 'Initial upload.', sizeKb: 24.5 }],
  },
];

/* ---------------- Admin accounts & page permissions ---------------- */

export const ADMIN_PAGE_CATALOG: { group: string; key?: string; pages: { key: string; label: string }[] }[] = [
  { group: 'Dashboard', pages: [{ key: 'dashboard', label: 'Dashboard' }] },
  { group: 'User Management', pages: [{ key: 'users', label: 'All Users' }, { key: 'clients', label: 'Clients' }] },
  { group: 'Monday.com', pages: [{ key: 'monday', label: 'Configuration' }] },
  {
    group: 'Stakeholder Setup',
    pages: [
      { key: 'custom_dashboards', label: 'Custom Dashboards' },
      { key: 'custom_reports', label: 'Custom Reports' },
      { key: 'intake_forms', label: 'Intake Forms' },
      { key: 'submit_case', label: 'Submit Case Setup' },
      { key: 'extension_configs', label: 'Extension Configs' },
    ],
  },
  { group: 'Activity Logs', pages: [{ key: 'activity_logs', label: 'Activity Logs' }] },
  { group: 'Settings', pages: [{ key: 'settings', label: 'Settings' }] },
];
export const ALL_PERMISSIONS = ADMIN_PAGE_CATALOG.flatMap(g => g.pages.map(p => p.key));

export interface PreviewAdmin {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Auditor';
  primary: boolean;
  active: boolean;
  mfa: boolean;
  fullAccess: boolean;
  permissions: string[];
  lastLogin: string | null;
  logins: number;
  createdBy: string;
  created: string;
}

export const ADMINS: PreviewAdmin[] = [
  { id: 'a0', name: 'Morgan Hale', email: 'morgan@casemovers.example', role: 'Admin', primary: true, active: true, mfa: true, fullAccess: true, permissions: ALL_PERMISSIONS, lastLogin: '2026-12-02T08:12:00Z', logins: 1288, createdBy: 'Environment', created: '2025-02-01T00:00:00Z' },
  { id: 'a1', name: 'Jess Varga', email: 'jess@casemovers.example', role: 'Admin', primary: false, active: true, mfa: true, fullAccess: true, permissions: ALL_PERMISSIONS, lastLogin: '2026-12-01T17:40:00Z', logins: 612, createdBy: 'Morgan Hale', created: '2025-04-11T00:00:00Z' },
  { id: 'a2', name: 'Theo Marsh', email: 'theo@casemovers.example', role: 'Admin', primary: false, active: true, mfa: false, fullAccess: false, permissions: ['dashboard', 'clients', 'monday', 'extension_configs'], lastLogin: '2026-11-29T10:05:00Z', logins: 204, createdBy: 'Morgan Hale', created: '2025-09-03T00:00:00Z' },
  { id: 'a3', name: 'Rita Gomez', email: 'rita@casemovers.example', role: 'Auditor', primary: false, active: true, mfa: true, fullAccess: false, permissions: ['dashboard', 'activity_logs'], lastLogin: '2026-11-27T14:22:00Z', logins: 88, createdBy: 'Jess Varga', created: '2026-01-15T00:00:00Z' },
  { id: 'a4', name: 'Sam Ito', email: 'sam.ito@casemovers.example', role: 'Admin', primary: false, active: false, mfa: false, fullAccess: false, permissions: ['custom_dashboards', 'custom_reports', 'intake_forms'], lastLogin: '2026-08-02T09:00:00Z', logins: 41, createdBy: 'Morgan Hale', created: '2026-03-20T00:00:00Z' },
  { id: 'a5', name: 'Ola Bright', email: 'ola@casemovers.example', role: 'Admin', primary: false, active: true, mfa: true, fullAccess: false, permissions: ['users', 'clients', 'submit_case'], lastLogin: null, logins: 0, createdBy: 'Jess Varga', created: '2026-11-30T00:00:00Z' },
];

/* ---------------- Sessions / trusted devices (profile pages) ---------------- */

export const SESSIONS = [
  { id: 's1', device: 'Chrome on Windows', location: 'Atlanta, GA', ip: '10.4.18.22', lastActive: 'Active now', current: true, kind: 'Portal' },
  { id: 's2', device: 'CaseMovers extension 4.33.0', location: 'Atlanta, GA', ip: '10.4.18.22', lastActive: '6 min ago', current: false, kind: 'Extension' },
  { id: 's3', device: 'Safari on iPhone', location: 'Atlanta, GA', ip: '172.20.4.9', lastActive: 'Yesterday, 7:42 PM', current: false, kind: 'Portal' },
  { id: 's4', device: 'Edge on Windows', location: 'Marietta, GA', ip: '10.9.2.140', lastActive: 'Nov 26, 9:15 AM', current: false, kind: 'Portal' },
];

export const TRUSTED_DEVICES = [
  { id: 't1', device: 'Chrome on Windows', added: '2026-11-04', expires: '2026-12-04', current: true },
  { id: 't2', device: 'Safari on iPhone', added: '2026-10-18', expires: '2026-11-17', current: false },
];

/* ---------------- Password policy (shared by every role in the redesign) ---------------- */

export const PASSWORD_RULES: { id: string; label: string; test: (pw: string) => boolean }[] = [
  { id: 'len', label: 'At least 8 characters', test: pw => pw.length >= 8 },
  { id: 'upper', label: 'An uppercase letter', test: pw => /[A-Z]/.test(pw) },
  { id: 'lower', label: 'A lowercase letter', test: pw => /[a-z]/.test(pw) },
  { id: 'num', label: 'A number', test: pw => /\d/.test(pw) },
  { id: 'special', label: 'A special character', test: pw => /[^A-Za-z0-9]/.test(pw) },
];
