// Run with: node --experimental-strip-types --no-warnings --test tests/admin-internal-user-list.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminInternalUserListFields } from '../lib/admin-internal-user-list.ts';

// A stored internalUsers document with every secret field the invite and login flows write.
const storedUser = {
  userId: 'uid-123',
  internalUserId: 'INT-1-abcd',
  clientId: 'client-1',
  clientName: 'Test Practice',
  name: 'Test User',
  email: 'test.user@example.com',
  phone: null,
  role: 'provider',
  status: 'active',
  passwordHash: '$2a$12$hash',
  temporaryPassword: '$2a$12$temp',
  passwordHistory: ['$2a$12$old'],
  passwordExpiresAt: new Date('2026-01-01T00:00:00Z'),
  invitationToken: 'token-value',
  tokenExpiresAt: new Date('2026-01-01T00:00:00Z'),
  mfaEnabled: true,
  mfaPhone: '+15555550100',
  mfaSecret: 'secret',
  customDashboardConfig: { enabled: true, boards: [] },
  activityLog: [{ action: 'x' }],
  invitedBy: 'admin@example.com',
  documentsAccessed: 3,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  lastAccessAt: new Date('2026-02-01T00:00:00Z'),
};

test('list fields never include password, token or raw MFA data', () => {
  const item = adminInternalUserListFields('doc-1', storedUser);
  for (const key of [
    'passwordHash', 'temporaryPassword', 'passwordHistory', 'passwordExpiresAt',
    'invitationToken', 'tokenExpiresAt', 'mfaPhone', 'mfaSecret',
    'customDashboardConfig', 'activityLog', 'userId',
  ]) {
    assert.ok(!(key in item), key);
  }
});

test('list fields keep what the admin pages read', () => {
  const item = adminInternalUserListFields('doc-1', storedUser);
  assert.equal(item.id, 'doc-1');
  assert.equal(item.internalUserId, 'INT-1-abcd');
  assert.equal(item.name, 'Test User');
  assert.equal(item.email, 'test.user@example.com');
  assert.equal(item.role, 'provider');
  assert.equal(item.clientId, 'client-1');
  assert.equal(item.mfaEnabled, true);
  assert.equal(item.documentsAccessed, 3);
  assert.equal(item.invitedBy, 'admin@example.com');
  assert.equal(item.createdAt, storedUser.createdAt);
  assert.equal(item.lastAccessAt, storedUser.lastAccessAt);
  assert.equal(item.lastPortalAccessAt, null);
  // The directory's phone column falls back to the invite's phone, as before.
  assert.equal(item.phone, '+15555550100');
});

test('missing fields get safe defaults', () => {
  const item = adminInternalUserListFields('doc-2', {});
  assert.equal(item.name, '');
  assert.equal(item.email, '');
  assert.equal(item.mfaEnabled, false);
  assert.equal(item.documentsAccessed, 0);
  assert.equal(item.phone, null);
});
