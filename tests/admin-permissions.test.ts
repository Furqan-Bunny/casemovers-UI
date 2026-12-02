// Run with: node --experimental-strip-types --no-warnings --test tests/admin-permissions.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiRequiredPerm, adminRecordHasPerm } from '../lib/admin-permissions.ts';

test('oauth-apps route is gated by the monday permission for every method', () => {
  for (const method of ['GET', 'POST', 'DELETE']) {
    assert.equal(apiRequiredPerm('/api/admin/monday/oauth-apps', method), 'monday', method);
  }
});

test('stored admin record: super_admin and granted permission pass', () => {
  assert.equal(adminRecordHasPerm({ role: 'super_admin', permissions: [] }, 'monday'), true);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['all'] }, 'monday'), true);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['users', 'monday'] }, 'monday'), true);
});

test('stored admin record: fails closed', () => {
  assert.equal(adminRecordHasPerm(null, 'monday'), false);
  assert.equal(adminRecordHasPerm(undefined, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin' }, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: [] }, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['users'] }, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: 'monday' }, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['all'], isActive: false }, 'monday'), false);
  assert.equal(adminRecordHasPerm({ role: 'super_admin', isActive: false }, 'monday'), false);
});
