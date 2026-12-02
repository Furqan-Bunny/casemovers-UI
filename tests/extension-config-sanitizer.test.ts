// Run with: npm run test:extension-config   (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeExtensionConfig,
  validateExtensionConfig,
  validateMinVersion,
  classifyScopedKey,
} from '../lib/extension-config-sanitizer.ts';

function baseConfig(extra: Record<string, any> = {}): Record<string, any> {
  return {
    configName: 'OneTree',
    configIdentifier: 'onetree-v2',
    configVersion: '4.1.0',
    idMigrationVersion: 1,
    tabs: [{ id: 'case-info', name: 'Case Info' }],
    pages: [],
    _scopedDataConfigId: 'onetree-v2',
    ...extra,
  };
}

test('drops patient-bearing and cache buckets, keeps configuration buckets', () => {
  const input = baseConfig({
    _scopedData: {
      'pageModules_onetree-v2': { m1: { type: 'tile' } },
      'worklists_onetree-v2': [{ mrn: '123456' }],
      'worklistState_onetree-v2_mod1': { cursor: 4 },
      'fieldValues_onetree-v2': { 'first-name': 'Jane' },
      'columnOptions_onetree-v2': { status: ['A'] },
      'boardRelationMeta_onetree-v2': {},
      'observedDocCaptures_onetree-v2': {},
      'athenaContextRouting_observations_onetree-v2': ['https://athenanet/?PATIENTID=1'],
      'boardConfigMigration_v1_onetree-v2': true,
    },
  });
  const { config, report } = sanitizeExtensionConfig(input);
  assert.deepEqual(Object.keys(config._scopedData), ['pageModules_onetree-v2']);
  assert.equal(report.droppedScopedKeys.length, 8);
  assert.ok(report.droppedScopedKeys.every((d) => d.reason === 'never_published'));
});

test('an unclassified scoped bucket is dropped (allow-list, not deny-list)', () => {
  const { config, report } = sanitizeExtensionConfig(baseConfig({
    _scopedData: { 'brandNewBucket_onetree-v2': { anything: 1 } },
  }));
  assert.deepEqual(config._scopedData, {});
  assert.deepEqual(report.droppedScopedKeys, [{ key: 'brandNewBucket_onetree-v2', reason: 'unclassified' }]);
});

test('multi-underscore prefixes classify by longest match', () => {
  assert.equal(classifyScopedKey('athenaContextRouting_observations_x')?.kind, 'never_published');
  assert.equal(classifyScopedKey('boardConfigMigration_v1_x')?.kind, 'never_published');
  assert.equal(classifyScopedKey('boardConfig_x')?.kind, 'published');
  assert.equal(classifyScopedKey('nothing'), null);
});

test('secrets are removed at any depth; flags and look-alikes are kept', () => {
  const { config, report } = sanitizeExtensionConfig(baseConfig({
    mondayEnvironment: { clientId: 'abc', clientSecret: 'shh' },
    linkedMondayEnvironments: [{ appId: '1', accessToken: 'tok', tokenUrl: 'https://auth.monday.com/oauth2/token' }],
    integrations: { tebra: { customerKey: 'key', practiceName: 'X' }, other: { customerKey: 'k2' } },
    customerKey: 'k3',
    updateTags: { tokenPrefix: '[cm:v1;' },
    fields: { a: [{ dropdownConfig: { dynamicRefresh: true }, password: true }] },
  }));
  assert.equal(config.mondayEnvironment.clientSecret, undefined);
  assert.equal(config.mondayEnvironment.clientId, 'abc');
  assert.equal(config.linkedMondayEnvironments[0].accessToken, undefined);
  assert.equal(config.linkedMondayEnvironments[0].tokenUrl, 'https://auth.monday.com/oauth2/token');
  // Practice-level Tebra account id, not a per-user credential: published.
  assert.equal(config.integrations.tebra.customerKey, 'key');
  assert.equal(config.integrations.tebra.practiceName, 'X');
  // Only that exact path is exempt: a customerKey anywhere else is still a secret.
  assert.equal(config.integrations.other.customerKey, undefined);
  assert.equal(config.customerKey, undefined);
  assert.equal(config.updateTags.tokenPrefix, '[cm:v1;');
  assert.equal(config.fields.a[0].dropdownConfig.dynamicRefresh, true);
  assert.equal(config.fields.a[0].password, true);
  assert.deepEqual(report.removedSecrets.sort(), [
    'customerKey',
    'integrations.other.customerKey',
    'linkedMondayEnvironments[0].accessToken',
    'mondayEnvironment.clientSecret',
  ]);
});

test('filter sets keep label/date defaults and clear free-text defaults', () => {
  const { config, report } = sanitizeExtensionConfig(baseConfig({
    _scopedData: {
      'filterSets_onetree-v2': {
        s: {
          filterFields: [
            { columnType: 'status', defaultValues: ['Closed'] },
            { columnType: 'text', operator: 'any_of', defaultValues: ['MRN1', 'MRN2'] },
          ],
          filterGroups: [{ fields: [{ columnType: 'name', defaultValues: ['Jane Doe'] }] }],
        },
      },
    },
  }));
  const set = config._scopedData['filterSets_onetree-v2'].s;
  assert.deepEqual(set.filterFields[0].defaultValues, ['Closed']);
  assert.deepEqual(set.filterFields[1].defaultValues, []);
  assert.deepEqual(set.filterGroups[0].fields[0].defaultValues, []);
  assert.equal(report.scrubbedFilterDefaults, 2);
});

test('profile snapshots are dropped and the input is not mutated', () => {
  const input = baseConfig({ _scopedStorageData: { x: 1 }, _scopedStorageDataConfigId: 'x' });
  const { config, report } = sanitizeExtensionConfig(input);
  assert.equal(config._scopedStorageData, undefined);
  assert.deepEqual(report.droppedTopLevelKeys, ['_scopedStorageData', '_scopedStorageDataConfigId']);
  assert.deepEqual(input._scopedStorageData, { x: 1 });
  const managed = sanitizeExtensionConfig(baseConfig({ _managed: { configId: 'abc' } }));
  assert.equal(managed.config._managed, undefined);
});

test('validation catches non-exports', () => {
  assert.deepEqual(validateExtensionConfig(baseConfig()), []);
  assert.ok(validateExtensionConfig({ foo: 1 }).length >= 3);
  assert.ok(validateExtensionConfig(baseConfig({ idMigrationVersion: 0 })).some((e) => e.includes('idMigrationVersion')));
  assert.ok(validateExtensionConfig(baseConfig({
    _scopedDataConfigId: undefined, _scopedData: { 'pageModules_x': {} },
  })).some((e) => e.includes('_scopedDataConfigId')));
  assert.equal(validateMinVersion('4.29.0'), null);
  assert.equal(validateMinVersion(''), null);
  assert.notEqual(validateMinVersion('v4'), null);
});
