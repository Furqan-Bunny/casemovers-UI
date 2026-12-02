// Run with: node --experimental-strip-types --no-warnings --test tests/extension-assignment-rules.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { membershipClientIds, mergeAssignedConfigs, pickDefaultConfigId, receivesCompanyConfigs, accountBlockedReason } from '../lib/extension-assignment-rules.ts';

const cfg = (id: string, clientId: string, name = id) => ({ id, clientId, name });

test('membership: internal user — own practice first, then linked ids, no duplicates', () => {
  assert.deepEqual(membershipClientIds({ role: 'internal', clientId: 'A' }, 'A'), ['A']);
  assert.deepEqual(
    membershipClientIds({ role: 'internal', clientId: 'A', clients: [{ clientId: 'B' }, { clientId: 'A' }], clientIds: ['C', 'B'] }),
    ['A', 'C', 'B']
  );
  // The stored practice wins over a stale token claim, but the claim is still a membership.
  assert.deepEqual(membershipClientIds({ role: 'internal', clientId: 'OLD' }, 'A'), ['A', 'OLD']);
});

test('membership: practice login gets its own practice only', () => {
  assert.deepEqual(membershipClientIds({ role: 'medical_practice', clientId: 'A' }), ['A']);
  assert.deepEqual(membershipClientIds({ role: 'medical_practice', clientId: 'A', clientIds: ['B'], clients: [{ clientId: 'C' }] }), ['A']);
  assert.deepEqual(membershipClientIds({ role: 'medical_practice' }), []);
});

test('membership: external users of linked practices get no company configs', () => {
  for (const role of ['provider', 'non-provider', 'external_user', 'attorney', 'user']) {
    assert.deepEqual(membershipClientIds({ role, clientId: 'A', clients: [{ clientId: 'A' }, { clientId: 'B' }], clientIds: ['A', 'B'] }), [], role);
  }
  // An external-user id makes the user external whatever the role claim says.
  assert.deepEqual(membershipClientIds({ role: 'internal', clientId: 'A', externalUserId: 'x' }, 'A'), []);
  assert.deepEqual(membershipClientIds({ role: 'medical_practice', clientId: 'A', externalUserId: 'x' }), []);
});

test('receivesCompanyConfigs', () => {
  assert.equal(receivesCompanyConfigs({ role: 'internal' }), true);
  assert.equal(receivesCompanyConfigs({ role: 'medical_practice' }), true);
  assert.equal(receivesCompanyConfigs({ role: 'provider' }), false);
  assert.equal(receivesCompanyConfigs({ role: 'super_admin' }), false);
  assert.equal(receivesCompanyConfigs({ role: 'internal', externalUserId: 'x' }), false);
  assert.equal(receivesCompanyConfigs(undefined), false);
});

test('account status re-check fails closed', () => {
  assert.equal(accountBlockedReason({ status: 'active' }), null);
  assert.equal(accountBlockedReason({ status: 'pending' }), null);
  assert.equal(accountBlockedReason({}), null);
  assert.equal(accountBlockedReason(null), 'user_not_found');
  assert.equal(accountBlockedReason(undefined), 'user_not_found');
  for (const status of ['revoked', 'expired', 'inactive', 'disabled', 'suspended', 'deactivated', 'Revoked']) {
    assert.equal(accountBlockedReason({ status }), 'account_inactive', status);
  }
  assert.equal(accountBlockedReason({ status: 'active', isActive: false }), 'account_inactive');
  assert.equal(accountBlockedReason({ status: 'active', extensionAccess: false }), 'extension_access_disabled');
});

test('membership: no user, no company, or a super admin → none', () => {
  assert.deepEqual(membershipClientIds(undefined), []);
  assert.deepEqual(membershipClientIds({ role: 'user' }), []);
  assert.deepEqual(membershipClientIds({ role: 'super_admin', clientId: 'A' }), []);
  assert.deepEqual(membershipClientIds({ role: 'internal', clientId: '  ', clients: [{ clientId: '' }] as any }), []);
});

test('merge: direct assignments first, then company configs, no duplicates', () => {
  const direct = [cfg('d2', 'A'), cfg('d1', 'A')];
  const company = [cfg('c1', 'B', 'Zeta'), cfg('d1', 'A'), cfg('c2', 'A', 'Alpha'), cfg('c3', 'B', 'Beta')];
  assert.deepEqual(mergeAssignedConfigs(direct, company, ['A', 'B']).map((c) => c.id), ['d2', 'd1', 'c2', 'c3', 'c1']);
});

test('merge: company only, direct only, neither', () => {
  assert.deepEqual(mergeAssignedConfigs([], [cfg('c1', 'A')], ['A']).map((c) => c.id), ['c1']);
  assert.deepEqual(mergeAssignedConfigs([cfg('d1', 'A')], [], ['A']).map((c) => c.id), ['d1']);
  assert.deepEqual(mergeAssignedConfigs([], [], ['A']), []);
});

test('default: the admin\'s choice when present, otherwise the first; none when empty', () => {
  const set = [cfg('d1', 'A'), cfg('c1', 'A')];
  assert.equal(pickDefaultConfigId(set, 'c1'), 'c1');
  assert.equal(pickDefaultConfigId(set, 'gone'), 'd1');
  assert.equal(pickDefaultConfigId(set, null), 'd1');
  assert.equal(pickDefaultConfigId([], 'c1'), null);
});
