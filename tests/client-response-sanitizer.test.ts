// Run with: node --experimental-strip-types --no-warnings --test tests/client-response-sanitizer.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeMondayConfig,
  sanitizeMondayIntegration,
  clientDetailsResponse,
} from '../lib/client-response-sanitizer.ts';

const stored = {
  apiKey: 'iv:ciphertext-api-key',
  selectedBoards: [{ id: '1' }],
  boards: { patients: '1' },
  lastConfigUpdate: 'x',
  oauthApps: [
    { appId: '1', clientId: 'cid-one', clientSecret: 'iv:ciphertext-1', name: 'A' },
    { appId: '2', clientId: 'cid-two', name: 'B' },
  ],
};

test('mondayConfig: api key and client secrets removed, flags added', () => {
  const out = sanitizeMondayConfig(stored)!;
  assert.equal('apiKey' in out, false);
  assert.equal(out.hasApiKey, true);
  assert.deepEqual(out.selectedBoards, stored.selectedBoards);
  assert.deepEqual(out.boards, stored.boards);
  assert.deepEqual(out.oauthApps, [
    { appId: '1', clientId: 'cid-one', name: 'A', hasSecret: true },
    { appId: '2', clientId: 'cid-two', name: 'B', hasSecret: false },
  ]);
  assert.equal(JSON.stringify(out).includes('ciphertext'), false);
});

test('mondayConfig: the stored document is not modified', () => {
  sanitizeMondayConfig(stored);
  assert.equal(stored.apiKey, 'iv:ciphertext-api-key');
  assert.equal(stored.oauthApps[0].clientSecret, 'iv:ciphertext-1');
});

test('mondayConfig: empty or missing', () => {
  assert.equal(sanitizeMondayConfig(undefined), null);
  assert.equal(sanitizeMondayConfig(null), null);
  assert.equal(sanitizeMondayConfig('x'), null);
  assert.deepEqual(sanitizeMondayConfig({ apiKey: '' }), { hasApiKey: false });
  assert.deepEqual(sanitizeMondayConfig({ oauthApps: [null, 'x', { appId: '3' }] }), {
    hasApiKey: false,
    oauthApps: [{ appId: '3', hasSecret: false }],
  });
});

test('mondayIntegration: api key removed', () => {
  assert.deepEqual(sanitizeMondayIntegration({ apiKey: 'k', isConnected: true, workspaceId: 'w' }), {
    isConnected: true,
    workspaceId: 'w',
    hasApiKey: true,
  });
  assert.equal(sanitizeMondayIntegration(undefined), null);
});

test('client details: explicit fields only', () => {
  const out = clientDetailsResponse('abc', {
    name: 'Practice',
    email: 'p@example.test',
    status: 'active',
    temporaryPassword: 'hash',
    invitationToken: 'tok',
    passwordHash: 'hash',
    mfaPhone: '+10000000000',
    mondayConfig: stored,
    mondayIntegration: { apiKey: 'k', isConnected: false },
  });
  assert.equal(out.id, 'abc');
  assert.equal(out.name, 'Practice');
  for (const key of ['temporaryPassword', 'invitationToken', 'passwordHash', 'mfaPhone']) {
    assert.equal(key in out, false, key);
  }
  assert.equal(out.mondayConfig.hasApiKey, true);
  assert.equal(out.mondayIntegration.hasApiKey, true);
  const json = JSON.stringify(out);
  assert.equal(json.includes('ciphertext'), false);
  assert.equal(json.includes('"apiKey"'), false);
  assert.equal(json.includes('clientSecret'), false);
});
