// Submit case setup (admin): external_companies.submit_case_page_enabled, submit_case_config
// ({enabled, allowedClientIds[], defaultClientId, userSelectable}) and
// submit_case_form_config_by_client (clientId -> {enabled, nameTemplate, fields[], updatedAt, updatedBy}).
// Field shape and autofill sources match app/api/admin/submit-case/form-config (PUT normalisation).
import { one, q, tx } from '../db';
import { bad, missing, type Viewer } from '../guard';
import { boardsForClients, type LiveBoard, type LiveColumn } from './columns';
import { isObj, logWrite, requireAdminPerm, str, type Meta, type PracticeOpt } from './setup-common';

const PERM = 'submit_case';
const MAX_FIELDS = 80;

export interface UiSubmitField {
  columnId: string; title: string; type: string; included: boolean; label: string;
  autofill: 'none' | 'fixed' | 'copy' | 'status' | 'today'; fixedValue: string; copyFrom: string; statusValue: string; show: boolean; required: boolean;
  options?: string[];
}
export interface UiSubmitForm { enabled: boolean; template: string; fields: UiSubmitField[]; saved: boolean; updatedAt: string | null; updatedBy: string | null }
export interface UiSubmitCompany {
  id: string; name: string; type: string; users: number; practices: string[]; status: string; pageEnabled: boolean;
  routing: { enabled: boolean; allowed: string[]; defaultClientId: string; userSelectable: boolean };
}
export interface LiveSubmitCase {
  practices: PracticeOpt[];
  companies: UiSubmitCompany[];
  /** companyId -> clientId -> form */
  forms: Record<string, Record<string, UiSubmitForm>>;
  /** clientId -> case board */
  boards: Record<string, { boardId: string; boardName: string }>;
  /** Patient fields of a submitted case (case_submissions columns) for the name template and "copy from". */
  patientFields: { key: string; label: string }[];
  /** clientId -> values of the practice's latest submitted case, for the name template example. */
  examples: Record<string, Record<string, string>>;
}

const TYPE: Record<string, string> = { law_firm: 'Law firm', insurance: 'Insurance', medical_group: 'Medical group', other: 'Other' };
const STATUS: Record<string, string> = { active: 'Active', pending: 'Pending', revoked: 'Revoked', suspended: 'Suspended' };
const TO_UI: Record<string, UiSubmitField['autofill']> = { none: 'none', fixed: 'fixed', copyFromField: 'copy', statusDefault: 'status', today: 'today' };
const TO_DB: Record<string, string> = { none: 'none', fixed: 'fixed', copy: 'copyFromField', status: 'statusDefault', today: 'today' };
/** Patient fields a submitted case carries: key (as used by the portal's submit form) -> case_submissions column. */
const PATIENT_FIELDS: { key: string; label: string; col: string }[] = [
  { key: 'patientName', label: 'Patient name', col: 'patient_name' },
  { key: 'dateOfBirth', label: 'Date of birth', col: 'date_of_birth' },
  { key: 'dateOfInjury', label: 'Date of injury', col: 'date_of_injury' },
  { key: 'referralType', label: 'Referral type', col: 'referral_type' },
  { key: 'phone', label: 'Phone', col: 'phone' },
  { key: 'phoneNumber', label: 'Phone number', col: 'phone_number' },
  { key: 'address', label: 'Address', col: 'address' },
  { key: 'patientEmail', label: 'Patient email', col: 'patient_email' },
];
const COPY_KEYS = [...PATIENT_FIELDS.map(f => f.key), 'mrn'];

/** The practice's case board (the patients board, else the first selected one), like resolveCaseBoard. */
function caseBoard(boards: LiveBoard[]) {
  return boards.find(b => b.boardSlug === 'patients') ?? boards[0] ?? null;
}

function toUiForm(stored: any, columns: LiveColumn[]): UiSubmitForm {
  const saved: any[] = Array.isArray(stored?.fields) ? [...stored.fields].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)) : [];
  const included: UiSubmitField[] = saved.filter(f => f?.columnId).map(f => {
    const col = columns.find(c => c.id === f.columnId);
    const af = TO_UI[f.autofill?.source] ?? 'none';
    const v = typeof f.autofill?.value === 'string' ? f.autofill.value : '';
    return {
      columnId: f.columnId, title: col?.name || f.label || f.columnId, type: f.type || col?.type || 'text', included: true,
      label: f.label && f.label !== col?.name ? f.label : '', autofill: af,
      fixedValue: af === 'fixed' ? v : '', copyFrom: af === 'copy' ? v : '', statusValue: af === 'status' ? v : '',
      show: f.visible !== false, required: f.required === true,
      // Status labels come from the board column; saved options only when the column has none.
      ...(col?.options?.length ? { options: col.options } : Array.isArray(f.options) && f.options.length ? { options: f.options } : {}),
    };
  });
  const rest: UiSubmitField[] = columns.filter(c => !included.some(f => f.columnId === c.id)).map(c => ({
    columnId: c.id, title: c.name, type: c.type, included: false, label: '', autofill: 'none', fixedValue: '', copyFrom: '', statusValue: '', show: true, required: false,
    ...(c.options?.length ? { options: c.options } : {}),
  }));
  return {
    enabled: stored ? stored.enabled !== false : false, template: typeof stored?.nameTemplate === 'string' ? stored.nameTemplate : '{patientName} - {dateOfInjury}',
    fields: [...included, ...rest], saved: !!stored, updatedAt: stored?.updatedAt ? new Date(stored.updatedAt).toISOString() : null, updatedBy: stored?.updatedBy ?? null,
  };
}

export async function loadSubmitCase(): Promise<LiveSubmitCase> {
  const [clients, cos, latest, byClient] = await Promise.all([
    q(`SELECT id, coalesce(name, practice_name, id) AS name, status, submit_case_form_config FROM clients ORDER BY name`),
    q(`SELECT c.*, (SELECT count(*)::int FROM external_users u WHERE u.company_id = c.company_id) AS users FROM external_companies c ORDER BY company_name`),
    q(`SELECT DISTINCT ON (client_id) client_id, ${PATIENT_FIELDS.map(f => f.col).join(', ')} FROM case_submissions ORDER BY client_id, created_at DESC`),
    boardsForClients('all'),
  ]);
  const boards: LiveSubmitCase['boards'] = {};
  const cols: Record<string, LiveColumn[]> = {};
  for (const c of clients) {
    const b = caseBoard(byClient[c.id] ?? []);
    if (b) boards[c.id] = { boardId: b.id, boardName: b.name };
    cols[c.id] = b?.columns ?? [];
  }
  const forms: LiveSubmitCase['forms'] = {};
  const companies = cos.map(c => {
    const linked: string[] = (Array.isArray(c.clients) ? c.clients : []).map((x: any) => x?.clientId).filter(Boolean);
    if (!linked.length && c.client_id) linked.push(c.client_id);
    const sc = c.submit_case_config ?? {};
    const allowed: string[] = Array.isArray(sc.allowedClientIds) ? sc.allowedClientIds : [];
    const byClient = c.submit_case_form_config_by_client ?? {};
    forms[c.id] = {};
    for (const pid of Array.from(new Set([...linked, ...allowed]))) {
      // Fallback to the practice-level legacy form, as the portal's GET does.
      const legacy = clients.find(x => x.id === pid)?.submit_case_form_config ?? null;
      forms[c.id][pid] = toUiForm(byClient[pid] ?? legacy, cols[pid] ?? []);
    }
    return {
      id: c.id, name: c.company_name || c.id, type: TYPE[c.company_type] ?? (c.company_type || 'Other'), users: c.users ?? 0, practices: linked,
      status: STATUS[c.status] ?? (c.status || 'Active'), pageEnabled: c.submit_case_page_enabled === true,
      routing: { enabled: sc.enabled === true, allowed, defaultClientId: sc.defaultClientId || '', userSelectable: sc.userSelectable === true },
    };
  });
  // Example values for the name template: the practice's latest submitted case (encrypted values are skipped).
  const examples: LiveSubmitCase['examples'] = {};
  for (const r of latest) {
    examples[r.client_id] = Object.fromEntries(PATIENT_FIELDS.map(f => [f.key, r[f.col]]).filter(([, v]) => typeof v === 'string' && v && !v.startsWith('enc:')));
  }
  return {
    practices: clients.map(c => ({ id: c.id, name: c.name, status: c.status })), companies, forms, boards,
    patientFields: PATIENT_FIELDS.map(({ key, label }) => ({ key, label })), examples,
  };
}

async function company(id: string) {
  const c = await one('SELECT id, company_id, company_name, clients, client_id, submit_case_config FROM external_companies WHERE id = $1', [id]);
  if (!c) throw missing('Company');
  return c;
}

/** PATCH { pageEnabled, routing: { enabled, allowed[], defaultClientId, userSelectable } } */
export async function saveRouting(v: Viewer, companyId: string, b: any, meta: Meta) {
  await requireAdminPerm(v, PERM);
  const c = await company(companyId);
  if (typeof b?.pageEnabled !== 'boolean' || !isObj(b.routing)) throw bad('Invalid routing.');
  const r = b.routing;
  const allowed: string[] = Array.isArray(r.allowed) ? Array.from(new Set(r.allowed.map(String))) : [];
  if (allowed.length > 100) throw bad('Too many practices.');
  if (allowed.length) {
    const found = await q('SELECT id FROM clients WHERE id = ANY($1)', [allowed]);
    const unknown = allowed.find(id => !found.some(f => f.id === id));
    if (unknown) throw bad(`Practice ${unknown.slice(0, 40)} does not exist.`);
  }
  const def = typeof r.defaultClientId === 'string' ? r.defaultClientId : '';
  if (def && !allowed.includes(def)) throw bad('The default practice must be one of the allowed practices.');
  if (r.enabled === true && !allowed.length) throw bad('Choose at least one allowed practice, or turn custom routing off.');
  const cfg = { enabled: r.enabled === true, allowedClientIds: allowed, defaultClientId: def || allowed[0] || null, userSelectable: r.userSelectable === true };
  await q('UPDATE external_companies SET submit_case_page_enabled = $2, submit_case_config = $3, updated_at = now() WHERE id = $1', [c.id, b.pageEnabled, JSON.stringify(cfg)]);
  await logWrite(v, null, 'UPDATE_SUBMIT_CASE_CONFIG', `Updated Submit case routing for ${c.company_name}`,
    { companyDocId: c.id, companyId: c.company_id, pageEnabled: b.pageEnabled, ...cfg }, meta);
  return { ok: true };
}

/** PUT { enabled, template, fields: UiSubmitField[] } saves the form for one practice. */
export async function saveSubmitForm(v: Viewer, companyId: string, clientId: string, b: any, meta: Meta) {
  await requireAdminPerm(v, PERM);
  const c = await company(companyId);
  const linked: string[] = (Array.isArray(c.clients) ? c.clients : []).map((x: any) => x?.clientId).filter(Boolean);
  if (c.client_id) linked.push(c.client_id);
  const allowed: string[] = Array.isArray(c.submit_case_config?.allowedClientIds) ? c.submit_case_config.allowedClientIds : [];
  if (!linked.includes(clientId) && !allowed.includes(clientId)) throw bad('This practice is not linked to the company or allowed in its routing.');
  const p = await one('SELECT id, coalesce(name, practice_name, id) AS name FROM clients WHERE id = $1', [clientId]);
  if (!p) throw missing('Practice');
  if (!isObj(b)) throw bad('Invalid form.');
  const nameTemplate = str(b.template, 300, 'Item name template');
  const list = Array.isArray(b.fields) ? b.fields.filter((f: any) => f?.included) : [];
  if (list.length > MAX_FIELDS) throw bad(`Too many fields (max ${MAX_FIELDS}).`);
  const seen = new Set<string>();
  const fields = list.map((f: any, i: number) => {
    const columnId = str(f.columnId, 64, 'Column', { required: true });
    if (!/^[A-Za-z0-9_]+$/.test(columnId) || seen.has(columnId)) throw bad('Invalid column.');
    seen.add(columnId);
    const source = TO_DB[f.autofill] ?? 'none';
    const value = source === 'fixed' ? str(f.fixedValue, 300, 'Fixed value') : source === 'copyFromField' ? str(f.copyFrom, 40, 'Copy from') : source === 'statusDefault' ? str(f.statusValue, 120, 'Default status') : '';
    if (source === 'copyFromField' && value && !COPY_KEYS.includes(value)) throw bad('Unknown patient field to copy from.');
    const options = Array.isArray(f.options) ? f.options.filter((o: any) => typeof o === 'string' && o && o.length <= 120).slice(0, 100) : [];
    return {
      columnId, label: str(f.label, 120, 'Label') || str(f.title, 120, 'Title'), type: str(f.type, 40, 'Type') || 'text', options, order: i,
      visible: f.show !== false, required: f.show !== false && f.required === true, autofill: { source, value },
    };
  });
  const normalized = { enabled: b.enabled !== false, nameTemplate, fields, updatedAt: new Date().toISOString(), updatedBy: v.email };
  await tx(async cl => {
    await cl.query(`UPDATE external_companies SET submit_case_form_config_by_client = jsonb_set(coalesce(submit_case_form_config_by_client, '{}'::jsonb), ARRAY[$2::text], $3::jsonb, true),
                      updated_at = now() WHERE id = $1`, [c.id, clientId, JSON.stringify(normalized)]);
  });
  await logWrite(v, clientId, 'submit_case_form_updated', `Updated the Submit case form for ${c.company_name} → ${p.name}`,
    { companyDocId: c.id, companyId: c.company_id, enabled: normalized.enabled, fields: fields.length }, meta);
  return { fields: fields.length };
}
