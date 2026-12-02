// Run with: node --experimental-strip-types --no-warnings --test tests/portal-login-identity.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { identityFromExtensionToken } from '../lib/portal-login-identity.ts';

test('super admin token becomes an admin identity', () => {
  assert.deepEqual(
    identityFromExtensionToken({ email: 'admin@example.com', role: 'super_admin' }),
    { email: 'admin@example.com', isAdmin: true }
  );
});

test('every other role is not an admin', () => {
  for (const role of ['internal', 'medical_practice', 'provider', 'non-provider', 'admin', 'user', undefined, true, 'SUPER_ADMIN']) {
    assert.equal(identityFromExtensionToken({ email: 'a@example.com', role })?.isAdmin, false, String(role));
  }
});

test('claims that only look like admin flags are ignored', () => {
  const id = identityFromExtensionToken({ email: 'a@example.com', role: 'internal', isAdmin: true, permissions: ['all'] });
  assert.deepEqual(id, { email: 'a@example.com', isAdmin: false });
});

test('a token without an email has no identity', () => {
  for (const decoded of [null, undefined, 'token', 42, {}, { role: 'super_admin' }, { email: '' }, { email: '   ' }, { email: ['a@example.com'] }, { email: { $ne: '' } }]) {
    assert.equal(identityFromExtensionToken(decoded), null, JSON.stringify(decoded));
  }
});

test('email is trimmed, not otherwise altered', () => {
  assert.equal(identityFromExtensionToken({ email: ' A@Example.com ' })?.email, 'A@Example.com');
});
