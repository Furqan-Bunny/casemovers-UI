// Run with: npm run test:export   (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportRowCheckPlan, linkedClientIds } from '../lib/export/export-access.ts';

const cascade = { fromBoardSlug: 'case-management', viaColumnId: 'connect_boards' };

test('a board without a cascade is checked by its own row filter only', () => {
  assert.deepEqual(exportRowCheckPlan({}), { kind: 'row-filter' });
  assert.deepEqual(exportRowCheckPlan({ filterConfig: { filterType: 'match_user_email' } }), { kind: 'row-filter' });
  assert.deepEqual(exportRowCheckPlan(null), { kind: 'row-filter' });
});

test('a cascade board must pass the cascade, with or without a row filter of its own', () => {
  // Cascade only: before this rule a missing row filter let every row on the board through.
  assert.deepEqual(exportRowCheckPlan({ cascadeFilterConfig: cascade }), { kind: 'cascade', alsoRowFilter: false });
  assert.deepEqual(exportRowCheckPlan({ cascadeFilterConfig: cascade, filterConfig: { filterType: 'none' } }), { kind: 'cascade', alsoRowFilter: false });
});

test('on a cascade board the table keeps column-value / conditions filters and drops email / relation ones', () => {
  for (const t of ['match_column_value', 'match_conditions']) {
    assert.deepEqual(exportRowCheckPlan({ cascadeFilterConfig: cascade, filterConfig: { filterType: t } }), { kind: 'cascade', alsoRowFilter: true });
  }
  for (const t of ['match_user_email', 'match_item_via_relation']) {
    assert.deepEqual(exportRowCheckPlan({ cascadeFilterConfig: cascade, filterConfig: { filterType: t } }), { kind: 'cascade', alsoRowFilter: false });
  }
});

test('the custom-config cascadingFilters array is not a boundary (the table does not apply it)', () => {
  assert.deepEqual(exportRowCheckPlan({ cascadingFilters: [cascade] }), { kind: 'row-filter' });
});

test('linked clients come from the session and the company only', () => {
  const ids = linkedClientIds(
    { clientId: 'onetree', availableClients: [{ clientId: 'onetree' }, { clientId: 'sportortho' }, {}] },
    { clientId: 'legacy', clients: [{ clientId: 'sportortho' }, { clientId: 'third' }, null, 'junk'] },
  );
  assert.deepEqual(Array.from(ids).sort(), ['legacy', 'onetree', 'sportortho', 'third']);
  assert.equal(linkedClientIds({ clientId: 'onetree' }).has('other-practice'), false);
  assert.deepEqual(Array.from(linkedClientIds({ clientId: 'onetree' }, null)), ['onetree']);
});
