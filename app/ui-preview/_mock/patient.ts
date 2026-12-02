// Extra sample data for the patient page, submit case form, auth and intake previews.
// Deterministic and made up. Builds on data.ts (read-only).

import { BOARDS, PATIENT_NAMES, PRACTICES, ROLE_PERSON, boardRows, patientById, seeded, type PreviewRole, type Row } from './data';

/* ---------------- Role capabilities (matrix 2.6) ---------------- */

export interface RoleCaps {
  overview: boolean;
  readOnly: boolean;
  /** Rows/updates from other practices are merged in. */
  crossPractice: boolean;
  /** Cross-practice rows shown in collapsible groups (vs flat with a badge). */
  grouped: boolean;
  practiceSwitcher: boolean;
  /** Per-column sort and value filter in board tabs. */
  columnSortFilter: boolean;
  /** Advanced search over every column (vs admin-chosen searchable columns). */
  allColumnsSearchable: boolean;
  crossUpdates: boolean;
  defaultTab: 'overview' | 'board';
  preWrap: boolean;
  updatesEmpty: string;
  header: 'chips' | 'grid';
  editTypes: 'full' | 'reduced';
}

export function roleCaps(role: PreviewRole): RoleCaps {
  const base: RoleCaps = {
    overview: true,
    readOnly: false,
    crossPractice: false,
    grouped: false,
    practiceSwitcher: false,
    columnSortFilter: false,
    allColumnsSearchable: false,
    crossUpdates: false,
    defaultTab: 'overview',
    preWrap: false,
    updatesEmpty: 'No public updates found for this patient.',
    header: 'chips',
    editTypes: 'full',
  };
  switch (role) {
    case 'medical':
      return { ...base, overview: false, defaultTab: 'board' };
    case 'attorney':
      return { ...base, crossPractice: true, practiceSwitcher: true, crossUpdates: true };
    case 'company-admin':
      return { ...base, crossPractice: true, grouped: true, practiceSwitcher: true, columnSortFilter: true, allColumnsSearchable: true, crossUpdates: true, updatesEmpty: 'No updates found for this patient.', header: 'grid' };
    case 'provider':
      return { ...base, readOnly: false, crossPractice: true, grouped: true, preWrap: true, updatesEmpty: 'No updates found for this patient.', editTypes: 'reduced' };
    case 'non-provider':
      return { ...base, crossPractice: true, grouped: true, preWrap: true, updatesEmpty: 'No updates found for this patient.', editTypes: 'reduced' };
    default:
      return base;
  }
}

export const PRIMARY_PRACTICE = PRACTICES[0];
export const OTHER_PRACTICE = PRACTICES[1];

/* ---------------- Patient profile and overview ---------------- */

const r = (n: number) => seeded(n);
const pickS = <T,>(a: T[], n: number) => a[Math.floor(r(n) * a.length) % a.length];

export function patientProfile(id: string) {
  const p = patientById(id);
  const n = parseInt(String(p.id).replace(/\D/g, ''), 10) || 0;
  const dob = new Date(1958 + Math.floor(r(n * 3 + 1) * 45), Math.floor(r(n * 5 + 2) * 12), 1 + Math.floor(r(n * 7 + 3) * 27)).toISOString();
  const paid = Math.round(p.charges * (0.15 + r(n * 9) * 0.5));
  const [first, last] = String(p.name).split(' ');
  return {
    id: String(p.id),
    name: String(p.name),
    status: String(p.status),
    doi: String(p.doi),
    attorney: String(p.attorney),
    firm: String(p.firm),
    charges: Number(p.charges),
    visits: Number(p.visits),
    records: Number(p.records),
    updated: String(p.updated),
    caseId: `CM-${(48210 + n).toString()}`,
    dob,
    phone: `(404) 555-${String(1000 + Math.floor(r(n * 11) * 8999)).slice(0, 4)}`,
    email: `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + '@mail.example',
    address: `${100 + Math.floor(r(n * 13) * 8800)} ${pickS(['Peachtree St', 'Oak Ridge Rd', 'Lakeshore Dr', 'Maple Ave', 'Harbor Way'], n)}, Atlanta, GA`,
    language: pickS(['English', 'Spanish', 'English', 'Vietnamese'], n * 17),
    injuryType: pickS(['Auto accident', 'Slip and fall', 'Workplace injury', 'Truck accident', 'Pedestrian'], n * 19),
    accidentLocation: pickS(['I-85 northbound', 'Grocery store parking lot', 'Warehouse, Doraville', 'Ponce de Leon Ave'], n * 23),
    claimNumber: `CLM-${700000 + Math.floor(r(n * 29) * 99999)}`,
    insurer: pickS(['Statewide Mutual', 'Keystone Auto', 'Harborline Insurance'], n * 31),
    policyLimit: pickS([25000, 50000, 100000, 250000], n * 37),
    paid,
    balance: p.charges - paid,
    funded: Math.round(paid * 0.6),
    provider: pickS(['Dr. Whitfield', 'Dr. Raman', 'Dr. Osei'], n * 41),
    nextAppt: new Date(2026, 11, 3 + Math.floor(r(n * 43) * 20), 9 + Math.floor(r(n) * 7), 0).toISOString(),
    lastVisit: new Date(2026, 10, 1 + Math.floor(r(n * 47) * 28)).toISOString(),
    notes: 'Neck and lower back pain after the collision. Responding well to physical therapy; MRI review scheduled.',
    practice: PRIMARY_PRACTICE.name,
    referral: pickS(['Attorney referral', 'Self referral', 'Urgent care'], n * 53),
  };
}
export type PatientProfile = ReturnType<typeof patientProfile>;

export type FieldType = 'text' | 'long_text' | 'date' | 'status' | 'money' | 'number' | 'email' | 'phone' | 'dropdown' | 'checkbox';
export interface OverviewField { key: keyof PatientProfile & string; label: string; type: FieldType; editable?: boolean; options?: string[] }
export interface OverviewSection { id: string; title: string; icon: 'briefcase' | 'user' | 'scale' | 'dollar' | 'stethoscope'; tone: 'blue' | 'emerald' | 'violet' | 'amber' | 'rose'; fields: OverviewField[] }

export const OVERVIEW_SECTIONS: OverviewSection[] = [
  {
    id: 'case', title: 'Case details', icon: 'briefcase', tone: 'blue',
    fields: [
      { key: 'caseId', label: 'Case ID', type: 'text' },
      { key: 'doi', label: 'Date of injury', type: 'date', editable: true },
      { key: 'injuryType', label: 'Injury type', type: 'dropdown', editable: true, options: ['Auto accident', 'Slip and fall', 'Workplace injury', 'Truck accident', 'Pedestrian'] },
      { key: 'accidentLocation', label: 'Accident location', type: 'text', editable: true },
      { key: 'referral', label: 'Referral source', type: 'text' },
    ],
  },
  {
    id: 'patient', title: 'Patient', icon: 'user', tone: 'emerald',
    fields: [
      { key: 'dob', label: 'Date of birth', type: 'date' },
      { key: 'phone', label: 'Phone', type: 'phone', editable: true },
      { key: 'email', label: 'Email', type: 'email', editable: true },
      { key: 'address', label: 'Address', type: 'text', editable: true },
      { key: 'language', label: 'Preferred language', type: 'dropdown', editable: true, options: ['English', 'Spanish', 'Vietnamese', 'Portuguese'] },
    ],
  },
  {
    id: 'legal', title: 'Legal and insurance', icon: 'scale', tone: 'violet',
    fields: [
      { key: 'attorney', label: 'Attorney', type: 'text' },
      { key: 'firm', label: 'Law firm', type: 'text' },
      { key: 'insurer', label: 'Insurer', type: 'text', editable: true },
      { key: 'claimNumber', label: 'Claim number', type: 'text', editable: true },
      { key: 'policyLimit', label: 'Policy limit', type: 'money' },
    ],
  },
  {
    id: 'money', title: 'Financial', icon: 'dollar', tone: 'amber',
    fields: [
      { key: 'charges', label: 'Total charges', type: 'money' },
      { key: 'paid', label: 'Paid', type: 'money' },
      { key: 'balance', label: 'Balance', type: 'money' },
      { key: 'funded', label: 'Funding received', type: 'money' },
    ],
  },
  {
    id: 'treatment', title: 'Treatment', icon: 'stethoscope', tone: 'rose',
    fields: [
      { key: 'provider', label: 'Treating provider', type: 'text' },
      { key: 'visits', label: 'Visits', type: 'number' },
      { key: 'lastVisit', label: 'Last visit', type: 'date' },
      { key: 'nextAppt', label: 'Next appointment', type: 'date' },
      { key: 'notes', label: 'Clinical notes', type: 'long_text', editable: true },
    ],
  },
];

/* ---------------- Board rows for one patient ---------------- */

export type PRow = Row & { _practice: string; _cross?: boolean; _gated?: number[] };

export function patientBoardRows(slug: string, patientId: string, includeCross: boolean): PRow[] {
  const p = patientById(patientId);
  const n = parseInt(String(p.id).replace(/\D/g, ''), 10) || 0;
  let own: Row[];
  if (slug === 'patients') own = [p];
  else if (slug === 'funding-batches') {
    own = boardRows(slug).filter(b => b.subitems?.some(s => s.patientId === p.id));
    if (own.length === 0) own = boardRows(slug).slice(n % 10, (n % 10) + 2);
  } else {
    own = boardRows(slug).filter(x => x.patientId === p.id);
    const minRows = slug === 'appointments' ? 6 : 3;
    if (own.length < minRows) {
      // Borrow rows and re-point them at this patient so every tab has something to show.
      const pool = boardRows(slug).filter(x => x.patientId !== p.id);
      const extra = Array.from({ length: minRows - own.length }, (_, i) => pool[(n * 7 + i * 13) % pool.length]);
      own = [...own, ...extra.map((x, i) => ({ ...x, id: `${x.id}-x${i}`, patientId: p.id, patient: p.name, name: String(x.name).replace(/– .*/, `– ${String(p.name).split(' ')[0]}`) }))];
    }
  }
  const rows: PRow[] = own.map((x, i) => ({ ...x, _practice: PRIMARY_PRACTICE.name, _gated: slug === 'billing' && i === 1 ? [1] : slug === 'records-requests' && i === 0 ? [0] : [] }));
  if (includeCross && slug !== 'funding-batches') {
    const cross = (slug === 'patients' ? [{ ...p, id: `${p.id}-c2`, status: 'In treatment', charges: Math.round(p.charges * 0.4), visits: Math.max(1, Math.round(p.visits / 3)), records: 1 }] : own.slice(0, 2).map((x, i) => ({
      ...x,
      id: `${x.id}-c2-${i}`,
      ...(x.charges !== undefined ? { charges: Math.round(x.charges * 0.7) } : {}),
      ...(x.billed !== undefined ? { billed: Math.round(x.billed * 0.6), paid: 0, status: 'Pending' } : {}),
      ...(x.provider ? { provider: 'Dr. Lindqvist' } : {}),
    }))) as Row[];
    rows.push(...cross.map(x => ({ ...x, _practice: OTHER_PRACTICE.name, _cross: true, _gated: [] })));
  }
  return rows;
}

export function boardFor(slug: string) {
  return BOARDS.find(b => b.slug === slug)!;
}

/* ---------------- Saved filters (query builder) ---------------- */

export interface QRule { id: string; columnId: string; operator: string; value: string }
export interface SavedFilter { id: string; name: string; join: 'and' | 'or'; rules: QRule[]; isDefault?: boolean }

export const SAVED_FILTERS: Record<string, SavedFilter[]> = {
  appointments: [
    { id: 'sf1', name: 'Completed visits', join: 'and', rules: [{ id: 'q1', columnId: 'status', operator: 'equals', value: 'Completed' }] },
    { id: 'sf2', name: 'Charges over $1,000', join: 'and', rules: [{ id: 'q2', columnId: 'charges', operator: 'gt', value: '1000' }] },
  ],
  billing: [
    { id: 'sf3', name: 'Unpaid bills', join: 'or', rules: [{ id: 'q3', columnId: 'status', operator: 'equals', value: 'Pending' }, { id: 'q4', columnId: 'status', operator: 'equals', value: 'Partial' }] },
  ],
  'records-requests': [
    { id: 'sf4', name: 'Still waiting', join: 'and', rules: [{ id: 'q5', columnId: 'status', operator: 'not_equals', value: 'Received' }], isDefault: true },
  ],
};

/* ---------------- Timeline ---------------- */

export type EventCategory = 'milestone' | 'appointment' | 'imaging' | 'physical_therapy' | 'billing' | 'document' | 'note';
export const CATEGORY_META: Record<EventCategory, { label: string; tone: string; dot: string }> = {
  milestone: { label: 'Milestone', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  appointment: { label: 'Appointment', tone: 'bg-violet-50 text-violet-700 ring-violet-600/20', dot: 'bg-violet-500' },
  imaging: { label: 'Imaging', tone: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
  physical_therapy: { label: 'Physical therapy', tone: 'bg-secondary-50 text-secondary-700 ring-secondary-600/20', dot: 'bg-secondary-500' },
  billing: { label: 'Billing', tone: 'bg-amber-50 text-amber-800 ring-amber-600/25', dot: 'bg-amber-500' },
  document: { label: 'Document', tone: 'bg-blue-50 text-blue-700 ring-blue-600/20', dot: 'bg-blue-500' },
  note: { label: 'Note', tone: 'bg-slate-100 text-slate-700 ring-slate-500/20', dot: 'bg-slate-400' },
};

export interface TUpdate { id: string; author: string; at: string; body: string; replies: { id: string; author: string; at: string; body: string }[] }
export interface TimelineEvent {
  id: string;
  category: EventCategory;
  title: string;
  date: string;
  status: 'Completed' | 'Scheduled' | 'Pending' | 'Received' | 'Cancelled';
  facility?: { name: string; provider?: string; address?: string; phone?: string; email?: string };
  source: string;
  cost?: number;
  bills?: { received: boolean; files: string[] };
  records?: { received: boolean; files: string[] };
  custom?: { label: string; value: string; file?: boolean }[];
  passesFilter: boolean;
  updates: TUpdate[];
}

export function timelineFor(patientId: string, includeCross: boolean): TimelineEvent[] {
  const p = patientProfile(patientId);
  const n = parseInt(String(p.id).replace(/\D/g, ''), 10) || 0;
  const doi = new Date(p.doi);
  const at = (days: number, h = 10) => new Date(doi.getTime() + days * 86400000 + h * 3600000).toISOString();
  const fac = { name: PRIMARY_PRACTICE.name, provider: p.provider, address: '1180 Peachtree St NE, Atlanta, GA', phone: '(404) 555-0142', email: 'frontdesk@northside-spine.example' };
  const fac2 = { name: OTHER_PRACTICE.name, provider: 'Dr. Lindqvist', address: '400 N Lake Shore Dr, Chicago, IL', phone: '(312) 555-0190', email: 'records@lakeview-ortho.example' };
  const ev: TimelineEvent[] = [
    { id: 'e1', category: 'milestone', title: 'Case created', date: at(2), status: 'Completed', source: PRIMARY_PRACTICE.name, passesFilter: true, custom: [{ label: 'Referred by', value: p.firm }], updates: [] },
    { id: 'e2', category: 'appointment', title: 'New patient visit', date: at(4), status: 'Completed', facility: fac, source: PRIMARY_PRACTICE.name, cost: 650, bills: { received: true, files: ['bill_new_patient.pdf'] }, records: { received: true, files: ['visit_note_initial.pdf'] }, passesFilter: true,
      updates: [{ id: 'u1', author: 'Leah Ortiz', at: at(4, 15), body: 'Intake complete. Patient reports neck pain 7/10.', replies: [{ id: 'u1r1', author: 'Dr. Priya Raman', at: at(5, 9), body: 'Thanks. Ordering MRI of the cervical spine.' }] }] },
    { id: 'e3', category: 'imaging', title: 'MRI cervical spine', date: at(11), status: 'Completed', facility: { ...fac, name: 'Midtown Imaging Center', provider: 'Dr. Osei' }, source: PRIMARY_PRACTICE.name, cost: 1850, bills: { received: false, files: [] }, records: { received: true, files: ['mri_report_c_spine.pdf', 'mri_images.zip'] }, passesFilter: true, custom: [{ label: 'Findings', value: 'C5-C6 disc protrusion' }, { label: 'Signed report', value: 'mri_signed.pdf', file: true }], updates: [] },
    { id: 'e4', category: 'physical_therapy', title: 'Physical therapy (6 sessions)', date: at(18), status: 'Completed', facility: fac, source: PRIMARY_PRACTICE.name, cost: 1320, bills: { received: true, files: ['pt_bill_batch1.pdf'] }, records: { received: false, files: [] }, passesFilter: true, updates: [{ id: 'u2', author: 'Leah Ortiz', at: at(19, 11), body: 'Records for PT batch requested from therapist.', replies: [] }] },
    { id: 'e5', category: 'billing', title: 'Bills sent to attorney', date: at(26), status: 'Completed', source: PRIMARY_PRACTICE.name, cost: 0, bills: { received: true, files: ['bills_packet_1.pdf'] }, passesFilter: true, updates: [] },
    { id: 'e6', category: 'document', title: 'Records request from law firm', date: at(31), status: 'Pending', source: PRIMARY_PRACTICE.name, records: { received: false, files: [] }, passesFilter: false, updates: [] },
    { id: 'e7', category: 'appointment', title: 'Injection – epidural', date: at(38), status: 'Completed', facility: fac, source: PRIMARY_PRACTICE.name, cost: 2400, bills: { received: false, files: [] }, records: { received: true, files: ['procedure_note.pdf'] }, passesFilter: true, updates: [] },
    { id: 'e8', category: 'note', title: 'Note: patient moved', date: at(44), status: 'Completed', source: PRIMARY_PRACTICE.name, passesFilter: true, custom: [{ label: 'Note', value: 'New address on file; update the attorney.' }], updates: [] },
    { id: 'e9', category: 'appointment', title: 'Follow-up visit', date: at(52), status: n % 2 ? 'Cancelled' : 'Scheduled', facility: fac, source: PRIMARY_PRACTICE.name, cost: 0, passesFilter: true, updates: [] },
    { id: 'e10', category: 'appointment', title: 'MRI review', date: at(60), status: 'Scheduled', facility: fac, source: PRIMARY_PRACTICE.name, passesFilter: true, updates: [] },
  ];
  if (includeCross) {
    ev.push(
      { id: 'x1', category: 'appointment', title: 'Orthopedic consult', date: at(15), status: 'Completed', facility: fac2, source: OTHER_PRACTICE.name, cost: 900, bills: { received: true, files: ['ortho_consult_bill.pdf'] }, records: { received: true, files: ['ortho_consult_note.pdf'] }, passesFilter: true, updates: [] },
      { id: 'x2', category: 'imaging', title: 'X-ray lumbar spine', date: at(33), status: 'Received', facility: fac2, source: OTHER_PRACTICE.name, cost: 420, records: { received: true, files: ['xray_lumbar.pdf'] }, passesFilter: true, updates: [] },
    );
  }
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------------- Updates (Monday item updates) ---------------- */

export const MENTION_USERS = [
  { id: 'm1', name: 'Leah Ortiz', role: 'Front desk' },
  { id: 'm2', name: 'Dr. Priya Raman', role: 'Practice admin' },
  { id: 'm3', name: 'Dr. Sam Whitfield', role: 'Provider' },
  { id: 'm4', name: 'Daniel Mercer', role: 'Attorney' },
  { id: 'm5', name: 'Nina Brooks', role: 'Paralegal' },
  { id: 'm6', name: 'Grace Kim', role: 'Company admin' },
  { id: 'm7', name: 'Marcus Patel', role: 'Billing' },
];

export interface PUpdate { id: string; author: string; role: string; at: string; body: string; source: string; replies: { id: string; author: string; at: string; body: string }[] }

export function updatesFor(patientId: string, role: PreviewRole, includeCross: boolean): PUpdate[] {
  const p = patientById(patientId);
  const me = ROLE_PERSON[role].name;
  const list: PUpdate[] = [
    { id: 'pu1', author: 'Leah Ortiz', role: 'Front desk', at: '2026-12-01T15:42:00.000Z', body: `@${me} the MRI report for ${p.name} is in. Bills for the last two visits go out Friday.`, source: PRIMARY_PRACTICE.name,
      replies: [{ id: 'pr1', author: 'Marcus Patel', at: '2026-12-01T16:05:00.000Z', body: 'Bills packet is ready, sending with the weekly batch.' }] },
    { id: 'pu2', author: 'Daniel Mercer', role: 'Attorney', at: '2026-11-29T18:10:00.000Z', body: 'Policy limits confirmed at the insurer. Please hold the reduction request until treatment is complete.', source: PRIMARY_PRACTICE.name, replies: [] },
    { id: 'pu3', author: 'Dr. Priya Raman', role: 'Practice admin', at: '2026-11-24T13:20:00.000Z', body: '@Leah Ortiz please schedule the MRI review for early December.\nPatient prefers mornings.', source: PRIMARY_PRACTICE.name,
      replies: [{ id: 'pr2', author: 'Leah Ortiz', at: '2026-11-24T14:02:00.000Z', body: 'Booked for Dec 3 at 9:00.' }, { id: 'pr3', author: 'Dr. Priya Raman', at: '2026-11-24T14:30:00.000Z', body: 'Perfect, thank you.' }] },
    { id: 'pu4', author: 'Marcus Patel', role: 'Billing', at: '2026-11-18T09:45:00.000Z', body: `Funding received for batch 2026-007. @${me} FYI.`, source: PRIMARY_PRACTICE.name, replies: [] },
  ];
  if (includeCross) {
    list.push({ id: 'cross_pu5', author: 'Front desk', role: 'Staff', at: '2026-11-27T11:00:00.000Z', body: 'Orthopedic consult notes uploaded. Follow-up in 4 weeks.', source: OTHER_PRACTICE.name, replies: [] });
  }
  return list.sort((a, b) => b.at.localeCompare(a.at));
}

/* ---------------- Submit case ---------------- */

export const SUBMIT_TARGETS = [
  { clientId: 'c1', clientName: 'Northside Spine & Pain' },
  { clientId: 'c2', clientName: 'Lakeview Orthopedics' },
  { clientId: 'c3', clientName: 'Harbor Pain Clinic' },
];
export const REFERRAL_TYPES: Record<string, { label: string; options: string[] }> = {
  c1: { label: 'Injury type', options: ['Auto accident', 'Slip and fall', 'Workplace injury', 'Truck accident', 'Pedestrian', 'Other'] },
  c2: { label: 'Referral type', options: ['Orthopedic consult', 'Imaging only', 'Surgery evaluation', 'Physical therapy'] },
  c3: { label: 'Case type', options: ['Personal injury', 'Workers comp', 'Premises liability'] },
};
export const PHONE_REGIONS = [
  { code: 'US', label: 'United States +1' },
  { code: 'CA', label: 'Canada +1' },
  { code: 'MX', label: 'Mexico +52' },
  { code: 'GB', label: 'United Kingdom +44' },
  { code: 'PK', label: 'Pakistan +92' },
];
export const RELATION_CONTACTS = [
  { id: 'rc1', name: 'Ruth Abara', type: 'Attorney', email: 'ruth@harbor-legal.example' },
  { id: 'rc2', name: 'Kevin Lowe', type: 'Attorney', email: 'kevin@itolowe.example' },
  { id: 'rc3', name: 'Sofia Grant', type: 'Case manager', email: 'sofia@grantlaw.example' },
  { id: 'rc4', name: 'Paul Ito', type: 'Attorney', email: 'paul@itolowe.example' },
  { id: 'rc5', name: 'Nina Brooks', type: 'Paralegal', email: 'nina@harbor-legal.example' },
];
export const EXISTING_PATIENT_NAMES = new Set(PATIENT_NAMES.map(x => x.toLowerCase()));

/* ---------------- Intake ---------------- */

export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'pt', name: 'Portuguese', native: 'Português' },
  { code: 'zh', name: 'Chinese', native: '中文' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'tl', name: 'Tagalog', native: 'Tagalog' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'pl', name: 'Polish', native: 'Polski' },
];

export type QType = 'text' | 'textarea' | 'date' | 'number' | 'radio' | 'checkbox' | 'scale' | 'body_selector' | 'email' | 'phone' | 'signature';
export interface IntakeQuestion { id: string; type: QType; label: string; description?: string; required?: boolean; placeholder?: string; options?: string[]; min?: number; max?: number; minLabel?: string; maxLabel?: string }
export interface IntakePage { id: string; title: string; description: string; icon: 'user' | 'activity' | 'bone' | 'heart' | 'stethoscope' | 'shield'; questions: IntakeQuestion[]; info?: string }

export const INTAKE_PAGES: IntakePage[] = [
  { id: 'about', title: 'About you', description: 'Tell us how to reach you.', icon: 'user', questions: [
    { id: 'firstName', type: 'text', label: 'First name', required: true },
    { id: 'lastName', type: 'text', label: 'Last name', required: true },
    { id: 'dob', type: 'date', label: 'Date of birth', required: true },
    { id: 'phone', type: 'phone', label: 'Mobile phone', required: true, placeholder: '(555) 123-4567' },
    { id: 'email', type: 'email', label: 'Email', placeholder: 'you@example.com' },
    { id: 'contactPref', type: 'radio', label: 'Best way to contact you', options: ['Text message', 'Phone call', 'Email'], required: true },
  ] },
  { id: 'injury', title: 'Your injury', description: 'What happened and where it hurts.', icon: 'activity', questions: [
    { id: 'doi', type: 'date', label: 'Date of the accident', required: true },
    { id: 'how', type: 'radio', label: 'How were you injured?', options: ['Car accident', 'Fall', 'At work', 'Other'], required: true },
    { id: 'describe', type: 'textarea', label: 'Describe what happened', description: 'A few sentences is enough.', placeholder: 'I was stopped at a light when…' },
    { id: 'body', type: 'body_selector', label: 'Where do you feel pain?', description: 'Tap each area that hurts. Switch to the back view for your back.', required: true },
  ] },
  { id: 'pain', title: 'Pain and symptoms', description: 'Help your provider understand how you feel today.', icon: 'heart', questions: [
    { id: 'painLevel', type: 'scale', label: 'Pain level today', min: 0, max: 10, minLabel: 'No pain', maxLabel: 'Worst pain', required: true },
    { id: 'symptoms', type: 'checkbox', label: 'Symptoms you have', options: ['Headaches', 'Numbness or tingling', 'Dizziness', 'Trouble sleeping', 'Stiffness', 'Weakness'] },
    { id: 'missedWork', type: 'number', label: 'Days of work missed', placeholder: '0' },
  ] },
  { id: 'history', title: 'Medical history', description: 'Anything that helps us treat you safely.', icon: 'stethoscope', questions: [
    { id: 'conditions', type: 'checkbox', label: 'Conditions', options: ['Diabetes', 'High blood pressure', 'Heart condition', 'Arthritis', 'None of these'] },
    { id: 'medications', type: 'textarea', label: 'Medications you take', placeholder: 'Name and dose' },
    { id: 'prior', type: 'radio', label: 'Have you injured this area before?', options: ['Yes', 'No', 'Not sure'], required: true },
  ] },
  { id: 'consent', title: 'Consent', description: 'Please read and sign.', icon: 'shield', info: 'By signing you allow Northside Spine & Pain to treat you and to share your medical records and bills with your attorney for your injury case. You can withdraw this consent in writing at any time.', questions: [
    { id: 'agree', type: 'checkbox', label: 'Agreement', options: ['I have read and agree to the consent above'], required: true },
    { id: 'signature', type: 'signature', label: 'Your signature', required: true },
  ] },
];

export const BODY_PARTS: { id: string; label: string; view: 'front' | 'back' }[] = [
  { id: 'head', label: 'Head', view: 'front' }, { id: 'neck', label: 'Neck', view: 'front' }, { id: 'chest', label: 'Chest', view: 'front' },
  { id: 'abdomen', label: 'Abdomen', view: 'front' }, { id: 'l-shoulder', label: 'Left shoulder', view: 'front' }, { id: 'r-shoulder', label: 'Right shoulder', view: 'front' },
  { id: 'l-arm', label: 'Left arm', view: 'front' }, { id: 'r-arm', label: 'Right arm', view: 'front' }, { id: 'l-hand', label: 'Left hand', view: 'front' },
  { id: 'r-hand', label: 'Right hand', view: 'front' }, { id: 'hips', label: 'Hips', view: 'front' }, { id: 'l-knee', label: 'Left knee', view: 'front' },
  { id: 'r-knee', label: 'Right knee', view: 'front' }, { id: 'l-foot', label: 'Left foot', view: 'front' }, { id: 'r-foot', label: 'Right foot', view: 'front' },
  { id: 'b-head', label: 'Back of head', view: 'back' }, { id: 'b-neck', label: 'Back of neck', view: 'back' }, { id: 'upper-back', label: 'Upper back', view: 'back' },
  { id: 'lower-back', label: 'Lower back', view: 'back' }, { id: 'b-l-shoulder', label: 'Left shoulder blade', view: 'back' }, { id: 'b-r-shoulder', label: 'Right shoulder blade', view: 'back' },
  { id: 'glutes', label: 'Buttocks', view: 'back' }, { id: 'l-ham', label: 'Left hamstring', view: 'back' }, { id: 'r-ham', label: 'Right hamstring', view: 'back' },
  { id: 'l-calf', label: 'Left calf', view: 'back' }, { id: 'r-calf', label: 'Right calf', view: 'back' },
];

/** Manual Spanish translations; other languages fall back to English with an "automatic translation" note. */
export const ES: Record<string, string> = {
  'About you': 'Sobre usted', 'Tell us how to reach you.': 'Díganos cómo comunicarnos con usted.',
  'First name': 'Nombre', 'Last name': 'Apellido', 'Date of birth': 'Fecha de nacimiento', 'Mobile phone': 'Teléfono móvil', Email: 'Correo electrónico',
  'Best way to contact you': 'La mejor forma de contactarle', 'Text message': 'Mensaje de texto', 'Phone call': 'Llamada',
  'Your injury': 'Su lesión', 'What happened and where it hurts.': 'Qué pasó y dónde le duele.', 'Date of the accident': 'Fecha del accidente',
  'How were you injured?': '¿Cómo se lesionó?', 'Car accident': 'Accidente de auto', Fall: 'Caída', 'At work': 'En el trabajo', Other: 'Otro',
  'Describe what happened': 'Describa lo que pasó', 'A few sentences is enough.': 'Unas pocas frases son suficientes.',
  'Where do you feel pain?': '¿Dónde siente dolor?', 'Tap each area that hurts. Switch to the back view for your back.': 'Toque cada zona que le duele. Cambie a la vista trasera para su espalda.',
  'Pain and symptoms': 'Dolor y síntomas', 'Help your provider understand how you feel today.': 'Ayude a su proveedor a entender cómo se siente hoy.',
  'Pain level today': 'Nivel de dolor hoy', 'No pain': 'Sin dolor', 'Worst pain': 'Peor dolor', 'Symptoms you have': 'Síntomas que tiene',
  Headaches: 'Dolores de cabeza', 'Numbness or tingling': 'Entumecimiento u hormigueo', Dizziness: 'Mareos', 'Trouble sleeping': 'Problemas para dormir', Stiffness: 'Rigidez', Weakness: 'Debilidad',
  'Days of work missed': 'Días de trabajo perdidos', 'Medical history': 'Historial médico', 'Anything that helps us treat you safely.': 'Todo lo que nos ayude a tratarle con seguridad.',
  Conditions: 'Condiciones', Diabetes: 'Diabetes', 'High blood pressure': 'Presión alta', 'Heart condition': 'Condición cardíaca', Arthritis: 'Artritis', 'None of these': 'Ninguna',
  'Medications you take': 'Medicamentos que toma', 'Have you injured this area before?': '¿Se ha lesionado esta zona antes?', Yes: 'Sí', No: 'No', 'Not sure': 'No estoy seguro',
  Consent: 'Consentimiento', 'Please read and sign.': 'Por favor lea y firme.', Agreement: 'Acuerdo', 'I have read and agree to the consent above': 'He leído y acepto el consentimiento anterior',
  'Your signature': 'Su firma', Back: 'Atrás', Next: 'Siguiente', 'Submit form': 'Enviar formulario', Review: 'Revisar', 'Review your answers': 'Revise sus respuestas',
  'Step': 'Paso', of: 'de', 'This field is required': 'Este campo es obligatorio', 'Please fill in all required fields before proceeding.': 'Complete todos los campos obligatorios antes de continuar.',
  'Your information is secure and protected': 'Su información está segura y protegida', 'Thank you!': '¡Gracias!', 'New patient intake': 'Admisión de paciente nuevo',
  Front: 'Frente', 'Back view': 'Espalda', 'Selected areas': 'Zonas seleccionadas', Edit: 'Editar', Clear: 'Borrar',
  "You're almost done. Check your answers, then submit.": 'Ya casi termina. Revise sus respuestas y luego envíe.',
  'Your intake form has been submitted. Your medical provider will review your information shortly.': 'Su formulario fue enviado. Su proveedor médico revisará su información pronto.',
};
