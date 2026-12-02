// Run with: npm run test:export   (Node 22+, no extra dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveExportPolicy,
  selectExportColumns,
  clientExportMeta,
  parseExportRequest,
  isExportFormatAllowed,
  EXPORT_HARD_MAX_ROWS,
} from '../lib/export/export-policy.ts';

const BOARD_COLS = ['status', 'dob', 'phone', 'ssn', 'notes', 'subitem__x'];

test('export is off unless enabled with at least one format', () => {
  assert.equal(resolveExportPolicy(undefined, BOARD_COLS).enabled, false);
  assert.equal(resolveExportPolicy({ visibleColumns: ['status'] }, BOARD_COLS).enabled, false);
  assert.equal(resolveExportPolicy({ visibleColumns: ['status'], exportConfig: { enabled: true, formats: [], excludedColumns: [] } }, BOARD_COLS).enabled, false);
  assert.equal(resolveExportPolicy({ visibleColumns: ['status'], exportConfig: { enabled: false, formats: ['csv'], excludedColumns: [] } }, BOARD_COLS).enabled, false);
  const on = resolveExportPolicy({ visibleColumns: ['status'], exportConfig: { enabled: true, formats: ['csv', 'bogus' as any], excludedColumns: [] } }, BOARD_COLS);
  assert.equal(on.enabled, true);
  assert.deepEqual(on.formats, ['csv']);
});

test('exportable = visible minus excluded, in display order; hidden columns never appear', () => {
  const p = resolveExportPolicy(
    { visibleColumns: ['phone', 'status', 'ssn', 'gone'], exportConfig: { enabled: true, formats: ['xlsx'], excludedColumns: ['ssn', 'dob'] } },
    BOARD_COLS
  );
  assert.deepEqual(p.exportableColumns, ['phone', 'status']);
  assert.deepEqual(p.excludedColumns, ['ssn']); // dob is hidden, so it is not "excluded" either
});

test('empty visibleColumns means every board column, except subitem columns', () => {
  const p = resolveExportPolicy({ visibleColumns: [], exportConfig: { enabled: true, formats: ['pdf'], excludedColumns: ['notes'] } }, BOARD_COLS);
  assert.deepEqual(p.exportableColumns, ['status', 'dob', 'phone', 'ssn']);
});

test('maxRows honours the admin cap but never exceeds the hard cap', () => {
  const base = { visibleColumns: ['status'] };
  assert.equal(resolveExportPolicy({ ...base, exportConfig: { enabled: true, formats: ['csv'], excludedColumns: [], maxRows: 100 } }, BOARD_COLS).maxRows, 100);
  assert.equal(resolveExportPolicy({ ...base, exportConfig: { enabled: true, formats: ['csv'], excludedColumns: [], maxRows: 999999 } }, BOARD_COLS).maxRows, EXPORT_HARD_MAX_ROWS);
  assert.equal(resolveExportPolicy({ ...base, exportConfig: { enabled: true, formats: ['csv'], excludedColumns: [], maxRows: -5 } }, BOARD_COLS).maxRows, EXPORT_HARD_MAX_ROWS);
});

test('selectExportColumns fails closed on any column outside the policy', () => {
  const p = resolveExportPolicy({ visibleColumns: ['phone', 'status', 'ssn'], exportConfig: { enabled: true, formats: ['csv'], excludedColumns: ['ssn'] } }, BOARD_COLS);
  assert.deepEqual(selectExportColumns(p, ['status', 'name', 'phone']), { ok: true, columnIds: ['name', 'phone', 'status'] });
  assert.deepEqual(selectExportColumns(p, ['status', 'ssn']), { ok: false, rejected: ['ssn'] });   // excluded
  assert.deepEqual(selectExportColumns(p, ['status', 'dob']), { ok: false, rejected: ['dob'] });   // hidden
  const off = resolveExportPolicy({ visibleColumns: ['phone'] }, BOARD_COLS);
  assert.equal(selectExportColumns(off, ['phone']).ok, false);
});

test('format must be one the admin allowed', () => {
  const p = resolveExportPolicy({ visibleColumns: ['status'], exportConfig: { enabled: true, formats: ['csv'], excludedColumns: [] } }, BOARD_COLS);
  assert.equal(isExportFormatAllowed(p, 'csv'), true);
  assert.equal(isExportFormatAllowed(p, 'pdf'), false);
  assert.equal(isExportFormatAllowed(p, 'exe'), false);
});

test('client meta exposes nothing when export is disabled', () => {
  const off = clientExportMeta(resolveExportPolicy({ visibleColumns: ['status'], exportConfig: { enabled: false, formats: ['csv'], excludedColumns: ['status'] } }, BOARD_COLS));
  assert.deepEqual(off, { enabled: false, formats: [], excludedColumns: [], maxRows: EXPORT_HARD_MAX_ROWS });
});

test('parseExportRequest validates every field strictly', () => {
  const good = parseExportRequest({ format: 'csv', itemIds: ['123', 456, '123'], columnIds: ['status', 'name'], clientId: 'client_1' });
  assert.deepEqual(good, { ok: true, value: { format: 'csv', itemIds: ['123', '456'], columnIds: ['status', 'name'], clientId: 'client_1' } });

  assert.equal(parseExportRequest(null).ok, false);
  assert.equal(parseExportRequest({ format: 'exe', itemIds: ['1'], columnIds: ['a'] }).ok, false);
  assert.equal(parseExportRequest({ format: 'csv', itemIds: [], columnIds: ['a'] }).ok, false);
  assert.equal(parseExportRequest({ format: 'csv', itemIds: ['1) { boards { id } }'], columnIds: ['a'] }).ok, false);
  assert.equal(parseExportRequest({ format: 'csv', itemIds: ['1'], columnIds: ['a"b'] }).ok, false);
  assert.equal(parseExportRequest({ format: 'csv', itemIds: ['1'], columnIds: ['a'], clientId: '../x' }).ok, false);
  assert.equal(parseExportRequest({ format: 'csv', itemIds: new Array(EXPORT_HARD_MAX_ROWS + 1).fill('1'), columnIds: ['a'] }).ok, false);
});
