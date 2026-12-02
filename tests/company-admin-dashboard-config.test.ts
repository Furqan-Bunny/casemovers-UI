// Run: node --experimental-strip-types --no-warnings --test tests/company-admin-dashboard-config.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companyAdminDashboardConfigToStore } from '../lib/company-admin-dashboard-config.ts';

test('a company admin can clear a user dashboard config', () => {
  assert.deepEqual(companyAdminDashboardConfigToStore(null), { ok: true, stored: null });
  assert.deepEqual(companyAdminDashboardConfigToStore(undefined), { ok: true, stored: null });
  assert.deepEqual(companyAdminDashboardConfigToStore({ enabled: false }), { ok: true, stored: { enabled: false } });
});

test('a disabled config never carries boards or filters into storage', () => {
  const r = companyAdminDashboardConfigToStore({
    enabled: false,
    boards: [{ boardSlug: 'cases', boardId: '1', clientId: 'other-practice' }],
  });
  assert.deepEqual(r, { ok: true, stored: { enabled: false } });
});

test('a company admin cannot set boards, another practice, or a template link', () => {
  for (const input of [
    { enabled: true, boards: [{ boardSlug: 'cases', boardId: '1', clientId: 'other-practice' }] },
    { enabled: true, templateId: 'lawFirm', companyDocId: 'someone-else' },
    { enabled: 'false' },
    { boards: [] },
    [],
    'x',
    1,
  ]) {
    assert.equal(companyAdminDashboardConfigToStore(input).ok, false, JSON.stringify(input));
  }
});
