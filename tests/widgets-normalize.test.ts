// Run: node --experimental-strip-types --no-warnings --test tests/widgets-normalize.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeWidgetsConfig, serializeWidgetsConfig, resequenceOrder } from '../lib/widgets/normalize.ts';
import { validateWidgetsConfig } from '../lib/widgets/schema.ts';

const w = (id: string, extra: any = {}) => ({
  id, title: id, type: 'count', boardSlug: 'cases', sourceColumnId: '', size: 'small', placement: 1, icon: 'hash', color: 'blue', order: 0, ...extra,
});

test('resequenceOrder sets order = index and keeps untouched objects by reference', () => {
  const a = w('a', { order: 0 });
  const b = w('b', { order: 5 });
  const out = resequenceOrder([a, b]);
  assert.equal(out[0], a);
  assert.notEqual(out[1], b);
  assert.deepEqual(out.map(x => x.order), [0, 1]);
});

test('normalize sorts by stored order (stable), resequences, folds legacy filterRule, applies defaults', () => {
  const cfg = normalizeWidgetsConfig({
    enabled: true,
    widgets: [
      w('late', { order: 7 }),
      w('early', { order: 2, filterRule: { columnId: 'status', operator: 'equals', value: 'Open' } }),
      w('noOrder', { order: undefined, type: 'table', size: 'huge', placement: 0, expanded: true }),
      null,
    ],
  });
  assert.deepEqual(cfg.widgets.map(x => x.id), ['early', 'noOrder', 'late']);
  assert.deepEqual(cfg.widgets.map(x => x.order), [0, 1, 2]);
  const early: any = cfg.widgets[0];
  assert.deepEqual(early.filterRules, [{ columnId: 'status', operator: 'equals', value: 'Open' }]);
  assert.equal('filterRule' in early, false);
  const no: any = cfg.widgets[1];
  assert.equal(no.type, 'count');
  assert.equal(no.size, 'small');
  assert.equal(no.placement, 1);
  assert.equal(no.expanded, false);
});

test('normalize tolerates garbage input', () => {
  assert.deepEqual(normalizeWidgetsConfig(null), { enabled: false, widgets: [] });
  assert.deepEqual(normalizeWidgetsConfig({ enabled: 'yes', widgets: 'nope' }), { enabled: false, widgets: [] });
});

test('serialize strips UI state, omits defaults/empties and prunes column lists to displayColumns', () => {
  const out = serializeWidgetsConfig({
    enabled: true,
    widgets: [
      w('list', {
        type: 'list', expanded: true, order: 9,
        displayColumns: ['a', 'b', 'a'],
        editable: true, editableColumns: ['b', 'zzz'],
        fileColumns: ['a', 'gone'],
        columnConfigs: { a: { label: '  Charges ', format: { type: 'currency', decimals: 2 } }, b: { label: '' }, gone: { label: 'x' } },
        filterRules: [{ columnId: 'status', operator: 'equals', value: 'Open' }, null, {}],
        filterLogic: 'weird',
        aggregation: 'sum', aggregateColumnId: 'a', valueFormat: { type: 'currency' },
        maxItems: 0,
      }),
    ],
  });
  const l: any = out.widgets[0];
  assert.equal(l.order, 0);
  assert.equal('expanded' in l, false);
  assert.deepEqual(l.displayColumns, ['a', 'b']);
  assert.deepEqual(l.editableColumns, ['b']);
  assert.deepEqual(l.fileColumns, ['a']);
  assert.deepEqual(l.columnConfigs, { a: { label: 'Charges', format: { type: 'currency', decimals: 2 } } });
  assert.deepEqual(l.filterRules, [{ columnId: 'status', operator: 'equals', value: 'Open' }]);
  assert.equal(l.filterLogic, 'and');
  assert.equal('maxItems' in l, false);
  // aggregation / valueFormat never survive on a list widget
  assert.equal('aggregation' in l, false);
  assert.equal('aggregateColumnId' in l, false);
  assert.equal('valueFormat' in l, false);
});

test('serialize keeps metric aggregation and pie sum mode only when a column is set', () => {
  const out = serializeWidgetsConfig({
    enabled: true,
    widgets: [
      w('sum', { aggregation: 'sum', aggregateColumnId: 'numbers', valueFormat: { type: 'currency', decimals: 2, prefix: '' } }),
      w('noCol', { aggregation: 'avg', aggregateColumnId: '' }),
      w('count', { aggregation: 'count', aggregateColumnId: 'numbers', valueFormat: { type: 'auto' } }),
      w('pie', { type: 'pie_chart', sourceColumnId: 'status', valueMode: 'sum', aggregateColumnId: 'numbers' }),
      w('pieCount', { type: 'pie_chart', sourceColumnId: 'status', valueMode: 'count', aggregateColumnId: 'numbers' }),
      w('laid', { layout: { x: 0.4, y: 2, w: 3.6, h: 3 } }),
      w('badLayout', { layout: { x: 0, y: 0, w: 0, h: 3 } }),
    ],
  });
  const by = Object.fromEntries(out.widgets.map((x: any) => [x.id, x]));
  assert.equal(by.sum.aggregation, 'sum');
  assert.equal(by.sum.aggregateColumnId, 'numbers');
  assert.deepEqual(by.sum.valueFormat, { type: 'currency', decimals: 2 });
  assert.equal('aggregation' in by.noCol, false);
  assert.equal('aggregation' in by.count, false);
  assert.equal('aggregateColumnId' in by.count, false);
  assert.equal('valueFormat' in by.count, false);
  assert.equal(by.pie.valueMode, 'sum');
  assert.equal(by.pie.aggregateColumnId, 'numbers');
  assert.equal('valueMode' in by.pieCount, false);
  assert.equal('aggregateColumnId' in by.pieCount, false);
  assert.deepEqual(by.laid.layout, { x: 0, y: 2, w: 4, h: 3 });
  assert.equal('layout' in by.badLayout, false);
});

test('serialize of a normalized legacy config is accepted unchanged by a round trip', () => {
  const stored = {
    enabled: true,
    widgets: [w('a', { filterRule: { columnId: 'status', operator: 'equals', value: 'Open' }, order: 3 })],
  };
  const once = serializeWidgetsConfig(normalizeWidgetsConfig(stored));
  const twice = serializeWidgetsConfig(normalizeWidgetsConfig(once));
  assert.deepEqual(twice, once);
  assert.deepEqual((once.widgets[0] as any).filterRules, [{ columnId: 'status', operator: 'equals', value: 'Open' }]);
});

test('serialize keeps drillthrough (and its display columns) on metric cards only', () => {
  const out = serializeWidgetsConfig({
    enabled: true,
    widgets: [
      w('m', { drillthrough: true, displayColumns: ['amount', 'amount'] }),
      w('l', { type: 'list', drillthrough: true }),
      w('n', { drillthrough: false }),
    ],
  });
  assert.equal((out.widgets[0] as any).drillthrough, true);
  assert.deepEqual((out.widgets[0] as any).displayColumns, ['amount']);
  assert.equal('drillthrough' in (out.widgets[1] as any), false);
  assert.equal('drillthrough' in (out.widgets[2] as any), false);
});

test('serialize keeps a rule whose column is missing, so the server rejects the save instead of widening the widget', () => {
  // "Add rule" without picking a column, and a board change that cleared the column.
  const out = serializeWidgetsConfig({
    enabled: true,
    widgets: [
      w('added', { filterRules: [{ columnId: 'status', operator: 'equals', value: 'Open' }, { columnId: '', operator: 'equals', value: '' }] }),
      w('moved', { filterRules: [{ columnId: '', operator: 'contains', value: 'Smith' }] }),
      w('legacy', { filterRule: { columnId: '', operator: 'equals', value: 'Open' } }),
    ],
  });
  const by = Object.fromEntries(out.widgets.map((x: any) => [x.id, x]));
  assert.deepEqual(by.added.filterRules, [{ columnId: 'status', operator: 'equals', value: 'Open' }, { columnId: '', operator: 'equals', value: '' }]);
  assert.deepEqual(by.moved.filterRules, [{ columnId: '', operator: 'contains', value: 'Smith' }]);
  assert.deepEqual(by.legacy.filterRules, [{ columnId: '', operator: 'equals', value: 'Open' }]);
  assert.equal(validateWidgetsConfig(out).ok, false);
});

test('serialize output of complete widgets passes the server schema', () => {
  const out = serializeWidgetsConfig({
    enabled: true,
    widgets: [w('ok', { filterRules: [{ columnId: 'status', operator: 'equals', value: 'Open' }], aggregation: 'sum', aggregateColumnId: 'numbers' })],
  });
  assert.equal(validateWidgetsConfig(out).ok, true);
});
