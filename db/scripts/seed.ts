// Fills every table with DUMMY data that hangs together (ids point at rows that exist).
// Nothing here comes from Firebase. Safe to re-run: it empties the tables first.
//   npm run db:seed              (PGlite, or DATABASE_URL if set)
// Every login in this data uses the demo password documented in db/README.md.
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import bcrypt from 'bcryptjs';
import { faker } from '@faker-js/faker';
import { connect, type Db } from './db.ts';

faker.seed(20261203);
const DEMO_PASSWORD = 'CaseMovers-Demo-2026!';
const NOW = new Date('2026-12-03T12:00:00Z');

// ---------- helpers -----------------------------------------------------------------------------
const pick = <T>(a: readonly T[]) => a[faker.number.int({ min: 0, max: a.length - 1 })];
const some = <T>(a: readonly T[], min = 1, max = a.length) => faker.helpers.arrayElements(a as T[], { min, max });
const hex = (n: number) => crypto.randomBytes(n).toString('hex');
const daysAgo = (d: number, h = 0) => new Date(NOW.getTime() - d * 86_400_000 - h * 3_600_000);
const recent = (maxDays = 90) => faker.date.between({ from: daysAgo(maxDays), to: NOW });
const ms = (d: Date) => d.getTime();
const ip = () => faker.internet.ipv4();
const ua = () => pick([
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
]);
const bizId = (p: string, d = recent(365)) => `${p}-${ms(d)}-${hex(4)}`;
const logId = (d: Date) => `LOG-${ms(d)}-${hex(3)}`;
const autoId = () => faker.string.alphanumeric(20);
const phone = () => `+1${faker.string.numeric(10)}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const add = (table: string, row: Row) => { (tables[table] ??= []).push(row); return row; };

const PASSWORD_BCRYPT = bcrypt.hashSync(DEMO_PASSWORD, 10);
const PASSWORD_SCRYPT = crypto.scryptSync(DEMO_PASSWORD, 'casemovers-admin-salt-v1', 64).toString('hex');

// ---------- Monday boards used by the dashboard configs ---------------------------------------
const BOARDS = [
  { boardId: '7100000001', boardName: 'Patients', boardSlug: 'patients', cols: ['name', 'status', 'date4', 'text_dob', 'person', 'phone', 'link_attorney'] },
  { boardId: '7100000002', boardName: 'Appointments', boardSlug: 'appointments', cols: ['name', 'status', 'date', 'provider', 'location', 'numbers_charge', 'person'] },
  { boardId: '7100000003', boardName: 'Billing', boardSlug: 'billing', cols: ['name', 'status', 'numbers_billed', 'numbers_paid', 'numbers_balance', 'file_bills', 'person'] },
  { boardId: '7100000004', boardName: 'Funding batches', boardSlug: 'funding-batches', cols: ['name', 'status', 'numbers_amount', 'date_funded', 'subitems'] },
  { boardId: '7100000005', boardName: 'Records requests', boardSlug: 'records-requests', cols: ['name', 'status', 'date_requested', 'file_records', 'person'] },
];
// Row filter (portal type match_user_email) only for outside viewers: attorneys, external users, company admins.
const boardConfig = (b: typeof BOARDS[number], clientId: string, clientName: string, primary = false, filtered = false) => ({
  boardId: b.boardId, boardName: b.boardName, boardSlug: b.boardSlug, boardLabel: b.boardName,
  enabled: true, showInSidebar: true, isPrimaryBoard: primary,
  // 'person' (case team emails) only drives the row filter; it is not shown.
  visibleColumns: b.cols.filter(c => c !== 'person'), editableColumns: b.cols.slice(1, 3), searchableColumns: b.cols.slice(0, 2),
  sumColumns: b.cols.filter(c => c.startsWith('numbers')), fileColumns: b.cols.filter(c => c.startsWith('file')),
  columnLabels: Object.fromEntries(b.cols.map(c => [c, c.replace(/^(numbers|text|date|file|link)_?/, '').replace(/_/g, ' ') || c])),
  exportConfig: { enabled: true, formats: ['csv', 'xlsx'], excludedColumns: [] },
  ...(filtered ? { filterConfig: { filterType: 'match_user_email', filterColumnId: 'person' } } : {}),
  clientId, clientName,
});
const widgets = () => ({
  enabled: true,
  widgets: [
    { id: `w_${hex(3)}`, title: 'Active patients', type: 'count', boardSlug: 'patients', sourceColumnId: 'status', aggregation: 'count', size: 'sm', icon: 'users', color: 'blue', order: 0, layout: { x: 0, y: 0, w: 3, h: 2 } },
    { id: `w_${hex(3)}`, title: 'Outstanding balance', type: 'count', boardSlug: 'billing', aggregateColumnId: 'numbers_balance', aggregation: 'sum', valueFormat: 'currency', size: 'sm', icon: 'dollar', color: 'amber', order: 1, layout: { x: 3, y: 0, w: 3, h: 2 } },
    { id: `w_${hex(3)}`, title: 'Appointments by status', type: 'pie_chart', boardSlug: 'appointments', sourceColumnId: 'status', size: 'md', order: 2, layout: { x: 6, y: 0, w: 6, h: 4 } },
    { id: `w_${hex(3)}`, title: 'Upcoming appointments', type: 'list', boardSlug: 'appointments', displayColumns: ['name', 'date', 'provider'], maxItems: 8, patientLinkColumnId: 'name', size: 'lg', order: 3, layout: { x: 0, y: 4, w: 12, h: 5 } },
  ],
});
const dashboardBody = (clientId: string, clientName: string, boards = BOARDS, filtered = false) => ({
  boards: boards.map((b, i) => boardConfig(b, clientId, clientName, i === 0, filtered)),
  updatesConfig: { enabled: true, visibilityMode: 'all', allowedTags: [] },
  timelineConfig: { enabled: true, showCaseCreated: true, showNotes: true, boardsConfig: boards.map(b => ({ boardId: b.boardId, boardSlug: b.boardSlug, boardName: b.boardName, includeInTimeline: true })) },
  overviewConfig: { enabled: true, sections: [
    { id: 'sec_case', title: 'Case', icon: 'briefcase', color: 'blue', columns: ['7100000001:status', '7100000001:date4'], order: 0 },
    { id: 'sec_money', title: 'Billing', icon: 'dollar', color: 'amber', columns: ['7100000003:numbers_billed', '7100000003:numbers_paid', '7100000003:numbers_balance'], order: 1 },
  ] },
  widgetsConfig: widgets(),
});

// ---------- practices (clients) ----------------------------------------------------------------
const PRACTICES = [
  { name: 'Northside Spine & Pain', city: 'Atlanta, GA', domain: 'northside-spine.example', status: 'active' },
  { name: 'Lakeview Orthopedics', city: 'Chicago, IL', domain: 'lakeview-ortho.example', status: 'active' },
  { name: 'Harbor Pain Clinic', city: 'Tampa, FL', domain: 'harbor-pain.example', status: 'active' },
  { name: 'Summit Chiropractic', city: 'Denver, CO', domain: 'summit-chiro.example', status: 'invited' },
  { name: 'Riverbend Physical Therapy', city: 'Austin, TX', domain: 'riverbend-pt.example', status: 'inactive' },
];
const clients = PRACTICES.map((p, i) => {
  const id = autoId();
  const created = daysAgo(400 - i * 60);
  return add('clients', {
    id, client_id: bizId('CLIENT', created), name: p.name, type: 'Medical Practice',
    email: `admin@${p.domain}`, phone: phone(), website: `https://${p.domain}`, emr: pick(['Athenahealth (Athena)', 'eClinicalWorks (eCW)', 'Kareo / Tebra', 'ModMed (Modernizing Medicine)']),
    specialties: some(['Spine Surgery', 'Pain Management', 'Orthopedics', 'Physical Therapy', 'Chiropractic', 'Imaging / Radiology'], 1, 3),
    address: `${faker.location.streetAddress()}, ${p.city}`, status: p.status, primary_user_id: faker.string.alphanumeric(28),
    invited_by: 'morgan@casemovers.example', created_at: created, updated_at: recent(30),
    email_sent_at: created, first_login_at: p.status === 'invited' ? null : daysAgo(390 - i * 60), last_login: p.status === 'active' ? recent(5) : null,
    last_access_at: recent(5), last_portal_access_at: recent(5), last_extension_access_at: recent(10), login_count: faker.number.int({ min: 5, max: 900 }),
    deactivated_at: p.status === 'inactive' ? daysAgo(20) : null, deactivated_by: p.status === 'inactive' ? 'morgan@casemovers.example' : null,
    temporary_password: p.status === 'invited' ? PASSWORD_BCRYPT : null, password_expires_at: p.status === 'invited' ? daysAgo(-3) : null,
    token_expires_at: p.status === 'invited' ? daysAgo(-3) : null, invitation_token: p.status === 'invited' ? hex(32) : null,
    must_change_password: p.status === 'invited', password_hash: p.status === 'invited' ? null : PASSWORD_BCRYPT, password_history: [PASSWORD_BCRYPT],
    last_password_change: daysAgo(60), password_changed_at: daysAgo(60),
    mfa_enabled: i < 2, mfa_phone: i < 2 ? phone() : null, mfa_updated_at: i < 2 ? daysAgo(100) : null, mfa_updated_by: i < 2 ? 'morgan@casemovers.example' : null,
    intake_sms_enabled: i !== 2,
    permissions: { viewPatients: true, editPatients: true, viewReports: true, manageUsers: true, configureIntegrations: i === 0 },
    monday_config: p.status === 'invited' ? null : {
      apiKey: `enc:v1:${hex(48)}`, lastUpdated: daysAgo(80), updatedBy: 'morgan@casemovers.example',
      selectedBoards: BOARDS.map(b => ({ boardId: b.boardId, boardName: b.boardName, boardSlug: b.boardSlug, workspace: 'Main', itemsCount: faker.number.int({ min: 40, max: 900 }), purposes: [b.boardSlug], primaryPurpose: b.boardSlug, isActive: true })),
      boards: {}, fieldMappings: { patientName: 'name', status: 'status', dateOfInjury: 'date4' },
      customFields: [{ id: `cf_${hex(3)}`, name: 'Referral source', key: 'referralSource', category: 'case', dataType: 'text', description: '', required: false, createdAt: daysAgo(70), createdBy: 'morgan@casemovers.example' }],
      oauthApps: [],
    },
    dashboard_configs: ([['medical_practice', null], ['internal_user', 'provider'], ['internal_user', 'non-provider'], ['external_user', 'non-provider'], ['external_user', 'provider'], ['attorney', null], ['company_admin', null]] as const).map(([role, subRole]) => ({
      id: `dash_${ms(created)}_${hex(3)}`, name: `${role.replace('_', ' ')}${subRole ? ` (${subRole})` : ''} dashboard`, description: '', userRole: role,
      subRole, customSubRole: null, isActive: true,
      createdAt: created, updatedAt: recent(40), createdBy: 'morgan@casemovers.example', updatedBy: 'morgan@casemovers.example',
      ...dashboardBody(id, p.name,
        role === 'attorney' ? BOARDS.slice(0, 3) : role === 'internal_user' && subRole === 'non-provider' ? [BOARDS[0], BOARDS[1], BOARDS[4]] : role === 'external_user' || role === 'company_admin' ? [BOARDS[0], BOARDS[1], BOARDS[2], BOARDS[4]] : BOARDS,
        role === 'attorney' || role === 'external_user' || role === 'company_admin'),
    })),
    custom_dashboard_config: null, submit_case_form_config: null,
    practice_name: p.name,
  });
});
const activeClients = clients.filter(c => c.status === 'active');

add('medical_practices', { id: clients[0].id, practice_name: clients[0].name, name: clients[0].name });
add('monday_configurations', { id: autoId(), selected_boards: BOARDS.slice(0, 2).map(b => ({ id: b.boardId })) });

// ---------- admins ------------------------------------------------------------------------------
const ADMINS = [
  { name: 'Morgan Hale', email: 'morgan@casemovers.example', role: 'super_admin', perms: ['all'] },
  { name: 'Jordan Pike', email: 'jordan@casemovers.example', role: 'admin', perms: ['dashboard', 'users', 'clients', 'custom_dashboards', 'custom_reports', 'activity_logs'] },
  { name: 'Casey Lin', email: 'casey@casemovers.example', role: 'admin', perms: ['dashboard', 'intake_forms', 'submit_case', 'extension_configs'] },
  { name: 'Riley Shaw', email: 'riley@casemovers.example', role: 'admin', perms: ['dashboard', 'activity_logs'], inactive: true },
];
const admins = ADMINS.map((a, i) => add('admins', {
  id: a.email, email: a.email, display_name: a.name, role: a.role, password_hash: PASSWORD_SCRYPT, is_active: !a.inactive,
  permissions: a.perms, created_by: i ? 'morgan@casemovers.example' : 'system', created_at: daysAgo(500 - i * 30), updated_at: recent(30),
  last_login_at: recent(7), last_access_at: recent(2), login_count: faker.number.int({ min: 10, max: 800 }),
  mfa_enabled: i < 2, mfa_phone: i < 2 ? phone() : null, mfa_updated_at: i < 2 ? daysAgo(200) : null,
}));

// ---------- external companies --------------------------------------------------------------
const COMPANIES = [
  { name: 'Harbor Legal Group', type: 'law_firm', domain: 'harbor-legal.example', clients: [0, 2] },
  { name: 'Mercer & Associates', type: 'law_firm', domain: 'mercer-law.example', clients: [0, 1] },
  { name: 'Bridgeway Funding', type: 'other', domain: 'bridgeway-funding.example', clients: [1] },
  { name: 'Atlas Case Management', type: 'other', domain: 'atlas-cm.example', clients: [0] },
  { name: 'Ito & Lowe LLP', type: 'law_firm', domain: 'itolowe.example', clients: [2] },
  { name: 'Granite Insurance', type: 'insurance', domain: 'granite-ins.example', clients: [1], revoked: true },
];
const companies = COMPANIES.map((c, i) => {
  const created = daysAgo(300 - i * 25);
  const adminName = faker.person.fullName();
  const linked = c.clients.map(ci => clients[ci]);
  return add('external_companies', {
    id: autoId(), company_id: bizId('EXTCO', created), client_id: linked[0].id,
    clients: linked.map(l => ({ clientId: l.id, clientName: l.name, assignedAt: created })),
    company_name: c.name, company_domain: c.domain, company_type: c.type,
    admin_name: adminName, admin_email: `${slug(adminName.split(' ')[0])}@${c.domain}`, admin_phone: phone(), admin_user_id: faker.string.alphanumeric(28),
    status: c.revoked ? 'revoked' : 'active', access_level: 'company_wide', mfa_enabled: i === 0, mfa_phone: i === 0 ? phone() : null,
    invitation_token: null, token_expires_at: null, password_expires_at: null, temporary_password: null, must_change_password: false,
    invited_by: 'morgan@casemovers.example', invited_by_user_id: admins[0].id, created_at: created, updated_at: recent(20),
    activated_at: daysAgo(290 - i * 25), suspended_at: null, suspended_by: null,
    revoked_at: c.revoked ? daysAgo(15) : null, revoked_by: c.revoked ? 'morgan@casemovers.example' : null,
    total_users: 0, active_users: 0, last_activity_at: recent(10), email_sent_at: created,
    monday_item_id: faker.string.numeric(10), monday_board_id: '7100000099', case_movers_portal_id: `CMP-${hex(6).toUpperCase()}`,
    custom_dashboard_config: c.type === 'law_firm' && i !== 1 ? { enabled: true, templateId: 'lawFirm', companyDocId: null, boards: [] } : null,
    widget_layout: null,
    submit_case_config: { enabled: c.type === 'law_firm', allowedClientIds: linked.map(l => l.id), defaultClientId: linked[0].id, userSelectable: linked.length > 1 },
    submit_case_page_enabled: c.type === 'law_firm',
    submit_case_form_config_by_client: c.type === 'law_firm' ? Object.fromEntries(linked.map(l => [l.id, {
      enabled: true, nameTemplate: '{patientName} – {dateOfInjury}',
      fields: [
        { columnId: 'name', label: 'Patient name', type: 'text', options: [], order: 0, visible: true, required: true, autofill: { source: 'none', value: '' } },
        { columnId: 'date4', label: 'Date of injury', type: 'date', options: [], order: 1, visible: true, required: true, autofill: { source: 'none', value: '' } },
        { columnId: 'status', label: 'Status', type: 'status', options: ['New referral'], order: 2, visible: false, required: false, autofill: { source: 'statusDefault', value: 'New referral' } },
      ],
      updatedAt: recent(60), updatedBy: 'morgan@casemovers.example',
    }])) : null,
  });
});
for (const co of companies) (co.custom_dashboard_config as Row | null) && ((co.custom_dashboard_config as Row).companyDocId = co.id);

// ---------- portal users ------------------------------------------------------------------------
const personFor = (domain: string) => {
  const first = faker.person.firstName(); const last = faker.person.lastName();
  return { name: `${first} ${last}`, email: `${slug(first)}.${slug(last)}@${domain}` };
};
const statusMix = () => faker.helpers.weightedArrayElement([{ weight: 8, value: 'active' }, { weight: 1, value: 'pending' }, { weight: 1, value: 'revoked' }]);
const userCommon = (status: string, created: Date) => ({
  status, password_hash: status === 'pending' ? null : PASSWORD_BCRYPT,
  temporary_password: status === 'pending' ? PASSWORD_BCRYPT : null, password_expires_at: status === 'pending' ? daysAgo(-2) : null,
  password_changed_at: status === 'pending' ? null : daysAgo(faker.number.int({ min: 1, max: 80 })),
  password_history: status === 'pending' ? [] : [PASSWORD_BCRYPT], must_change_password: status === 'pending',
  invitation_token: status === 'pending' ? hex(32) : null, token_expires_at: status === 'pending' ? daysAgo(-2) : null,
  email_sent_at: created, mfa_enabled: faker.datatype.boolean(0.3), mfa_phone: null,
  first_login_at: status === 'pending' ? null : new Date(created.getTime() + 86_400_000), last_access_at: status === 'active' ? recent(14) : null,
  last_portal_access_at: status === 'active' ? recent(14) : null, login_count: status === 'pending' ? 0 : faker.number.int({ min: 1, max: 400 }),
  documents_accessed: faker.number.int({ min: 0, max: 250 }), activity_log: [],
  revoked_at: status === 'revoked' ? recent(40) : null, revoked_by: status === 'revoked' ? 'morgan@casemovers.example' : null,
  created_at: created, updated_at: recent(30),
});

const internalUsers: Row[] = [];
for (const c of clients.filter(c => c.status !== 'invited')) {
  const domain = String(c.email).split('@')[1];
  for (let i = 0; i < faker.number.int({ min: 4, max: 9 }); i++) {
    const p = personFor(domain); const created = recent(300); const status = statusMix();
    internalUsers.push(add('internal_users', {
      id: autoId(), user_id: faker.string.alphanumeric(28), internal_user_id: bizId('INT', created),
      client_id: c.id, client_name: c.name, ...p, phone: phone(), role: i % 3 === 0 ? 'provider' : 'non-provider',
      display_role: pick([null, 'Front desk', 'Billing', 'Case manager']), is_medical_practice_admin: i === 0,
      invited_by: String(c.email), invited_by_user_id: c.primary_user_id, invited_by_admin: i === 0, invited_by_practice: i !== 0,
      ...userCommon(status, created),
      extension_access: faker.datatype.boolean(0.6), extension_config_ids: [], extension_default_config_id: null,
      custom_dashboard_config: i === 1 ? { enabled: true, ...dashboardBody(c.id as string, c.name as string, BOARDS.slice(0, 2)), isIndependent: true } : null,
    }));
  }
}

const externalUsers: Row[] = [];
for (const co of companies) {
  const linked = co.clients as { clientId: string; clientName: string }[];
  const count = faker.number.int({ min: 3, max: 7 });
  for (let i = 0; i < count; i++) {
    const isAdmin = i === 0;
    const p = isAdmin ? { name: co.admin_name as string, email: co.admin_email as string } : personFor(co.company_domain as string);
    const created = recent(250); const status = co.status === 'revoked' ? 'revoked' : statusMix();
    externalUsers.push(add('external_users', {
      id: autoId(), user_id: isAdmin ? co.admin_user_id : faker.string.alphanumeric(28), external_user_id: bizId('EXT', created),
      client_id: linked[0].clientId, client_name: linked[0].clientName, clients: isAdmin ? linked : null,
      ...p, phone: phone(), role: isAdmin ? 'company_admin' : pick(['provider', 'non-provider']),
      display_role: isAdmin ? 'Company admin' : pick([null, 'Paralegal', 'Case manager', 'Funding analyst']), custom_role_label: null,
      company_id: co.company_id, company_name: co.company_name, company_domain: co.company_domain, is_company_admin: isAdmin,
      case_movers_portal_id: `CMP-${hex(6).toUpperCase()}`, monday_item_id: faker.string.numeric(10), monday_board_id: '7100000098',
      invited_by: isAdmin ? 'morgan@casemovers.example' : co.admin_email, invited_by_admin: isAdmin, invited_by_practice: false,
      ...userCommon(status, created),
    }));
  }
  co.total_users = count;
  co.active_users = externalUsers.filter(u => u.company_id === co.company_id && u.status === 'active').length;
}

const attorneys: Row[] = [];
for (const co of companies.filter(c => c.company_type === 'law_firm')) {
  const linked = co.clients as { clientId: string; clientName: string; assignedAt: Date }[];
  for (let i = 0; i < faker.number.int({ min: 2, max: 5 }); i++) {
    const p = personFor(co.company_domain as string); const created = recent(280);
    attorneys.push(add('attorneys', {
      id: autoId(), user_id: faker.string.alphanumeric(28), attorney_id: bizId('ATT', created), ...p, phone: phone(), role: 'attorney',
      cases_handled: faker.number.int({ min: 0, max: 120 }), law_firm_id: co.company_id, law_firm_name: co.company_name,
      law_firm_domain: co.company_domain, law_firm_type: 'law_firm', clients: linked, client_id: linked[0].clientId, client_name: linked[0].clientName,
      case_movers_portal_id: `CMP-${hex(6).toUpperCase()}`, monday_item_id: faker.string.numeric(10), monday_board_id: '7100000097',
      invited_by: 'morgan@casemovers.example', invited_by_admin: true, invited_by_practice: false,
      ...userCommon(statusMix(), created),
    }));
  }
}
add('users', { id: faker.string.alphanumeric(28), uid: null, email: 'legacy.user@casemovers.example', display_name: 'Legacy User', role: 'case_manager', organization: 'CaseMovers', has_2fa: false, created_at: daysAgo(700), updated_at: daysAgo(600) });
tables.users[0].uid = tables.users[0].id;

// ---------- extension configs -------------------------------------------------------------------
for (const c of activeClients) {
  for (let i = 0; i < 2; i++) {
    const cfgId = autoId();
    const json = JSON.stringify({ name: `${c.name} – ${i ? 'Billing' : 'Intake'}`, identifier: `${slug(c.name as string)}-${i}`, boards: BOARDS.slice(0, 3).map(b => b.boardId), quickReports: [] });
    const versions = faker.number.int({ min: 1, max: 4 });
    const gz = zlib.gzipSync(json, { level: 9 });
    const sha = crypto.createHash('sha256').update(json).digest('hex');
    add('extension_configs', {
      id: cfgId, client_id: c.id, name: `${i ? 'Billing' : 'Intake'} workflow`, description: '', is_active: i === 0, assigned_to_company: i === 1,
      version: versions, sha256: sha, size_bytes: json.length, compressed_bytes: gz.length, config_name: `${c.name} – ${i ? 'Billing' : 'Intake'}`,
      config_identifier: `${slug(c.name as string)}-${i}`, extension_min_version: '4.30.0', created_at: daysAgo(120), updated_at: recent(30),
      created_by: admins[0].id, updated_by: admins[0].id,
    });
    for (let v = 1; v <= versions; v++) add('extension_config_versions', {
      config_id: cfgId, id: String(v), version: v, sha256: sha, size_bytes: json.length, compressed_bytes: gz.length, gzip: gz,
      notes: v === 1 ? 'Initial upload' : '', extension_min_version: '4.30.0',
      sanitize_report: { removedSecrets: [], droppedScopedKeys: [], scrubbedFilterDefaults: 0, droppedTopLevelKeys: [], unknownTopLevelKeys: [] },
      restored_from: null, published_by: admins[0].id, published_at: daysAgo(120 - v * 20),
    });
    if (i === 0) for (const u of internalUsers.filter(u => u.client_id === c.id && u.extension_access)) {
      (u.extension_config_ids as string[]).push(cfgId); u.extension_default_config_id = cfgId;
      u.extension_last_applied_versions = { [cfgId]: versions }; u.extension_last_applied_at = recent(10); u.extension_last_seen_at = recent(3);
    }
  }
}

// ---------- intake forms, templates, reports, filters -------------------------------------------
for (const c of activeClients) add('intake_form_configs', {
  id: c.id, client_id: c.id, form_name: 'New patient intake', supported_languages: ['en', 'es'], default_language: 'en', is_default: false,
  pages: [
    { id: 'p1', order: 0, title: { en: 'About you', es: 'Sobre usted' }, questions: [
      { id: 'q1', type: 'text', order: 0, required: true, label: { en: 'Full name', es: 'Nombre completo' }, fieldKey: 'patientName' },
      { id: 'q2', type: 'date', order: 1, required: true, label: { en: 'Date of birth', es: 'Fecha de nacimiento' }, fieldKey: 'dateOfBirth' },
    ] },
    { id: 'p2', order: 1, title: { en: 'Your injury', es: 'Su lesión' }, questions: [
      { id: 'q3', type: 'body_selector', order: 0, required: true, label: { en: 'Where does it hurt?', es: '¿Dónde le duele?' }, bodyParts: ['neck', 'lower_back', 'shoulder', 'knee'] },
      { id: 'q4', type: 'scale', order: 1, required: true, label: { en: 'Pain level', es: 'Nivel de dolor' }, minValue: 0, maxValue: 10, minLabel: { en: 'None' }, maxLabel: { en: 'Worst' } },
      { id: 'q5', type: 'radio', order: 2, required: true, label: { en: 'How did it happen?', es: '¿Cómo ocurrió?' }, options: [{ id: 'o1', value: 'mva', label: { en: 'Car accident' } }, { id: 'o2', value: 'fall', label: { en: 'Slip and fall' } }, { id: 'o3', value: 'work', label: { en: 'At work' } }] },
    ] },
  ],
  created_at: daysAgo(150), updated_at: recent(40), created_by: admins[0].id, updated_by: admins[1].id,
});

add('dashboard_templates', {
  id: 'lawFirm', name: 'Law Firm Template', client_id: clients[0].id,
  custom_dashboard_config: { enabled: true, ...dashboardBody(clients[0].id as string, clients[0].name as string, BOARDS.slice(0, 3), true), customName: 'Law firm view' },
  created_at: daysAgo(200), updated_at: recent(20), updated_by: 'morgan@casemovers.example',
});

const reports: Row[] = [];
for (const c of activeClients) for (let i = 0; i < 3; i++) {
  const id = `rpt_${ms(recent(200))}_${hex(4)}`;
  const scheduled = i === 0;
  reports.push(add('custom_reports', {
    id, client_id: c.id, name: ['Weekly billing summary', 'Open records requests', 'New referrals by attorney'][i], description: '',
    data_source: 'monday', report_type: i === 2 ? 'chart' : 'table', chart_type: i === 2 ? 'bar' : null,
    selected_fields: BOARDS[[2, 4, 0][i]].cols.filter(c => c !== 'person'), field_labels: Object.fromEntries(BOARDS[[2, 4, 0][i]].cols.filter(c => c !== 'person').map(col => [col, col])), selected_board_ids: [BOARDS[[2, 4, 0][i]].boardId],
    filters: [{ field: 'status', operator: 'not_equals', value: 'Closed' }], group_by: i === 2 ? ['status'] : [], order_by: [{ field: 'name', direction: 'asc' }],
    schedule: scheduled ? { enabled: true, frequency: 'weekly', time: '08:00', timezone: 'America/New_York', recipients: [c.email], dayOfWeek: 1 } : null,
    is_active: true, created_at: daysAgo(180), updated_at: recent(30), created_by: 'jordan@casemovers.example', created_by_name: 'Jordan Pike', updated_by: 'jordan@casemovers.example', last_run: scheduled ? daysAgo(2) : null,
  }));
  for (let r = 0; r < (scheduled ? 6 : 2); r++) add('custom_report_runs', {
    report_id: id, id: `run_${hex(12)}`, report_name: reports.at(-1)!.name, client_id: c.id, trigger: scheduled ? 'scheduled' : 'manual',
    status: pick(['sent', 'sent', 'sent', 'downloaded', 'failed']), recipient_count: 1, recipients: [c.email], row_count: faker.number.int({ min: 0, max: 400 }),
    run_by: scheduled ? null : 'jordan@casemovers.example', created_at: daysAgo(r * 7 + 2),
  });
}

for (const u of [...externalUsers, ...attorneys].slice(0, 15)) add('saved_filters', {
  id: autoId(), user_id: u.id, user_email: u.email, user_role: u.attorney_id ? 'attorney' : u.role, name: pick(['My open cases', 'Needs records', 'This month']),
  board_slug: 'patients', filters: [{ id: `f_${hex(3)}`, columnId: 'status', columnName: 'Status', columnType: 'status', operator: 'is', value: 'In treatment' }],
  is_default: faker.datatype.boolean(0.3), created_at: recent(100), updated_at: recent(20),
});

// ---------- case submissions & intake tokens ----------------------------------------------------
for (let i = 0; i < 40; i++) {
  const c = pick(activeClients); const by = pick([...externalUsers, ...attorneys]); const created = recent(120);
  const status = faker.helpers.weightedArrayElement([{ weight: 8, value: 'synced' }, { weight: 1, value: 'failed' }, { weight: 1, value: 'pending' }]);
  const patient = faker.person.fullName(); const id = autoId(); const itemId = status === 'synced' ? faker.string.numeric(10) : null;
  add('case_submissions', {
    id, client_id: c.id, client_name: c.name, submitter_id: by.id, submitter_email: by.email, submitter_type: by.attorney_id ? 'attorney' : by.role,
    submitter_name: by.name, patient_name: patient, date_of_birth: faker.date.birthdate({ min: 18, max: 80, mode: 'age' }).toISOString().slice(0, 10),
    date_of_injury: recent(200).toISOString().slice(0, 10), referral_type: pick(['MVA/PI', 'Workcomp', 'PI', 'Slip and fall']),
    phone_region: '+1', phone_number: faker.string.numeric(10), address: faker.location.streetAddress({ useFullAddress: true }), patient_email: faker.internet.email({ provider: 'example.com' }),
    status, sync_attempts: status === 'pending' ? 0 : status === 'failed' ? 3 : 1, monday_item_id: itemId, monday_board_id: itemId ? BOARDS[0].boardId : null,
    monday_error: status === 'failed' ? 'Monday API timeout' : null, last_sync_attempt: status === 'pending' ? null : created, synced_at: itemId ? created : null,
    created_at: created, updated_at: created,
  });
  tables.case_submissions.at(-1)!.phone = `+1${tables.case_submissions.at(-1)!.phone_number}`;
  if (status !== 'pending') add('case_submission_logs', {
    id: autoId(), submission_id: id, action: itemId ? 'created' : 'sync_failed', client_id: c.id, submitted_by: by.email, user_role: by.role ?? 'attorney',
    user_id: by.user_id, patient_name: patient, monday_item_id: itemId, error: itemId ? null : 'Monday API timeout', success: !!itemId, timestamp: created,
  });
  if (itemId && faker.datatype.boolean(0.6)) {
    const token = hex(32); const done = faker.datatype.boolean(0.5);
    add('intake_tokens', {
      id: token, token, client_id: c.id, monday_item_id: itemId, monday_board_id: BOARDS[0].boardId,
      patient_name: `enc:v1:${hex(24)}`, patient_phone: `enc:v1:${hex(16)}`, attorney_name: `enc:v1:${hex(16)}`,
      status: done ? 'completed' : 'pending', created_at: created, expires_at: new Date(created.getTime() + 30 * 86_400_000),
      completed_at: done ? new Date(created.getTime() + 2 * 86_400_000) : null, form_data: done ? { q1: patient, q4: faker.number.int({ min: 2, max: 9 }), q5: 'mva' } : null,
      sms_sent_at: created, sms_sid: `SM${hex(16)}`,
    });
  }
}

// ---------- synced board copies, sync status/history -------------------------------------------
const CASE_STATUSES = ['New lead', 'In treatment', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold'];
const VISITS = ['New patient consult', 'Follow-up', 'Injection', 'MRI', 'Physical therapy', 'X-ray', 'Nerve study'];
const clampNow = (d: Date) => (d > NOW ? NOW : d);
const plusDays = (d: Date | string, n: number) => new Date(new Date(d).getTime() + n * 86_400_000);
const synced = (c: Row, b: typeof BOARDS[number], itemName: string, fields: Row, custom: Row, extra: Row = {}, createdAt?: Date) => {
  const item = faker.string.numeric(10);
  const created = clampNow(createdAt ?? recent(300));
  const updated = clampNow(faker.date.between({ from: created, to: NOW }));
  return add('synced_board_items', {
    board_id: b.boardId, id: `monday_${item}`, monday_item_id: item, client_id: c.id, board_name: b.boardName,
    item_name: itemName, last_synced_at: recent(3), sync_version: 1,
    monday_created_at: created.toISOString(), monday_updated_at: updated.toISOString(),
    fields, custom_fields: custom, extra,
  });
};
for (const c of activeClients) {
  const firmAttorneys = attorneys.filter(a => (a.clients as { clientId: string }[]).some(x => x.clientId === c.id));
  const providers = internalUsers.filter(u => u.client_id === c.id && u.role === 'provider').map(u => u.name as string);
  const locations = ['Main clinic', 'North office', 'Imaging center'];
  const appointmentIds: string[] = [];
  for (let i = 0; i < 30; i++) {
    const patient = faker.person.fullName();
    const doi = recent(320).toISOString().slice(0, 10);
    const att = firmAttorneys.length ? pick(firmAttorneys) : null;
    // People on the case: the attorney plus their firm's external users (company admin, paralegals).
    const team = att ? [att.email as string, ...externalUsers.filter(u => u.company_id === att.law_firm_id).map(u => u.email as string)].join(', ') : null;
    const status = pick(CASE_STATUSES);
    synced(c, BOARDS[0], patient, { patientName: patient, status, dateOfInjury: doi }, {
      text_dob: faker.date.birthdate({ min: 18, max: 80, mode: 'age' }).toISOString().slice(0, 10), phone: `(${faker.string.numeric(3)}) ${faker.string.numeric(3)}-${faker.string.numeric(4)}`,
      person: team, link_attorney: att?.name ?? null, referralSource: pick(['Attorney', 'Google', 'Walk-in', 'Physician referral']),
    }, {}, plusDays(doi, faker.number.int({ min: 1, max: 5 })));
    let lastVisit: Date | null = null;
    let charges = 0;
    for (let k = 0; k < faker.number.int({ min: 1, max: 4 }); k++) {
      const when = faker.date.between({ from: plusDays(doi, 3), to: daysAgo(-30) });
      const future = when > NOW;
      const apptStatus = future ? pick(['Scheduled', 'Scheduled', 'Checked in']) : pick(['Completed', 'Completed', 'Completed', 'No show', 'Cancelled']);
      const charge = apptStatus === 'Completed' ? faker.number.int({ min: 2, max: 30 }) * 50 : 0;
      charges += charge;
      if (apptStatus === 'Completed' && (!lastVisit || when > lastVisit)) lastVisit = when;
      const booked = new Date(Math.max(plusDays(doi, 1).getTime(), plusDays(when, -faker.number.int({ min: 1, max: 14 })).getTime()));
      const appt = synced(c, BOARDS[1], pick(VISITS), { patientName: patient, status: apptStatus },
        { date: when.toISOString().slice(0, 10), provider: providers.length ? pick(providers) : 'Dr. Whitfield', location: pick(locations), numbers_charge: charge, person: team }, {}, booked);
      if (apptStatus === 'Completed') appointmentIds.push(appt.id as string);
    }
    if (charges > 0) {
      const paid = status === 'Settled' ? charges : faker.helpers.arrayElement([0, Math.round(charges * 0.4), charges]);
      synced(c, BOARDS[2], `Bill – ${patient}`, { patientName: patient, status: paid >= charges ? 'Paid' : paid > 0 ? 'Partial' : pick(['Pending', 'Sent']) },
        { numbers_billed: charges, numbers_paid: paid, numbers_balance: charges - paid, file_bills: status === 'Bills sent' || status === 'Settled' ? [{ name: `bills_${slug(patient)}.pdf` }] : [], person: team },
        {}, plusDays(lastVisit ?? plusDays(doi, 10), faker.number.int({ min: 1, max: 14 })));
    }
    if (['Records requested', 'Bills sent', 'Settled', 'Treatment complete'].includes(status)) {
      const received = status !== 'Records requested';
      synced(c, BOARDS[4], `Records – ${patient}`, { patientName: patient, status: received ? pick(['Received', 'Sent']) : 'Requested' },
        { date_requested: clampNow(plusDays(doi, faker.number.int({ min: 7, max: 60 }))).toISOString().slice(0, 10), file_records: received ? [{ name: `records_${slug(patient)}.pdf` }] : [], person: team },
        {}, clampNow(plusDays(doi, faker.number.int({ min: 7, max: 60 }))));
    }
  }
  for (let n = 0; n < 4; n++) {
    const batchItems = faker.helpers.arrayElements(appointmentIds, { min: 3, max: Math.min(8, appointmentIds.length) });
    const funded = n > 0;
    synced(c, BOARDS[3], `Batch 2026-${String(40 + n).padStart(3, '0')}`, { status: funded ? 'Funded' : 'Pending' },
      { numbers_amount: faker.number.int({ min: 40, max: 400 }) * 100, date_funded: funded ? daysAgo(n * 30).toISOString().slice(0, 10) : null },
      { subitems: batchItems });
  }
  const started = recent(2);
  add('sync_status', {
    id: c.id, current_status: 'idle', last_sync_time: started, sync_in_progress: false,
    current_progress: { totalBoards: 5, processedBoards: 5 }, last_sync_duration: faker.number.int({ min: 4000, max: 60000 }), last_error: null,
    stats: Object.fromEntries(BOARDS.map(b => [b.boardId, (tables.synced_board_items ?? []).filter(r => r.client_id === c.id && r.board_id === b.boardId).length])),
  });
  for (let i = 0; i < 5; i++) {
    const st = daysAgo(i * 3 + 1); const dur = faker.number.int({ min: 4000, max: 60000 });
    add('sync_history', {
      id: `sync_${ms(st)}_${hex(4)}`, client_id: c.id, sync_type: i % 2 ? 'incremental' : 'full', start_time: st, end_time: new Date(st.getTime() + dur), duration: dur,
      items_processed: Object.fromEntries(BOARDS.slice(0, 3).map(b => [b.boardId, 12])),
      board_stats: BOARDS.slice(0, 3).map(b => ({ boardId: b.boardId, boardName: b.boardName, itemsProcessed: 12, itemsSynced: 12, itemsDeleted: 0, errors: [] })),
      errors: [], triggered_by: 'morgan@casemovers.example',
    });
  }
}

// ---------- boards, column definitions, updates (comments), files ------------------------------
const STATUS_LABELS: Record<string, string[]> = {
  patients: ['New lead', 'In treatment', 'Treatment complete', 'Records requested', 'Bills sent', 'Settled', 'On hold'],
  appointments: ['Scheduled', 'Checked in', 'Completed', 'No show', 'Cancelled'],
  billing: ['Pending', 'Sent', 'Partial', 'Paid'],
  'funding-batches': ['Pending', 'Funded'],
  'records-requests': ['Requested', 'Received', 'Sent'],
};
const LABEL_COLOR: Record<string, string> = {
  'New lead': '#579bfc', 'In treatment': '#00c875', 'Treatment complete': '#037f4c', 'Records requested': '#fdab3d', 'Bills sent': '#5559df', Settled: '#a25ddc', 'On hold': '#e2445c',
  Scheduled: '#579bfc', 'Checked in': '#00c875', Completed: '#037f4c', 'No show': '#e2445c', Cancelled: '#c4c4c4',
  Pending: '#fdab3d', Sent: '#579bfc', Partial: '#5559df', Paid: '#00c875', Funded: '#a25ddc', Requested: '#fdab3d', Received: '#00c875',
};
const COLUMN_DEFS: Record<string, [string, string, string, Record<string, unknown>?][]> = {
  patients: [['name', 'Patient', 'name'], ['status', 'Case status', 'status'], ['date4', 'Date of injury', 'date'], ['text_dob', 'Date of birth', 'date'], ['person', 'Assigned to', 'email'], ['phone', 'Phone', 'phone'], ['link_attorney', 'Attorney', 'text']],
  appointments: [['name', 'Visit', 'name'], ['status', 'Status', 'status'], ['date', 'Date', 'date'], ['provider', 'Provider', 'text'], ['location', 'Location', 'text'], ['numbers_charge', 'Charge', 'numbers', { unit: '$' }], ['person', 'Attorney email', 'email']],
  billing: [['name', 'Bill', 'name'], ['status', 'Status', 'status'], ['numbers_billed', 'Billed', 'numbers', { unit: '$' }], ['numbers_paid', 'Paid', 'numbers', { unit: '$' }], ['numbers_balance', 'Balance', 'numbers', { unit: '$' }], ['file_bills', 'Bills', 'file'], ['person', 'Attorney email', 'email']],
  'funding-batches': [['name', 'Batch', 'name'], ['status', 'Status', 'status'], ['numbers_amount', 'Amount', 'numbers', { unit: '$' }], ['date_funded', 'Funded on', 'date'], ['subitems', 'Appointments', 'board_relation', { boardId: '7100000002' }]],
  'records-requests': [['name', 'Request', 'name'], ['status', 'Status', 'status'], ['date_requested', 'Requested on', 'date'], ['file_records', 'Records', 'file'], ['person', 'Attorney email', 'email']],
};
for (const b of BOARDS) {
  add('boards', { id: b.boardId, name: b.boardName, slug: b.boardSlug, purpose: b.boardSlug, workspace: 'Main', updated_at: daysAgo(30) });
  COLUMN_DEFS[b.boardSlug].forEach(([id, title, type, extra], i) => add('board_columns', {
    board_id: b.boardId, column_id: id, title, type, position: i, updated_at: daysAgo(30),
    settings: type === 'status' ? { labels: Object.fromEntries(STATUS_LABELS[b.boardSlug].map(l => [l, LABEL_COLOR[l] ?? '#c4c4c4'])) } : extra ?? {},
  }));
}

// Files: one PDF per file entry, uploaded to S3 by insertAll() when PREVIEW_S3_BUCKET is set.
const S3_BUCKET = process.env.PREVIEW_S3_BUCKET || 'not-configured';
const pendingUploads: { key: string; title: string; lines: string[] }[] = [];
for (const it of tables.synced_board_items ?? []) {
  const cf = it.custom_fields as Record<string, any>;
  for (const col of ['file_bills', 'file_records']) {
    const list = Array.isArray(cf?.[col]) ? cf[col] : [];
    cf[col] = list.map((f: { name: string }) => {
      const fileId = autoId();
      const key = `clients/${it.client_id}/items/${it.id}/${fileId}/${f.name}`;
      const lines = [`${col === 'file_bills' ? 'Itemized bill' : 'Medical records'} (sample document)`, `Patient: ${(it.fields as Row).patientName}`, `Item: ${it.item_name}`, `Generated: ${NOW.toISOString().slice(0, 10)}`];
      pendingUploads.push({ key, title: f.name, lines });
      add('item_files', { id: fileId, board_id: it.board_id, item_id: it.id, client_id: it.client_id, column_id: col, file_name: f.name, mime_type: 'application/pdf', size_bytes: tinyPdf(f.name, lines).length, s3_bucket: S3_BUCKET, s3_key: key, uploaded_by: 'monday-sync', uploaded_at: it.monday_updated_at });
      return { name: f.name, fileId };
    });
  }
}

// Updates (comments) with replies and @mentions, on patients and some appointments.
const UPDATE_LINES = [
  'Patient called to reschedule; moved to next week.', 'MRI report received and attached to the chart.', 'Requested records from the imaging center.',
  'Bills sent to the attorney office today.', 'Attorney asked for an updated balance.', 'Treatment plan updated after follow-up: 6 more PT sessions.',
  'Policy limits confirmed with the insurer.', 'Waiting on signed lien from the patient.', 'Reduction request received from the law firm.',
  'Patient reports pain down from 7/10 to 4/10.', 'Records packet sent; tracking confirmed.', 'Left voicemail for the patient about the missed visit.',
];
const REPLY_LINES = ['Thanks, noted.', 'Done — updated the board.', 'I will follow up tomorrow.', 'Confirmed with the office.', 'Can you share the file here?', 'Got it, sending now.'];
for (const c of activeClients) {
  const staff = internalUsers.filter(u => u.client_id === c.id && u.status === 'active');
  const lawyers = attorneys.filter(a => (a.clients as { clientId: string }[]).some(x => x.clientId === c.id) && a.status === 'active');
  const people = [...staff.map(u => ({ kind: 'internal', id: u.id, name: u.name as string, email: u.email as string, role: u.role === 'provider' ? 'Provider' : 'Staff' })),
    ...lawyers.map(a => ({ kind: 'attorney', id: a.id, name: a.name as string, email: a.email as string, role: 'Attorney' })),
    { kind: 'practice', id: c.id as string, name: c.name as string, email: c.email as string, role: 'Practice admin' }];
  const items = (tables.synced_board_items ?? []).filter(i => i.client_id === c.id && (i.board_id === BOARDS[0].boardId || (i.board_id === BOARDS[1].boardId && faker.datatype.boolean(0.25))));
  for (const it of items) {
    const n = it.board_id === BOARDS[0].boardId ? faker.number.int({ min: 1, max: 4 }) : 1;
    for (let k = 0; k < n; k++) {
      const by = pick(people); const at = faker.date.between({ from: new Date(String(it.monday_created_at)), to: NOW });
      const mention = faker.datatype.boolean(0.35) ? pick(people.filter(p => p.id !== by.id)) : null;
      const text = pick(UPDATE_LINES);
      const id = autoId();
      add('item_updates', {
        id, board_id: it.board_id, item_id: it.id, client_id: c.id, author_kind: by.kind, author_id: by.id, author_name: by.name, author_email: by.email, author_role: by.role,
        body: mention ? `<p><span class="mention" data-mention="${mention.name}">@${mention.name}</span> ${text}</p>` : `<p>${text}</p>`,
        mentions: mention ? [mention.name] : [], source: c.name, created_at: at,
      });
      for (let r = 0; r < faker.number.int({ min: 0, max: 2 }); r++) {
        const rb = pick(people);
        add('item_updates', { id: autoId(), board_id: it.board_id, item_id: it.id, client_id: c.id, parent_id: id, author_kind: rb.kind, author_id: rb.id, author_name: rb.name, author_email: rb.email, author_role: rb.role,
          body: `<p>${pick(REPLY_LINES)}</p>`, mentions: [], source: c.name, created_at: new Date(at.getTime() + (r + 1) * 3_600_000) });
      }
    }
  }
}
add('system_settings', { key: 'admin_security_policy', value: { sessionHours: 24, idleMinutes: 15, requireMfaForAdmins: true, passwordMaxAgeDays: 90, lockAfterFailedAttempts: 5, lockMinutes: 15, ipAllowlist: [] }, updated_at: daysAgo(60), updated_by: 'morgan@casemovers.example' });

// ---------- activity reports, notifications, cache, audit monitor ---------------------------------
for (const c of activeClients) for (let d = 0; d < 6; d++) {
  const date = daysAgo(d * 7).toISOString().slice(0, 10); const id = `report-${c.id}-${date}`;
  const refs = Array.from({ length: 5 }, () => { const mv = faker.number.int({ min: 0, max: 20 }); const wc = faker.number.int({ min: 0, max: 8 }); return { name: `${faker.person.lastName()} Law`, mvapi: mv, workcomp: wc, total: mv + wc }; });
  add('monday_activity_reports', {
    id, report_date: date, admin_notes: '<p>Steady week. Two new referring firms.</p>', highlights: ['Referrals up 12% week over week'],
    user_activities: internalUsers.filter(u => u.client_id === c.id).slice(0, 4).map(u => ({ name: u.name, email: u.email, lastActiveDate: recent(10).toISOString().slice(0, 10), daysSinceActive: faker.number.int({ min: 0, max: 10 }) })),
    top_referral_sources: refs, top_refers_this_month: refs.slice(0, 3), top_refers_this_week: refs.slice(0, 2), top_refers_yesterday: refs.slice(0, 1),
    new_referrals_by_date: Array.from({ length: 7 }, (_, k) => ({ date: daysAgo(d * 7 + k).toISOString().slice(0, 10), count: faker.number.int({ min: 0, max: 9 }) })),
    total_referrals_count: refs.reduce((n, r) => n + r.total, 0), created_by: admins[0].id, created_at: daysAgo(d * 7), updated_at: daysAgo(d * 7), published: d > 0,
    client_id: c.id, client_name: c.name,
  });
  if (d > 0) add('notifications', {
    id: autoId(), user_id: c.primary_user_id, user_type: 'medical_practice', type: 'activity_report', title: 'New weekly activity report',
    message: `Your activity report for ${date} is ready.`, link: `/dashboard/medical/activity-report?date=${date}`, read: d > 2,
    report_id: id, report_date: date, client_id: c.id, created_at: daysAgo(d * 7),
  });
}
add('system_cache', {
  id: 'monday-activity-cache', board_id: '31694386', items_count: 812, cached_at: ms(daysAgo(1)), cached_at_iso: daysAgo(1).toISOString(),
  sync_duration: '3.2s', sync_type: 'fast', report_data: tables.monday_activity_reports[0],
});
let lastRun = daysAgo(1);
for (let i = 0; i < 24; i++) {
  const until = daysAgo(0, i); const since = new Date(until.getTime() - 3_600_000);
  const findings = i % 7 === 3 ? [{ severity: 'warning', type: 'failed_login_spike', title: 'Failed login spike', detail: '14 failed logins in one hour', count: 14 }] : [];
  add('audit_monitor_runs', { id: autoId(), since, until, window_minutes: 60, counts: { failedLogins: faker.number.int({ min: 0, max: 14 }), phiAccessEvents: faker.number.int({ min: 20, max: 400 }), phiExports: faker.number.int({ min: 0, max: 4 }) }, findings, findings_count: findings.length, ran_at: until });
  if (i === 0) lastRun = until;
}
add('audit_monitor_state', { id: 'singleton', last_run_at: lastRun, last_findings_count: 0 });

// ---------- sessions, auth helpers ----------------------------------------------------------------
const sessionBase = (created: Date) => {
  const active = created > daysAgo(1);
  return {
    session_id: '', created_at: created, expires_at: new Date(created.getTime() + 86_400_000), is_active: active,
    last_activity_at: new Date(created.getTime() + faker.number.int({ min: 1, max: 600 }) * 60_000), ip_address: ip(), user_agent: ua(),
    login_method: pick(['credentials', 'credentials', 'credentials_mfa', 'extension-sso']), mfa_verified: faker.datatype.boolean(0.3),
    invalidated_at: active ? null : new Date(created.getTime() + 3_600_000), invalidation_reason: active ? null : pick(['expired', 'idle_timeout', 'password_change']),
    logged_out_at: active ? null : faker.datatype.boolean(0.4) ? new Date(created.getTime() + 1_800_000) : null,
  };
};
const session = (table: string, owner: Row) => { const id = hex(32); return add(table, { id, ...sessionBase(recent(30)), session_id: id, ...owner }); };
for (const a of admins) for (let i = 0; i < 6; i++) session('admin_sessions', { admin_email: a.email, email: a.email, name: a.display_name, role: a.role, csrf_token: hex(16), metadata: { browser: 'Chrome', os: 'Windows', device: 'desktop' } });
for (const u of internalUsers.filter(u => u.status === 'active')) for (let i = 0; i < 2; i++) session('internal_user_sessions', { internal_user_id: u.id, user_id: u.user_id, email: u.email, name: u.name, role: u.role, client_id: u.client_id, client_name: u.client_name, is_medical_practice_admin: u.is_medical_practice_admin });
for (const u of externalUsers.filter(u => u.status === 'active')) for (let i = 0; i < 2; i++) session('external_user_sessions', { external_user_id: u.id, user_id: u.user_id, email: u.email, name: u.name, role: u.role, display_role: u.display_role, client_id: u.client_id, client_name: u.client_name, company_id: u.company_id, company_name: u.company_name, company_domain: u.company_domain, is_company_admin: u.is_company_admin, available_clients: u.is_company_admin ? u.clients : null });
for (const u of attorneys.filter(u => u.status === 'active')) for (let i = 0; i < 2; i++) session('attorney_sessions', { attorney_id: u.id, user_id: u.user_id, email: u.email, name: u.name, role: 'attorney', client_id: u.client_id, client_name: u.client_name, law_firm_id: u.law_firm_id, law_firm_name: u.law_firm_name, law_firm_domain: u.law_firm_domain, is_attorney: true, available_clients: u.clients });
for (const c of activeClients) for (let i = 0; i < 4; i++) session('practice_sessions', { client_id: c.id, user_id: c.primary_user_id, email: c.email, practice_name: c.name });
const impersonation = session('external_user_sessions', { external_user_id: externalUsers[1].id, user_id: externalUsers[1].user_id, email: externalUsers[1].email, name: externalUsers[1].name, role: externalUsers[1].role, client_id: externalUsers[1].client_id });
Object.assign(impersonation, { login_method: 'impersonation', is_impersonation: true, read_only: true, impersonated_by: admins[0].email, impersonated_at: impersonation.created_at });

const allUsers = [
  ...admins.map(u => ({ email: u.email as string, type: 'admin' })),
  ...internalUsers.map(u => ({ email: u.email as string, type: 'internal' })),
  ...externalUsers.map(u => ({ email: u.email as string, type: 'external' })),
  ...attorneys.map(u => ({ email: u.email as string, type: 'attorney' })),
  ...clients.map(u => ({ email: u.email as string, type: 'medical_practice' })),
];
for (const u of some(allUsers, 20, 20)) add('trusted_devices', { id: autoId(), email: u.email, user_type: u.type, device_token: hex(32), user_agent: ua(), ip_address: ip(), created_at: recent(25), expires_at: daysAgo(-faker.number.int({ min: 1, max: 30 })) });
for (const u of some(allUsers, 6, 6)) { const c = recent(1); add('mfa_codes', { id: autoId(), email: u.email, user_type: u.type, code: crypto.createHash('sha256').update(faker.string.numeric(6)).digest('hex'), phone_number: phone(), created_at: c, expires_at: new Date(c.getTime() + 300_000), verified: faker.datatype.boolean(), verified_at: null, attempts: faker.number.int({ min: 0, max: 3 }) }); }
for (const u of some(allUsers, 6, 6)) { const t = hex(32); const c = recent(1); add('mfa_pre_auth_tokens', { id: t, token: t, email: u.email, user_type: u.type, must_change_password: false, created_at: c, expires_at: new Date(c.getTime() + 300_000), used: faker.datatype.boolean() }); }
for (const u of some(allUsers, 8, 8)) { const t = hex(32); const c = recent(20); const used = faker.datatype.boolean(); add('password_reset_tokens', { id: t, token: t, email: u.email, created_at: c, expires_at: new Date(c.getTime() + 3_600_000), used, used_at: used ? new Date(c.getTime() + 600_000) : null }); }
for (const u of some(allUsers, 10, 10)) { const key = `login:${ip()}:${u.email}`; const w = recent(1); add('rate_limits', { id: key.replace(/[/.]/g, '_'), key, attempts: faker.number.int({ min: 1, max: 5 }), window_start: w, last_attempt: w }); }

// ---------- logs ----------------------------------------------------------------------------------
const meta = () => ({ ipAddress: ip(), userAgent: ua() });
for (let i = 0; i < 250; i++) {
  const a = pick(admins); const t = recent(90);
  const action = faker.helpers.weightedArrayElement([{ weight: 6, value: 'LOGIN' }, { weight: 4, value: 'LOGOUT' }, { weight: 1, value: 'DASHBOARD_ASSIGNED' }, { weight: 1, value: 'IMPERSONATE_START' }, { weight: 1, value: 'USER_MFA_ENABLED' }, { weight: 1, value: 'RESET_ADMIN_PASSWORD' }]);
  const failed = action === 'LOGIN' && faker.datatype.boolean(0.1);
  const target = pick(externalUsers);
  add('admin_activity_logs', {
    id: autoId(), admin_email: a.email, action, status: failed ? 'FAILED' : 'SUCCESS', ip_address: ip(), user_agent: ua(), timestamp: t,
    error: failed ? 'Invalid credentials' : null,
    details: action === 'LOGIN' ? (failed ? { reason: 'bad_password' } : { loginMethod: 'credentials' }) : action === 'LOGOUT' ? { sessionDuration: faker.number.int({ min: 60_000, max: 8 * 3_600_000 }) } : action === 'IMPERSONATE_START' ? { targetUserId: target.id, targetUserType: 'external', targetEmail: target.email, previewSessionId: hex(16) } : null,
    target_user_id: ['DASHBOARD_ASSIGNED', 'USER_MFA_ENABLED', 'IMPERSONATE_START'].includes(action) ? target.id : null,
    target_user_type: ['DASHBOARD_ASSIGNED', 'USER_MFA_ENABLED', 'IMPERSONATE_START'].includes(action) ? 'external' : null,
    target_email: action === 'RESET_ADMIN_PASSWORD' ? pick(admins).email : null,
    mode: action === 'DASHBOARD_ASSIGNED' ? 'linked' : null, source_user_id: action === 'DASHBOARD_ASSIGNED' ? pick(externalUsers).id : null,
  });
}
for (let i = 0; i < 30; i++) { const c = pick(activeClients); add('activity_logs', { id: autoId(), client_id: c.id, performed_by: c.email, performed_by_user_id: c.primary_user_id, action: pick(['USER_MFA_ENABLED', 'USER_MFA_DISABLED']), status: 'SUCCESS', ip_address: ip(), user_agent: ua(), target_user_id: pick(internalUsers).id, target_user_type: 'internal', timestamp: recent(90) }); }

const entityLog = (table: string, keyCol: string, user: Row, actions: string[], extra: (t: Date) => Row = () => ({})) => {
  for (let i = 0; i < faker.number.int({ min: 3, max: 10 }); i++) {
    const t = recent(120); const action = pick(actions); const byAdmin = action.endsWith('_by_admin');
    add(table, {
      id: autoId(), log_id: logId(t), [keyCol]: user.id, action, description: action.replace(/_/g, ' '),
      performed_by: byAdmin ? 'morgan@casemovers.example' : user.email, performed_by_user_id: byAdmin ? admins[0].id : user.user_id,
      user_id: user.user_id, client_id: user.client_id, ip_address: ip(), user_agent: ua(),
      metadata: { role: user.role, ...(action === 'login' ? { sessionId: hex(8), isFirstLogin: false } : {}) }, timestamp: t, ...extra(t),
    });
  }
};
for (const u of internalUsers) entityLog('internal_user_logs', 'internal_user_id', u, ['login', 'logout', 'password_changed', 'extension_login', 'account_created_by_practice', 'access_revoked_by_admin']);
for (const u of externalUsers) entityLog('external_user_logs', 'external_user_id', u, ['login', 'logout', 'password_changed', 'invitation_sent', 'document_viewed', 'document_downloaded'], () => ({ company_id: u.company_id }));
for (const u of attorneys) entityLog('attorney_logs', 'attorney_id', u, ['login', 'logout', 'attorney_invited', 'client_added', 'profile_updated']);
for (const c of clients) for (let i = 0; i < 25; i++) {
  const t = recent(150); const action = pick(['login', 'logout', 'custom_report_run', 'dashboard_config_updated', 'monday_data_sync', 'extension_config_published', 'scheduled_report_sent']);
  add('medical_practice_logs', { id: autoId(), log_id: logId(t), client_id: c.id, action, description: action.replace(/_/g, ' '), performed_by: pick([c.email, 'admin', 'system/cron']), performed_by_user_id: c.primary_user_id, user_id: c.primary_user_id, metadata: { ...meta(), ...(action === 'custom_report_run' ? { reportId: pick(reports).id, rowCount: faker.number.int({ min: 0, max: 300 }) } : {}) }, timestamp: t });
}
for (const co of companies) for (let i = 0; i < 8; i++) {
  const t = recent(200); const action = pick(['company_created', 'user_added', 'invitation_sent', 'client_added', 'company_admin_assigned']); const u = pick(externalUsers.filter(x => x.company_id === co.company_id));
  add('external_company_logs', { id: autoId(), log_id: logId(t), company_id: co.company_id, company_name: co.company_name, action, description: action.replace(/_/g, ' '), performed_by: 'morgan@casemovers.example', performed_by_user_id: admins[0].id, client_id: co.client_id, affected_user_id: u?.id ?? null, affected_user_email: u?.email ?? null, ip_address: ip(), user_agent: ua(), metadata: { companyName: co.company_name, emailSent: true }, timestamp: t });
}
for (const u of externalUsers.filter(u => u.is_company_admin)) for (let i = 0; i < 3; i++) { const t = recent(60); const target = pick(externalUsers.filter(x => x.company_id === u.company_id)); add('company_admin_logs', { id: autoId(), log_id: `LOG-${ms(t)}`, company_id: u.company_id, client_id: u.client_id, action: pick(['user_config_updated', 'user_deleted']), description: 'Company admin change', performed_by: u.email, target_user_id: target.id, metadata: { userRole: target.role, userEmail: target.email }, timestamp: t }); }

const viewers = [...internalUsers, ...externalUsers, ...attorneys].filter(u => u.status === 'active');
for (let i = 0; i < 600; i++) {
  const u = pick(viewers); const action = faker.helpers.weightedArrayElement([{ weight: 10, value: 'view_patient' }, { weight: 6, value: 'view_board' }, { weight: 3, value: 'view_updates' }, { weight: 2, value: 'view_file' }, { weight: 1, value: 'update_item' }, { weight: 1, value: 'bulk_download' }, { weight: 1, value: 'export_data' }]);
  const b = pick(BOARDS);
  add('phi_access_logs', { id: autoId(), user_id: u.user_id, email: u.email, role: u.role ?? 'attorney', client_id: u.client_id, action, resource_id: action === 'view_board' ? b.boardSlug : faker.string.numeric(10), resource: action === 'view_board' ? b.boardName : faker.person.fullName(), resource_type: action === 'view_board' ? 'board' : 'patient', ip_address: ip(), user_agent: ua(), timestamp: recent(60) });
}
for (let i = 0; i < 40; i++) {
  const u = pick(viewers); const b = pick(BOARDS); const n = faker.number.int({ min: 5, max: 300 });
  add('audit_logs', { id: autoId(), action: 'PHI_EXPORT', export_type: pick(['csv', 'xlsx', 'pdf']), record_count: n, requested_count: n, skipped_count: 0, column_count: b.cols.length, column_ids: b.cols, exported_item_ids: Array.from({ length: Math.min(n, 20) }, () => faker.string.numeric(10)), board_id: b.boardId, board_slug: b.boardSlug, client_id: u.client_id, user_id: u.user_id, email: u.email, role: u.role ?? 'attorney', ip_address: ip(), user_agent: ua(), timestamp: recent(60) });
}
for (let i = 0; i < 80; i++) {
  const u = pick(internalUsers); const b = pick(BOARDS); const cols = some(b.cols.slice(1), 1, 2);
  add('item_update_logs', { id: autoId(), item_id: faker.string.numeric(10), item_name: faker.person.fullName(), board_id: b.boardId, board_slug: b.boardSlug, board_name: b.boardName, client_id: u.client_id, updated_by: u.email, user_role: u.role, user_id: u.user_id, columns_updated: cols, column_details: cols.map(c => ({ columnId: c, columnTitle: c, newValue: pick(['In treatment', 'Records received', '2026-12-10', '1250']) })), success: true, timestamp: recent(60) });
}
for (let i = 0; i < 120; i++) { const u = pick(allUsers); add('failed_login_logs', { id: autoId(), email: faker.datatype.boolean(0.85) ? u.email : 'unknown', ip_address: ip(), reason: pick(['Invalid credentials', 'Account not found', 'Account revoked', 'MFA code incorrect']), user_type: { admin: 'admin', internal: 'internal_user', external: 'external_user', attorney: 'attorney', medical_practice: 'practice' }[u.type], timestamp: recent(60) }); }
for (let i = 0; i < 30; i++) { const c = pick(activeClients); add('webhook_logs', { id: autoId(), client_id: c.id, action: pick(['change_column_value', 'create_item', 'create_update']), description: 'Monday webhook received', performed_by: 'monday', timestamp: recent(30) }); }
for (const u of some(externalUsers, 3, 3)) { const t = recent(40); add('medical_user_logs', { id: autoId(), log_id: logId(t), user_id: u.user_id, action: 'password_reset', description: 'Password reset via email link', performed_by: u.email, performed_by_user_id: u.user_id, metadata: { resetMethod: 'email_link', userCollection: 'medicalUsers' }, timestamp: t }); }
// admin_logs, medical_users, practice_users stay empty on purpose: nothing in the app writes them today.


/** Minimal one-page PDF with a few lines of text (no dependencies). */
function tinyPdf(title: string, lines: string[]): Buffer {
  const esc = (t: string) => t.replace(/[\\()]/g, m => '\\' + m);
  const text = ['BT /F1 16 Tf 72 740 Td (' + esc(title) + ') Tj', ...lines.map((l, i) => `/F1 11 Tf 0 ${i === 0 ? -30 : -18} Td (${esc(l)}) Tj`), 'ET'].join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out);
}

async function uploadFiles() {
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  const s3 = new S3Client({ region: process.env.PREVIEW_S3_REGION || 'us-east-2' });
  let done = 0;
  for (let i = 0; i < pendingUploads.length; i += 10) {
    await Promise.all(pendingUploads.slice(i, i + 10).map(async f => {
      const body = tinyPdf(f.title, f.lines);
      await s3.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: f.key, Body: body, ContentType: 'application/pdf' }));
      done++;
    }));
  }
  console.log(`Uploaded ${done} files to s3://${S3_BUCKET}`);
}

// ---------- write --------------------------------------------------------------------------------
async function insertAll(db: Db) {
  const cols = new Map<string, Map<string, string>>();
  const { rows } = await db.query<{ table_name: string; column_name: string; data_type: string }>(
    `SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public'`);
  for (const r of rows) (cols.get(r.table_name) ?? cols.set(r.table_name, new Map()).get(r.table_name)!).set(r.column_name, r.data_type);

  const all = [...cols.keys()].filter(t => t !== 'schema_migrations');
  await db.exec(`TRUNCATE ${all.map(t => `"${t}"`).join(', ')}`);

  for (const [table, list] of Object.entries(tables)) {
    const types = cols.get(table);
    if (!types) throw new Error(`No table ${table}`);
    // Group rows by column set and send up to 200 rows per INSERT (one network round trip each).
    const groups = new Map<string, Row[]>();
    for (const row of list) {
      const keys = Object.keys(row).filter(k => row[k] !== undefined);
      for (const k of keys) if (!types.has(k)) throw new Error(`${table}.${k} is not a column`);
      const sig = keys.join(',');
      (groups.get(sig) ?? groups.set(sig, []).get(sig)!).push(row);
    }
    for (const [sig, rows] of groups) {
      const keys = sig.split(',');
      for (let i = 0; i < rows.length; i += 200) {
        const values: unknown[] = [];
        const tuples = rows.slice(i, i + 200).map(row => `(${keys.map(k => {
          const v = row[k];
          values.push(v === null ? null : types.get(k) === 'jsonb' ? JSON.stringify(v) : v);
          return `$${values.length}`;
        }).join(', ')})`);
        await db.query(`INSERT INTO "${table}" (${keys.map(k => `"${k}"`).join(', ')}) VALUES ${tuples.join(', ')}`, values);
      }
    }
  }
  return all;
}

const db = await connect();
console.log(`Database: ${db.label}`);
try {
  await db.exec('BEGIN');
  const all = await insertAll(db);
  await db.exec('COMMIT');
  if (process.env.PREVIEW_S3_BUCKET) await uploadFiles();
  let total = 0;
  const counts: string[] = [];
  for (const t of all.sort()) {
    const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`);
    total += rows[0].n;
    counts.push(`${t.padEnd(28)} ${String(rows[0].n).padStart(5)}`);
  }
  console.log(counts.join('\n'));
  console.log(`\n${all.length} tables, ${total} dummy rows.`);
} catch (e) {
  await db.exec('ROLLBACK').catch(() => {});
  throw e;
} finally {
  await db.close();
}
