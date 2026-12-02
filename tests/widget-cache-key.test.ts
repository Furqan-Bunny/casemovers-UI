// Run: node --experimental-strip-types --no-warnings --test tests/widget-cache-key.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashString, buildWidgetDataCacheKey } from '../lib/widgets/widget-cache-key.ts';

test('hashString is deterministic, base36 and input-sensitive', () => {
  assert.equal(hashString('abc'), hashString('abc'));
  assert.notEqual(hashString('abc'), hashString('abd'));
  assert.match(hashString('anything'), /^[0-9a-z]+$/);
});

test('cache key ignores widget order, includes clientId and changes with config content', () => {
  const a = { id: 'a', filterRules: [{ columnId: 'status', operator: 'equals', value: 'Open' }] };
  const b = { id: 'b', aggregation: 'sum', aggregateColumnId: 'amt' };
  const k1 = buildWidgetDataCacheKey([a, b], 'client1');
  const k2 = buildWidgetDataCacheKey([b, a], 'client1');
  assert.equal(k1, k2);
  assert.notEqual(k1, buildWidgetDataCacheKey([a, b], 'client2'));
  const bAvg = { ...b, aggregation: 'avg' };
  assert.notEqual(k1, buildWidgetDataCacheKey([a, bAvg], 'client1'));
  assert.ok(k1.startsWith('a,b@client1#'));
});

test('an explicit config version replaces the content hash', () => {
  const a = { id: 'a', title: 'one' };
  const v1 = buildWidgetDataCacheKey([a], null, 'v1');
  assert.equal(v1, 'a@#v1');
  const changed = { id: 'a', title: 'changed' };
  assert.equal(buildWidgetDataCacheKey([changed], null, 'v1'), v1);
  assert.notEqual(buildWidgetDataCacheKey([a], null, 'v2'), v1);
});

test('cache key is per signed-in user when a user scope is given', () => {
  const a = { id: 'a' };
  const anon = buildWidgetDataCacheKey([a], 'c', 'v1');
  const u1 = buildWidgetDataCacheKey([a], 'c', 'v1', 'uid-1');
  const u2 = buildWidgetDataCacheKey([a], 'c', 'v1', 'uid-2');
  assert.equal(anon, 'a@c#v1');
  assert.notEqual(u1, u2);
  assert.notEqual(u1, anon);
  assert.equal(u1, buildWidgetDataCacheKey([a], 'c', 'v1', 'uid-1'));
  assert.equal(u1.includes('uid-1'), false); // the uid itself is not kept in the key
});
