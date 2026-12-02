// Row selection helpers behind the board tables' checkbox column.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageSelectionState, visibleSelection, withSelection } from '../lib/row-selection.ts';

const view = ['a', 'b', 'c', 'd'];

test('visibleSelection drops ids the current filters hide', () => {
  const stored = new Set(['a', 'c', 'zzz-hidden']);
  assert.deepEqual([...visibleSelection(stored, view)], ['a', 'c']);
  assert.equal(visibleSelection(new Set(), view).size, 0);
  assert.equal(visibleSelection(stored, []).size, 0, 'nothing visible when the view is empty');
});

test('visibleSelection keeps the order of the view, not of the selection', () => {
  assert.deepEqual([...visibleSelection(new Set(['d', 'a']), view)], ['a', 'd']);
});

test('pageSelectionState reports none / some / all for the header checkbox', () => {
  assert.equal(pageSelectionState(new Set(), ['a', 'b']), 'none');
  assert.equal(pageSelectionState(new Set(['a']), ['a', 'b']), 'some');
  assert.equal(pageSelectionState(new Set(['a', 'b']), ['a', 'b']), 'all');
  assert.equal(pageSelectionState(new Set(['a']), []), 'none', 'an empty page is never "all"');
});

test('withSelection adds and removes ids and restricts to the view', () => {
  let s = withSelection(new Set(), view, ['b'], true);
  assert.deepEqual([...s], ['b']);
  s = withSelection(s, view, ['a', 'c'], true);
  assert.deepEqual([...s].sort(), ['a', 'b', 'c']);
  s = withSelection(s, view, ['b'], false);
  assert.deepEqual([...s].sort(), ['a', 'c']);
});

test('withSelection never selects a row that is not in the view', () => {
  const s = withSelection(new Set(), view, ['a', 'not-visible'], true);
  assert.deepEqual([...s], ['a']);
});

test('withSelection prunes stale hidden ids on the next write', () => {
  const beforeFilter = new Set(['a', 'b', 'c']);
  const filteredView = ['a', 'c']; // the user filtered "b" out
  const s = withSelection(beforeFilter, filteredView, ['c'], false);
  assert.deepEqual([...s], ['a']);
});

test('withSelection returns a new set and leaves the input untouched', () => {
  const stored = new Set(['a']);
  const s = withSelection(stored, view, ['b'], true);
  assert.notEqual(s, stored);
  assert.deepEqual([...stored], ['a']);
});
