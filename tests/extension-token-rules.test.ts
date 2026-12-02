// Run with: node --experimental-strip-types --no-warnings --test tests/extension-token-rules.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  accountLookupForToken,
  accountStateFromDoc,
  tokenRevokedReason,
  toMillis,
} from '../lib/extension-token-rules.ts';

const ISSUED = 1_800_000_000; // seconds
const before = (s: number) => (ISSUED - s) * 1000;
const after = (s: number) => (ISSUED + s) * 1000;

test('lookup: each token shape maps to its account document', () => {
  assert.deepEqual(accountLookupForToken({ role: 'super_admin', email: 'a@example.test' }), { kind: 'doc', collection: 'admins', id: 'a@example.test' });
  assert.deepEqual(accountLookupForToken({ role: 'internal', internalUserId: 'i1', uid: 'u' }), { kind: 'doc', collection: 'internalUsers', id: 'i1' });
  assert.deepEqual(accountLookupForToken({ role: 'provider', externalUserId: 'e1', clientId: 'c' }), { kind: 'doc', collection: 'externalUsers', id: 'e1' });
  assert.deepEqual(accountLookupForToken({ role: 'medical_practice', clientId: 'c1' }), { kind: 'doc', collection: 'clients', id: 'c1' });
  assert.deepEqual(accountLookupForToken({ role: 'external_user', uid: 'u1', clientId: 'c' }), { kind: 'byUserId', collections: ['externalUsers', 'attorneys'], userId: 'u1' });
  assert.deepEqual(accountLookupForToken({ role: 'internal', uid: 'u2' }), { kind: 'byUserId', collections: ['internalUsers'], userId: 'u2' });
});

test('lookup: a principal with no portal account document is not re-checked', () => {
  assert.equal(accountLookupForToken({ role: 'user', uid: 'u' }), null);
  assert.equal(accountLookupForToken({ role: 'medical_practice', uid: 'u' }), null);
  assert.equal(accountLookupForToken({ role: 'super_admin' }), null);
  assert.equal(accountLookupForToken({}), null);
});

test('decision: active account, token issued after every change → allowed', () => {
  assert.equal(tokenRevokedReason({ status: 'active' }, ISSUED), null);
  assert.equal(tokenRevokedReason({ status: 'pending', passwordChangedAtMs: before(60) }, ISSUED), null);
  assert.equal(tokenRevokedReason({}, ISSUED), null);
});

test('decision: removed account → refused', () => {
  assert.equal(tokenRevokedReason(null, ISSUED), 'account_not_found');
});

test('decision: locked / disabled account → refused', () => {
  for (const status of ['revoked', 'expired', 'inactive', 'disabled', 'suspended', 'deactivated', 'REVOKED']) {
    assert.equal(tokenRevokedReason({ status }, ISSUED), 'account_inactive', status);
  }
  assert.equal(tokenRevokedReason({ status: 'active', isActive: false }, ISSUED), 'account_inactive');
  assert.equal(tokenRevokedReason({ status: 'active', extensionAccess: false }, ISSUED), 'extension_access_disabled');
});

test('decision: password changed / admin reset after the token was issued → refused', () => {
  assert.equal(tokenRevokedReason({ status: 'active', passwordChangedAtMs: after(1) }, ISSUED), 'token_predates_credential_change');
  assert.equal(tokenRevokedReason({ status: 'active', tokensRevokedAtMs: after(3600) }, ISSUED), 'token_predates_credential_change');
});

test('decision: a lock followed by an unlock does not revive older tokens', () => {
  assert.equal(tokenRevokedReason({ status: 'active', revokedAtMs: after(10) }, ISSUED), 'token_predates_credential_change');
  assert.equal(tokenRevokedReason({ status: 'active', revokedAtMs: before(10) }, ISSUED), null);
});

test('decision: a token minted in the same second as the change is kept', () => {
  assert.equal(tokenRevokedReason({ status: 'active', passwordChangedAtMs: ISSUED * 1000 + 700 }, ISSUED), null);
});

test('decision: no iat while a cut-off exists → refused (fail closed)', () => {
  assert.equal(tokenRevokedReason({ status: 'active', passwordChangedAtMs: before(10) }, undefined), 'token_missing_iat');
  assert.equal(tokenRevokedReason({ status: 'active', passwordChangedAtMs: before(10) }, '1800000000'), 'token_missing_iat');
  assert.equal(tokenRevokedReason({ status: 'active' }, undefined), null);
});

test('state from doc: Firestore timestamps, Dates and strings; isActive only on admins', () => {
  const ts = { toMillis: () => after(5) };
  const state = accountStateFromDoc({ status: 'active', passwordChangedAt: ts, revokedAt: new Date(after(1)), tokensRevokedAt: 'not a date', isActive: false }, 'internalUsers')!;
  assert.equal(state.passwordChangedAtMs, after(5));
  assert.equal(state.revokedAtMs, after(1));
  assert.equal(state.tokensRevokedAtMs, null);
  assert.equal(state.isActive, undefined);
  assert.equal(accountStateFromDoc({ isActive: false }, 'admins')!.isActive, false);
  assert.equal(accountStateFromDoc(null, 'admins'), null);
  assert.equal(toMillis(undefined), null);
  assert.equal(toMillis(5), 5);
});
