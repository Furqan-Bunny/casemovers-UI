// Run: node --experimental-strip-types --no-warnings --test tests/widget-aggregation.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNumericText, parseNumericList, parseNumericCell, aggregateItems, sumByGroup,
} from '../lib/widget-aggregation.ts';

test('parseNumericText accepts plain, grouped, currency, percent, exponent and accounting values', () => {
  assert.equal(parseNumericText('1234'), 1234);
  assert.equal(parseNumericText('-5'), -5);
  assert.equal(parseNumericText('+5'), 5);
  assert.equal(parseNumericText('1,234.50'), 1234.5);
  assert.equal(parseNumericText('$1,234.50'), 1234.5);
  assert.equal(parseNumericText('€12'), 12);
  assert.equal(parseNumericText('45%'), 45);
  assert.equal(parseNumericText('.5'), 0.5);
  assert.equal(parseNumericText('1e3'), 1000);
  assert.equal(parseNumericText('(1,234.50)'), -1234.5);
  assert.equal(parseNumericText('  42  '), 42);
  assert.equal(parseNumericText(7), 7);
  assert.equal(parseNumericText('99999999999999999999'), 1e20);
});

test('parseNumericText rejects empty, placeholder and malformed text', () => {
  const bads: unknown[] = ['', '-', 'null', 'NaN', 'undefined', 'abc', '12abc', '1.2.3', '1,2,3', '12, 15.5', '$', null, undefined, '1e400', NaN, Infinity];
  for (const bad of bads) {
    assert.equal(parseNumericText(bad), null, `expected null for ${String(bad)}`);
  }
});

test('parseNumericList sums comma-joined mirror values only when every part is numeric', () => {
  assert.equal(parseNumericList('12, 15.5'), 27.5);
  assert.equal(parseNumericList('$1,000, $2,000'), 3000);
  assert.equal(parseNumericList('75.19, 118.18'), 193.37);
  assert.equal(parseNumericList('12, abc'), null);
  assert.equal(parseNumericList('23,705.00'), 23705); // a single grouped number, not a list
  assert.equal(parseNumericList(''), null);
});

test('parseNumericCell reads the right field per column type', () => {
  assert.equal(parseNumericCell({ id: 'n', text: '1234.5', value: '"1234.5"' }, 'numbers'), 1234.5);
  assert.equal(parseNumericCell({ id: 'n', text: '', value: '"1234.5"' }, 'numbers'), 1234.5);
  assert.equal(parseNumericCell({ id: 'n', text: '', value: '1234.5' }, 'numbers'), 1234.5);
  assert.equal(parseNumericCell({ id: 'n', text: '', value: null }, 'numbers'), null);
  assert.equal(parseNumericCell({ id: 'r', text: '4', value: '{"rating":4}' }, 'rating'), 4);
  assert.equal(parseNumericCell({ id: 'r', text: '', value: 'null' }, 'rating'), null);
  assert.equal(parseNumericCell({ id: 'm', text: '', display_value: '75.19, 118.18' }, 'mirror'), 193.37);
  assert.equal(parseNumericCell({ id: 'm', text: '', display_value: 'Dr Smith' }, 'mirror'), null);
  assert.equal(parseNumericCell({ id: 'f', text: '', display_value: '$2,500.00' }, 'formula'), 2500);
  assert.equal(parseNumericCell({ id: 't', text: '17' }, 'text'), 17);
  assert.equal(parseNumericCell({ id: 't', text: 'seventeen' }, 'text'), null);
  assert.equal(parseNumericCell(undefined, 'numbers'), null);
});

const row = (id: string, cv: any) => ({ column_values: [{ id, ...cv }] });

test('aggregateItems sum/avg/min/max skip non-numeric rows and report counts', () => {
  const items = [
    row('amt', { text: '100', value: '"100"' }),
    row('amt', { text: '$250.50', value: '"250.50"' }),
    row('amt', { text: 'N/A', value: null }),
    row('amt', { text: '', value: null }),
    row('amt', { text: '-50', value: '"-50"' }),
  ];
  const sum = aggregateItems(items, { aggregation: 'sum', columnId: 'amt', columnType: 'numbers' });
  assert.deepEqual(sum, { value: 300.5, count: 5, numericCount: 3, skipped: 2, aggregation: 'sum', columnId: 'amt' });
  assert.equal(aggregateItems(items, { aggregation: 'avg', columnId: 'amt', columnType: 'numbers' }).value, 100.166667);
  assert.equal(aggregateItems(items, { aggregation: 'min', columnId: 'amt', columnType: 'numbers' }).value, -50);
  assert.equal(aggregateItems(items, { aggregation: 'max', columnId: 'amt', columnType: 'numbers' }).value, 250.5);
});

test('aggregateItems count ignores the column; all-null and empty inputs yield null, never NaN', () => {
  const items = [row('amt', { text: 'x' }), row('amt', { text: 'y' })];
  assert.deepEqual(aggregateItems(items, { aggregation: 'count' }), { value: 2, count: 2, numericCount: 2, skipped: 0, aggregation: 'count', columnId: null });
  const none = aggregateItems(items, { aggregation: 'sum', columnId: 'amt', columnType: 'numbers' });
  assert.deepEqual(none, { value: null, count: 2, numericCount: 0, skipped: 2, aggregation: 'sum', columnId: 'amt' });
  assert.equal(aggregateItems([], { aggregation: 'avg', columnId: 'amt', columnType: 'numbers' }).value, null);
  assert.equal(aggregateItems(items, { aggregation: 'sum', columnId: null, columnType: 'numbers' }).value, null);
  const missingCol = aggregateItems([{ column_values: [] }], { aggregation: 'sum', columnId: 'amt', columnType: 'numbers' });
  assert.equal(missingCol.value, null);
  assert.equal(missingCol.skipped, 1);
});

test('aggregateItems tidies float noise and keeps very large values', () => {
  const items = [row('n', { text: '0.1' }), row('n', { text: '0.2' })];
  assert.equal(aggregateItems(items, { aggregation: 'sum', columnId: 'n', columnType: 'numbers' }).value, 0.3);
  const big = [row('n', { text: '1e20' }), row('n', { text: '1e20' })];
  assert.equal(aggregateItems(big, { aggregation: 'sum', columnId: 'n', columnType: 'numbers' }).value, 2e20);
  const avg = aggregateItems(items, { aggregation: 'avg', columnId: 'n', columnType: 'numbers' });
  assert.ok(Number.isFinite(avg.value as number));
});

test('sumByGroup sums per group and reports skipped rows', () => {
  const items = [
    { column_values: [{ id: 'status', text: 'Open' }, { id: 'amt', text: '10' }] },
    { column_values: [{ id: 'status', text: 'Open' }, { id: 'amt', text: '5.5' }] },
    { column_values: [{ id: 'status', text: 'Closed' }, { id: 'amt', text: '' }] },
    { column_values: [{ id: 'status', text: '' }, { id: 'amt', text: '1' }] },
  ];
  const keyOf = (it: any) => it.column_values.find((c: any) => c.id === 'status')?.text || '';
  const r = sumByGroup(items, keyOf, 'amt', 'numbers');
  assert.deepEqual(r.groups, { Open: 15.5, Empty: 1 });
  assert.equal(r.skipped, 1);
  assert.equal(r.numericCount, 3);
});
