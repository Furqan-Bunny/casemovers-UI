// Submit case (patient referral form) for the new UI's live mode: writes case_submissions
// (status 'pending', to be pushed to Monday later) + case_submission_logs. Monday is not called here.
import crypto from 'node:crypto';
import { q, tx } from '../db';
import { bad, forbidden, HttpError, type Viewer } from '../guard';
import { actorFor, logAudit, phiLog, type Actor, type Meta } from './boards';

export interface SubmitTarget { clientId: string; clientName: string; referral: { label: string; options: string[] } }
export interface SubmitContact { id: string; name: string; type: string; email: string }
export interface LiveSubmit { disabled: boolean; targets: SubmitTarget[]; contacts: SubmitContact[] }

const DEFAULT_REFERRALS = ['MVA/PI', 'PI', 'Workcomp', 'Slip and fall', 'Other'];
export const PHONE_DIAL: Record<string, { dial: string; min: number; max: number }> = {
  US: { dial: '+1', min: 10, max: 10 }, CA: { dial: '+1', min: 10, max: 10 }, MX: { dial: '+52', min: 10, max: 10 },
  GB: { dial: '+44', min: 10, max: 11 }, PK: { dial: '+92', min: 10, max: 10 },
};
const ids = (list: unknown): string[] => (Array.isArray(list) ? list.map((c: any) => String(c?.clientId ?? '')).filter(Boolean) : []);

async function targetsFor(a: Actor): Promise<{ disabled: boolean; targets: SubmitTarget[] }> {
  let allowed: string[] = [];
  let disabled = false;
  if (a.v.kind === 'attorney') {
    allowed = Array.from(new Set([a.row.client_id, ...ids(a.row.clients)].filter(Boolean)));
  } else if (a.v.kind === 'external') {
    const cfg = a.company?.submit_case_config;
    disabled = !(cfg?.enabled || a.company?.submit_case_page_enabled);
    const companyClients = new Set(ids(a.company?.clients));
    allowed = (Array.isArray(cfg?.allowedClientIds) ? cfg.allowedClientIds.map(String) : []).filter((id: string) => companyClients.has(id));
  } else if (a.v.kind === 'practice' || a.v.kind === 'internal') {
    allowed = a.scope;
  }
  if (disabled || !allowed.length) return { disabled, targets: [] };
  const clients = await q<{ id: string; name: string }>(`SELECT id, name FROM clients WHERE id = ANY($1) AND status = 'active' ORDER BY name`, [allowed]);
  const used = await q<{ client_id: string; referral_type: string }>(
    `SELECT DISTINCT client_id, referral_type FROM case_submissions WHERE client_id = ANY($1) AND coalesce(referral_type, '') <> ''`, [clients.map(c => c.id)]);
  const formCfg = a.company?.submit_case_form_config_by_client || {};
  return {
    disabled,
    targets: clients.map(c => {
      const field = (formCfg[c.id]?.fields || []).find((f: any) => /referral|case.?type|injury.?type/i.test(`${f?.columnId} ${f?.label}`) && Array.isArray(f?.options) && f.options.length);
      const fromHistory = used.filter(u => u.client_id === c.id).map(u => u.referral_type);
      const options = field ? field.options.map(String) : Array.from(new Set([...fromHistory, ...DEFAULT_REFERRALS]));
      return { clientId: c.id, clientName: c.name, referral: { label: field?.label ? String(field.label) : 'Referral type', options } };
    }),
  };
}

async function contactsFor(a: Actor): Promise<SubmitContact[]> {
  const firm = a.v.kind === 'attorney' ? a.row.law_firm_id : a.v.kind === 'external' ? a.row.company_id : null;
  if (!firm) return [];
  const rows = await q<{ id: string; name: string; email: string; type: string }>(
    `SELECT id, name, email, 'Attorney' AS type FROM attorneys WHERE law_firm_id = $1 AND status = 'active' AND id <> $2
     UNION ALL
     SELECT id, name, email, coalesce(display_role, initcap(replace(role, '_', ' '))) AS type FROM external_users WHERE company_id = $1 AND status = 'active' AND id <> $2
     ORDER BY name LIMIT 100`, [firm, a.v.id]);
  return rows.map(r => ({ id: r.id, name: r.name || r.email, type: r.type || 'Contact', email: r.email }));
}

export async function submitCaseData(v: Viewer): Promise<LiveSubmit> {
  const a = await actorFor(v);
  const t = await targetsFor(a);
  return { ...t, contacts: t.targets.length ? await contactsFor(a) : [] };
}

// ---- duplicate check: same practice + same date of birth + similar name ----------------------

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
function lev(x: string, y: string) {
  const d = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j++) d[0][j] = j;
  for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
  return d[x.length][y.length];
}
export function similarName(a: string, b: string) {
  const x = norm(a); const y = norm(b);
  if (!x.length || !y.length) return false;
  const xs = [...x].sort().join(' '); const ys = [...y].sort().join(' ');
  if (xs === ys) return true;
  if (x[0] === y[0] && x[x.length - 1] === y[y.length - 1]) return true; // ignores middle names
  const flat = (t: string[]) => t.join(' ');
  return Math.min(flat(x).length, flat(y).length) >= 6 && lev(flat(x), flat(y)) <= 2;
}

async function isDuplicate(clientId: string, name: string, dob: string) {
  const subs = await q<{ patient_name: string }>(`SELECT patient_name FROM case_submissions WHERE client_id = $1 AND date_of_birth = $2 LIMIT 200`, [clientId, dob]);
  if (subs.some(s => similarName(s.patient_name || '', name))) return true;
  // Synced Monday items that carry a date of birth (custom_fields.text_dob / fields.dateOfBirth).
  const items = await q<{ item_name: string; patient: string | null }>(
    `SELECT item_name, fields->>'patientName' AS patient FROM synced_board_items
      WHERE client_id = $1 AND (custom_fields->>'text_dob' = $2 OR fields->>'dateOfBirth' = $2) LIMIT 200`, [clientId, dob]);
  return items.some(i => similarName(i.item_name || '', name) || similarName(i.patient || '', name));
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: string) => DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;
const todayStr = () => new Date().toISOString().slice(0, 10);

export async function checkDuplicate(v: Viewer, params: URLSearchParams) {
  const a = await actorFor(v);
  const { targets } = await targetsFor(a);
  const clientId = String(params.get('clientId') || '');
  const name = String(params.get('name') || '').trim();
  const dob = String(params.get('dob') || '');
  if (!targets.some(t => t.clientId === clientId)) throw forbidden('You cannot submit cases to this practice.');
  if (name.length < 3 || name.length > 120 || !validDate(dob)) return { duplicate: false };
  return { duplicate: await isDuplicate(clientId, name, dob) };
}

export async function createSubmission(v: Viewer, b: any, meta: Meta) {
  const a = await actorFor(v);
  const { disabled, targets } = await targetsFor(a);
  if (disabled) throw forbidden('Submitting cases is not enabled for your organization.');
  const str = (k: string, max: number) => {
    const x = b?.[k];
    if (x != null && typeof x !== 'string') throw bad('Invalid request.');
    const s = String(x ?? '').trim();
    if (s.length > max) throw bad(`${k} is too long.`);
    return s;
  };
  const clientId = str('clientId', 100);
  const target = targets.find(t => t.clientId === clientId);
  if (!target) throw forbidden('Choose a practice you can submit cases to.');
  const name = str('name', 120).replace(/\s+/g, ' ');
  if (name.length < 2 || !/[A-Za-zÀ-ɏ]/.test(name)) throw bad('Enter the patient name.');
  const dob = str('dob', 10);
  if (!validDate(dob)) throw bad('Enter a valid date of birth.');
  if (dob > todayStr()) throw bad('Date of birth cannot be in the future.');
  if (dob < '1900-01-01') throw bad('Enter a valid date of birth.');
  const region = str('region', 4) || 'US';
  const rule = PHONE_DIAL[region];
  if (!rule) throw bad('Choose a phone region.');
  const digits = str('phone', 30).replace(/\D/g, '');
  if (digits.length < rule.min || digits.length > rule.max) throw bad(`Enter a ${rule.min}-digit phone number.`);
  const email = str('email', 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email or leave it blank.');
  const address = str('address', 500);
  if (!address) throw bad('Enter the address.');
  const doi = str('doi', 10);
  if (!validDate(doi)) throw bad('Enter a valid date of injury.');
  if (doi > todayStr()) throw bad('Date of injury cannot be in the future.');
  if (doi < dob) throw bad('Date of injury cannot be before the date of birth.');
  const referral = str('referral', 100);
  if (!target.referral.options.includes(referral)) throw bad(`Choose the ${target.referral.label.toLowerCase()}.`);
  const priority = str('priority', 10) || 'Normal';
  if (!['Normal', 'High', 'Urgent'].includes(priority)) throw bad('Choose a priority.');
  const notes = str('notes', 2000);
  const contactId = str('contact', 100);
  let contact: { id: string; name: string; email: string; type: string } | null = null;
  if (contactId) {
    contact = (await contactsFor(a)).find(c => c.id === contactId) ?? null;
    if (!contact) throw bad('Choose a referring contact from the list.');
  }
  if (b?.confirmDuplicate !== true && (await isDuplicate(clientId, name, dob))) {
    throw new HttpError(409, 'A case with this patient name and date of birth may already exist. Confirm to create another one.');
  }

  const id = crypto.randomBytes(15).toString('base64url').replace(/[-_]/g, 'x').slice(0, 20);
  const submitterType = a.v.kind === 'attorney' ? 'attorney' : a.userRole === 'company_admin' ? 'company_admin' : a.v.kind === 'external' ? a.userRole
    : a.v.kind === 'practice' ? 'medical_practice' : 'internal_user';
  const extra = {
    source: 'new-ui', phoneRegionCode: region, priority, notes: notes || null, referringContact: contact,
    duplicateConfirmed: b?.confirmDuplicate === true, companyId: a.v.kind === 'external' ? a.row.company_id : a.v.kind === 'attorney' ? a.row.law_firm_id : null,
    mondaySync: 'Monday is not connected in this environment; the case waits as pending.',
  };
  await tx(async c => {
    await c.query(
      `INSERT INTO case_submissions (id, client_id, client_name, submitter_id, submitter_email, submitter_type, submitter_name, patient_name, date_of_birth, date_of_injury,
         referral_type, phone, phone_region, phone_number, address, patient_email, status, sync_attempts, created_at, updated_at, extra)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'pending',0,now(),now(),$17)`,
      [id, clientId, target.clientName, v.id, v.email, submitterType, v.name, name, dob, doi, referral, `${rule.dial}${digits}`, rule.dial, digits, address, email || null, JSON.stringify(extra)]);
    await c.query(
      `INSERT INTO case_submission_logs (id, submission_id, action, client_id, submitted_by, user_role, user_id, patient_name, monday_item_id, error, success, "timestamp", extra)
       VALUES ($1,$2,'created',$3,$4,$5,$6,$7,NULL,NULL,true,now(),$8)`,
      [crypto.randomUUID(), id, clientId, v.email, submitterType, a.row.user_id ?? v.id, name, JSON.stringify({ source: 'new-ui', status: 'pending' })]);
  });
  await phiLog(a, 'submit_case', { clientId, resourceId: id, resource: 'case_submission', resourceType: 'patient', description: `Submitted a new case to ${target.clientName}` }, meta);
  await logAudit(v, 'submit_case', `Submitted a new case to ${target.clientName}`, { submissionId: id, clientId }, meta);
  return { id, status: 'pending', clientName: target.clientName };
}

