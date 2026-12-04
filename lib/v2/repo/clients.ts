// Practices (table clients), admin side. Shapes match PreviewClient in app/ui-preview/_mock/admin.ts
// plus the few extra fields in ./clients-types.ts. Never returns hashes, tokens, the Monday API key or OAuth secrets.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { one, q, tx } from '../db';
import { audit, bad, iso, missing, type Viewer } from '../guard';
import { EMR_OPTIONS, SPECIALTIES, type ClientStatus, type MBoard, type MCol, type MondayState } from '@/app/ui-preview/_mock/admin';
import type {
  BoardCfg, ClientDrawerData, ClientSettingsData, ClientSettingsForm, ClientUserRow, LiveClient, LiveLog, SettingsCompany,
} from './clients-types';

type Meta = { ip: string; ua: string };
type Row = Record<string, any>;

/* ============================== shared helpers ============================== */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const hex = (n: number) => crypto.randomBytes(n).toString('hex');
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const asArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const COL_ID = /^[A-Za-z0-9_]{1,64}$/;

/** 20 random letters/digits, like a Firestore auto id. */
export function docId(): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const b = crypto.randomBytes(20);
  return Array.from(b, x => abc[x % abc.length]).join('');
}

/** A temporary password that passes the portal password rules (upper, lower, digit, symbol, 14 chars). */
export function makeTempPassword(): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?'];
  const all = sets.join('');
  const chars = sets.map(s => s[crypto.randomInt(s.length)]);
  while (chars.length < 14) chars.push(all[crypto.randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

/** True when the email is already a sign-in on any account table (sign-in looks emails up across all of them). */
export async function emailTaken(email: string, exceptClientId?: string): Promise<boolean> {
  const r = await one(
    `SELECT 1 FROM admins WHERE lower(email) = $1
     UNION ALL SELECT 1 FROM clients WHERE lower(email) = $1 AND id IS DISTINCT FROM $2
     UNION ALL SELECT 1 FROM internal_users WHERE lower(email) = $1
     UNION ALL SELECT 1 FROM external_users WHERE lower(email) = $1
     UNION ALL SELECT 1 FROM attorneys WHERE lower(email) = $1 LIMIT 1`, [email, exceptClientId ?? null]);
  return !!r;
}

/** Writes a medical_practice_logs row about the practice (the activity the practice's own log shows). */
export async function practiceLog(clientId: string, action: string, description: string, by: string, metadata: Record<string, unknown> = {}, meta?: Meta) {
  await q(`INSERT INTO medical_practice_logs (id, log_id, client_id, action, description, performed_by, ip_address, user_agent, metadata, "timestamp")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())`,
    [crypto.randomUUID(), `LOG-${Date.now()}-${hex(3)}`, clientId, action, description, by, meta?.ip ?? null, meta?.ua ?? null,
      JSON.stringify({ ...metadata, source: 'new-ui', ipAddress: meta?.ip, userAgent: meta?.ua })]);
}

const STATUS: Record<string, ClientStatus> = { active: 'Active', connected: 'Active', inactive: 'Inactive', invited: 'Invited', pending: 'Pending setup' };
const PRACTICE_SESSIONS_END = `UPDATE practice_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = $2 WHERE client_id = $1 AND is_active`;

/** Users attached to a practice: its internal users, plus external users and attorneys linked to it. */
const LINKED = (alias: string) =>
  `(${alias}.client_id = c.id OR (jsonb_typeof(${alias}.clients) = 'array' AND ${alias}.clients @> jsonb_build_array(jsonb_build_object('clientId', c.id))))`;

/** The board holding patients: primary purpose patients/cases, else the first selected board. */
const PATIENT_BOARD = `(SELECT b->>'boardId' FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.monday_config->'selectedBoards') = 'array' THEN c.monday_config->'selectedBoards' ELSE '[]'::jsonb END) WITH ORDINALITY AS t(b, n)
                        ORDER BY (b->>'primaryPurpose' IN ('patients','cases')) DESC, n LIMIT 1)`;

const CLIENT_SELECT = `
  SELECT c.id, c.client_id, c.name, c.practice_name, c.type, c.status, c.email, c.phone, c.website, c.address, c.emr, c.specialties,
         c.mfa_enabled, c.mfa_phone, c.invited_by, c.created_at, c.first_login_at, c.last_login, c.last_access_at, c.login_count,
         c.intake_sms_enabled, c.extra, c.dashboard_configs, c.custom_dashboard_config, c.locked_at, c.locked_by, c.lock_reason,
         (c.monday_config->>'apiKey') IS NOT NULL AND (c.monday_config->>'apiKey') <> '' AS has_api_key,
         c.monday_config->>'apiKeyLast4' AS api_key_last4,
         c.monday_config->>'workspaceId' AS workspace_id,
         CASE WHEN jsonb_typeof(c.monday_config->'selectedBoards') = 'array' THEN jsonb_array_length(c.monday_config->'selectedBoards') ELSE 0 END AS boards,
         CASE WHEN jsonb_typeof(c.monday_config->'oauthApps') = 'array' THEN jsonb_array_length(c.monday_config->'oauthApps') ELSE 0 END AS oauth_apps,
         s.last_sync_time,
         a.display_name AS invited_by_name,
         (SELECT count(*) FROM internal_users u WHERE u.client_id = c.id)::int
           + (SELECT count(*) FROM external_users u WHERE ${LINKED('u')})::int
           + (SELECT count(*) FROM attorneys u WHERE ${LINKED('u')})::int AS users,
         (SELECT count(*) FROM synced_board_items i WHERE i.client_id = c.id AND i.board_id = ${PATIENT_BOARD})::int AS patients,
         EXISTS (SELECT 1 FROM extension_configs e WHERE e.client_id = c.id AND e.is_active IS NOT FALSE) AS has_extension,
         EXISTS (SELECT 1 FROM external_companies co WHERE co.status IS DISTINCT FROM 'revoked'
                   AND (co.submit_case_config->>'enabled') = 'true'
                   AND jsonb_typeof(co.submit_case_config->'allowedClientIds') = 'array'
                   AND co.submit_case_config->'allowedClientIds' ? c.id) AS submit_case
  FROM clients c
  LEFT JOIN sync_status s ON s.id = c.id
  LEFT JOIN admins a ON a.id = lower(c.invited_by)`;

function mondayState(r: Row): MondayState {
  if (!r.has_api_key) return 'Not configured';
  return r.boards > 0 ? 'Connected' : 'Pending';
}

/** A practice row for the lists, plus its sign-in lock (migration 0006). */
export type LiveClientRow = LiveClient & { locked: boolean; lockedBy: string | null; lockReason: string | null };

function toClient(r: Row): LiveClientRow {
  const f = r.extra?.features ?? {};
  const out: LiveClient = {
    id: r.id,
    name: r.name || r.practice_name || r.email,
    type: r.type || 'Medical Practice',
    status: STATUS[String(r.status || '').toLowerCase()] ?? 'Pending setup',
    contactName: r.extra?.contactName || r.name || '',
    email: r.email || '',
    phone: r.phone || '',
    website: r.website || '',
    address: r.address || '',
    emr: r.emr || 'Not set',
    specialties: r.specialties ?? [],
    mfaEnabled: !!r.mfa_enabled,
    mfaPhone: r.mfa_phone || '',
    monday: mondayState(r),
    lastSync: iso(r.last_sync_time),
    workspaceId: r.workspace_id || '',
    boards: r.boards ?? 0,
    users: r.users ?? 0,
    patients: r.patients ?? 0,
    created: iso(r.created_at) ?? new Date(0).toISOString(),
    invitedBy: r.invited_by_name || r.invited_by || 'system',
    lastLogin: iso(r.last_login ?? r.last_access_at),
    totalLogins: r.login_count ?? 0,
    firstLogin: iso(r.first_login_at),
    intakeSms: r.intake_sms_enabled !== false,
    submitCase: typeof f.submitCase === 'boolean' ? f.submitCase : !!r.submit_case,
    extensionEnabled: typeof f.extension === 'boolean' ? f.extension : !!r.has_extension,
    hasApiKey: !!r.has_api_key,
    apiKeyLast4: r.api_key_last4 || null,
    oauthApps: r.oauth_apps ?? 0,
  };
  return Object.assign(out, { locked: !!r.locked_at, lockedBy: r.locked_by ?? null, lockReason: r.lock_reason ?? null });
}

export async function listClients(): Promise<LiveClientRow[]> {
  const rows = await q(`${CLIENT_SELECT} ORDER BY c.name`);
  return rows.map(toClient);
}

export async function getClient(id: string): Promise<LiveClient | null> {
  if (!id || id.length > 128) return null;
  const r = await one(`${CLIENT_SELECT} WHERE c.id = $1`, [id]);
  return r ? toClient(r) : null;
}

async function clientRow(id: unknown): Promise<Row> {
  if (typeof id !== 'string' || !id || id.length > 128) throw missing('Practice');
  const r = await one('SELECT * FROM clients WHERE id = $1', [id]);
  if (!r) throw missing('Practice');
  return r;
}

/* ============================== create ============================== */

export async function createClient(v: Viewer, b: any, meta: Meta) {
  const name = str(b?.name, 200);
  if (!name) throw bad('Enter the practice name.');
  const rawType = str(b?.type, 80);
  const type = !rawType || rawType.toLowerCase() === 'medical practice' ? 'Medical Practice' : rawType;
  const email = str(b?.email, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw bad('Enter a valid email address.');
  const phone = str(b?.phone, 40);
  if (phone && !/^[+\d\s().-]{7,40}$/.test(phone)) throw bad('Enter a valid phone number.');
  const website = str(b?.website, 200);
  if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(website)) throw bad('The website must start with https://');
  const address = str(b?.address, 300);
  const emr = str(b?.emr, 80);
  if (emr && !EMR_OPTIONS.includes(emr)) throw bad('Choose an EMR from the list.');
  const specialties = asArr(b?.specialties).map(String);
  if (specialties.length > 20 || specialties.some(s => !SPECIALTIES.includes(s))) throw bad('Choose specialties from the list.');
  if (await emailTaken(email)) throw bad('An account with this email already exists.');

  const id = docId();
  const clientId = `CLIENT-${Date.now()}-${hex(4)}`;
  const password = makeTempPassword();
  const hash = await bcrypt.hash(password, 12);
  await tx(async c => {
    await c.query(
      `INSERT INTO clients (id, client_id, name, practice_name, type, email, phone, website, address, emr, specialties, status, invited_by, invited_at,
         created_at, updated_at, temporary_password, password_expires_at, must_change_password, invitation_token, token_expires_at, login_count,
         mfa_enabled, intake_sms_enabled, permissions, extra)
       VALUES ($1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,'invited',$11,now(),now(),now(),$12,now() + interval '72 hours',true,$13,now() + interval '72 hours',0,
         false,true,$14,$15)`,
      [id, clientId, name, type, email, phone || null, website || null, address || null, emr || null, specialties, v.email, hash, hex(32),
        JSON.stringify({ viewPatients: true, editPatients: true, viewReports: true, manageUsers: true, configureIntegrations: false }),
        JSON.stringify({ createdVia: 'new-ui' })]);
    await c.query(
      `INSERT INTO medical_practice_logs (id, log_id, client_id, action, description, performed_by, ip_address, user_agent, metadata, "timestamp")
       VALUES ($1,$2,$3,'practice_created',$4,$5,$6,$7,$8,now())`,
      [crypto.randomUUID(), `LOG-${Date.now()}-${hex(3)}`, id, `Practice ${name} created and invited`, v.email, meta.ip, meta.ua,
        JSON.stringify({ email, clientId, source: 'new-ui', ipAddress: meta.ip, userAgent: meta.ua })]);
  });
  await audit(v, 'CREATE_CLIENT', `Created practice ${name}`, { targetClientId: id, clientId, targetEmail: email }, meta);
  // The temporary password is returned once so the admin can share it; only its bcrypt hash is stored.
  return { id, email, password };
}

/* ============================== status / MFA ============================== */

export async function setClientsActive(v: Viewer, b: any, meta: Meta) {
  const ids = asArr(b?.ids).filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 128);
  if (!ids.length || ids.length > 200) throw bad('Choose between 1 and 200 practices.');
  if (typeof b?.active !== 'boolean') throw bad('Say whether to activate or deactivate.');
  const active: boolean = b.active;
  const rows = await q('SELECT id, name, status, password_hash FROM clients WHERE id = ANY($1)', [ids]);
  if (rows.length !== new Set(ids).size) throw missing('Practice');
  let changed = 0; let sessionsEnded = 0;
  for (const r of rows) {
    const isInactive = r.status === 'inactive';
    if (active === !isInactive) continue; // already in the wanted state
    if (active) {
      const next = r.password_hash ? 'active' : 'invited';
      await q(`UPDATE clients SET status = $2, reactivated_at = now(), reactivated_by = $3, updated_at = now() WHERE id = $1`, [r.id, next, v.email]);
      await practiceLog(r.id, 'account_reactivated', `Practice reactivated by ${v.email}`, v.email, { status: next }, meta);
      await audit(v, 'REACTIVATE_CLIENT', `Reactivated practice ${r.name}`, { targetClientId: r.id, targetClientName: r.name, status: next }, meta);
    } else {
      const ended = await tx(async c => {
        await c.query(`UPDATE clients SET status = 'inactive', deactivated_at = now(), deactivated_by = $2, updated_at = now() WHERE id = $1`, [r.id, v.email]);
        const a = await c.query(PRACTICE_SESSIONS_END, [r.id, 'practice_deactivated']);
        const i = await c.query(`UPDATE internal_user_sessions SET is_active = false, invalidated_at = now(), invalidation_reason = 'practice_deactivated' WHERE client_id = $1 AND is_active`, [r.id]);
        return (a.rowCount ?? 0) + (i.rowCount ?? 0);
      });
      sessionsEnded += ended;
      await practiceLog(r.id, 'account_deactivated', `Practice deactivated by ${v.email}`, v.email, { sessionsInvalidated: ended }, meta);
      await audit(v, 'DEACTIVATE_CLIENT', `Deactivated practice ${r.name}`, { targetClientId: r.id, targetClientName: r.name, sessionsInvalidated: ended }, meta);
    }
    changed++;
  }
  return { changed, sessionsEnded };
}

export async function setClientMfa(v: Viewer, id: string, b: any, meta: Meta) {
  const c = await clientRow(id);
  const phone = b?.phone === null ? null : str(b?.phone, 20).replace(/[^\d+]/g, '');
  if (phone !== null && !/^\+\d{10,15}$/.test(phone)) throw bad('Enter the mobile number with the country code, for example +14045550134.');
  await q(`UPDATE clients SET mfa_enabled = $2, mfa_phone = $3, mfa_updated_at = now(), mfa_updated_by = $4, updated_at = now() WHERE id = $1`,
    [c.id, phone !== null, phone, v.email]);
  const action = phone ? (c.mfa_enabled ? 'mfa_updated' : 'mfa_enabled') : 'mfa_disabled';
  await practiceLog(c.id, action, phone ? `Two-step verification turned on by ${v.email}` : `Two-step verification turned off by ${v.email}`, v.email, {}, meta);
  await audit(v, phone ? 'CLIENT_MFA_ENABLED' : 'CLIENT_MFA_DISABLED', `${phone ? 'Enabled' : 'Disabled'} 2FA for practice ${c.name}`,
    { targetClientId: c.id, targetClientName: c.name, phoneLast4: phone ? phone.slice(-4) : null }, meta);
  return { mfaEnabled: phone !== null };
}

/* ============================== drawer (users + activity) ============================== */

const USER_STATUS: Record<string, string> = { active: 'Active', pending: 'Invited', revoked: 'Disabled', expired: 'Password expired' };
const pretty = (s: string) => (s || '').replace(/[_-]+/g, ' ').replace(/^\w/, m => m.toUpperCase());

export async function clientDrawer(id: string): Promise<ClientDrawerData> {
  const c = await clientRow(id);
  const users = await q(
    `SELECT id, name, email, coalesce(display_role, role) AS sub, status, 'internal' AS type FROM internal_users c2 WHERE client_id = $1
     UNION ALL SELECT u.id, u.name, u.email, coalesce(u.display_role, u.role), u.status, 'external' FROM external_users u, (SELECT $1::text AS id) c WHERE ${LINKED('u')}
     UNION ALL SELECT u.id, u.name, u.email, 'Attorney', u.status, 'attorney' FROM attorneys u, (SELECT $1::text AS id) c WHERE ${LINKED('u')}
     ORDER BY 2`, [c.id]);
  const logs = await q(
    `SELECT id, action, description, performed_by, ip_address, metadata, status, "timestamp" FROM medical_practice_logs WHERE client_id = $1
     ORDER BY "timestamp" DESC LIMIT 25`, [c.id]);
  return {
    users: users.map((u): ClientUserRow => ({ id: u.id, name: u.name || u.email, email: u.email, subRole: pretty(u.sub || ''), status: USER_STATUS[u.status] ?? pretty(u.status || ''), type: u.type })),
    logs: logs.map((l): LiveLog => ({
      id: l.id, at: iso(l.timestamp)!, user: l.performed_by || 'system', email: l.performed_by || '', role: 'Practice', practice: c.name,
      action: l.description || pretty(l.action), category: 'Practice', ip: l.ip_address || l.metadata?.ipAddress || '—',
      result: /fail|error/i.test(l.status || '') ? 'Denied' : 'OK',
    })),
    oauthApps: asArr(c.monday_config?.oauthApps).length,
  };
}

/* ============================== board catalog ============================== */

const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export interface CatalogBoard extends MBoard { slug: string }

/** One board of the synced copy of the Monday account (boards + board_columns, migration 0006). */
export interface SyncedBoard { id: string; name: string; slug: string; workspace: string; purpose: string | null; clientIds: string[] | null; columns: (MCol & { labels?: Record<string, string> })[] }

/** Every synced board with its columns in Monday order. One query. */
export async function syncedBoardList(): Promise<SyncedBoard[]> {
  const rows = await q(`
    SELECT b.id, b.name, b.slug, b.workspace, b.purpose, b.extra,
           coalesce((SELECT jsonb_agg(jsonb_build_object('id', c.column_id, 'title', c.title, 'type', c.type, 'labels', c.settings->'labels') ORDER BY c.position, c.column_id)
                       FROM board_columns c WHERE c.board_id = b.id), '[]'::jsonb) AS cols
      FROM boards b ORDER BY b.name`);
  return rows.map(r => ({
    id: String(r.id), name: r.name, slug: r.slug || slugify(r.name), workspace: r.workspace || 'Main', purpose: r.purpose ?? null,
    // Optional: a board that belongs to some practices only lists them in extra.clientIds.
    clientIds: Array.isArray(r.extra?.clientIds) ? r.extra.clientIds.map(String) : null,
    columns: asArr(r.cols).map((c: Row) => ({ id: String(c.id), title: String(c.title), type: String(c.type), ...(c.labels && typeof c.labels === 'object' ? { labels: c.labels } : {}) })),
  }));
}

/** Synced item counts per practice and board: key `${clientId}:${boardId}`. */
export async function syncedItemCounts(clientIds: string[] | null): Promise<Map<string, number>> {
  const rows = await q<{ client_id: string; board_id: string; n: number }>(
    `SELECT client_id, board_id, count(*)::int AS n FROM synced_board_items ${clientIds ? 'WHERE client_id = ANY($1::text[])' : ''} GROUP BY 1, 2`, clientIds ? [clientIds] : []);
  return new Map(rows.map(r => [`${r.client_id}:${r.board_id}`, r.n]));
}

/**
 * The boards this practice can use, from the synced copy of its Monday account (boards + board_columns):
 * real names, column titles, types and status labels, plus its synced item counts. A board still selected in
 * monday_config but missing from the synced copy is kept (marked "not in the synced copy") so it can be removed.
 * Nothing is fetched from Monday.com here. Pass `pre` to reuse one load for many practices.
 */
export async function boardCatalog(c: Row, pre?: { boards: SyncedBoard[]; counts: Map<string, number> }): Promise<CatalogBoard[]> {
  const [boards, counts] = pre ? [pre.boards, pre.counts] : await Promise.all([syncedBoardList(), syncedItemCounts([c.id])]);
  const out: CatalogBoard[] = boards
    .filter(b => !b.clientIds || b.clientIds.includes(c.id))
    .map(b => ({ id: b.id, name: b.name, workspace: b.workspace, items: counts.get(`${c.id}:${b.id}`) ?? 0, slug: b.slug, columns: b.columns.map(({ id, title, type }) => ({ id, title, type })) }));
  for (const x of asArr(c.monday_config?.selectedBoards)) {
    const id = String(x?.boardId ?? '');
    if (!/^\d{1,20}$/.test(id) || out.some(b => b.id === id)) continue;
    out.push({ id, name: `${x.boardName || `Board ${id}`} (not in the synced copy)`, workspace: x.workspace || 'Main', items: counts.get(`${c.id}:${id}`) ?? 0, slug: x.boardSlug || slugify(String(x.boardName || id)), columns: [{ id: 'name', title: 'Name', type: 'name' }] });
  }
  return out;
}

/* ============================== settings ============================== */

function toBoardCfg(bc: Row, catalog: CatalogBoard[]): BoardCfg {
  const from = bc.cascadeFilterConfig?.fromBoardSlug;
  const fromBoard = from ? catalog.find(b => b.slug === from || b.id === from) : undefined;
  const ft = bc.filterConfig?.filterType;
  return {
    boardId: String(bc.boardId), enabled: bc.enabled !== false, primary: !!bc.isPrimaryBoard, sidebar: bc.showInSidebar !== false,
    visible: asArr(bc.visibleColumns).map(String), editable: asArr(bc.editableColumns).map(String), searchable: asArr(bc.searchableColumns).map(String),
    filterType: ft && ft !== 'none' ? 'email' : 'none', filterColumn: ft && ft !== 'none' ? String(bc.filterConfig?.filterColumnId || '') : '',
    cascadeFrom: fromBoard?.id ?? '', cascadeVia: fromBoard ? String(bc.cascadeFilterConfig?.viaColumnId || '') : '',
  };
}

const DEFAULT_TEMPLATE = 'Hi {patientFirstName}, {practiceName} needs a few details before your visit. Fill in your intake form here: {link}';

async function linkedCompanies(clientId: string) {
  return q(`SELECT id, company_id, company_name, company_type, status, client_id, clients, submit_case_config FROM external_companies
            WHERE client_id = $1 OR (jsonb_typeof(clients) = 'array' AND clients @> jsonb_build_array(jsonb_build_object('clientId', $1::text)))
            ORDER BY company_name`, [clientId]);
}
const COMPANY_TYPE: Record<string, string> = { law_firm: 'Law firm', insurance: 'Insurance', medical_group: 'Medical group', other: 'Other' };
export const companyTypeLabel = (t: string | null) => (t ? COMPANY_TYPE[t] ?? pretty(t) : 'Other');
export const companyStatusLabel = (s: string | null) => ({ active: 'Active', pending: 'Pending', suspended: 'Suspended', revoked: 'Revoked' } as Record<string, string>)[s || ''] ?? 'Pending';

export async function getClientSettings(id: string): Promise<ClientSettingsData | null> {
  const [client, c, synced, counts, companies] = await Promise.all([getClient(id), clientRow(id).catch(() => null), syncedBoardList(), syncedItemCounts([id]), linkedCompanies(id)]);
  if (!client || !c) return null;
  const catalog = await boardCatalog(c, { boards: synced, counts });
  const cfg = c.custom_dashboard_config ?? {};
  const boards = asArr(cfg.boards).filter(b => b?.boardId).map(b => toBoardCfg(b, catalog));
  const ex = c.extra ?? {};
  const settings: ClientSettingsForm = {
    details: { name: client.name, email: client.email, phone: client.phone, website: client.website, address: client.address, emr: c.emr || '' },
    mode: cfg.enabled ? 'custom' : 'default',
    boards,
    updates: { enabled: cfg.updatesConfig?.enabled !== false, mode: cfg.updatesConfig?.visibilityMode === 'tagged_only' ? 'tagged' : 'all', tags: asArr(cfg.updatesConfig?.allowedTags).map(String) },
    timeline: {
      enabled: cfg.timelineConfig?.enabled !== false, milestone: cfg.timelineConfig?.showCaseCreated !== false, notes: cfg.timelineConfig?.showNotes !== false,
      boards: asArr(cfg.timelineConfig?.boardsConfig).filter(t => t?.includeInTimeline).map(t => String(t.boardId)),
    },
    features: {
      submitCase: client.submitCase, extension: client.extensionEnabled,
      exportEnabled: typeof ex.features?.exportEnabled === 'boolean' ? ex.features.exportEnabled : true,
      require2fa: !!ex.features?.require2fa, patientPage: ex.features?.patientPage !== false,
    },
    intake: {
      sms: client.intakeSms, template: typeof ex.intakeSms?.template === 'string' ? ex.intakeSms.template : DEFAULT_TEMPLATE,
      reminder: ex.intakeSms?.reminder !== false, reminderHours: ['6', '12', '24', '48'].includes(String(ex.intakeSms?.reminderHours)) ? String(ex.intakeSms.reminderHours) : '24',
    },
    submit: {
      companies: companies.filter(co => asArr(co.submit_case_config?.allowedClientIds).includes(c.id)).map(co => co.id),
      defaultBoard: typeof ex.submitCase?.defaultBoard === 'string' ? ex.submitCase.defaultBoard : (boards.find(b => b.primary)?.boardId ?? ''),
    },
  };
  return {
    client,
    settings,
    boards: catalog.map(({ slug, ...b }) => b),
    companies: companies.map((co): SettingsCompany => ({ id: co.id, name: co.company_name, type: companyTypeLabel(co.company_type), status: companyStatusLabel(co.status) })),
  };
}

const bool = (v: unknown, what: string) => { if (typeof v !== 'boolean') throw bad(`${what} must be on or off.`); return v; };
const colList = (v: unknown, what: string) => {
  const a = asArr(v);
  if (a.length > 300 || a.some(x => typeof x !== 'string' || !COL_ID.test(x))) throw bad(`${what} has an invalid column.`);
  return Array.from(new Set(a as string[]));
};

export async function saveClientSettings(v: Viewer, id: string, b: any, meta: Meta) {
  const c = await clientRow(id);
  if (!b || typeof b !== 'object') throw bad('Invalid settings.');
  const catalog = await boardCatalog(c);
  const byId = new Map(catalog.map(x => [x.id, x]));

  // ---- details
  const d = b.details ?? {};
  const name = str(d.name, 200);
  if (!name) throw bad('Enter the practice name.');
  const email = str(d.email, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw bad('Enter a valid practice email.');
  if (email !== String(c.email || '').toLowerCase() && await emailTaken(email, c.id)) throw bad('Another account already uses this email.');
  const phone = str(d.phone, 40);
  if (phone && !/^[+\d\s().-]{7,40}$/.test(phone)) throw bad('Enter a valid phone number.');
  const website = str(d.website, 200);
  if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/.test(website)) throw bad('The website must start with https://');
  const address = str(d.address, 300);
  const emr = str(d.emr, 80);

  // ---- boards
  if (b.mode !== 'default' && b.mode !== 'custom') throw bad('Choose default or custom dashboard.');
  const rawBoards = asArr(b.boards);
  if (rawBoards.length > 50) throw bad('Too many boards.');
  const seen = new Set<string>();
  const boards: BoardCfg[] = rawBoards.map((x: any) => {
    const bid = String(x?.boardId ?? '');
    if (!byId.has(bid)) throw bad('A board is not part of this practice’s Monday.com account.');
    if (seen.has(bid)) throw bad('A board is listed twice.');
    seen.add(bid);
    const visible = colList(x.visible, 'Visible columns');
    const editable = colList(x.editable, 'Editable columns').filter(cid => visible.includes(cid));
    const searchable = colList(x.searchable, 'Searchable columns').filter(cid => visible.includes(cid));
    const filterType = x.filterType === 'email' ? 'email' : x.filterType === 'none' ? 'none' : null;
    if (!filterType) throw bad('Unknown row filter.');
    const filterColumn = filterType === 'email' ? str(x.filterColumn, 64) : '';
    if (filterType === 'email' && !COL_ID.test(filterColumn)) throw bad(`Choose the email column for ${byId.get(bid)!.name}.`);
    const cascadeFrom = str(x.cascadeFrom, 20);
    const cascadeVia = cascadeFrom ? str(x.cascadeVia, 64) : '';
    if (cascadeVia && !COL_ID.test(cascadeVia)) throw bad('Invalid link column.');
    return {
      boardId: bid, enabled: bool(x.enabled, 'Board enabled'), primary: bool(x.primary, 'Primary board'), sidebar: bool(x.sidebar, 'In sidebar'),
      visible, editable, searchable, filterType, filterColumn, cascadeFrom, cascadeVia,
    };
  });
  for (const x of boards) if (x.cascadeFrom && (!seen.has(x.cascadeFrom) || x.cascadeFrom === x.boardId)) throw bad('A cascade filter points at a board that is not on this dashboard.');
  if (boards.length && boards.filter(x => x.primary).length !== 1) throw bad('Mark exactly one board as primary.');

  // ---- updates / timeline / features / intake / submit
  const u = b.updates ?? {};
  if (u.mode !== 'all' && u.mode !== 'tagged') throw bad('Choose which updates to show.');
  const tags = asArr(u.tags);
  if (tags.length > 20 || tags.some(t => typeof t !== 'string' || !/^@[\w-]{1,40}$/.test(t))) throw bad('Tags look like @public (letters, numbers, - and _).');
  const t = b.timeline ?? {};
  const tlBoards = asArr(t.boards).map(String).filter(x => seen.has(x));
  const f = b.features ?? {};
  const features = {
    submitCase: bool(f.submitCase, 'Submit case'), extension: bool(f.extension, 'Chrome extension'), exportEnabled: bool(f.exportEnabled, 'Board export'),
    require2fa: bool(f.require2fa, 'Require 2FA'), patientPage: bool(f.patientPage, 'Patient page'),
  };
  const i = b.intake ?? {};
  const sms = bool(i.sms, 'Intake SMS');
  const template = typeof i.template === 'string' ? i.template.trim() : '';
  if (template.length > 640) throw bad('Keep the SMS message under 640 characters.');
  if (sms && !template.includes('{link}')) throw bad('The SMS message must include {link}.');
  const reminderHours = String(i.reminderHours);
  if (!['6', '12', '24', '48'].includes(reminderHours)) throw bad('Choose a reminder time.');
  const s = b.submit ?? {};
  const companies = await linkedCompanies(c.id);
  const companyIds = new Set(companies.map(co => co.id));
  const allowed = asArr(s.companies).map(String);
  if (allowed.some(x => !companyIds.has(x))) throw bad('A company is not linked to this practice.');
  const defaultBoard = str(s.defaultBoard, 20);
  if (defaultBoard && defaultBoard !== 'none' && !seen.has(defaultBoard) && !byId.has(defaultBoard)) throw bad('Choose a board for new cases.');

  // ---- build the portal-shaped custom dashboard config, keeping fields this page does not edit
  const prev = c.custom_dashboard_config ?? {};
  const prevBoards = new Map(asArr(prev.boards).filter(x => x?.boardId).map(x => [String(x.boardId), x]));
  const cfg = {
    ...prev,
    enabled: b.mode === 'custom',
    boards: boards.map(x => {
      const cb = byId.get(x.boardId)!;
      const old = prevBoards.get(x.boardId) ?? {};
      const from = x.cascadeFrom ? byId.get(x.cascadeFrom) : undefined;
      const out: Row = {
        ...old, boardId: x.boardId, boardName: old.boardName || cb.name, boardSlug: old.boardSlug || cb.slug,
        enabled: x.enabled, showInSidebar: x.sidebar, isPrimaryBoard: x.primary,
        visibleColumns: x.visible, editableColumns: x.editable, searchableColumns: x.searchable,
        filterConfig: x.filterType === 'email' ? { ...(old.filterConfig ?? {}), filterType: 'email', filterColumnId: x.filterColumn } : { filterType: 'none', filterColumnId: '' },
        exportConfig: { formats: ['csv', 'xlsx'], excludedColumns: [], ...(old.exportConfig ?? {}), enabled: features.exportEnabled },
        clientId: c.id, clientName: name,
      };
      if (from && x.cascadeVia) out.cascadeFilterConfig = { fromBoardSlug: from.slug, viaColumnId: x.cascadeVia };
      else delete out.cascadeFilterConfig;
      return out;
    }),
    updatesConfig: { enabled: bool(u.enabled, 'Updates'), visibilityMode: u.mode === 'tagged' ? 'tagged_only' : 'all', allowedTags: tags },
    timelineConfig: {
      ...(prev.timelineConfig ?? {}),
      enabled: bool(t.enabled, 'Timeline'), showCaseCreated: bool(t.milestone, 'Case created milestone'), showNotes: bool(t.notes, 'Notes'),
      boardsConfig: boards.map(x => ({ boardId: x.boardId, boardSlug: byId.get(x.boardId)!.slug, boardName: byId.get(x.boardId)!.name, includeInTimeline: tlBoards.includes(x.boardId) })),
    },
    updatedAt: new Date().toISOString(),
    updatedBy: v.email,
  };
  const extra = {
    features,
    intakeSms: { template: template || DEFAULT_TEMPLATE, reminder: bool(i.reminder, 'Reminder'), reminderHours },
    submitCase: { defaultBoard: defaultBoard === 'none' ? '' : defaultBoard },
  };

  const changed: string[] = [];
  if (name !== c.name || email !== String(c.email || '').toLowerCase() || phone !== (c.phone || '') || website !== (c.website || '') || address !== (c.address || '') || emr !== (c.emr || '')) changed.push('details');
  if (JSON.stringify(c.custom_dashboard_config ?? null) !== JSON.stringify(cfg)) changed.push('dashboard');
  if (sms !== (c.intake_sms_enabled !== false)) changed.push('intake_sms');

  await tx(async db => {
    await db.query(
      `UPDATE clients SET name = $2, practice_name = $2, email = $3, phone = $4, website = $5, address = $6, emr = $7, intake_sms_enabled = $8,
         custom_dashboard_config = $9, extra = extra || $10::jsonb, updated_at = now() WHERE id = $1`,
      [c.id, name, email, phone || null, website || null, address || null, emr || null, sms, JSON.stringify(cfg), JSON.stringify(extra)]);
    // Which linked companies may submit cases to this practice lives on each company (submit_case_config.allowedClientIds).
    for (const co of companies) {
      const sc = co.submit_case_config ?? {};
      const list: string[] = asArr(sc.allowedClientIds).map(String);
      const want = allowed.includes(co.id);
      if (want === list.includes(c.id)) continue;
      const next = want ? [...list, c.id] : list.filter(x => x !== c.id);
      await db.query(`UPDATE external_companies SET submit_case_config = $2, updated_at = now() WHERE id = $1`,
        [co.id, JSON.stringify({ ...sc, allowedClientIds: next, defaultClientId: next.includes(sc.defaultClientId) ? sc.defaultClientId : next[0] ?? null })]);
      changed.push(`submit_case:${co.company_name}`);
    }
  });
  await practiceLog(c.id, 'practice_settings_updated', `Practice settings updated by ${v.email}`, v.email, { sections: changed }, meta);
  await audit(v, 'UPDATE_CLIENT_SETTINGS', `Updated settings for practice ${name}`, { targetClientId: c.id, targetClientName: name, sections: changed, mode: b.mode, boards: boards.length }, meta);
  return { ok: true, changed };
}

