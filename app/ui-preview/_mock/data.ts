// Sample data for the design preview. Every name, email and number here is made up.
// Deterministic (no Math.random) so pages look the same on every load.

export type PreviewRole = 'admin' | 'medical' | 'internal' | 'provider' | 'non-provider' | 'attorney' | 'company-admin';

export const ROLE_LABELS: Record<PreviewRole, string> = {
  admin: 'Super admin',
  medical: 'Medical practice',
  internal: 'Internal user',
  provider: 'Provider',
  'non-provider': 'Non-provider',
  attorney: 'Attorney',
  'company-admin': 'Company admin',
};

export const ROLE_PERSON: Record<PreviewRole, { name: string; email: string }> = {
  admin: { name: 'Morgan Hale', email: 'morgan@casemovers.example' },
  medical: { name: 'Dr. Priya Raman', email: 'priya@northside-spine.example' },
  internal: { name: 'Leah Ortiz', email: 'leah@northside-spine.example' },
  provider: { name: 'Dr. Sam Whitfield', email: 'sam@lakeview-ortho.example' },
  'non-provider': { name: 'Nina Brooks', email: 'nina@harbor-legal.example' },
  attorney: { name: 'Daniel Mercer', email: 'daniel@mercer-law.example' },
  'company-admin': { name: 'Grace Kim', email: 'grace@harbor-legal.example' },
};

export function seeded(n: number) {
  // Small deterministic PRNG (mulberry32).
  let t = (n + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(arr: T[], i: number) => arr[Math.floor(seeded(i) * arr.length) % arr.length];

const FIRST = ['Avery', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Quinn', 'Rowan', 'Skyler', 'Emerson', 'Hayden', 'Parker', 'Reese', 'Elena', 'Marcus', 'Aisha', 'Tomás', 'Mei', 'Omar', 'Grace', 'Liam'];
const LAST = ['Lane', 'Park', 'Ellis', 'Hart', 'Brooks', 'Reyes', 'Shah', 'Okafor', 'Nguyen', 'Silva', 'Novak', 'Duarte', 'Patel', 'Becker', 'Moreau'];

export const PRACTICES = [
  { id: 'c1', name: 'Northside Spine & Pain', city: 'Atlanta, GA', users: 18, patients: 412, status: 'Active', monday: true, plan: 'Full suite' },
  { id: 'c2', name: 'Lakeview Orthopedics', city: 'Chicago, IL', users: 11, patients: 268, status: 'Active', monday: true, plan: 'Full suite' },
  { id: 'c3', name: 'Harbor Pain Clinic', city: 'Tampa, FL', users: 7, patients: 133, status: 'Active', monday: true, plan: 'Boards only' },
  { id: 'c4', name: 'Summit Chiropractic', city: 'Denver, CO', users: 3, patients: 41, status: 'Onboarding', monday: false, plan: 'Boards only' },
];

export const COMPANIES = [
  { id: 'co1', name: 'Harbor Legal Group', type: 'Law firm', users: 9, practices: ['c1', 'c3'] },
  { id: 'co2', name: 'Mercer & Associates', type: 'Law firm', users: 6, practices: ['c1', 'c2'] },
  { id: 'co3', name: 'Bridgeway Funding', type: 'Funding company', users: 4, practices: ['c2'] },
  { id: 'co4', name: 'Atlas Case Management', type: 'Case management', users: 5, practices: ['c1'] },
];

export type UserType = 'Internal' | 'External' | 'Attorney' | 'Company admin' | 'Practice admin';
export interface PreviewUser {
  id: string;
  name: string;
  email: string;
  type: UserType;
  subRole: string;
  practiceId: string;
  practice: string;
  company?: string;
  status: 'Active' | 'Invited' | 'Disabled' | 'Password expired';
  dashboard: string;
  lastSignIn: string;
  created: string;
  mfa: boolean;
}

const TYPES: UserType[] = ['Internal', 'Internal', 'External', 'External', 'Attorney', 'Company admin', 'Practice admin'];
export const USERS: PreviewUser[] = Array.from({ length: 86 }, (_, i) => {
  const f = pick(FIRST, i * 3 + 1);
  const l = pick(LAST, i * 7 + 2);
  const type = pick(TYPES, i * 11 + 5);
  const pr = PRACTICES[i % 3];
  const co = type === 'Internal' || type === 'Practice admin' ? undefined : pick(COMPANIES, i + 9).name;
  const st = seeded(i * 13);
  const created = new Date(2026, Math.floor(seeded(i * 17) * 11), 1 + Math.floor(seeded(i * 19) * 27));
  return {
    id: `u${100 + i}`,
    name: `${f} ${l}`,
    email: `${f}.${l}${i}`.toLowerCase().replace(/[^a-z0-9.]/g, '') + '@example.com',
    type,
    subRole: type === 'Internal' || type === 'External' ? (seeded(i * 23) > 0.5 ? 'Provider' : 'Non-provider') : type === 'Attorney' ? 'Attorney' : type,
    practiceId: pr.id,
    practice: pr.name,
    company: co,
    status: st > 0.9 ? 'Disabled' : st > 0.8 ? 'Invited' : st > 0.76 ? 'Password expired' : 'Active',
    dashboard: type === 'Attorney' ? 'Law Firm Template' : type === 'Internal' ? 'Front desk' : type === 'Company admin' ? 'Company overview' : type === 'Practice admin' ? 'Practice admin' : seeded(i * 29) > 0.4 ? 'External – provider' : 'Custom',
    lastSignIn: new Date(2026, 10, 1 + Math.floor(seeded(i * 31) * 30), 8 + Math.floor(seeded(i) * 9), Math.floor(seeded(i * 5) * 59)).toISOString(),
    created: created.toISOString(),
    mfa: seeded(i * 37) > 0.15,
  };
});

/* ---------------- Boards ---------------- */

export interface PreviewColumn {
  id: string;
  title: string;
  type: 'name' | 'status' | 'date' | 'text' | 'numbers' | 'file' | 'email' | 'phone' | 'people' | 'board_relation' | 'checkbox' | 'dropdown';
  editable?: boolean;
  sum?: boolean;
}
export interface PreviewBoard {
  slug: string;
  name: string;
  description: string;
  icon: 'users' | 'calendar' | 'dollar' | 'file' | 'layers';
  columns: PreviewColumn[];
  rowCount: number;
  exportEnabled?: boolean;
  rowClick?: 'patient' | 'subitems';
}

export const STATUS_COLORS: Record<string, string> = {
  'New lead': 'bg-sky-50 text-sky-700 ring-sky-600/20',
  'In treatment': 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  'Treatment complete': 'bg-teal-50 text-teal-700 ring-teal-600/20',
  'Records requested': 'bg-amber-50 text-amber-800 ring-amber-600/25',
  'Bills sent': 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  'Settled': 'bg-violet-50 text-violet-700 ring-violet-600/20',
  'On hold': 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Scheduled: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  'Checked in': 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  'No show': 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Cancelled: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  Completed: 'bg-teal-50 text-teal-700 ring-teal-600/20',
  Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Pending: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  Funded: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  Partial: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Requested: 'bg-amber-50 text-amber-800 ring-amber-600/25',
  Received: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Sent: 'bg-sky-50 text-sky-700 ring-sky-600/20',
};

export const CASE_STATUSES = ['New lead', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold'];

export const BOARDS: PreviewBoard[] = [
  {
    slug: 'patients',
    name: 'Patients',
    description: 'Every injury case and where it stands.',
    icon: 'users',
    rowCount: 148,
    exportEnabled: true,
    columns: [
      { id: 'name', title: 'Patient', type: 'name' },
      { id: 'status', title: 'Case status', type: 'status', editable: true },
      { id: 'doi', title: 'Date of injury', type: 'date' },
      { id: 'attorney', title: 'Attorney', type: 'text' },
      { id: 'firm', title: 'Law firm', type: 'text' },
      { id: 'charges', title: 'Total charges', type: 'numbers', sum: true },
      { id: 'visits', title: 'Visits', type: 'numbers', sum: true },
      { id: 'records', title: 'Records', type: 'file' },
      { id: 'updated', title: 'Last updated', type: 'date' },
    ],
  },
  {
    slug: 'appointments',
    name: 'Appointments',
    description: 'Visits across all locations.',
    icon: 'calendar',
    rowCount: 220,
    exportEnabled: true,
    columns: [
      { id: 'name', title: 'Appointment', type: 'name' },
      { id: 'patient', title: 'Patient', type: 'board_relation' },
      { id: 'date', title: 'Visit date', type: 'date' },
      { id: 'type', title: 'Visit type', type: 'dropdown' },
      { id: 'provider', title: 'Provider', type: 'people' },
      { id: 'status', title: 'Visit status', type: 'status', editable: true },
      { id: 'charges', title: 'Charges', type: 'numbers', sum: true },
      { id: 'seen', title: 'Patient seen', type: 'checkbox', editable: true },
    ],
  },
  {
    slug: 'billing',
    name: 'Billing',
    description: 'Bills, balances and payments per case.',
    icon: 'dollar',
    rowCount: 96,
    columns: [
      { id: 'name', title: 'Invoice', type: 'name' },
      { id: 'patient', title: 'Patient', type: 'board_relation' },
      { id: 'billed', title: 'Billed', type: 'numbers', sum: true },
      { id: 'paid', title: 'Paid', type: 'numbers', sum: true },
      { id: 'status', title: 'Payment status', type: 'status' },
      { id: 'sent', title: 'Sent on', type: 'date' },
      { id: 'bill', title: 'Bill PDF', type: 'file' },
    ],
  },
  {
    slug: 'funding-batches',
    name: 'Funding batches',
    description: 'Each batch groups the appointments a funder paid for.',
    icon: 'layers',
    rowCount: 18,
    rowClick: 'subitems',
    columns: [
      { id: 'name', title: 'Batch', type: 'name' },
      { id: 'funder', title: 'Funder', type: 'text' },
      { id: 'date', title: 'Funded on', type: 'date' },
      { id: 'amount', title: 'Amount', type: 'numbers', sum: true },
      { id: 'appts', title: 'Appointments', type: 'numbers' },
      { id: 'status', title: 'Status', type: 'status' },
    ],
  },
  {
    slug: 'records-requests',
    name: 'Records requests',
    description: 'Requests for medical records and their progress.',
    icon: 'file',
    rowCount: 64,
    columns: [
      { id: 'name', title: 'Request', type: 'name' },
      { id: 'patient', title: 'Patient', type: 'board_relation' },
      { id: 'requested', title: 'Requested on', type: 'date' },
      { id: 'requester', title: 'Requested by', type: 'text' },
      { id: 'status', title: 'Status', type: 'status', editable: true },
      { id: 'file', title: 'Records', type: 'file' },
    ],
  },
];

export const ROLE_BOARDS: Record<PreviewRole, string[]> = {
  admin: [],
  medical: ['patients', 'appointments', 'billing', 'funding-batches', 'records-requests'],
  internal: ['patients', 'appointments', 'records-requests'],
  provider: ['patients', 'appointments'],
  'non-provider': ['patients', 'billing', 'funding-batches'],
  attorney: ['patients', 'billing', 'records-requests'],
  'company-admin': ['patients', 'billing', 'funding-batches'],
};

export const PATIENT_NAMES = Array.from({ length: 160 }, (_, i) => `${pick(FIRST, i * 5 + 3)} ${pick(LAST, i * 3 + 8)}`);
const ATTORNEYS = ['Daniel Mercer', 'Ruth Abara', 'Kevin Lowe', 'Sofia Grant', 'Paul Ito'];
const FIRMS = ['Mercer & Associates', 'Harbor Legal Group', 'Grant Injury Law', 'Ito & Lowe'];
const VISIT_TYPES = ['New patient', 'Follow-up', 'Injection', 'MRI review', 'Physical therapy'];
const PROVIDERS = ['Dr. Whitfield', 'Dr. Raman', 'Dr. Osei', 'Dr. Lindqvist'];
const FUNDERS = ['Bridgeway Funding', 'Summit Capital', 'Keystone Medical Funding'];

export type Row = Record<string, any> & { id: string; patientId?: string; subitems?: Row[] };

function date(i: number, monthSpan = 10) {
  return new Date(2026, 1 + Math.floor(seeded(i) * monthSpan), 1 + Math.floor(seeded(i * 3) * 27)).toISOString();
}

export function boardRows(slug: string): Row[] {
  const b = BOARDS.find(x => x.slug === slug);
  if (!b) return [];
  return Array.from({ length: b.rowCount }, (_, i) => {
    const s = i + slug.length * 1000;
    const pIdx = Math.floor(seeded(s * 7) * PATIENT_NAMES.length);
    const patient = PATIENT_NAMES[pIdx];
    switch (slug) {
      case 'patients':
        return {
          id: `p${i}`,
          patientId: `p${i}`,
          name: PATIENT_NAMES[i % PATIENT_NAMES.length],
          status: pick(CASE_STATUSES, s * 3),
          doi: date(s * 5, 9),
          attorney: pick(ATTORNEYS, s * 11),
          firm: pick(FIRMS, s * 13),
          charges: Math.round(800 + seeded(s * 17) * 24000),
          visits: 1 + Math.floor(seeded(s * 19) * 22),
          records: seeded(s * 23) > 0.35 ? Math.ceil(seeded(s * 29) * 4) : 0,
          updated: date(s * 31, 2),
        };
      case 'appointments':
        return {
          id: `a${i}`,
          patientId: `p${pIdx % 148}`,
          name: `${pick(VISIT_TYPES, s * 3)} – ${patient.split(' ')[0]}`,
          patient,
          date: date(s * 5, 10),
          type: pick(VISIT_TYPES, s * 3),
          provider: pick(PROVIDERS, s * 7),
          status: pick(['Scheduled', 'Checked in', 'Completed', 'Completed', 'No show', 'Cancelled'], s * 11),
          charges: Math.round(150 + seeded(s * 13) * 2400),
          seen: seeded(s * 17) > 0.3,
        };
      case 'billing': {
        const billed = Math.round(500 + seeded(s * 13) * 18000);
        const paidRatio = seeded(s * 19);
        return {
          id: `bl${i}`,
          patientId: `p${pIdx % 148}`,
          name: `INV-${(24100 + i).toString()}`,
          patient,
          billed,
          paid: paidRatio > 0.6 ? billed : paidRatio > 0.3 ? Math.round(billed * paidRatio) : 0,
          status: paidRatio > 0.6 ? 'Paid' : paidRatio > 0.3 ? 'Partial' : 'Pending',
          sent: date(s * 23, 10),
          bill: 1,
        };
      }
      case 'funding-batches': {
        const n = 3 + Math.floor(seeded(s * 7) * 9);
        const subitems: Row[] = Array.from({ length: n }, (_, j) => {
          const pi = Math.floor(seeded(s * 31 + j) * 148);
          return {
            id: `fb${i}-${j}`,
            patientId: `p${pi}`,
            name: `${pick(VISIT_TYPES, s + j)} – ${PATIENT_NAMES[pi]}`,
            patient: PATIENT_NAMES[pi],
            date: date(s * 37 + j, 10),
            amount: Math.round(150 + seeded(s * 41 + j) * 2200),
          };
        });
        return {
          id: `fbat${i}`,
          name: `Batch ${2026}-${String(i + 1).padStart(3, '0')}`,
          funder: pick(FUNDERS, s * 5),
          date: date(s * 11, 10),
          amount: subitems.reduce((a, x) => a + x.amount, 0),
          appts: n,
          status: pick(['Funded', 'Funded', 'Pending', 'Partial'], s * 13),
          subitems,
        };
      }
      case 'records-requests':
        return {
          id: `rr${i}`,
          patientId: `p${pIdx % 148}`,
          name: `Request #${4100 + i}`,
          patient,
          requested: date(s * 7, 10),
          requester: pick(FIRMS, s * 11),
          status: pick(['Requested', 'Sent', 'Received', 'Requested'], s * 13),
          file: seeded(s * 17) > 0.5 ? 1 : 0,
        };
    }
    return { id: `x${i}` };
  });
}

/* ---------------- Activity / logs ---------------- */

const ACTIONS = [
  { action: 'Signed in', category: 'Auth' },
  { action: 'Viewed patient', category: 'PHI access' },
  { action: 'Exported board (CSV)', category: 'Export' },
  { action: 'Updated column "Case status"', category: 'Edit' },
  { action: 'Uploaded file to Records', category: 'Files' },
  { action: 'Changed dashboard config', category: 'Admin' },
  { action: 'Failed sign-in', category: 'Auth' },
  { action: 'Downloaded file', category: 'Files' },
  { action: 'Invited user', category: 'Admin' },
];
export const LOGS = Array.from({ length: 240 }, (_, i) => {
  const a = pick(ACTIONS, i * 7);
  const u = USERS[Math.floor(seeded(i * 3) * USERS.length)];
  return {
    id: `l${i}`,
    at: new Date(2026, 11, 1, 23 - Math.floor(i / 10), 59 - ((i * 7) % 59)).toISOString(),
    user: u.name,
    email: u.email,
    role: u.type,
    practice: u.practice,
    action: a.action,
    category: a.category,
    ip: `10.4.${Math.floor(seeded(i * 5) * 200)}.${Math.floor(seeded(i * 9) * 250)}`,
    result: a.action === 'Failed sign-in' ? 'Denied' : 'OK',
  };
});

/* ---------------- Dashboards / reports / intake ---------------- */

export const DASHBOARDS = [
  { id: 'd1', name: 'Practice admin', role: 'Medical Practice', subRole: '', boards: 5, widgets: 6, users: 3, active: true, updated: '2026-11-28', practiceId: 'c1' },
  { id: 'd2', name: 'Front desk', role: 'Internal User', subRole: 'Non-Provider', boards: 3, widgets: 4, users: 9, active: true, updated: '2026-11-25', practiceId: 'c1' },
  { id: 'd3', name: 'Provider view', role: 'Internal User', subRole: 'Provider', boards: 2, widgets: 5, users: 6, active: true, updated: '2026-11-21', practiceId: 'c1' },
  { id: 'd4', name: 'External – provider', role: 'External User', subRole: 'Provider', boards: 2, widgets: 3, users: 14, active: true, updated: '2026-11-19', practiceId: 'c2' },
  { id: 'd5', name: 'Funding partner', role: 'External User', subRole: 'Others · Funder', boards: 2, widgets: 2, users: 4, active: true, updated: '2026-11-11', practiceId: 'c2' },
  { id: 'd6', name: 'Company overview', role: 'Company Admin', subRole: '', boards: 3, widgets: 8, users: 5, active: true, updated: '2026-11-30', practiceId: 'c1' },
  { id: 'd7', name: 'Law Firm Template', role: 'Attorney', subRole: '', boards: 3, widgets: 4, users: 22, active: true, updated: '2026-11-27', practiceId: 'c1' },
  { id: 'd8', name: 'Old intake view', role: 'Internal User', subRole: 'Non-Provider', boards: 1, widgets: 0, users: 0, active: false, updated: '2026-08-02', practiceId: 'c3' },
];

export const REPORTS = [
  { id: 'r1', name: 'Weekly case summary', board: 'Patients', schedule: 'Every Monday 8:00', recipients: 4, lastRun: '2026-11-30', status: 'Sent', format: 'PDF', chart: 'bar' },
  { id: 'r2', name: 'Monthly charges by provider', board: 'Appointments', schedule: '1st of month 7:00', recipients: 2, lastRun: '2026-12-01', status: 'Sent', format: 'XLSX', chart: 'bar' },
  { id: 'r3', name: 'Outstanding balances', board: 'Billing', schedule: 'Every Friday 16:00', recipients: 3, lastRun: '2026-11-28', status: 'Failed', format: 'CSV', chart: 'pie' },
  { id: 'r4', name: 'Records still pending', board: 'Records requests', schedule: 'Daily 9:00', recipients: 1, lastRun: '2026-12-01', status: 'Sent', format: 'PDF', chart: 'line' },
  { id: 'r5', name: 'Funding batches this quarter', board: 'Funding batches', schedule: 'Not scheduled', recipients: 0, lastRun: '—', status: 'Draft', format: 'XLSX', chart: 'line' },
];

export const INTAKE_FORMS = PRACTICES.slice(0, 3).map((p, i) => ({
  id: `if${i}`,
  practiceId: p.id,
  practice: p.name,
  name: 'New patient intake',
  questions: 18 + i * 4,
  sections: 4 + i,
  languages: 15,
  sms: i !== 2,
  submissions30d: [42, 27, 11][i],
  completion: [0.81, 0.74, 0.66][i],
  updated: ['2026-11-26', '2026-11-12', '2026-10-30'][i],
}));

export const NOTIFICATIONS = [
  { id: 'n1', title: 'Weekly activity report is ready', message: 'Northside Spine & Pain · 23 Nov – 29 Nov', ago: '2 hours ago', read: false },
  { id: 'n2', title: 'New case submitted', message: 'Mercer & Associates submitted a case for Elena Duarte.', ago: 'Yesterday', read: false },
  { id: 'n3', title: 'Intake form completed', message: 'Marcus Patel finished the new patient intake.', ago: '2 days ago', read: true },
];

export const fmtMoney = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const initials = (name: string) => name.replace(/^Dr\.\s*/, '').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

export function patientById(id: string) {
  const rows = boardRows('patients');
  return rows.find(r => r.id === id) || rows[0];
}
