import crypto from 'crypto';
import zlib from 'zlib';
import { adminDb } from './firebase-admin';
import { sanitizeExtensionConfig, type SanitizeReport } from './extension-config-sanitizer';

const COLLECTION_NAME = 'extensionConfigs';
const VERSIONS_SUBCOLLECTION = 'versions';

/**
 * Firestore's hard document limit is 1 MiB. Config JSON is stored gzip-compressed
 * (a ~750 KB config is ~80 KB), so this leaves headroom while staying under the cap.
 */
export const MAX_COMPRESSED_BYTES = 900_000;

/**
 * An extension configuration record.
 *
 * Each `extensionConfigs/{configId}` doc holds metadata only; the config JSON (the same
 * object the extension's options page exports, sanitized on publish) lives in
 * `extensionConfigs/{configId}/versions/{version}` as gzip bytes, so every published
 * version is kept and can be restored.
 *
 * A client may own several configs. Users are given configs individually
 * (`internalUsers.extensionConfigIds`, see lib/extension-assignments.ts). `isActive`
 * is the legacy "one config per client" flag still served by GET /api/extension/configs.
 *
 * Docs written before versioning kept the JSON inline in `config`; they are migrated
 * to version 1 the first time their content is read (migrateLegacyExtensionConfig).
 */
export interface ExtensionConfigRecord {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  isActive: boolean;
  /** Given to every extension user of the owning company (no per-user assignment needed). */
  assignedToCompany: boolean;
  /** Latest published version number. */
  version?: number;
  sha256?: string;
  sizeBytes?: number;
  compressedBytes?: number;
  configName?: string | null;
  configIdentifier?: string | null;
  extensionMinVersion?: string | null;
  /** True for a pre-versioning doc whose JSON is still inline. */
  legacy?: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
  createdBy?: string;
  updatedBy?: string;
}

export interface ExtensionConfigVersion {
  version: number;
  sha256: string;
  sizeBytes: number;
  compressedBytes: number;
  notes?: string;
  extensionMinVersion?: string | null;
  sanitizeReport?: SanitizeReport | null;
  restoredFrom?: number | null;
  publishedBy?: string;
  publishedAt?: string | null;
}

export interface ExtensionConfigContent {
  configId: string;
  version: number;
  sha256: string;
  /** The exact JSON text the sha256 was computed over. */
  text: string;
}

/** Convert Firestore Timestamp to ISO string. */
function convertTimestamp(timestamp: any): string | null {
  if (!timestamp) return null;
  if (typeof timestamp === 'string') return timestamp;
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    return timestamp.toDate().toISOString();
  }
  if (timestamp._seconds) {
    return new Date(timestamp._seconds * 1000).toISOString();
  }
  return null;
}

function mapDoc(doc: any): ExtensionConfigRecord {
  const data = doc.data() || {};
  return {
    id: doc.id,
    clientId: data.clientId,
    name: data.name,
    description: data.description || '',
    isActive: !!data.isActive,
    assignedToCompany: data.assignedToCompany === true,
    version: data.version || 1,
    sha256: data.sha256,
    sizeBytes: data.sizeBytes,
    compressedBytes: data.compressedBytes,
    configName: data.configName ?? null,
    configIdentifier: data.configIdentifier ?? null,
    extensionMinVersion: data.extensionMinVersion ?? null,
    legacy: data.config !== undefined && !data.sha256,
    createdAt: convertTimestamp(data.createdAt),
    updatedAt: convertTimestamp(data.updatedAt),
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
  };
}

function mapVersion(doc: any): ExtensionConfigVersion {
  const data = doc.data() || {};
  return {
    version: data.version,
    sha256: data.sha256,
    sizeBytes: data.sizeBytes,
    compressedBytes: data.compressedBytes,
    notes: data.notes || '',
    extensionMinVersion: data.extensionMinVersion ?? null,
    sanitizeReport: data.sanitizeReport ?? null,
    restoredFrom: data.restoredFrom ?? null,
    publishedBy: data.publishedBy,
    publishedAt: convertTimestamp(data.publishedAt),
  };
}

/** Serialize a (sanitized) config into the stored form. */
function encodeConfig(config: any) {
  const text = JSON.stringify(config);
  const raw = Buffer.from(text, 'utf8');
  const gzip = zlib.gzipSync(raw, { level: 9 });
  return {
    text,
    gzip,
    sha256: crypto.createHash('sha256').update(raw).digest('hex'),
    sizeBytes: raw.length,
    compressedBytes: gzip.length,
  };
}

function tooLargeError(compressedBytes: number) {
  return `Configuration is too large to store (${Math.round(compressedBytes / 1024)} KB compressed, limit ${Math.round(MAX_COMPRESSED_BYTES / 1024)} KB). Remove large document assets and try again.`;
}

function versionRef(configId: string, version: number) {
  return adminDb.collection(COLLECTION_NAME).doc(configId).collection(VERSIONS_SUBCOLLECTION).doc(String(version));
}

/**
 * List all extension configs for a client (admin view). Newest first. Metadata only,
 * never the config JSON.
 */
export async function listExtensionConfigs(
  clientId: string
): Promise<{ success: boolean; configs?: ExtensionConfigRecord[]; error?: string }> {
  try {
    const snapshot = await adminDb
      .collection(COLLECTION_NAME)
      .where('clientId', '==', clientId)
      .get();

    const configs = snapshot.docs
      .map(mapDoc)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    return { success: true, configs };
  } catch (error: any) {
    console.error('[extension-config] listExtensionConfigs error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get the single active extension config for a client, with its JSON (legacy
 * per-client fetch path). Returns undefined config when the client has none.
 */
export async function getActiveExtensionConfig(
  clientId: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord & { config: any }; error?: string }> {
  try {
    const snapshot = await adminDb
      .collection(COLLECTION_NAME)
      .where('clientId', '==', clientId)
      .where('isActive', '==', true)
      .limit(1)
      .get();

    if (snapshot.empty) {
      return { success: true, config: undefined };
    }

    const record = mapDoc(snapshot.docs[0]);
    const content = await getExtensionConfigContent(record.id);
    if (!content) return { success: true, config: undefined };
    return { success: true, config: { ...record, version: content.version, config: JSON.parse(content.text) } };
  } catch (error: any) {
    console.error('[extension-config] getActiveExtensionConfig error:', error);
    return { success: false, error: error.message };
  }
}

/** Get a single config's metadata by its doc id. */
export async function getExtensionConfigById(
  configId: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord; error?: string }> {
  try {
    const doc = await adminDb.collection(COLLECTION_NAME).doc(configId).get();
    if (!doc.exists) return { success: true, config: undefined };
    return { success: true, config: mapDoc(doc) };
  } catch (error: any) {
    console.error('[extension-config] getExtensionConfigById error:', error);
    return { success: false, error: error.message };
  }
}

/** Metadata for many configs at once, keyed by id (missing ids are omitted). */
export async function getExtensionConfigsByIds(configIds: string[]): Promise<Map<string, ExtensionConfigRecord>> {
  const result = new Map<string, ExtensionConfigRecord>();
  const ids = Array.from(new Set(configIds.filter(Boolean)));
  if (ids.length === 0) return result;
  const docs = await adminDb.getAll(...ids.map((id) => adminDb.collection(COLLECTION_NAME).doc(id)));
  for (const doc of docs) {
    if (doc.exists) result.set(doc.id, mapDoc(doc));
  }
  return result;
}

/**
 * Configs their company gave to everyone, for the given companies. Single-field query
 * (no composite index); the company filter is applied here.
 */
export async function listCompanyAssignedConfigs(clientIds: string[]): Promise<ExtensionConfigRecord[]> {
  const wanted = new Set(clientIds.filter(Boolean));
  if (wanted.size === 0) return [];
  const snap = await adminDb.collection(COLLECTION_NAME).where('assignedToCompany', '==', true).get();
  return snap.docs.map(mapDoc).filter((r) => wanted.has(r.clientId));
}

/**
 * Move a pre-versioning doc's inline JSON into version 1 (sanitized on the way, since
 * older uploads were never sanitized). Safe to call repeatedly and concurrently.
 */
export async function migrateLegacyExtensionConfig(configId: string): Promise<void> {
  const ref = adminDb.collection(COLLECTION_NAME).doc(configId);
  await adminDb.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    if (!doc.exists) return;
    const data = doc.data() || {};
    if (data.sha256 || data.config === undefined) return;

    const { config, report } = sanitizeExtensionConfig(data.config || {});
    const encoded = encodeConfig(config);
    if (encoded.compressedBytes > MAX_COMPRESSED_BYTES) throw new Error(tooLargeError(encoded.compressedBytes));
    const version = data.version || 1;
    const now = new Date();

    tx.set(versionRef(configId, version), {
      version,
      sha256: encoded.sha256,
      sizeBytes: encoded.sizeBytes,
      compressedBytes: encoded.compressedBytes,
      gzip: encoded.gzip,
      notes: 'Migrated from the original upload',
      extensionMinVersion: null,
      sanitizeReport: report,
      restoredFrom: null,
      publishedBy: data.updatedBy || data.createdBy || 'system',
      publishedAt: now,
    });
    // The inline `config` is left in place: a portal still running the pre-versioning
    // code reads it, so deleting it would break that deployment. It is ignored from here
    // on (sha256 is set) and can be removed once every deployment runs this code.
    tx.update(ref, {
      version,
      sha256: encoded.sha256,
      sizeBytes: encoded.sizeBytes,
      compressedBytes: encoded.compressedBytes,
      configName: config.configName || null,
      configIdentifier: config.configIdentifier || null,
      extensionMinVersion: null,
    });
  });
}

/**
 * The JSON text of a config version (latest when `version` is omitted), exactly as
 * hashed. Returns null when the config or version does not exist.
 */
export async function getExtensionConfigContent(
  configId: string,
  version?: number
): Promise<ExtensionConfigContent | null> {
  const ref = adminDb.collection(COLLECTION_NAME).doc(configId);
  let doc = await ref.get();
  if (!doc.exists) return null;
  if (doc.data()?.config !== undefined && !doc.data()?.sha256) {
    await migrateLegacyExtensionConfig(configId);
    doc = await ref.get();
  }
  const target = version ?? doc.data()?.version ?? 1;
  const vDoc = await versionRef(configId, target).get();
  if (!vDoc.exists) return null;
  const v = vDoc.data() || {};
  const text = zlib.gunzipSync(Buffer.from(v.gzip)).toString('utf8');
  return { configId, version: target, sha256: v.sha256, text };
}

/** Every published version of a config, newest first (metadata only). */
export async function listExtensionConfigVersions(configId: string): Promise<ExtensionConfigVersion[]> {
  const snap = await adminDb
    .collection(COLLECTION_NAME)
    .doc(configId)
    .collection(VERSIONS_SUBCOLLECTION)
    .select('version', 'sha256', 'sizeBytes', 'compressedBytes', 'notes', 'extensionMinVersion', 'sanitizeReport', 'restoredFrom', 'publishedBy', 'publishedAt')
    .get();
  return snap.docs.map(mapVersion).sort((a, b) => b.version - a.version);
}

interface PublishPayload {
  /** Already sanitized config object. */
  config: any;
  notes?: string;
  extensionMinVersion?: string | null;
  sanitizeReport?: SanitizeReport | null;
  restoredFrom?: number | null;
}

/**
 * Create a new extension config for a client with its first version. If `makeActive`
 * (default true), all other configs for that client are deactivated so exactly one
 * stays active for the legacy per-client fetch.
 */
export async function createExtensionConfig(
  clientId: string,
  payload: PublishPayload & { name: string; description?: string; makeActive?: boolean },
  userId?: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord; error?: string }> {
  try {
    const encoded = encodeConfig(payload.config);
    if (encoded.compressedBytes > MAX_COMPRESSED_BYTES) {
      return { success: false, error: tooLargeError(encoded.compressedBytes) };
    }
    const now = new Date();
    const makeActive = payload.makeActive !== false;

    if (makeActive) {
      await deactivateAllForClient(clientId);
    }

    const docRef = adminDb.collection(COLLECTION_NAME).doc();
    const batch = adminDb.batch();
    batch.set(docRef, {
      clientId,
      name: payload.name,
      description: payload.description || '',
      isActive: makeActive,
      version: 1,
      sha256: encoded.sha256,
      sizeBytes: encoded.sizeBytes,
      compressedBytes: encoded.compressedBytes,
      configName: payload.config?.configName || null,
      configIdentifier: payload.config?.configIdentifier || null,
      extensionMinVersion: payload.extensionMinVersion || null,
      createdAt: now,
      updatedAt: now,
      createdBy: userId || 'system',
      updatedBy: userId || 'system',
    });
    batch.set(versionRef(docRef.id, 1), {
      version: 1,
      sha256: encoded.sha256,
      sizeBytes: encoded.sizeBytes,
      compressedBytes: encoded.compressedBytes,
      gzip: encoded.gzip,
      notes: payload.notes || '',
      extensionMinVersion: payload.extensionMinVersion || null,
      sanitizeReport: payload.sanitizeReport || null,
      restoredFrom: null,
      publishedBy: userId || 'system',
      publishedAt: now,
    });
    await batch.commit();

    const created = await docRef.get();
    return { success: true, config: mapDoc(created) };
  } catch (error: any) {
    console.error('[extension-config] createExtensionConfig error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Publish a new version of an existing config. The version number increments even
 * when the content is unchanged, so "restore version N" is just a publish of N's JSON.
 */
export async function publishExtensionConfigVersion(
  configId: string,
  payload: PublishPayload,
  userId?: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord; version?: number; error?: string }> {
  try {
    const encoded = encodeConfig(payload.config);
    if (encoded.compressedBytes > MAX_COMPRESSED_BYTES) {
      return { success: false, error: tooLargeError(encoded.compressedBytes) };
    }
    const ref = adminDb.collection(COLLECTION_NAME).doc(configId);
    const legacy = await ref.get();
    if (legacy.exists && legacy.data()?.config !== undefined && !legacy.data()?.sha256) {
      // Keep the original upload as version 1 so it stays restorable.
      await migrateLegacyExtensionConfig(configId);
    }

    let newVersion = 0;
    await adminDb.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) throw new Error('Config not found');
      newVersion = (doc.data()?.version || 1) + 1;
      const now = new Date();
      tx.set(versionRef(configId, newVersion), {
        version: newVersion,
        sha256: encoded.sha256,
        sizeBytes: encoded.sizeBytes,
        compressedBytes: encoded.compressedBytes,
        gzip: encoded.gzip,
        notes: payload.notes || '',
        extensionMinVersion: payload.extensionMinVersion || null,
        sanitizeReport: payload.sanitizeReport || null,
        restoredFrom: payload.restoredFrom ?? null,
        publishedBy: userId || 'system',
        publishedAt: now,
      });
      tx.update(ref, {
        version: newVersion,
        sha256: encoded.sha256,
        sizeBytes: encoded.sizeBytes,
        compressedBytes: encoded.compressedBytes,
        configName: payload.config?.configName || null,
        configIdentifier: payload.config?.configIdentifier || null,
        extensionMinVersion: payload.extensionMinVersion || null,
        updatedAt: now,
        updatedBy: userId || 'system',
      });
    });

    const updated = await ref.get();
    return { success: true, config: mapDoc(updated), version: newVersion };
  } catch (error: any) {
    console.error('[extension-config] publishExtensionConfigVersion error:', error);
    return { success: false, error: error.message };
  }
}

/** Republish an older version's JSON as the new latest version. */
export async function restoreExtensionConfigVersion(
  configId: string,
  fromVersion: number,
  userId?: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord; version?: number; error?: string }> {
  const content = await getExtensionConfigContent(configId, fromVersion);
  if (!content) return { success: false, error: `Version ${fromVersion} not found` };
  const old = await versionRef(configId, fromVersion).get();
  return publishExtensionConfigVersion(
    configId,
    {
      config: JSON.parse(content.text),
      notes: `Restored from version ${fromVersion}`,
      extensionMinVersion: old.data()?.extensionMinVersion ?? null,
      sanitizeReport: old.data()?.sanitizeReport ?? null,
      restoredFrom: fromVersion,
    },
    userId
  );
}

/**
 * Update a config's metadata. Pass `isActive: true` to make it the client's active
 * config (others are deactivated). New JSON goes through publishExtensionConfigVersion.
 */
export async function updateExtensionConfig(
  configId: string,
  updates: { name?: string; description?: string; isActive?: boolean; assignedToCompany?: boolean },
  userId?: string
): Promise<{ success: boolean; config?: ExtensionConfigRecord; error?: string }> {
  try {
    const docRef = adminDb.collection(COLLECTION_NAME).doc(configId);
    const existing = await docRef.get();
    if (!existing.exists) {
      return { success: false, error: 'Config not found' };
    }
    const existingData = existing.data() || {};

    if (updates.isActive === true) {
      await deactivateAllForClient(existingData.clientId, configId);
    }

    const patch: any = { updatedAt: new Date(), updatedBy: userId || 'system' };
    if (updates.name !== undefined) patch.name = updates.name;
    if (updates.description !== undefined) patch.description = updates.description;
    if (updates.isActive !== undefined) patch.isActive = updates.isActive;
    if (updates.assignedToCompany !== undefined) patch.assignedToCompany = updates.assignedToCompany === true;

    await docRef.update(patch);
    const updated = await docRef.get();
    return { success: true, config: mapDoc(updated) };
  } catch (error: any) {
    console.error('[extension-config] updateExtensionConfig error:', error);
    return { success: false, error: error.message };
  }
}

/** Delete a config and all of its versions. */
export async function deleteExtensionConfig(
  configId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const ref = adminDb.collection(COLLECTION_NAME).doc(configId);
    const versions = await ref.collection(VERSIONS_SUBCOLLECTION).select().get();
    const batch = adminDb.batch();
    versions.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(ref);
    await batch.commit();
    return { success: true };
  } catch (error: any) {
    console.error('[extension-config] deleteExtensionConfig error:', error);
    return { success: false, error: error.message };
  }
}

/** Deactivate every active config for a client except `exceptId`. */
async function deactivateAllForClient(clientId: string, exceptId?: string): Promise<void> {
  const snapshot = await adminDb
    .collection(COLLECTION_NAME)
    .where('clientId', '==', clientId)
    .where('isActive', '==', true)
    .get();

  if (snapshot.empty) return;

  const batch = adminDb.batch();
  snapshot.docs.forEach((doc) => {
    if (doc.id === exceptId) return;
    batch.update(doc.ref, { isActive: false, updatedAt: new Date() });
  });
  await batch.commit();
}
