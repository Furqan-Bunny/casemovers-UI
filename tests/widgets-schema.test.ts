// Run: node --experimental-strip-types --no-warnings --test tests/widgets-schema.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetsConfig } from '../lib/widgets/schema.ts';

const base = () => ({
  id: 'widget-1731000000000', title: 'Open cases', type: 'count', boardSlug: 'cases',
  sourceColumnId: '', size: 'small', placement: 1, icon: 'hash', color: 'blue', order: 0,
});
const cfg = (...widgets: any[]) => ({ enabled: true, widgets });

test('null/undefined pass through as null', () => {
  assert.deepEqual(validateWidgetsConfig(null), { ok: true, config: null });
  assert.deepEqual(validateWidgetsConfig(undefined), { ok: true, config: null });
});

test('a valid legacy widget is accepted and unknown keys are stripped', () => {
  const r = validateWidgetsConfig(cfg({ ...base(), expanded: true, foo: 'bar' }));
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const w: any = r.config!.widgets[0];
  assert.equal('expanded' in w, false);
  assert.equal('foo' in w, false);
  assert.equal(w.type, 'count');
});

test('cosmetic fields fall back instead of failing; strict fields reject', () => {
  const ok = validateWidgetsConfig(cfg({ ...base(), size: 'huge', icon: 'x'.repeat(100), order: -3 }));
  assert.equal(ok.ok, true);
  if (ok.ok) {
    const w: any = ok.config!.widgets[0];
    assert.equal(w.size, 'small');
    assert.equal(w.icon, 'hash');
    assert.equal(w.order, 0);
  }
  const bads = [
    { ...base(), type: 'table' },
    { ...base(), id: 'has space' },
    { ...base(), boardSlug: 'bad slug"' },
    { ...base(), type: 'list', displayColumns: ['status"'] },
    { ...base(), type: 'list', displayColumns: ['status) { secret'] },
    { ...base(), filterRules: [{ columnId: 'status', operator: 'matches', value: '' }] },
    { ...base(), layout: { x: 0.5, y: 0, w: 3, h: 3 } },
    { ...base(), layout: { x: 0, y: 0, w: 0, h: 3 } },
    { ...base(), maxItems: 5000 },
  ];
  for (const bad of bads) {
    const r = validateWidgetsConfig(cfg(bad));
    assert.equal(r.ok, false, `expected rejection for ${JSON.stringify(bad)}`);
  }
});

test('aggregation rules: column required for sum/avg/min/max and only on metric widgets', () => {
  assert.equal(validateWidgetsConfig(cfg({ ...base(), aggregation: 'sum' })).ok, false);
  assert.equal(validateWidgetsConfig(cfg({ ...base(), type: 'list', aggregation: 'sum', aggregateColumnId: 'numbers' })).ok, false);
  assert.equal(validateWidgetsConfig(cfg({ ...base(), type: 'pie_chart', sourceColumnId: 'status', valueMode: 'sum' })).ok, false);
  const good = validateWidgetsConfig(cfg({
    ...base(), aggregation: 'sum', aggregateColumnId: 'numeric_mkt375jm',
    valueFormat: { type: 'currency', decimals: 2, currencySymbol: '$' },
  }));
  assert.equal(good.ok, true);
  const pie = validateWidgetsConfig(cfg({ ...base(), type: 'pie_chart', sourceColumnId: 'status', valueMode: 'sum', aggregateColumnId: 'numbers' }));
  assert.equal(pie.ok, true);
});

test('accepts the __updated_at__ sentinel, empty source column and rules without a value', () => {
  const r = validateWidgetsConfig(cfg({
    ...base(),
    filterRules: [
      { columnId: '__updated_at__', operator: 'updated_within_days', value: '7' },
      { columnId: 'status', operator: 'is_not_empty' },
    ],
  }));
  assert.equal(r.ok, true);
  if (r.ok) assert.equal((r.config!.widgets[0] as any).filterRules[1].value, '');
});

test('columnConfigs round-trip and duplicate ids are rejected', () => {
  const r = validateWidgetsConfig(cfg({
    ...base(), type: 'list', displayColumns: ['numbers', 'date4'],
    columnConfigs: {
      numbers: { label: 'Charges', format: { type: 'currency', decimals: 2 } },
      date4: { format: { type: 'date', dateStyle: 'MMM D, YYYY' } },
    },
  }));
  assert.equal(r.ok, true);
  if (r.ok) assert.equal((r.config!.widgets[0] as any).columnConfigs.numbers.format.type, 'currency');
  const dup = validateWidgetsConfig(cfg(base(), base()));
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.match(dup.errors.join('\n'), /duplicate widget id/);
});

test('drillthrough is an optional boolean', () => {
  const ok = validateWidgetsConfig(cfg({ ...base(), drillthrough: true }));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal((ok.config!.widgets[0] as any).drillthrough, true);
  const bad = validateWidgetsConfig(cfg({ ...base(), drillthrough: 'yes' }));
  assert.equal(bad.ok, false);
});

test('error messages name the path', () => {
  const r = validateWidgetsConfig(cfg({ ...base(), type: 'table' }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.errors[0], /^widgets\.0\.type/);
});
