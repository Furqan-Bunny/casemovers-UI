/**
 * Sanitizer for Chrome-extension configs published through the portal.
 *
 * A config JSON is an export from the extension's options page. Besides the actual
 * configuration it can carry secrets (Monday OAuth client secret, access tokens, a Tebra
 * customer key outside its one published path)
 * and patient-bearing runtime data that lives in `_scopedData` (worklists with MRNs,
 * typed field values, Athena URL observations with PATIENTID/CHARTID, caches).
 * None of that may be stored in the portal or pushed to other users.
 *
 * Scoped buckets are handled with an explicit ALLOW-list: a `_scopedData` key whose
 * prefix is not classified as publishable is dropped and reported, so a new kind of
 * bucket added to the extension can never leak by default.
 */

/** `_scopedData` prefixes that are configuration and may be published. */
export const PUBLISHED_SCOPED_PREFIXES = [
  'pageFields',
  'pageLayouts',
  'moduleFieldsDefault',
  'pageModules',
  'boardConfig',
  'pageConfig',
  'actionConfig',
  'layoutConfig',
  'fieldOrderOverrides',
  'worklistPanelPrefs',
  'filterSets', // published, but text-like default values are scrubbed (see scrubFilterSets)
  'extractionModules',
  'extractionPresets',
  'picareFieldMappings',
  'athenaFieldMappings',
  'siteProfileOverrides',
  'siteFieldMappings',
  'documentAssets',
] as const;

/**
 * `_scopedData` prefixes that are known and must never be published: patient data,
 * runtime caches, observations, or per-install bookkeeping.
 */
export const NEVER_PUBLISHED_SCOPED_PREFIXES = [
  'worklists',
  'worklistState',
  'fieldValues',
  'columnOptions',
  'boardRelationMeta',
  'observedAthenaDocClasses',
  'observedDocCaptures',
  'athenaContextRouting_observations',
  'pristineConfig',
  '_scopedRestoreStamp',
  'layoutFieldsSeeded',
  'boardConfigMigration_v1',
  'dataOpsState',
  'schedulingState',
  'extractionCache',
  'customFieldsByTab',
] as const;

/**
 * Top-level keys that are local profile state, not part of a publishable config:
 * profile snapshots, and `_managed` (the marker the extension stamps on a profile it
 * received from the portal; re-publishing an export of one must not carry it).
 */
const DROPPED_TOP_LEVEL_KEYS = ['_scopedStorageData', '_scopedStorageDataConfigId', '_managed'];

/** Top-level keys seen in real exports; anything else is reported (but kept). */
const KNOWN_TOP_LEVEL_KEYS = new Set([
  '_layoutConfig', '_legacyEntryPoints', '_scopedData', '_scopedDataConfigId', 'actions', 'app',
  'appliedFieldAdds', 'athenaTenantRouting', 'boardMetadata', 'boards', 'branding', 'buttons',
  'cache', 'columns', 'configIdentifier', 'configName', 'configVersion', 'createdAt', 'creator',
  'customFieldsByTab', 'description', 'documentBranding', 'documentOptions', 'documentSettings',
  'documentTemplates', 'envAppointmentBooking', 'exportVersion', 'exportedAt', 'exportedFrom',
  'fields', 'idMigrationVersion', 'integrations', 'isDefault', 'isEditable', 'lastModified',
  'lastSyncedAt', 'layout', 'linkedMondayEnvironments', 'mappedAt', 'mappedFrom', 'migratedAt',
  'migratedFrom', 'migratedToV41At', 'moduleConfig', 'modules', 'mondayEnvironment', 'pages',
  'patientImport', 'pdfRoutes', 'portability', 'procedurePricing', 'procedurePricingPatchId',
  'providers', 'settings', 'startupBehavior', 'statusOptions', 'tabs', 'updateTags', 'updatedAt',
  'uuid',
]);

/**
 * Keys holding credentials, matched case-insensitively at any depth and removed.
 * Exact names only: broader matching would hit config flags such as `dynamicRefresh`
 * or `updateTags.tokenPrefix`.
 */
const SECRET_KEYS = new Set([
  'clientsecret', 'client_secret', 'accesstoken', 'access_token', 'refreshtoken', 'refresh_token',
  'idtoken', 'id_token', 'token', 'apikey', 'api_key', 'apitoken', 'api_token', 'password',
  'customerkey', 'privatekey', 'private_key', 'secret',
]);
// Exact config paths that are kept although their key name is in SECRET_KEYS.
// `integrations.tebra.customerKey` is the practice-level Tebra account identifier, the
// same for every user of the practice, and useless without a per-user API user + password
// (which never leave the extension's secure storage). It is published so the Tebra sign-in
// form is prefilled and users enter only their own login. A customerKey anywhere else is
// still stripped.
const PUBLISHED_SECRET_PATHS = new Set(['integrations.tebra.customerKey']);

/**
 * Filter column types whose default values are labels or dates (configuration).
 * Defaults on any other type (text, name, numbers, email, phone, ...) can be MRNs or
 * patient names typed into a filter, so they are cleared.
 */
const SAFE_FILTER_DEFAULT_TYPES = new Set([
  'status', 'color', 'dropdown', 'checkbox', 'boolean', 'date', 'timeline', 'file', 'people',
  'multiple-person', 'tags', 'week', 'hour',
]);

export interface SanitizeReport {
  removedSecrets: string[];
  droppedScopedKeys: { key: string; reason: 'never_published' | 'unclassified' }[];
  scrubbedFilterDefaults: number;
  droppedTopLevelKeys: string[];
  unknownTopLevelKeys: string[];
}

export interface SanitizeResult {
  config: any;
  report: SanitizeReport;
}

/** The classified prefix of a scoped key, longest match first (prefixes can contain `_`). */
export function classifyScopedKey(key: string): { prefix: string; kind: 'published' | 'never_published' } | null {
  const all: { prefix: string; kind: 'published' | 'never_published' }[] = [
    ...PUBLISHED_SCOPED_PREFIXES.map((prefix) => ({ prefix, kind: 'published' as const })),
    ...NEVER_PUBLISHED_SCOPED_PREFIXES.map((prefix) => ({ prefix, kind: 'never_published' as const })),
  ].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const entry of all) {
    if (key.startsWith(entry.prefix + '_')) return entry;
  }
  return null;
}

function stripSecrets(node: any, path: string, removed: string[]): void {
  if (Array.isArray(node)) {
    node.forEach((child, i) => stripSecrets(child, `${path}[${i}]`, removed));
    return;
  }
  if (!node || typeof node !== 'object') return;
  for (const key of Object.keys(node)) {
    const childPath = path ? `${path}.${key}` : key;
    const value = node[key];
    // Credentials are strings (or numbers); booleans like `password: true` are input flags.
    if (SECRET_KEYS.has(key.toLowerCase()) && !PUBLISHED_SECRET_PATHS.has(childPath) && (value === null || typeof value === 'string' || typeof value === 'number')) {
      if (value !== undefined && value !== null && value !== '') removed.push(childPath);
      delete node[key];
      continue;
    }
    stripSecrets(value, childPath, removed);
  }
}

function scrubFilterFields(fields: any): number {
  if (!Array.isArray(fields)) return 0;
  let scrubbed = 0;
  for (const field of fields) {
    if (!field || typeof field !== 'object') continue;
    const type = String(field.columnType || '').toLowerCase();
    if (SAFE_FILTER_DEFAULT_TYPES.has(type)) continue;
    if (Array.isArray(field.defaultValues) && field.defaultValues.length > 0) {
      field.defaultValues = [];
      scrubbed++;
    }
    if (field.defaultValue !== undefined && field.defaultValue !== null && field.defaultValue !== '') {
      field.defaultValue = '';
      scrubbed++;
    }
  }
  return scrubbed;
}

function scrubFilterSets(bucket: any): number {
  if (!bucket || typeof bucket !== 'object') return 0;
  let scrubbed = 0;
  for (const set of Object.values<any>(bucket)) {
    if (!set || typeof set !== 'object') continue;
    scrubbed += scrubFilterFields(set.filterFields);
    if (Array.isArray(set.filterGroups)) {
      for (const group of set.filterGroups) scrubbed += scrubFilterFields(group?.fields);
    }
  }
  return scrubbed;
}

/**
 * Return a sanitized deep copy of `input` and a report of everything removed.
 * The input is never mutated.
 */
export function sanitizeExtensionConfig(input: any): SanitizeResult {
  const config = JSON.parse(JSON.stringify(input));
  const report: SanitizeReport = {
    removedSecrets: [],
    droppedScopedKeys: [],
    scrubbedFilterDefaults: 0,
    droppedTopLevelKeys: [],
    unknownTopLevelKeys: [],
  };

  for (const key of DROPPED_TOP_LEVEL_KEYS) {
    if (key in config) {
      delete config[key];
      report.droppedTopLevelKeys.push(key);
    }
  }

  if (config._scopedData && typeof config._scopedData === 'object') {
    const kept: Record<string, any> = {};
    for (const [key, value] of Object.entries<any>(config._scopedData)) {
      const cls = classifyScopedKey(key);
      if (!cls) {
        report.droppedScopedKeys.push({ key, reason: 'unclassified' });
      } else if (cls.kind === 'never_published') {
        report.droppedScopedKeys.push({ key, reason: 'never_published' });
      } else {
        if (cls.prefix === 'filterSets') report.scrubbedFilterDefaults += scrubFilterSets(value);
        kept[key] = value;
      }
    }
    config._scopedData = kept;
  }

  stripSecrets(config, '', report.removedSecrets);

  for (const key of Object.keys(config)) {
    if (!KNOWN_TOP_LEVEL_KEYS.has(key)) report.unknownTopLevelKeys.push(key);
  }

  return { config, report };
}

/** `extensionMinVersion` must be empty or a dotted numeric version like "4.29.0". */
export function validateMinVersion(value: any): string | null {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  return /^\d+(\.\d+){0,3}$/.test(String(value).trim())
    ? null
    : 'Minimum extension version must look like 4.29.0.';
}

/**
 * Structural checks a config must pass before it can be published. Returns a list of
 * human-readable problems; empty means valid.
 */
export function validateExtensionConfig(config: any): string[] {
  const errors: string[] = [];
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    return ['The file is not a configuration object.'];
  }
  if (typeof config.configVersion !== 'string' || !config.configVersion) {
    errors.push('Missing "configVersion". Export the configuration from the extension options page.');
  }
  if (!config.configName && !config.configIdentifier) {
    errors.push('Missing "configName" / "configIdentifier".');
  }
  if (!(Number(config.idMigrationVersion) >= 1)) {
    errors.push('Missing "idMigrationVersion". Open and re-export this configuration from a current extension version.');
  }
  if (config._scopedData && typeof config._scopedData === 'object'
      && Object.keys(config._scopedData).length > 0 && !config._scopedDataConfigId) {
    errors.push('"_scopedData" is present without "_scopedDataConfigId". Re-export the configuration.');
  }
  if (!Array.isArray(config.tabs) && !Array.isArray(config.pages)) {
    errors.push('No "tabs" or "pages" found; this does not look like an extension configuration.');
  }
  return errors;
}
