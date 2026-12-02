// Run: node --experimental-strip-types --no-warnings --test tests/widgets-resolver.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveEffectiveWidgets, selectRequestedWidgets, isRunnableWidget, MAX_WIDGET_IDS_PER_REQUEST,
} from '../lib/widgets/resolve-widgets.ts';

const w = (id: string, extra: any = {}) => ({
  id, title: id, type: 'count', boardSlug: 'cases', sourceColumnId: '', size: 'small', icon: 'hash', color: 'blue', order: 0, ...extra,
});

test('an enabled custom config wins outright over role configs', () => {
  const set = resolveEffectiveWidgets({
    customConfig: { widgetsConfig: { enabled: true, widgets: [w('c1')] } as any },
    matchedRoleConfigs: [{ widgetsConfig: { enabled: true, widgets: [w('r1')] } as any }],
  });
  assert.equal(set.source, 'custom');
  assert.deepEqual([...set.byId.keys()], ['c1']);
});

test('a disabled custom config falls back to the union of matched role configs; first id wins', () => {
  const set = resolveEffectiveWidgets({
    customConfig: { widgetsConfig: { enabled: false, widgets: [w('c1')] } as any },
    matchedRoleConfigs: [
      { widgetsConfig: { enabled: true, widgets: [w('r1'), w('shared', { title: 'first' })] } as any },
      { widgetsConfig: { enabled: false, widgets: [w('off')] } as any },
      { widgetsConfig: { enabled: true, widgets: [w('r2'), w('shared', { title: 'second' })] } as any },
      null,
    ],
  });
  assert.equal(set.source, 'role');
  assert.deepEqual([...set.byId.keys()], ['r1', 'shared', 'r2']);
  assert.equal(set.byId.get('shared')!.title, 'first');
  assert.deepEqual(set.duplicateIds, ['shared']);
});

test('no widgets anywhere -> source none', () => {
  const set = resolveEffectiveWidgets({ customConfig: null, matchedRoleConfigs: [] });
  assert.equal(set.source, 'none');
  assert.equal(set.byId.size, 0);
});

test('selectRequestedWidgets separates known and unknown ids, dedupes and drops garbage', () => {
  const set = resolveEffectiveWidgets({
    customConfig: null,
    matchedRoleConfigs: [{ widgetsConfig: { enabled: true, widgets: [w('a'), w('b')] } as any }],
  });
  const r = selectRequestedWidgets(set, ['a', 'a', 'zzz', 42, null, 'bad id', { id: 'a' }]);
  assert.equal(r.rejected, false);
  assert.deepEqual(r.widgets.map(x => x.id), ['a']);
  assert.deepEqual(r.unknownIds, ['zzz']);
});

test('selectRequestedWidgets rejects malformed requests', () => {
  const set = resolveEffectiveWidgets({ customConfig: null, matchedRoleConfigs: [] });
  assert.equal(selectRequestedWidgets(set, 'a').rejected, true);
  assert.equal(selectRequestedWidgets(set, []).rejected, true);
  assert.equal(selectRequestedWidgets(set, [42]).rejected, true);
  const tooMany = Array.from({ length: MAX_WIDGET_IDS_PER_REQUEST + 1 }, (_, i) => `w${i}`);
  assert.equal(selectRequestedWidgets(set, tooMany).rejected, true);
});

test('isRunnableWidget guards type, board and aggregation', () => {
  assert.equal(isRunnableWidget(w('a')), true);
  assert.equal(isRunnableWidget(w('a', { aggregation: 'sum' })), true);
  assert.equal(isRunnableWidget(w('a', { type: 'table' })), false);
  assert.equal(isRunnableWidget(w('a', { boardSlug: '' })), false);
  assert.equal(isRunnableWidget(w('a', { aggregation: 'median' })), false);
  assert.equal(isRunnableWidget(w('a', { valueMode: 'avg' })), false);
  assert.equal(isRunnableWidget(null), false);
});
