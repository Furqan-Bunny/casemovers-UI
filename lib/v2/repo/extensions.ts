// Extension configs (extension_configs + extension_config_versions). Shapes match ExtConfig in app/ui-preview/_mock/admin.ts.
// Each version stores the config JSON gzipped in a bytea. List views never select the gzip column; only
// downloadVersion() unzips one version and returns the parsed JSON. Admin only.
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { one, q, tx } from '../db';
import { audit, bad, iso, missing, newId, type Viewer } from '../guard';

type Meta = { ip: string; ua: string };

export interface ExtVersionRow { version: number; published: string; by: string; notes: string; sizeKb: number; minExt?: string; restoredFrom?: number | null; sha256?: string }
export interface ExtConfigRow {
  id: string; clientId: string; name: string; description: string; isDefault: boolean; wholeCompany: boolean;
  assigned: string[]; versions: ExtVersionRow[];
}
export interface ExtUser { id: string; name: string; email: string; subRole: string; status: 'Active' | 'Disabled' | 'Password expired'; extensionOff: boolean }
export interface ExtensionsData {
  clients: { id: string; name: string }[];
  configs: ExtConfigRow[];
  users: Record<string, ExtUser[]>;  // internal users per practice, for the assign dialog
}

const MAX_RAW = 5 * 1024 * 1024;       // what we accept from the browser
const MAX_GZIP = 900 * 1024;           // what fits in one version (same limit as the portal)
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const kb = (n: number | null | undefined) => Math.round(((n ?? 0) / 1024) * 10) / 10;

export async function loadExtensions(): Promise<ExtensionsData> {
  const [clients, cfgs, versions, users] = await Promise.all([
    q<{ id: string; name: string }>(`SELECT id, coalesce(name, practice_name, email) AS name FROM clients ORDER BY 2`),
    q(`SELECT id, client_id, name, description, is_active, assigned_to_company, version, created_by, updated_at FROM extension_configs`),
    // No gzip here on purpose.
    q(`SELECT config_id, version, sha256, size_bytes, compressed_bytes, notes, extension_min_version, restored_from, published_by, published_at
       FROM extension_config_versions ORDER BY config_id, version DESC`),
    q(`SELECT id, client_id, name, email, role, display_role, status, password_expires_at, extension_access, extension_config_ids
       FROM internal_users ORDER BY name`),
  ]);
  const byCfg = new Map<string, ExtVersionRow[]>();
  for (const v of versions) {
    const list = byCfg.get(v.config_id) ?? [];
    list.push({
      version: v.version, published: iso(v.published_at) ?? new Date(0).toISOString(), by: v.published_by || 'system', notes: v.notes || '',
      sizeKb: kb(v.size_bytes), minExt: v.extension_min_version || undefined, restoredFrom: v.restored_from ?? null, sha256: v.sha256 ? String(v.sha256).slice(0, 12) : undefined,
    });
    byCfg.set(v.config_id, list);
  }
  const assigned = new Map<string, string[]>();
  const usersByClient: Record<string, ExtUser[]> = {};
  for (const u of users) {
    for (const id of (u.extension_config_ids as string[] | null) ?? []) assigned.set(id, [...(assigned.get(id) ?? []), u.id]);
    if (!u.client_id) continue;
    const expired = u.status === 'pending' && u.password_expires_at && new Date(u.password_expires_at).getTime() < Date.now();
    (usersByClient[u.client_id] ??= []).push({
      id: u.id, name: u.name || u.email, email: u.email, subRole: u.display_role || (u.role === 'provider' ? 'Provider' : 'Non-provider'),
      status: u.status === 'revoked' || u.status === 'inactive' ? 'Disabled' : expired ? 'Password expired' : 'Active', extensionOff: u.extension_access === false,
    });
  }
  const configs: ExtConfigRow[] = cfgs.map(c => {
    const vs = byCfg.get(c.id) ?? [];
    return {
      id: c.id, clientId: c.client_id, name: c.name, description: c.description || '', isDefault: !!c.is_active, wholeCompany: !!c.assigned_to_company,
      assigned: assigned.get(c.id) ?? [],
      // Legacy docs without a versions row still show one line so the table has something to render.
      versions: vs.length ? vs : [{ version: c.version ?? 1, published: iso(c.updated_at) ?? new Date(0).toISOString(), by: c.created_by || 'system', notes: 'Legacy config', sizeKb: 0 }],
    };
  });
  return { clients, configs, users: usersByClient };
}

/* ---------- validation + cleaning (same intent as the portal's sanitizer) ---------- */

interface SanitizeReport { removedSecrets: string[]; droppedScopedKeys: string[]; scrubbedFilterDefaults: number; droppedTopLevelKeys: string[]; unknownTopLevelKeys: string[] }
const KNOWN = ['configName', 'name', 'identifier', 'configIdentifier', 'version', 'boards', 'quickReports', 'columns', 'forms', 'settings', 'theme'];

function clean(json: Record<string, any>): { out: Record<string, any>; report: SanitizeReport } {
  const report: SanitizeReport = { removedSecrets: [], droppedScopedKeys: [], scrubbedFilterDefaults: 0, droppedTopLevelKeys: [], unknownTopLevelKeys: [] };
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(json)) {
    if (/key|token|secret|password|credential/i.test(k)) { report.removedSecrets.push(k); continue; }
    if (/patient|cache|bucket/i.test(k)) { report.droppedTopLevelKeys.push(k); continue; }
    if (/profile/i.test(k)) { report.droppedScopedKeys.push(k); continue; }
    if (/filter/i.test(k) && v && typeof v === 'object') {
      const f: Record<string, any> = {};
      for (const [fk, fv] of Object.entries(v)) { if (typeof fv === 'string' && fv) { report.scrubbedFilterDefaults++; f[fk] = ''; } else f[fk] = fv; }
      out[k] = f;
      continue;
    }
    if (!KNOWN.includes(k)) report.unknownTopLevelKeys.push(k);
    out[k] = v;
  }
  return { out, report };
}

function pack(raw: unknown, minExt: unknown) {
  if (typeof raw !== 'string' || !raw.trim()) throw bad('Choose a JSON file to upload.');
  if (raw.length > MAX_RAW) throw bad('The file is too large (5 MB max).');
  let json: unknown;
  try { json = JSON.parse(raw); } catch (e: any) { throw bad(`Invalid JSON file: ${String(e?.message || 'could not parse').slice(0, 200)}`); }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw bad('The file must contain one JSON object, not a list or a value.');
  const min = typeof minExt === 'string' ? minExt.trim() : '';
  if (min && !VERSION_RE.test(min)) throw bad('Minimum extension version must look like 4.30.0');
  const { out, report } = clean(json as Record<string, any>);
  if (!out.boards) throw bad('No "boards" section found. The extension needs at least one board.');
  const text = JSON.stringify(out);
  const gzip = zlib.gzipSync(text, { level: 9 });
  if (gzip.length > MAX_GZIP) throw bad('The config is too large after compression (900 KB max).');
  return {
    gzip, report, minExt: min || null, sizeBytes: Buffer.byteLength(text), compressedBytes: gzip.length,
    sha256: crypto.createHash('sha256').update(text).digest('hex'),
    configName: typeof out.configName === 'string' ? out.configName.slice(0, 200) : typeof out.name === 'string' ? out.name.slice(0, 200) : null,
    identifier: typeof out.identifier === 'string' ? out.identifier.slice(0, 200) : typeof out.configIdentifier === 'string' ? out.configIdentifier.slice(0, 200) : null,
  };
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function config(id: string) {
  const c = await one<Record<string, any>>(`SELECT id, client_id, name, version, is_active, assigned_to_company FROM extension_configs WHERE id = $1`, [id]);
  if (!c) throw missing('Config');
  return c;
}

async function latestVersion(c: { query: (s: string, p: unknown[]) => Promise<{ rows: any[] }> }, id: string, fallback: number) {
  const r = await c.query(`SELECT max(version) AS v FROM extension_config_versions WHERE config_id = $1`, [id]);
  return Math.max(r.rows[0]?.v ?? 0, fallback);
}

/* ---------- writes ---------- */

export async function createConfig(v: Viewer, b: any, meta: Meta) {
  const clientId = text(b?.clientId, 100);
  const client = await one<{ id: string; name: string }>(`SELECT id, name FROM clients WHERE id = $1`, [clientId]);
  if (!client) throw bad('Choose a practice.');
  const name = text(b?.name, 120);
  if (!name) throw bad('Enter a name for the config.');
  const p = pack(b?.json, b?.minExt);
  const id = newId();
  const isFirst = await one(`SELECT 1 FROM extension_configs WHERE client_id = $1 LIMIT 1`, [clientId]).then(r => !r);
  await tx(async c => {
    await c.query(
      `INSERT INTO extension_configs (id, client_id, name, description, is_active, assigned_to_company, version, sha256, size_bytes, compressed_bytes,
         config_name, config_identifier, extension_min_version, created_at, updated_at, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,false,1,$6,$7,$8,$9,$10,$11,now(),now(),$12,$12)`,
      [id, clientId, name, text(b?.description, 500) || null, isFirst, p.sha256, p.sizeBytes, p.compressedBytes, p.configName, p.identifier, p.minExt, v.email]);
    await c.query(
      `INSERT INTO extension_config_versions (config_id, id, version, sha256, size_bytes, compressed_bytes, gzip, notes, extension_min_version, sanitize_report, restored_from, published_by, published_at)
       VALUES ($1,'1',1,$2,$3,$4,$5,$6,$7,$8,NULL,$9,now())`,
      [id, p.sha256, p.sizeBytes, p.compressedBytes, p.gzip, text(b?.notes, 1000) || 'Initial upload', p.minExt, JSON.stringify(p.report), v.email]);
  });
  await audit(v, 'EXTENSION_CONFIG_CREATED', `Uploaded extension config "${name}" for ${client.name}`,
    { configId: id, clientId, version: 1, sha256: p.sha256, sizeBytes: p.sizeBytes, compressedBytes: p.compressedBytes, setActive: isFirst }, meta);
  return { id, version: 1, isDefault: isFirst, report: p.report };
}

export async function publishVersion(v: Viewer, id: string, b: any, meta: Meta) {
  const cfg = await config(id);
  const p = pack(b?.json, b?.minExt);
  const version = await tx(async c => {
    await c.query(`SELECT id FROM extension_configs WHERE id = $1 FOR UPDATE`, [id]);
    const next = (await latestVersion(c, id, cfg.version ?? 1)) + 1;
    await c.query(
      `INSERT INTO extension_config_versions (config_id, id, version, sha256, size_bytes, compressed_bytes, gzip, notes, extension_min_version, sanitize_report, restored_from, published_by, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NULL,$11,now())`,
      [id, String(next), next, p.sha256, p.sizeBytes, p.compressedBytes, p.gzip, text(b?.notes, 1000), p.minExt, JSON.stringify(p.report), v.email]);
    await c.query(
      `UPDATE extension_configs SET version = $2, sha256 = $3, size_bytes = $4, compressed_bytes = $5, extension_min_version = $6,
         config_name = coalesce($7, config_name), config_identifier = coalesce($8, config_identifier), updated_at = now(), updated_by = $9 WHERE id = $1`,
      [id, next, p.sha256, p.sizeBytes, p.compressedBytes, p.minExt, p.configName, p.identifier, v.email]);
    return next;
  });
  await audit(v, 'EXTENSION_CONFIG_VERSION_PUBLISHED', `Published v${version} of extension config "${cfg.name}"`,
    { configId: id, clientId: cfg.client_id, version, sha256: p.sha256, sizeBytes: p.sizeBytes }, meta);
  return { version, report: p.report };
}

export async function restoreVersion(v: Viewer, id: string, b: any, meta: Meta) {
  const cfg = await config(id);
  const from = Number(b?.version);
  if (!Number.isInteger(from) || from < 1) throw bad('Choose a version to restore.');
  const version = await tx(async c => {
    await c.query(`SELECT id FROM extension_configs WHERE id = $1 FOR UPDATE`, [id]);
    const src = (await c.query(`SELECT sha256, size_bytes, compressed_bytes, gzip, extension_min_version, sanitize_report FROM extension_config_versions WHERE config_id = $1 AND version = $2`, [id, from])).rows[0];
    if (!src) throw missing('Version');
    if (!src.gzip) throw bad('That version has no stored file to restore.');
    const next = (await latestVersion(c, id, cfg.version ?? 1)) + 1;
    await c.query(
      `INSERT INTO extension_config_versions (config_id, id, version, sha256, size_bytes, compressed_bytes, gzip, notes, extension_min_version, sanitize_report, restored_from, published_by, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())`,
      [id, String(next), next, src.sha256, src.size_bytes, src.compressed_bytes, src.gzip, `Restored from v${from}`, src.extension_min_version, src.sanitize_report ? JSON.stringify(src.sanitize_report) : null, from, v.email]);
    await c.query(
      `UPDATE extension_configs SET version = $2, sha256 = $3, size_bytes = $4, compressed_bytes = $5, extension_min_version = $6, updated_at = now(), updated_by = $7 WHERE id = $1`,
      [id, next, src.sha256, src.size_bytes, src.compressed_bytes, src.extension_min_version, v.email]);
    return next;
  });
  await audit(v, 'EXTENSION_CONFIG_RESTORED', `Restored v${from} of extension config "${cfg.name}" as v${version}`, { configId: id, clientId: cfg.client_id, version, restoredFrom: from }, meta);
  return { version };
}

export async function updateConfig(v: Viewer, id: string, b: any, meta: Meta) {
  const cfg = await config(id);
  if (b?.active === true) {
    // One active (practice default) config per practice.
    await tx(async c => {
      await c.query(`UPDATE extension_configs SET is_active = (id = $1), updated_at = CASE WHEN id = $1 OR is_active THEN now() ELSE updated_at END, updated_by = CASE WHEN id = $1 OR is_active THEN $3 ELSE updated_by END WHERE client_id = $2`,
        [id, cfg.client_id, v.email]);
    });
    await audit(v, 'EXTENSION_CONFIG_SET_ACTIVE', `Set "${cfg.name}" as the practice default extension config`, { configId: id, clientId: cfg.client_id }, meta);
  }
  if (typeof b?.assignedToCompany === 'boolean') {
    await q(`UPDATE extension_configs SET assigned_to_company = $2, updated_at = now(), updated_by = $3 WHERE id = $1`, [id, b.assignedToCompany, v.email]);
    await audit(v, b.assignedToCompany ? 'EXTENSION_CONFIG_ASSIGNED_TO_COMPANY' : 'EXTENSION_CONFIG_UNASSIGNED_FROM_COMPANY',
      `${b.assignedToCompany ? 'Assigned' : 'Removed'} "${cfg.name}" ${b.assignedToCompany ? 'to' : 'from'} the whole company`, { configId: id, clientId: cfg.client_id }, meta);
  }
  if (Array.isArray(b?.assigned)) {
    const want = Array.from(new Set(b.assigned.map(String))) as string[];
    // Only internal users of this config's practice can be assigned.
    const ok = await q<{ id: string }>(`SELECT id FROM internal_users WHERE client_id = $1 AND id = ANY($2::text[])`, [cfg.client_id, want]);
    if (ok.length !== want.length) throw bad('Some of the selected users are not at this practice.');
    const changed = await tx(async c => {
      const added = await c.query(
        `UPDATE internal_users SET extension_config_ids = array_append(coalesce(extension_config_ids, '{}'), $1),
           extension_default_config_id = coalesce(extension_default_config_id, $1), updated_at = now()
         WHERE client_id = $2 AND id = ANY($3::text[]) AND NOT ($1 = ANY(coalesce(extension_config_ids, '{}'))) RETURNING id`, [id, cfg.client_id, want]);
      const removed = await c.query(
        `UPDATE internal_users SET extension_config_ids = array_remove(extension_config_ids, $1),
           extension_default_config_id = CASE WHEN extension_default_config_id = $1 THEN NULL ELSE extension_default_config_id END, updated_at = now()
         WHERE client_id = $2 AND NOT (id = ANY($3::text[])) AND $1 = ANY(coalesce(extension_config_ids, '{}')) RETURNING id`, [id, cfg.client_id, want]);
      return { added: added.rowCount ?? 0, removed: removed.rowCount ?? 0 };
    });
    await audit(v, 'EXTENSION_CONFIG_USERS_ASSIGNED', `Changed who gets extension config "${cfg.name}"`, { configId: id, clientId: cfg.client_id, users: want.length, ...changed }, meta);
  }
  return { ok: true };
}

export async function deleteConfig(v: Viewer, id: string, meta: Meta) {
  const cfg = await config(id);
  const users = await one<{ n: number }>(`SELECT count(*)::int AS n FROM internal_users WHERE $1 = ANY(coalesce(extension_config_ids, '{}'))`, [id]);
  if ((users?.n ?? 0) > 0) throw bad(`It is assigned to ${users!.n} user(s). Unassign it first.`);
  const versions = await tx(async c => {
    const r = await c.query(`DELETE FROM extension_config_versions WHERE config_id = $1`, [id]);
    await c.query(`DELETE FROM extension_configs WHERE id = $1`, [id]);
    return r.rowCount ?? 0;
  });
  await audit(v, 'EXTENSION_CONFIG_DELETED', `Deleted extension config "${cfg.name}" and ${versions} version(s)`, { configId: id, clientId: cfg.client_id, versionsDeleted: versions, wasActive: !!cfg.is_active }, meta);
  return { versionsDeleted: versions };
}

/** One version's JSON (unzipped and parsed). */
export async function downloadVersion(v: Viewer, id: string, version: number, meta: Meta) {
  const cfg = await config(id);
  if (!Number.isInteger(version) || version < 1) throw bad('Invalid version.');
  const row = await one<{ gzip: Buffer | null }>(`SELECT gzip FROM extension_config_versions WHERE config_id = $1 AND version = $2`, [id, version]);
  if (!row) throw missing('Version');
  if (!row.gzip) throw bad('That version has no stored file.');
  let json: unknown;
  try { json = JSON.parse(zlib.gunzipSync(row.gzip).toString('utf8')); } catch { throw bad('The stored file could not be read.'); }
  await audit(v, 'EXTENSION_CONFIG_DOWNLOADED', `Downloaded v${version} of extension config "${cfg.name}"`, { configId: id, clientId: cfg.client_id, version }, meta);
  return { name: cfg.name, version, json };
}
