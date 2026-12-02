// Extra sample data for the setup pages (dashboards, reports, intake forms, submit case).
// Everything here is made up and deterministic.

import { BOARDS, COMPANIES, DASHBOARDS, PRACTICES, REPORTS, USERS, seeded } from './data';

/* ---------------- Boards in the shape the dashboard builder expects ---------------- */

export interface BuilderBoard {
  id: string;
  name: string;
  boardSlug: string;
  columns: { id: string; name: string; type: string }[];
}

export const BUILDER_BOARDS: BuilderBoard[] = BOARDS.map((b, i) => ({
  id: String(5100 + i * 7),
  name: b.name,
  boardSlug: b.slug,
  columns: b.columns.map(c => ({ id: c.id, name: c.title, type: c.type })),
}));

/** Boards a practice has selected in Monday.com. Summit has none (shows the no-boards state). */
export function boardsForPractice(practiceId: string): BuilderBoard[] {
  if (practiceId === 'c4') return [];
  if (practiceId === 'c3') return BUILDER_BOARDS.slice(0, 3);
  return BUILDER_BOARDS;
}

export const ROLE_OPTIONS = [
  { id: 'medical_practice', label: 'Medical Practice' },
  { id: 'internal_user', label: 'Internal User' },
  { id: 'external_user', label: 'External User' },
  { id: 'attorney', label: 'Attorney' },
  { id: 'company_admin', label: 'Company Admin' },
] as const;

const ROLE_ID: Record<string, string> = {
  'Medical Practice': 'medical_practice',
  'Internal User': 'internal_user',
  'External User': 'external_user',
  Attorney: 'attorney',
  'Company Admin': 'company_admin',
};
export const roleLabel = (id: string) => ROLE_OPTIONS.find(r => r.id === id)?.label || id;

/* ---------------- Dashboards ---------------- */

export interface SetupDashboard {
  id: string;
  name: string;
  description: string;
  userRole: string;
  subRole: string | null;
  customSubRole: string | null;
  boardIds: string[];
  widgets: number;
  active: boolean;
  updated: string;
  updatedBy: string;
  practiceId: string;
  usedBy: number;
  details: { boardId: string; visible: number; editable: number; filtered: boolean }[];
}

function subRoleOf(s: string): { sub: string | null; custom: string | null } {
  if (!s) return { sub: null, custom: null };
  if (s.startsWith('Others')) return { sub: 'other', custom: s.split('·')[1]?.trim() || 'Funder' };
  return { sub: s === 'Provider' ? 'provider' : 'non-provider', custom: null };
}

const EDITORS = ['Morgan Hale', 'Dr. Priya Raman', 'Leah Ortiz'];

function makeDashboard(d: (typeof DASHBOARDS)[number], practiceId: string, idx: number, suffix = ''): SetupDashboard {
  const boards = boardsForPractice(practiceId);
  const ids = boards.slice(0, Math.min(d.boards, boards.length)).map(b => b.id);
  const sr = subRoleOf(d.subRole);
  return {
    id: `${d.id}-${practiceId}${suffix}`,
    name: d.name,
    description:
      {
        d1: 'Everything the practice owner needs: all boards, billing and funding.',
        d2: 'Check-in, scheduling and records for front-desk staff.',
        d3: 'Provider schedule and patient summaries.',
        d4: 'Referring providers see their own patients only.',
        d5: 'Funders see the batches they paid for.',
        d6: 'What a law firm admin sees for the whole firm.',
        d7: 'Shared by every linked law firm.',
        d8: 'Replaced by Front desk in August.',
      }[d.id] || '',
    userRole: ROLE_ID[d.role] || 'internal_user',
    subRole: sr.sub,
    customSubRole: sr.custom,
    boardIds: ids,
    widgets: d.widgets,
    active: d.active,
    updated: d.updated,
    updatedBy: EDITORS[idx % EDITORS.length],
    practiceId,
    usedBy: d.users,
    details: ids.map((id, j) => {
      const b = boards.find(x => x.id === id)!;
      return { boardId: id, visible: Math.max(3, b.columns.length - ((idx + j) % 3)), editable: (idx + j) % 3, filtered: d.role !== 'Medical Practice' && j === 0 };
    }),
  };
}

export function dashboardsForPractice(practiceId: string): SetupDashboard[] {
  if (practiceId === 'c4') return [];
  const list = DASHBOARDS.map((d, i) => makeDashboard(d, practiceId, i));
  // A second active Front desk dashboard to show the overlap and same-name warnings.
  if (practiceId === 'c1') list.push({ ...makeDashboard(DASHBOARDS[1], practiceId, 9, '-b'), description: 'Trial layout for the Midtown location.', usedBy: 2, updated: '2026-11-29' });
  return list;
}

/** The builder's form data for a sample dashboard. */
export function toFormData(d: SetupDashboard | null, boards: BuilderBoard[], template = false): any {
  const ids = d ? d.boardIds : template ? boards.filter(b => ['patients', 'billing', 'records-requests'].includes(b.boardSlug)).map(b => b.id) : [];
  const pick = <T,>(fn: (b: BuilderBoard) => T) => Object.fromEntries(ids.map(id => [id, fn(boards.find(b => b.id === id)!)]));
  const patients = boards.find(b => b.boardSlug === 'patients');
  return {
    name: d?.name || (template ? 'Law Firm Template' : ''),
    description: d?.description || (template ? 'Shared by every linked law firm.' : ''),
    userRole: d?.userRole || (template ? 'attorney' : ''),
    subRole: d?.subRole || null,
    customSubRole: d?.customSubRole || null,
    selectedBoards: ids,
    boardConfigs: pick(b => b.columns.slice(0, 6).map(c => c.id)),
    editableColumns: pick(b => b.columns.filter(c => c.type === 'status').map(c => c.id)),
    searchableColumns: pick(b => b.columns.filter(c => c.type === 'name' || c.type === 'status').map(c => c.id)),
    sumColumns: pick(b => b.columns.filter(c => c.type === 'numbers').slice(0, 1).map(c => c.id)),
    fileColumns: {},
    fileColumnGates: {},
    fileUploadStatusActions: {},
    exportConfigs: pick(() => ({ enabled: true, formats: ['csv', 'xlsx'], excludedColumns: [] })),
    boardLabels: {},
    columnLabels: {},
    columnFormats: {},
    boardFilters: pick(b => (d && d.userRole !== 'medical_practice' && b.boardSlug === 'patients') || (template && b.boardSlug === 'patients')
      ? { filterType: 'match_user_email', filterColumnId: 'attorney' }
      : { filterType: 'none', filterColumnId: '' }),
    cascadeFilters: {},
    tabGroups: {},
    showInSidebar: pick(() => true),
    isPrimaryBoard: patients && ids.includes(patients.id) ? { [patients.id]: true } : {},
    updatesConfig: { enabled: true, visibilityMode: template ? 'tagged_only' : 'all', allowedTags: template ? ['@attorney'] : [] },
    timelineConfig: { enabled: true, showCaseCreated: true, showNotes: true, includeBoards: {}, cardMappings: {}, boardFilters: {} },
    overviewConfigs: {},
    widgetsConfig: {
      enabled: (d?.widgets ?? 2) > 0,
      widgets: patients && ids.includes(patients.id)
        ? [
            { id: 'w-cases', title: 'Active cases', type: 'count', boardSlug: 'patients', sourceColumnId: '', size: 'small', placement: 1, icon: 'briefcase', color: 'blue', order: 0, aggregation: 'count' },
            { id: 'w-charges', title: 'Total charges', type: 'count', boardSlug: 'patients', sourceColumnId: '', aggregation: 'sum', aggregateColumnId: 'charges', size: 'small', placement: 1, icon: 'dollar', color: 'green', order: 1 },
            { id: 'w-status', title: 'Cases by status', type: 'pie_chart', boardSlug: 'patients', sourceColumnId: 'status', size: 'medium', placement: 2, icon: 'pie', color: 'purple', order: 2 },
          ]
        : [],
    },
  };
}

/** Users and companies with their own dashboard (the admin "Custom" tab). */
export function customHolders(practiceId: string) {
  const pr = PRACTICES.find(p => p.id === practiceId);
  const users = USERS.filter(u => u.practice === pr?.name && u.dashboard === 'Custom').slice(0, 7).map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    kind: u.type === 'Attorney' ? 'Attorney' : u.type === 'Internal' ? 'Internal user' : u.type === 'Company admin' ? 'Company admin' : 'External user',
    notUsed: u.type === 'Company admin',
    usedBy: 0,
  }));
  const companies = COMPANIES.filter(c => c.practices.includes(practiceId)).slice(0, 2).map((c, i) => ({
    id: c.id,
    name: c.name,
    email: `admin@${c.name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}.example`,
    kind: 'Company',
    notUsed: false,
    usedBy: c.users - i,
  }));
  return [...companies, ...users];
}

/* ---------------- Law firm template ---------------- */

export const TEMPLATE_COMPANIES = [
  { id: 'co1', name: 'Harbor Legal Group', mode: 'Linked to template', users: 9, practices: 'Northside Spine & Pain, Harbor Pain Clinic', since: '2026-03-14' },
  { id: 'co2', name: 'Mercer & Associates', mode: 'Linked to template', users: 6, practices: 'Northside Spine & Pain, Lakeview Orthopedics', since: '2026-04-02' },
  { id: 'co5', name: 'Grant Injury Law', mode: 'Linked to template', users: 4, practices: 'Lakeview Orthopedics', since: '2026-06-19' },
  { id: 'co6', name: 'Ito & Lowe', mode: 'Own copy (detached)', users: 3, practices: 'Northside Spine & Pain', since: '2026-07-08' },
  { id: 'co7', name: 'Abara Trial Lawyers', mode: 'Linked to template', users: 2, practices: 'Harbor Pain Clinic', since: '2026-10-21' },
];

export const TEMPLATE_HISTORY = [
  { at: '2026-11-27T15:12:00Z', by: 'Morgan Hale', change: 'Added widget "Bills sent this month"' },
  { at: '2026-11-03T10:40:00Z', by: 'Morgan Hale', change: 'Records requests: row access now matches the company' },
  { at: '2026-10-12T09:05:00Z', by: 'Leah Ortiz', change: 'Renamed column "Total charges" to "Charges to date"' },
];

/* ---------------- Reports ---------------- */

export type ReportSource = 'monday' | 'portal' | 'combined';
export type Frequency = 'daily' | 'weekly' | 'monthly';

export interface ReportFilter {
  id: string;
  field: string;
  operator: string;
  value: string;
  value2?: string;
}

export interface SetupReport {
  id: string;
  name: string;
  description: string;
  practiceId: string;
  source: ReportSource;
  type: 'table' | 'chart';
  chartType: 'bar' | 'line' | 'pie' | 'donut' | 'area';
  boards: string[]; // board slugs
  fields: { key: string; rename: string }[];
  filters: ReportFilter[];
  groupBy: string;
  sort: { field: string; dir: 'asc' | 'desc' }[];
  schedule: {
    enabled: boolean;
    frequency: Frequency;
    dayOfWeek: number;
    monthlyMode: 'first' | 'last' | 'specific';
    dayOfMonth: number;
    hour: number;
    timezone: string;
    recipients: string[];
  };
  active: boolean;
  lastRun: string | null;
  lastStatus: 'Sent' | 'Downloaded' | 'Failed' | 'Partial' | 'Draft';
  createdBy: { name: string; type: 'admin' | 'medical_practice' };
  created: string;
}

export const TIMEZONES = [
  { id: 'America/New_York', label: 'Eastern (ET)', offset: -5 },
  { id: 'America/Chicago', label: 'Central (CT)', offset: -6 },
  { id: 'America/Denver', label: 'Mountain (MT)', offset: -7 },
  { id: 'America/Los_Angeles', label: 'Pacific (PT)', offset: -8 },
  { id: 'America/Anchorage', label: 'Alaska (AKT)', offset: -9 },
  { id: 'Pacific/Honolulu', label: 'Hawaii (HT)', offset: -10 },
  { id: 'Asia/Karachi', label: 'Pakistan (PKT)', offset: 5 },
  { id: 'UTC', label: 'UTC', offset: 0 },
];

/** Fields a report can use: Monday board columns plus portal database fields. */
export interface ReportField { key: string; label: string; type: string; source: 'monday' | 'portal'; group: string; board?: string }

export const PORTAL_FIELDS: ReportField[] = [
  { key: 'portal:user_name', label: 'User name', type: 'text', source: 'portal', group: 'Portal users' },
  { key: 'portal:user_role', label: 'User role', type: 'status', source: 'portal', group: 'Portal users' },
  { key: 'portal:last_login', label: 'Last sign-in', type: 'date', source: 'portal', group: 'Portal users' },
  { key: 'portal:intake_submitted', label: 'Intake submitted on', type: 'date', source: 'portal', group: 'Intake submissions' },
  { key: 'portal:intake_language', label: 'Intake language', type: 'status', source: 'portal', group: 'Intake submissions' },
  { key: 'portal:case_submitted_by', label: 'Case submitted by', type: 'text', source: 'portal', group: 'Submitted cases' },
];

export function mondayFields(slugs: string[]): ReportField[] {
  return BOARDS.filter(b => slugs.includes(b.slug)).flatMap(b =>
    b.columns.map(c => ({ key: `${b.slug}:${c.id}`, label: c.title, type: c.type, source: 'monday' as const, group: b.name, board: b.slug }))
  );
}

const REPORT_EXTRA: Record<string, Partial<SetupReport>> = {
  r1: { description: 'Open cases grouped by status for the Monday huddle.', source: 'monday', type: 'chart', chartType: 'bar', boards: ['patients'], groupBy: 'patients:status',
    fields: [{ key: 'patients:name', rename: '' }, { key: 'patients:status', rename: 'Status' }, { key: 'patients:attorney', rename: '' }, { key: 'patients:charges', rename: '' }],
    filters: [{ id: 'f1', field: 'patients:status', operator: 'not_equals', value: 'Settled' }],
    sort: [{ field: 'patients:charges', dir: 'desc' }],
    schedule: { enabled: true, frequency: 'weekly', dayOfWeek: 1, monthlyMode: 'first', dayOfMonth: 1, hour: 8, timezone: 'America/New_York', recipients: ['priya@northside-spine.example', 'leah@northside-spine.example', 'billing@northside-spine.example', 'morgan@casemovers.example'] } },
  r2: { description: 'Charges per provider for last month.', source: 'monday', type: 'table', chartType: 'bar', boards: ['appointments'], groupBy: 'appointments:provider',
    fields: [{ key: 'appointments:provider', rename: '' }, { key: 'appointments:date', rename: '' }, { key: 'appointments:charges', rename: 'Charges (USD)' }],
    filters: [{ id: 'f2', field: 'appointments:date', operator: 'this_month', value: '' }],
    sort: [{ field: 'appointments:provider', dir: 'asc' }],
    schedule: { enabled: true, frequency: 'monthly', dayOfWeek: 1, monthlyMode: 'first', dayOfMonth: 1, hour: 7, timezone: 'America/New_York', recipients: ['priya@northside-spine.example', 'billing@northside-spine.example'] } },
  r3: { description: 'Invoices not fully paid.', source: 'combined', type: 'chart', chartType: 'pie', boards: ['billing'], groupBy: 'billing:status',
    fields: [{ key: 'billing:name', rename: '' }, { key: 'billing:patient', rename: '' }, { key: 'billing:billed', rename: '' }, { key: 'billing:paid', rename: '' }, { key: 'billing:status', rename: '' }],
    filters: [{ id: 'f3', field: 'billing:status', operator: 'equals', value: 'Pending,Partial' }],
    sort: [],
    schedule: { enabled: true, frequency: 'weekly', dayOfWeek: 5, monthlyMode: 'first', dayOfMonth: 1, hour: 16, timezone: 'America/Chicago', recipients: ['billing@northside-spine.example', 'priya@northside-spine.example', 'cfo@northside-spine.example'] } },
  r4: { description: 'Requests still waiting on records.', source: 'monday', type: 'chart', chartType: 'line', boards: ['records-requests'], groupBy: 'records-requests:requester',
    fields: [{ key: 'records-requests:name', rename: '' }, { key: 'records-requests:requested', rename: '' }, { key: 'records-requests:requester', rename: '' }, { key: 'records-requests:status', rename: '' }],
    filters: [{ id: 'f4', field: 'records-requests:status', operator: 'equals', value: 'Requested' }],
    sort: [{ field: 'records-requests:requested', dir: 'asc' }],
    schedule: { enabled: true, frequency: 'daily', dayOfWeek: 1, monthlyMode: 'first', dayOfMonth: 1, hour: 9, timezone: 'America/New_York', recipients: ['records@northside-spine.example'] } },
  r5: { description: 'Batches funded since October.', source: 'monday', type: 'chart', chartType: 'area', boards: ['funding-batches'], groupBy: 'funding-batches:funder',
    fields: [{ key: 'funding-batches:name', rename: '' }, { key: 'funding-batches:funder', rename: '' }, { key: 'funding-batches:amount', rename: '' }],
    filters: [], sort: [],
    schedule: { enabled: false, frequency: 'monthly', dayOfWeek: 1, monthlyMode: 'last', dayOfMonth: 28, hour: 17, timezone: 'America/New_York', recipients: [] } },
};

export function reportsForPractice(practiceId: string): SetupReport[] {
  if (practiceId === 'c4') return [];
  const pIdx = PRACTICES.findIndex(p => p.id === practiceId);
  return REPORTS.map((r, i) => {
    const x = REPORT_EXTRA[r.id] as SetupReport;
    return {
      ...x,
      id: `${r.id}-${practiceId}`,
      name: r.name,
      practiceId,
      active: r.status !== 'Draft',
      lastRun: r.lastRun === '—' ? null : `${r.lastRun}T${String(x.schedule.hour + 5).padStart(2, '0')}:00:00Z`,
      lastStatus: r.status as SetupReport['lastStatus'],
      createdBy: (i + pIdx) % 3 === 2 ? { name: 'Dr. Priya Raman', type: 'medical_practice' } : { name: 'Morgan Hale', type: 'admin' },
      created: `2026-0${3 + i}-1${i}`,
    };
  });
}

export function allReports(): (SetupReport & { practice: string })[] {
  return PRACTICES.flatMap(p => reportsForPractice(p.id).map(r => ({ ...r, practice: p.name })));
}

export function runsFor(r: SetupReport) {
  if (!r.lastRun) return [];
  return Array.from({ length: 5 }, (_, i) => {
    const s = seeded(r.id.length * 31 + i * 7);
    const at = new Date(new Date(r.lastRun!).getTime() - i * (r.schedule.frequency === 'daily' ? 1 : r.schedule.frequency === 'weekly' ? 7 : 30) * 86400000);
    const manual = s > 0.75;
    const status = i === 0 ? r.lastStatus : s > 0.92 ? 'Failed' : s > 0.85 ? 'Partial' : manual ? 'Downloaded' : 'Sent';
    return {
      id: `${r.id}-run${i}`,
      at: at.toISOString(),
      status: status as 'Sent' | 'Downloaded' | 'Partial' | 'Failed' | 'Draft',
      trigger: manual ? 'manual' : 'scheduled',
      recipients: r.schedule.recipients.length,
      runBy: manual ? 'Morgan Hale' : '',
      rows: Math.round(20 + s * 140),
    };
  });
}

/* ---------------- Intake forms ---------------- */

export type QType = 'text' | 'textarea' | 'date' | 'number' | 'radio' | 'checkbox' | 'scale' | 'body_selector';

export const Q_TYPES: { id: QType; label: string }[] = [
  { id: 'text', label: 'Short text' },
  { id: 'textarea', label: 'Long text' },
  { id: 'date', label: 'Date' },
  { id: 'number', label: 'Number' },
  { id: 'radio', label: 'Single choice' },
  { id: 'checkbox', label: 'Multiple choice' },
  { id: 'scale', label: 'Scale (1-10)' },
  { id: 'body_selector', label: 'Body pain selector' },
];

export const BODY_PARTS = ['Head', 'Neck', 'Upper back', 'Lower back', 'Left shoulder', 'Right shoulder', 'Left arm', 'Right arm', 'Left hand', 'Right hand', 'Hips', 'Left knee', 'Right knee', 'Left foot', 'Right foot'];

export interface IntakeQuestion {
  id: string;
  type: QType;
  required: boolean;
  label: string;
  helpText: string;
  placeholder: string;
  options: string[];
  minValue: number;
  maxValue: number;
  minLabel: string;
  maxLabel: string;
  bodyParts: string[];
}
export interface IntakePage { id: string; title: string; description: string; questions: IntakeQuestion[] }

let qn = 0;
const q = (type: QType, label: string, extra: Partial<IntakeQuestion> = {}): IntakeQuestion => ({
  id: `q${++qn}`, type, label, required: false, helpText: '', placeholder: '', options: [], minValue: 1, maxValue: 10, minLabel: 'No pain', maxLabel: 'Worst pain', bodyParts: BODY_PARTS, ...extra,
});

export function defaultIntakePages(variant = 0): IntakePage[] {
  qn = variant * 100;
  const pages: IntakePage[] = [
    {
      id: 'pg-personal', title: 'Personal information', description: 'Tell us how to reach you.',
      questions: [
        q('text', 'Full legal name', { required: true, placeholder: 'First and last name' }),
        q('date', 'Date of birth', { required: true }),
        q('text', 'Mobile phone', { required: true, placeholder: '(555) 555-0100' }),
        q('text', 'Email address', { placeholder: 'name@example.com' }),
        q('radio', 'Preferred contact method', { options: ['Text message', 'Phone call', 'Email'] }),
      ],
    },
    {
      id: 'pg-accident', title: 'About the accident', description: 'What happened and when.',
      questions: [
        q('date', 'Date of injury', { required: true }),
        q('radio', 'Type of accident', { required: true, options: ['Car accident', 'Slip and fall', 'Work injury', 'Other'] }),
        q('textarea', 'Describe what happened', { helpText: 'A few sentences is enough.' }),
        q('radio', 'Do you have an attorney?', { options: ['Yes', 'No', 'Not yet'] }),
      ],
    },
    {
      id: 'pg-pain', title: 'Your pain', description: 'Where it hurts and how much.',
      questions: [
        q('body_selector', 'Where do you feel pain?', { required: true, helpText: 'Tap every area that hurts.' }),
        q('scale', 'How bad is your pain today?', { required: true }),
        q('checkbox', 'Symptoms you have noticed', { options: ['Headaches', 'Numbness or tingling', 'Trouble sleeping', 'Dizziness', 'Stiffness'] }),
      ],
    },
    {
      id: 'pg-insurance', title: 'Insurance', description: '',
      questions: [
        q('text', 'Auto insurance company'),
        q('text', 'Claim number'),
        q('number', 'Number of passengers in your vehicle'),
      ],
    },
  ];
  if (variant >= 1) pages.push({ id: 'pg-history', title: 'Medical history', description: 'Earlier injuries and treatment.', questions: [q('radio', 'Have you injured this area before?', { options: ['Yes', 'No'] }), q('textarea', 'Current medications')] });
  return pages;
}

export const INTAKE_DEMO_ANSWERS = { sms: true };

/* ---------------- Submit case ---------------- */

export const PATIENT_TEMPLATE_FIELDS = [
  { key: 'patientName', label: 'Patient name' },
  { key: 'dateOfBirth', label: 'Date of birth' },
  { key: 'dateOfInjury', label: 'Date of injury' },
  { key: 'mrn', label: 'MRN' },
  { key: 'referralType', label: 'Referral type' },
  { key: 'phone', label: 'Phone' },
  { key: 'address', label: 'Address' },
  { key: 'patientEmail', label: 'Patient email' },
];

export const COPY_FROM_FIELDS = ['patientName', 'dateOfBirth', 'dateOfInjury', 'referralType', 'phone', 'phoneNumber', 'address', 'patientEmail', 'mrn'];

export interface SubmitField {
  columnId: string;
  title: string;
  type: string;
  included: boolean;
  label: string;
  autofill: 'none' | 'fixed' | 'copy' | 'status' | 'today';
  fixedValue: string;
  copyFrom: string;
  statusValue: string;
  show: boolean;
  required: boolean;
}

export function submitFieldsFor(companyId: string): SubmitField[] {
  const b = BOARDS[0];
  return b.columns.map((c, i) => {
    const inc = ['name', 'status', 'doi', 'attorney', 'firm'].includes(c.id);
    return {
      columnId: c.id,
      title: c.title,
      type: c.type,
      included: inc,
      label: c.id === 'doi' ? 'Date of injury' : '',
      autofill: c.id === 'status' ? 'status' : c.id === 'doi' ? 'copy' : c.id === 'firm' ? 'fixed' : 'none',
      fixedValue: c.id === 'firm' ? COMPANIES.find(x => x.id === companyId)?.name || '' : '',
      copyFrom: c.id === 'doi' ? 'dateOfInjury' : '',
      statusValue: c.id === 'status' ? 'New lead' : '',
      show: c.id !== 'status' && c.id !== 'firm',
      required: c.id === 'attorney' || c.id === 'name',
    } as SubmitField;
  }).sort((a, b) => Number(b.included) - Number(a.included));
}

export const SUBMIT_COMPANIES = COMPANIES.map((c, i) => ({
  ...c,
  status: i === 3 ? 'Pending' : 'Active',
  pageEnabled: i !== 2,
  routing: { enabled: i < 2, allowed: c.practices, defaultClientId: c.practices[0], userSelectable: i === 0 },
}));
