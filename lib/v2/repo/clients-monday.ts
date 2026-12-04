// Monday.com settings of a practice (clients.monday_config), admin side.
// The API key and OAuth client secrets are stored encrypted (same AES-256-CBC format and ENCRYPTION_KEY
// as lib/decrypt-api-key.ts) and are NEVER returned: callers get hasApiKey / apiKeyLast4 / hasSecret only.
import crypto from 'node:crypto';
import { one, q } from '../db';
import { audit, bad, iso, missing, type Viewer } from '../guard';
import { BOARD_PURPOSES, guessPurpose } from '@/app/ui-preview/_mock/admin';
import { splitList, validateOAuthApp } from '@/lib/monday-oauth-app-validation';
import { boardCatalog, listClients, practiceLog, syncedBoardList, syncedItemCounts, type SyncedBoard } from './clients';
import type { LiveMondayState, LiveOAuthApp, MondayPageData } from './clients-types';

type Meta = { ip: string; ua: string };
type Row = Record<string, any>;
const asArr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/* ---------- encryption (compatible with lib/decrypt-api-key.ts) ---------- */

function encrypt(plain: string): string {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) throw bad('Encryption is not set up on this server, so secrets cannot be saved.');
  const key = crypto.scryptSync(secret, 'salt', 32);
  const iv = crypto.randomBytes(16);
  const c = crypto.createCipheriv('aes-256-cbc', key, iv);
  return iv.toString('hex') + ':' + c.update(plain, 'utf8', 'hex') + c.final('hex');
}

/* ---------- purposes: UI label <-> stored key (keys used by the portal's boards pages) ---------- */

const PURPOSE_KEY: Record<string, string> = {
  'Case management': 'cases', Appointments: 'appointments', Scheduling: 'scheduling', 'Contact directory': 'contacts',
  'Company directory': 'companies', 'Location directory': 'locations', 'Orders & procedures': 'orders',
  'Deposition requests': 'depositions', Documents: 'documents', Custom: 'custom',
};
const PURPOSE_LABEL = Object.fromEntries(Object.entries(PURPOSE_KEY).map(([l, k]) => [k, l]));
const purposeLabel = (key: unknown, boardName: string) => PURPOSE_LABEL[String(key)] ?? guessPurpose(boardName);

/* ---------- read ---------- */

function toApp(a: Row): LiveOAuthApp {
  return {
    appId: String(a.appId ?? ''), clientId: String(a.clientId ?? ''), name: String(a.name || `App ${a.appId}`),
    redirectUrls: asArr(a.redirectUris).map(String), scopes: asArr(a.scopes).join(', '),
    tokenUrl: a.tokenUrl && a.tokenUrl !== 'https://auth.monday.com/oauth2/token' ? String(a.tokenUrl) : '',
    isDefault: a.isDefault === true, created: iso(a.createdAt ?? a.updatedAt) ?? new Date(0).toISOString(), hasSecret: !!a.clientSecret,
  };
}

async function stateFor(c: Row, pre?: { boards: SyncedBoard[]; counts: Map<string, number> }): Promise<LiveMondayState> {
  const mc = c.monday_config ?? {};
  const boards = await boardCatalog(c, pre);
  const selected: Record<string, string> = {};
  for (const b of asArr(mc.selectedBoards)) if (b?.boardId) selected[String(b.boardId)] = purposeLabel(b.primaryPurpose, String(b.boardName || ''));
  const hasApiKey = typeof mc.apiKey === 'string' && mc.apiKey.length > 0;
  return {
    hasApiKey,
    apiKeyLast4: hasApiKey ? (mc.apiKeyLast4 ?? null) : null,
    fetched: hasApiKey && (boards.length > 0 || !!mc.boardsFetchedAt),
    fetchedAt: iso(mc.boardsFetchedAt ?? mc.lastUpdated) ?? null,
    selected,
    apps: asArr(mc.oauthApps).filter(a => a?.appId).map(toApp),
    boards: boards.map(({ slug, ...b }) => b),
    dashboards: asArr(c.dashboard_configs).length,
  };
}

export async function mondayPageData(): Promise<MondayPageData> {
  // One parallel batch: practices, their Monday settings, the synced boards/columns and item counts.
  const [clients, rows, boards, counts] = await Promise.all([
    listClients(),
    q('SELECT id, monday_config, dashboard_configs, custom_dashboard_config FROM clients'),
    syncedBoardList(),
    syncedItemCounts(null),
  ]);
  const monday: Record<string, LiveMondayState> = {};
  await Promise.all(rows.map(async r => { monday[r.id] = await stateFor(r, { boards, counts }); }));
  return { clients, monday };
}

async function clientRow(id: unknown): Promise<Row> {
  if (typeof id !== 'string' || !id || id.length > 128) throw missing('Practice');
  const r = await one('SELECT id, name, monday_config, dashboard_configs, custom_dashboard_config FROM clients WHERE id = $1', [id]);
  if (!r) throw missing('Practice');
  return r;
}

/** Merge keys into monday_config (creating it if missing). Values here never include plaintext secrets. */
async function patchConfig(id: string, patch: Record<string, unknown>) {
  await q(`UPDATE clients SET monday_config = coalesce(monday_config, '{}'::jsonb) || $2::jsonb, updated_at = now() WHERE id = $1`, [id, JSON.stringify(patch)]);
}

/* ---------- API key ---------- */

export async function saveApiKey(v: Viewer, id: string, b: any, meta: Meta) {
  const c = await clientRow(id);
  const key = typeof b?.apiKey === 'string' ? b.apiKey.trim() : '';
  if (key.length < 20 || key.length > 2000 || /\s/.test(key)) throw bad('That does not look like a Monday.com API token.');
  await patchConfig(c.id, { apiKey: encrypt(key), apiKeyLast4: key.slice(-4), lastUpdated: new Date().toISOString(), updatedBy: v.email });
  await practiceLog(c.id, 'monday_api_key_updated', `Monday.com API key changed by ${v.email}`, v.email, {}, meta);
  await audit(v, 'UPDATE_MONDAY_API_KEY', `Changed the Monday.com API key for ${c.name}`, { targetClientId: c.id, targetClientName: c.name, last4: key.slice(-4) }, meta);
  return { hasApiKey: true, apiKeyLast4: key.slice(-4) };
}

/**
 * "Fetch boards". The new UI does not call Monday.com: it re-reads the synced copy of the Monday account
 * (boards + board_columns, kept up to date by the sync) and stamps boardsFetchedAt.
 */
export async function refreshBoards(v: Viewer, id: string, meta: Meta) {
  const c = await clientRow(id);
  if (!c.monday_config?.apiKey) throw bad('Save the API key first.');
  const boards = await boardCatalog(c);
  const now = new Date().toISOString();
  await Promise.all([
    patchConfig(c.id, { boardsFetchedAt: now }),
    audit(v, 'REFRESH_MONDAY_BOARDS', `Refreshed the board list for ${c.name} from the synced copy`, { targetClientId: c.id, boards: boards.length }, meta),
  ]);
  return { boards: boards.length, fetchedAt: now, columns: boards.reduce((n, b) => n + b.columns.length, 0) };
}

/* ---------- board selection ---------- */

export async function saveBoards(v: Viewer, id: string, b: any, meta: Meta) {
  const c = await clientRow(id);
  if (!c.monday_config?.apiKey) throw bad('Save the API key first.');
  const sel = b?.selected;
  if (!sel || typeof sel !== 'object' || Array.isArray(sel)) throw bad('Invalid board selection.');
  const entries = Object.entries(sel as Record<string, unknown>);
  if (!entries.length) throw bad('Select at least one board.');
  if (entries.length > 200) throw bad('Too many boards.');
  const catalog = new Map((await boardCatalog(c)).map(x => [x.id, x]));
  const prev = new Map(asArr(c.monday_config?.selectedBoards).filter(x => x?.boardId).map(x => [String(x.boardId), x]));
  const selectedBoards = entries.map(([boardId, purpose]) => {
    const cb = catalog.get(boardId);
    if (!cb) throw bad('A board is not part of this practice’s Monday.com account.');
    if (typeof purpose !== 'string' || !BOARD_PURPOSES.includes(purpose)) throw bad(`Choose a purpose for ${cb.name}.`);
    const key = PURPOSE_KEY[purpose];
    const old = prev.get(boardId) ?? {};
    return {
      ...old, boardId, boardName: cb.name.endsWith(' (not in the synced copy)') ? old.boardName || cb.name : cb.name, boardSlug: old.boardSlug || cb.slug, workspace: cb.workspace, itemsCount: cb.items,
      purposes: [key], primaryPurpose: key, isActive: old.isActive !== false,
    };
  });
  await patchConfig(c.id, { selectedBoards, lastUpdated: new Date().toISOString(), updatedBy: v.email });
  await practiceLog(c.id, 'monday_boards_updated', `Monday.com board selection changed by ${v.email}`, v.email, { boards: selectedBoards.length }, meta);
  await audit(v, 'UPDATE_MONDAY_BOARDS', `Saved ${selectedBoards.length} Monday.com boards for ${c.name}`,
    { targetClientId: c.id, targetClientName: c.name, boards: selectedBoards.map(x => ({ id: x.boardId, purpose: x.primaryPurpose })) }, meta);
  return { boards: selectedBoards.length };
}

/* ---------- OAuth apps ---------- */

export async function saveOAuthApp(v: Viewer, id: string, appIdParam: string | null, b: any, meta: Meta) {
  const c = await clientRow(id);
  const apps: Row[] = asArr(c.monday_config?.oauthApps).filter(a => a?.appId);
  const isNew = appIdParam === null;
  const appId = isNew ? String(b?.appId ?? '').trim() : appIdParam;
  const existing = apps.find(a => String(a.appId) === appId);
  if (!isNew && !existing) throw missing('OAuth app');
  if (isNew && existing) throw bad('An app with this App ID already exists for this client.');
  if (isNew && apps.length >= 20) throw bad('At most 20 OAuth apps per practice.');

  const redirectUris = Array.isArray(b?.redirectUrls) ? b.redirectUrls.map(String).map((s: string) => s.trim()).filter(Boolean)
    : typeof b?.redirectUrls === 'string' ? b.redirectUrls.split('\n').map((s: string) => s.trim()).filter(Boolean) : [];
  const scopes = typeof b?.scopes === 'string' ? splitList(b.scopes) : asArr(b?.scopes).map(String);
  const fields = {
    appId, name: typeof b?.name === 'string' ? b.name.trim() : '', clientId: typeof b?.clientId === 'string' ? b.clientId.trim() : '',
    clientSecret: typeof b?.clientSecret === 'string' ? b.clientSecret.trim() : '', redirectUris, scopes,
    tokenUrl: typeof b?.tokenUrl === 'string' ? b.tokenUrl.trim() : '',
  };
  const errors = validateOAuthApp(fields, { requireSecret: isNew });
  const first = Object.values(errors)[0];
  if (first) throw bad(first);
  const isDefault = b?.isDefault === true || (isNew && apps.length === 0);
  const now = new Date().toISOString();
  const stored: Row = {
    ...(existing ?? { createdAt: now }), appId, name: fields.name || `App ${appId}`, clientId: fields.clientId,
    redirectUris, scopes, tokenUrl: fields.tokenUrl || undefined, isDefault, updatedAt: now, updatedBy: v.email,
  };
  if (fields.clientSecret) stored.clientSecret = encrypt(fields.clientSecret);
  if (!stored.tokenUrl) delete stored.tokenUrl;
  let next = isNew ? [...apps, stored] : apps.map(a => (String(a.appId) === appId ? stored : a));
  if (isDefault) next = next.map(a => ({ ...a, isDefault: String(a.appId) === appId }));
  else if (!next.some(a => a.isDefault) && next.length) next[0] = { ...next[0], isDefault: true };
  await patchConfig(c.id, { oauthApps: next });
  await practiceLog(c.id, isNew ? 'monday_oauth_app_added' : 'monday_oauth_app_updated', `Extension OAuth app ${appId} ${isNew ? 'added' : 'updated'} by ${v.email}`, v.email, { appId }, meta);
  await audit(v, isNew ? 'ADD_MONDAY_OAUTH_APP' : 'UPDATE_MONDAY_OAUTH_APP', `${isNew ? 'Added' : 'Updated'} OAuth app ${appId} for ${c.name}`,
    { targetClientId: c.id, appId, secretChanged: !!fields.clientSecret, isDefault }, meta);
  return { appId };
}

export async function deleteOAuthApp(v: Viewer, id: string, appId: string, meta: Meta) {
  const c = await clientRow(id);
  const apps: Row[] = asArr(c.monday_config?.oauthApps).filter(a => a?.appId);
  const app = apps.find(a => String(a.appId) === appId);
  if (!app) throw missing('OAuth app');
  let next = apps.filter(a => a !== app);
  if (app.isDefault && next.length) next = next.map((a, i) => ({ ...a, isDefault: i === 0 }));
  await patchConfig(c.id, { oauthApps: next });
  await practiceLog(c.id, 'monday_oauth_app_removed', `Extension OAuth app ${appId} removed by ${v.email}`, v.email, { appId }, meta);
  await audit(v, 'DELETE_MONDAY_OAUTH_APP', `Removed OAuth app ${appId} for ${c.name}`, { targetClientId: c.id, appId }, meta);
  return { removed: appId };
}
