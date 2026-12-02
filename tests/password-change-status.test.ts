// Run with: node --experimental-strip-types --no-warnings --test tests/password-change-status.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  passwordChangeBlockedReason,
  statusAfterPasswordChange,
  companyUpdateAfterAdminPasswordChange,
  isPreviewSession,
} from '../lib/password-change-status.ts';

test('F-45: a revoked or expired account cannot change its password', () => {
  assert.match(passwordChangeBlockedReason('revoked')!, /revoked/);
  assert.match(passwordChangeBlockedReason('REVOKED')!, /revoked/);
  assert.match(passwordChangeBlockedReason('expired')!, /expired/);
});

test('F-45: a practice deactivated by an admin (inactive) cannot change its password', () => {
  assert.match(passwordChangeBlockedReason('inactive')!, /disabled/);
  assert.match(passwordChangeBlockedReason('Inactive')!, /disabled/);
});

test('F-45: active, pending and legacy (no status) accounts may change their password', () => {
  assert.equal(passwordChangeBlockedReason('active'), null);
  assert.equal(passwordChangeBlockedReason('pending'), null);
  assert.equal(passwordChangeBlockedReason('invited'), null);
  assert.equal(passwordChangeBlockedReason(undefined), null);
});

test('F-45: only a pending account becomes active; other statuses are not written', () => {
  assert.equal(statusAfterPasswordChange('pending'), 'active');
  assert.equal(statusAfterPasswordChange(undefined), 'active');
  assert.equal(statusAfterPasswordChange('active'), undefined);
  assert.equal(statusAfterPasswordChange('revoked'), undefined);
  assert.equal(statusAfterPasswordChange('expired'), undefined);
  assert.equal(statusAfterPasswordChange('inactive'), undefined);
});

test('F-45: an invited practice (invitation e-mail sent) becomes active on first change', () => {
  assert.equal(statusAfterPasswordChange('invited'), 'active');
  assert.equal(statusAfterPasswordChange('INVITED'), 'active');
});

test('F-45: an active or revoked company keeps its status, activation date and user count', () => {
  const now = new Date('2026-11-12T10:00:00Z');
  for (const status of ['active', 'revoked', 'ACTIVE', undefined]) {
    const update = companyUpdateAfterAdminPasswordChange(status, now);
    assert.deepEqual(update, { lastActivityAt: now, updatedAt: now });
    assert.ok(!('status' in update) && !('activatedAt' in update) && !('activeUsers' in update));
  }
});

test('F-45: a pending company is activated by its admin\'s first password change', () => {
  const now = new Date('2026-11-12T10:00:00Z');
  assert.deepEqual(companyUpdateAfterAdminPasswordChange('pending', now), {
    status: 'active', activatedAt: now, activeUsers: 1, lastActivityAt: now, updatedAt: now,
  });
});

test('F-09: an admin preview session is recognised as read-only', () => {
  assert.equal(isPreviewSession({ readOnly: true }), true);
  assert.equal(isPreviewSession({ isImpersonation: true }), true);
  assert.equal(isPreviewSession({ readOnly: true, isImpersonation: true }), true);
});

test('F-09: a normal session is not a preview; only a literal true counts', () => {
  assert.equal(isPreviewSession({}), false);
  assert.equal(isPreviewSession({ readOnly: false, isImpersonation: false }), false);
  assert.equal(isPreviewSession({ readOnly: 'false', isImpersonation: 1 }), false);
});
