// Run with: node --experimental-strip-types --no-warnings --test tests/monday-oauth-app-validation.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateOAuthApp, isMondayOAuthUrl, redirectUriProblem, splitList, isSafeDocId, isRegisteredRedirect } from '../lib/monday-oauth-app-validation.ts';
const ok = { appId: '10757134', clientId: 'a'.repeat(32), clientSecret: 'b'.repeat(32) };
test('valid new app', () => assert.deepEqual(validateOAuthApp(ok, { requireSecret: true }), {}));
test('blank form: three required errors', () => assert.deepEqual(Object.keys(validateOAuthApp({}, { requireSecret: true })).sort(), ['appId', 'clientId', 'clientSecret']));
test('edit may omit secret', () => assert.deepEqual(validateOAuthApp({ ...ok, clientSecret: '' }, { requireSecret: false }), {}));
test('app id must be digits', () => assert.ok(validateOAuthApp({ ...ok, appId: '12ab' }, { requireSecret: true }).appId));
test('secret equal to client id', () => assert.ok(validateOAuthApp({ ...ok, clientSecret: ok.clientId }, { requireSecret: true }).clientSecret));
test('secret with inner space', () => assert.ok(validateOAuthApp({ ...ok, clientSecret: 'abcd efghij' }, { requireSecret: true }).clientSecret));
test('token url must be monday https', () => {
  assert.ok(validateOAuthApp({ ...ok, tokenUrl: 'https://evil.example/oauth2/token' }, { requireSecret: true }).tokenUrl);
  assert.ok(validateOAuthApp({ ...ok, tokenUrl: 'http://auth.monday.com/oauth2/token' }, { requireSecret: true }).tokenUrl);
  assert.equal(validateOAuthApp({ ...ok, tokenUrl: 'https://auth.monday.com/oauth2/token' }, { requireSecret: true }).tokenUrl, undefined);
});
test('lookalike hosts refused', () => {
  for (const u of ['https://monday.com.evil.io/t', 'https://notmonday.com/t', 'https://user:pw@auth.monday.com/t', 'https://auth.monday.com@evil.io/t', 'javascript:alert(1)']) assert.equal(isMondayOAuthUrl(u), false, u);
  assert.equal(isMondayOAuthUrl('https://auth.monday.com/oauth2/token'), true);
});
test('redirect urls: only extension sign-in addresses', () => {
  assert.equal(redirectUriProblem('https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/'), null);
  assert.equal(redirectUriProblem('https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/monday'), null);
  assert.equal(redirectUriProblem('https://casemovers.com/chrome-extension/oauth/callback.html'), null);
  for (const u of [
    'http://localhost:3010/cb',
    'http://example.com/cb',
    'https://ok.org/',
    'https://evil.example/cb',
    'https://abcdefghijklmnopabcdefghijklmnoq.chromiumapp.org/', // q is outside a-p
    'https://abcdefghijklmnop.chromiumapp.org/', // too short
    'https://x.abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/',
    'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org.evil.io/',
    'http://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/',
    'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org:8443/',
    'https://user@abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/',
    'https://casemovers.com/other-page',
    'https://casemovers.com.evil.io/chrome-extension/oauth/callback.html',
    'not a url',
    'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/#frag',
  ]) assert.ok(redirectUriProblem(u), u);
  assert.ok(validateOAuthApp({ ...ok, redirectUris: ['https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/', 'ftp://bad'] }, { requireSecret: true }).redirectUris);
  assert.ok(validateOAuthApp({ ...ok, redirectUris: ['https://ok.org/'] }, { requireSecret: true }).redirectUris);
});
test('client doc ids', () => {
  for (const id of ['abcDEF0123456789wxyz', 'CLIENT-1730000000000-a1b2c3d4', 'a_b']) assert.equal(isSafeDocId(id), true, id);
  for (const id of ['', 'a/b', '..', 'a b', 'x'.repeat(129), 42, null, undefined, ['a']]) assert.equal(isSafeDocId(id), false, String(id));
});
test('scopes', () => {
  assert.deepEqual(splitList('me:read, boards:read  boards:write\nusers:read'), ['me:read', 'boards:read', 'boards:write', 'users:read']);
  assert.ok(validateOAuthApp({ ...ok, scopes: ['boards read'] }, { requireSecret: true }).scopes);
  assert.equal(validateOAuthApp({ ...ok, scopes: ['boards:read', 'me:read'] }, { requireSecret: true }).scopes, undefined);
});
test('exchange redirect check fails closed', () => {
  const uri = 'https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/';
  assert.equal(isRegisteredRedirect([uri], uri), true);
  assert.equal(isRegisteredRedirect([], uri), false);
  assert.equal(isRegisteredRedirect(undefined, uri), false);
  assert.equal(isRegisteredRedirect(null, uri), false);
  assert.equal(isRegisteredRedirect([uri], uri + 'x'), false);
  assert.equal(isRegisteredRedirect([uri], uri.slice(0, -1)), false);
  assert.equal(isRegisteredRedirect([uri], ''), false);
  assert.equal(isRegisteredRedirect([uri], undefined), false);
  assert.equal(isRegisteredRedirect([uri], [uri]), false);
});
