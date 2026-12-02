// Run with: node --experimental-strip-types --no-warnings --test tests/admin-bulk-users.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBulkTargets,
  hasValidCsrf,
  mapWithConcurrency,
  MAX_BULK_TARGETS,
  adminRecordHasPerm,
  writeBulkAudit,
} from '../lib/admin-bulk.ts';
import { adminResetBlock } from '../lib/admin-password-reset-rules.ts';
import {
  ownDashboardItem,
  companyDashboardItem,
  roleDashboardItems,
  companyAdminRoleConfigs,
  attorneyRoleConfigs,
} from '../lib/user-dashboard-list.ts';

const TYPES = ['external', 'attorney'] as const;

test('targets: valid list is accepted and de-duplicated', () => {
  const r = parseBulkTargets(
    [{ userId: 'abcDEF123', userType: 'external' }, { userId: 'abcDEF123', userType: 'external' }, { userId: 'x_y-z', userType: 'attorney' }],
    TYPES
  );
  assert.ok('targets' in r);
  assert.deepEqual(r.targets, [{ userId: 'abcDEF123', userType: 'external' }, { userId: 'x_y-z', userType: 'attorney' }]);
});

test('targets: empty, oversized, unknown type, or a path-like id is rejected', () => {
  assert.ok('error' in parseBulkTargets([], TYPES));
  assert.ok('error' in parseBulkTargets(undefined, TYPES));
  assert.ok('error' in parseBulkTargets([{ userId: 'a', userType: 'internal' }], TYPES));
  assert.ok('error' in parseBulkTargets([{ userId: 'users/other', userType: 'external' }], TYPES));
  assert.ok('error' in parseBulkTargets([{ userId: '', userType: 'external' }], TYPES));
  assert.ok('error' in parseBulkTargets([{ userId: 5, userType: 'external' }], TYPES));
  const many = Array.from({ length: MAX_BULK_TARGETS + 1 }, (_, i) => ({ userId: `u${i}`, userType: 'external' }));
  assert.ok('error' in parseBulkTargets(many, TYPES));
  assert.ok('error' in parseBulkTargets(many.slice(0, 26), TYPES, 25));
});

const req = (cookie?: string, header?: string) => ({
  cookies: { get: (n: string) => (n === 'csrf-token' && cookie !== undefined ? { value: cookie } : undefined) },
  headers: { get: (n: string) => (n === 'x-csrf-token' ? header ?? null : null) },
}) as any;

test('csrf: header must be present and equal the cookie', () => {
  assert.equal(hasValidCsrf(req('tok123', 'tok123')), true);
  assert.equal(hasValidCsrf(req('tok123', 'tok124')), false);
  assert.equal(hasValidCsrf(req('tok123', undefined)), false);
  assert.equal(hasValidCsrf(req(undefined, 'tok123')), false);
  assert.equal(hasValidCsrf(req('', '')), false);
  assert.equal(hasValidCsrf(req('tok123', 'tok1234')), false);
});

test('concurrency helper keeps order and never runs more than the limit at once', async () => {
  let running = 0;
  let peak = 0;
  const out = await mapWithConcurrency([5, 1, 4, 2, 3], 2, async (n) => {
    running++;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, n));
    running--;
    return n * 10;
  });
  assert.deepEqual(out, [50, 10, 40, 20, 30]);
  assert.ok(peak <= 2);
});

const onboarded = { userId: 'uid1', email: 'a@example.com', status: 'active', passwordHash: '$2a$12$x' };

test('reset: an onboarded user without 2FA may be reset', () => {
  assert.equal(adminResetBlock(onboarded), null);
  // A stale "pending" status on someone who has signed in before is not a blocker.
  assert.equal(adminResetBlock({ ...onboarded, status: 'pending', passwordHash: undefined, firstLoginAt: new Date() }), null);
  // A user still waiting on an earlier admin reset can be reset again (e.g. the email was lost).
  assert.equal(adminResetBlock({ ...onboarded, passwordHash: undefined, passwordResetByAdminAt: new Date() }), null);
});

test('reset: 2FA users are refused (temporary-password sign-in skips the 2FA code)', () => {
  const b = adminResetBlock({ ...onboarded, mfaEnabled: true });
  assert.equal(b?.status, 'skipped');
  assert.match(b!.reason, /2FA/);
});

test('reset: locked, expired and never-onboarded users are refused', () => {
  assert.equal(adminResetBlock({ ...onboarded, status: 'revoked' })?.status, 'skipped');
  assert.equal(adminResetBlock({ ...onboarded, status: 'expired' })?.status, 'skipped');
  assert.equal(adminResetBlock({ userId: 'u', email: 'e@x.com', status: 'pending' })?.status, 'skipped');
  assert.equal(adminResetBlock({ ...onboarded, userId: undefined })?.status, 'failed');
  assert.equal(adminResetBlock({ ...onboarded, email: '' })?.status, 'failed');
});

test('dashboard list: own, company and role items', () => {
  const own = ownDashboardItem({ customName: 'Intake', boards: [{ enabled: true }, { enabled: false }, { enabled: true }] }, '/edit');
  assert.deepEqual(own, { name: 'Intake', source: 'own', href: '/edit', boardCount: 2 });
  assert.equal(ownDashboardItem({ copiedFromName: 'Jane', boards: [] }, null).name, 'Copied from Jane');
  assert.equal(ownDashboardItem({ boards: [] }, null, 'Law Firm Template').name, 'Law Firm Template');
  assert.equal(companyDashboardItem('Acme', { boards: [{ enabled: true }] }, '/c').name, 'Acme (Company)');

  const role = roleDashboardItems([{ id: 'cfg 1', name: 'Users', boards: [{}, {}] }], 'client/1', 'Ortho');
  assert.deepEqual(role, [{
    name: 'Users',
    source: 'role',
    href: '/dashboard/admin/custom-dashboards?client=client%2F1&edit=cfg%201',
    clientName: 'Ortho',
    boardCount: 2,
  }]);
  assert.equal(roleDashboardItems([{ id: 'x' }], null, null)[0].href, null);
});

test('dashboard list: role filters match the runtime multi-practice rules', () => {
  const configs = [
    { id: '1', isActive: true, userRole: 'company_admin' },
    { id: '2', isActive: true, userRole: 'external_user', subRole: 'company_admin' },
    { id: '3', isActive: true, userRole: 'external_user', subRole: 'provider' },
    { id: '4', isActive: false, userRole: 'company_admin' },
    { id: '5', isActive: true, userRole: 'attorney' },
  ];
  assert.deepEqual(companyAdminRoleConfigs(configs).map((c) => c.id), ['1', '2']);
  assert.deepEqual(attorneyRoleConfigs(configs).map((c) => c.id), ['5']);
});

test('permission: the stored admin record must grant the page; super admin has every page', () => {
  assert.equal(adminRecordHasPerm({ role: 'super_admin', permissions: [] }, 'users'), true);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['all'] }, 'users'), true);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['users', 'clients'] }, 'users'), true);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['clients'] }, 'users'), false);
});

test('permission: fails closed for a missing record, a deactivated admin or bad permissions', () => {
  assert.equal(adminRecordHasPerm(null, 'users'), false);
  assert.equal(adminRecordHasPerm(undefined, 'users'), false);
  assert.equal(adminRecordHasPerm({}, 'users'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin' }, 'users'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: 'all' }, 'users'), false);
  assert.equal(adminRecordHasPerm({ role: 'super_admin', isActive: false }, 'users'), false);
  assert.equal(adminRecordHasPerm({ role: 'admin', permissions: ['all'], isActive: false }, 'users'), false);
});

test('audit: a failed audit write is reported as false instead of throwing', async () => {
  const errors: unknown[][] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    assert.equal(await writeBulkAudit('test-route', async () => { throw Object.assign(new Error('Boom with details'), { code: 'unavailable' }); }), false);
  } finally {
    console.error = original;
  }
  // Only the error code is logged, never the message or the entry.
  assert.deepEqual(errors, [['[test-route] audit log write failed:', 'unavailable']]);
});

test('audit: a successful write returns true', async () => {
  let wrote = 0;
  assert.equal(await writeBulkAudit('test-route', async () => { wrote++; }), true);
  assert.equal(wrote, 1);
});
