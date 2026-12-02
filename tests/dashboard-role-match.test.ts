// Run: node --experimental-strip-types --no-warnings --test tests/dashboard-role-match.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchRoleConfigs } from '../lib/dashboard-role-match.ts';

const c = (id: string, extra: any) => ({ id, isActive: true, ...extra });
const ids = (xs: any[]) => xs.map(x => x.id);

test('inactive configs never match', () => {
  assert.deepEqual(ids(matchRoleConfigs([c('a', { userRole: 'attorney', isActive: false })], 'attorney', null, null)), []);
});

test('plain role match and external-user mapping', () => {
  const configs = [
    c('att', { userRole: 'attorney' }),
    c('ext', { userRole: 'external_user', subRole: 'provider' }),
    c('int', { userRole: 'internal_user', subRole: 'case_manager' }),
  ];
  assert.deepEqual(ids(matchRoleConfigs(configs, 'attorney', null, null)), ['att']);
  assert.deepEqual(ids(matchRoleConfigs(configs, 'provider', 'provider', null)), ['ext']);
  assert.deepEqual(ids(matchRoleConfigs(configs, 'non_provider', 'non-provider', null)), []);
});

test('sub-role normalisation: non_provider vs non-provider', () => {
  const configs = [c('np', { userRole: 'external_user', subRole: 'non_provider' })];
  assert.deepEqual(ids(matchRoleConfigs(configs, 'non-provider', 'non-provider', null)), ['np']);
  assert.deepEqual(ids(matchRoleConfigs(configs, 'non_provider', 'non_provider', null)), ['np']);
});

test('"other" sub-role requires the custom role to match the display role', () => {
  const configs = [c('o', { userRole: 'external_user', subRole: 'other', customSubRole: 'Billing' })];
  assert.deepEqual(ids(matchRoleConfigs(configs, 'provider', 'other', 'Billing')), ['o']);
  assert.deepEqual(ids(matchRoleConfigs(configs, 'provider', 'other', 'Intake')), []);
});

test('a sub-role-less external/internal config never matches a user who has a specific role', () => {
  const configs = [c('generic', { userRole: 'external_user' })];
  assert.deepEqual(ids(matchRoleConfigs(configs, 'provider', 'provider', null)), []);
  assert.deepEqual(ids(matchRoleConfigs(configs, 'provider', null, null)), ['generic']);
});

test('company admins match external_user configs with the company_admin sub-role', () => {
  const configs = [
    c('ca', { userRole: 'external_user', subRole: 'company_admin' }),
    c('p', { userRole: 'external_user', subRole: 'provider' }),
  ];
  assert.deepEqual(ids(matchRoleConfigs(configs, 'company_admin', null, null)), ['ca']);
});

test('tolerates null/undefined inputs', () => {
  assert.deepEqual(matchRoleConfigs(undefined, 'attorney', null, null), []);
  assert.deepEqual(matchRoleConfigs([null], 'attorney', null, null), []);
});
